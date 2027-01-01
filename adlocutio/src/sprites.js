import * as T from './three.js';
import { CELL, FRAMES, YAWS, HIGH } from './figures.js';
import { PPM, tint, shadowState } from './pixel.js';
import { CAST } from './geometry.js';

// すべての板絵が共有する視点の情報。uHigh が 1 のとき見下ろし用の絵と傾きを使う
export const view = { uHigh: { value: 0 }, uTime: { value: 0 }, uFog: { value: new T.Color() }, uRange: { value: new T.Vector2(30, 260) }, uTint: tint };

const quad = () => {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const FOG = 'mix(c, uFog, smoothstep(uRange.x, uRange.y, vD) * 0.92)';
const AXES = `
  vec2 d = cameraPosition.xz - base.xz; float cam = atan(d.x, d.y); float lean = uHigh * ${HIGH.toFixed(4)};
  vec3 right = vec3(cos(cam), 0.0, -sin(cam)), up = vec3(-sin(cam) * sin(lean), cos(lean), -cos(cam) * sin(lean));`;
// 足元が地面に埋まらないよう、画面上の位置は変えず奥行きだけ手前へずらす
const BIAS = (m) => `
  vec4 v = viewMatrix * vec4(world, 1.0); vD = -v.z; gl_Position = projectionMatrix * v;
  vec4 b = projectionMatrix * vec4(v.xy, min(v.z + ${m}, -0.35), 1.0); gl_Position.z = b.z / b.w * gl_Position.w;`;

const SUN_YAW = Math.atan2(-CAST.x, -CAST.y).toFixed(4);
const SIZE = `vec2(${(CELL.w / PPM).toFixed(4)}, ${(CELL.h / PPM).toFixed(4)})`;
const UV = `vec2((aFrame + position.x) / ${FRAMES}.0, (row + position.y) / ${YAWS * 2}.0)`;
const YAW = (c) => `mod(floor((${c} - aYaw) / 6.28318 * ${YAWS}.0 + 0.5), ${YAWS}.0)`;
const ATTR = 'attribute vec3 aBase; attribute float aYaw, aFrame; attribute vec2 aMood; varying vec2 vUv; varying vec2 vMood; varying float vD; uniform float uHigh;';

export function createSprites(atlas, count) {
  const geo = quad();
  geo.instanceCount = count;
  const attr = (name, n) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const base = attr('aBase', 3);
  const yaw = attr('aYaw', 1);
  const frame = attr('aFrame', 1);
  const mood = attr('aMood', 2); // 士気, 倒れ具合
  const uniforms = { ...view, uMap: { value: atlas } };
  const body = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide,
    vertexShader: `${ATTR}
      void main() {
        vec3 base = aBase; ${AXES}
        float row = ${YAW('cam')} + uHigh * ${YAWS}.0;
        vUv = ${UV}; vMood = aMood;
        vec2 q = (position.xy - vec2(0.5, 0.0)) * ${SIZE} - vec2(0.0, ${CELL.foot});
        float r = aMood.y * 1.5; q = vec2(q.x * cos(r) - q.y * sin(r), q.x * sin(r) + q.y * cos(r)) * vec2(1.0, 1.0 - aMood.y * 0.25);
        vec3 world = base + right * q.x + up * q.y; ${BIAS('0.45')}
      }`,
    fragmentShader: `
      varying vec2 vUv, vMood; varying float vD; uniform sampler2D uMap; uniform vec3 uTint, uFog; uniform vec2 uRange;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        if (t.a < 0.4) discard;
        vec3 c = pow(t.rgb, vec3(2.2));
        float grey = dot(c, vec3(.3, .55, .15));
        c = mix(mix(vec3(grey), c, .55) * .74, c * 1.12, vMood.x) * uTint;
        gl_FragColor = vec4(${FOG}, 1.0);
      }`,
  }));
  const shadow = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, ...shadowState,
    vertexShader: `${ATTR}
      void main() {
        float row = ${YAW(SUN_YAW)};
        vUv = ${UV}; vMood = aMood;
        vec2 q = (position.xy - vec2(0.5, 0.0)) * ${SIZE} - vec2(0.0, ${CELL.foot});
        vec2 side = vec2(cos(${SUN_YAW}), -sin(${SUN_YAW}));
        vec3 world = vec3(aBase.x, 0.03, aBase.z);
        world.xz += side * q.x + vec2(${CAST.x.toFixed(4)}, ${CAST.y.toFixed(4)}) * q.y * (1.0 - aMood.y * 0.85);
        vec4 v = viewMatrix * vec4(world, 1.0); vD = -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      varying vec2 vUv, vMood; varying float vD; uniform sampler2D uMap; uniform vec2 uRange;
      void main() { if (texture2D(uMap, vUv).a < 0.4) discard; gl_FragColor = vec4(.06, .035, .07, .50 * (1.0 - smoothstep(uRange.x, uRange.y * .7, vD))); }`,
  }));
  body.frustumCulled = shadow.frustumCulled = false;
  return { body, shadow, base, yaw, frame, mood };
}

// 草木や岩など、動かない板絵。rect は [x, y, 幅, 高さ](テクスチャ上のドット)
export function createProps(texture, width, height, list, scale, shadows) {
  const geo = quad();
  geo.instanceCount = list.length;
  const base = new Float32Array(list.length * 3);
  const rect = new Float32Array(list.length * 4);
  const size = new Float32Array(list.length * 3);
  list.forEach((p, i) => {
    const [x, y, w, h] = p.rect;
    base.set([p.x, p.y || 0, p.z], i * 3);
    rect.set([x / width, 1 - (y + h) / height, (p.flip ? -w : w) / width, h / height], i * 4);
    size.set([(w / scale) * (p.size || 1), (h / scale) * (p.size || 1), p.sway || 0], i * 3);
  });
  geo.setAttribute('aBase', new T.InstancedBufferAttribute(base, 3));
  geo.setAttribute('aRect', new T.InstancedBufferAttribute(rect, 4));
  geo.setAttribute('aSize', new T.InstancedBufferAttribute(size, 3));
  const uniforms = { ...view, uMap: { value: texture } };
  const head = 'attribute vec3 aBase, aSize; attribute vec4 aRect; varying vec2 vUv; varying float vD; uniform float uHigh, uTime;';
  const uv = 'vUv = vec2((aRect.z < 0.0 ? aRect.x - aRect.z : aRect.x) + aRect.z * position.x, aRect.y + aRect.w * position.y);';
  const body = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide,
    vertexShader: `${head} void main() { vec3 base = aBase; ${AXES} ${uv}
      float s = floor(sin(uTime * 1.7 + base.x * 0.35 + base.z * 0.2) * 3.0 + 0.5) / 3.0 * aSize.z * position.y;
      vec3 world = base + right * ((position.x - 0.5) * aSize.x + s) + up * position.y * aSize.y; ${BIAS('0.1')} }`,
    fragmentShader: `varying vec2 vUv; varying float vD; uniform sampler2D uMap; uniform vec3 uTint, uFog; uniform vec2 uRange;
      void main() { vec4 t = texture2D(uMap, vUv); if (t.a < 0.45) discard; vec3 c = pow(t.rgb, vec3(2.2)) * uTint; gl_FragColor = vec4(${FOG}, 1.0); }`,
  }));
  body.frustumCulled = false;
  if (!shadows) return [body];
  const shadow = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, ...shadowState,
    vertexShader: `${head} void main() { ${uv}
      vec2 side = vec2(cos(${SUN_YAW}), -sin(${SUN_YAW})); vec3 world = vec3(aBase.x, aBase.y + 0.03, aBase.z);
      world.xz += side * (position.x - 0.5) * aSize.x + vec2(${CAST.x.toFixed(4)}, ${CAST.y.toFixed(4)}) * position.y * aSize.y;
      vec4 v = viewMatrix * vec4(world, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vUv; varying float vD; uniform sampler2D uMap; uniform vec2 uRange;
      void main() { if (texture2D(uMap, vUv).a < 0.45) discard; gl_FragColor = vec4(.06, .035, .07, .5 * (1.0 - smoothstep(uRange.x, uRange.y * .8, vD))); }`,
  }));
  shadow.frustumCulled = false;
  return [body, shadow];
}
