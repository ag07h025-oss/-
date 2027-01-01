import * as T from './three.js';
import { SUN, shadowMaterial, merge } from './geometry.js';
import { PROPS, propSheet, groundTile, wall, horizon, random } from './scenery.js';
import { createProps, view } from './sprites.js';
import { pixelTexture, tint } from './pixel.js';

const pair = (a, b) => [new T.Color(a), new T.Color(b)];
// 士気 0 の曇った明け方から、士気 1 の朝日へ
const MOOD = { fog: pair('#8f8ba3', '#eebd90'), sun: pair('#a9abc8', '#ffdcae'), sky: pair('#8b91ad', '#b3a8c4'), tint: pair('#9a9cb6', '#ffe9c8') };
export const SUN_DIR = new T.Vector3(-0.42, 0.25, -0.9).normalize();

const SKY = `
  varying vec3 vDir; uniform float uWarm, uTime; uniform vec3 uFog, uSun;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    // 空も角度の格子に丸めてドットにし、色の段は市松でなじませる
    vec3 v = normalize(vDir);
    vec2 cell = floor(vec2(atan(v.x, v.z), asin(v.y)) * 210.0);
    vec2 a = (cell + 0.5) / 210.0;
    vec3 d = vec3(sin(a.x) * cos(a.y), sin(a.y), cos(a.x) * cos(a.y));
    float dither = mod(cell.x + cell.y, 2.0) * 0.5;
    float y = max(d.y, 0.0);
    float band = floor(pow(smoothstep(0.0, 0.8, y), 0.6) * 22.0 + dither) / 22.0;
    vec3 c = mix(uFog, mix(vec3(.13, .15, .26), vec3(.10, .24, .50), uWarm), band);
    float s = max(dot(d, uSun), 0.0);
    c += vec3(1.0, .56, .22) * floor(pow(s, 7.0) * 14.0 + dither) / 14.0 * (0.12 + 0.34 * uWarm);
    c = mix(c, vec3(3.2, 2.5, 1.5), step(.9990, s) * uWarm);
    vec2 p = d.xz / (y + 0.16) * 1.3 + uTime * 0.008;
    float f = n(p) * .5 + n(p * 2.2) * .28 + n(p * 4.9) * .22;
    float lit = f - (n(p + uSun.xz * .22) * .5 + n(p * 2.2 + uSun.xz * .4) * .28 + n(p * 4.9) * .22);
    float cover = smoothstep(mix(.40, .52, uWarm), .80, f) * smoothstep(0.03, 0.2, y);
    cover = floor(cover * 5.0 + dither) / 5.0;
    vec3 cloud = mix(mix(vec3(.24, .23, .32), vec3(.52, .30, .38), uWarm), mix(vec3(.56, .54, .64), vec3(1.25, .92, .70), uWarm), clamp(floor((lit * 5.0 + .45) * 4.0 + dither) / 4.0, 0.0, 1.0));
    c = mix(c, cloud, min(cover * 1.1, .92));
    gl_FragColor = vec4(c, 1.0);
  }`;

const uv2 = (geo, su, sv) => {
  const a = geo.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv);
  return geo;
};
function join(list) {
  const out = { position: [], normal: [], uv: [] };
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    for (const k in out) for (const v of g.attributes[k].array) out[k].push(v);
  }
  const g = new T.BufferGeometry();
  for (const k in out) g.setAttribute(k, new T.Float32BufferAttribute(out[k], k === 'uv' ? 2 : 3));
  return g;
}
const surface = (kind) => {
  const t = pixelTexture(wall(kind), true);
  t.colorSpace = T.SRGBColorSpace;
  return new T.MeshLambertMaterial({ map: t, side: T.DoubleSide });
};

export function createWorld(scene) {
  scene.fog = new T.Fog('#857d86', 30, 260);
  const hemi = new T.HemisphereLight('#9aa0b8', '#7a6640', 1.7);
  const sun = new T.DirectionalLight('#ffffff', 2);
  sun.position.copy(SUN);
  scene.add(hemi, sun);

  const uniforms = { uWarm: { value: 0 }, uTime: view.uTime, uFog: { value: scene.fog.color }, uSun: { value: SUN_DIR } };
  const sky = new T.Mesh(new T.SphereGeometry(600, 32, 20), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms, fragmentShader: SKY,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  }));
  sky.renderOrder = -2;
  scene.add(sky);

  // 遠景の三重の輪。奥ほど霞ませて距離を出す
  [[330, 82, 0.5], [285, 50, 0.34], [245, 34, 0.2]].forEach(([r, h, haze], i) => {
    const t = pixelTexture(horizon(i), true);
    const m = new T.Mesh(new T.CylinderGeometry(r, r, h, 48, 1, true), new T.ShaderMaterial({
      side: T.BackSide, uniforms: { uMap: { value: t }, uFog: uniforms.uFog, uTint: tint, uHaze: { value: haze } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform vec3 uFog, uTint; uniform float uHaze;
        void main() { vec4 t = texture2D(uMap, vUv); if (t.a < .5) discard;
          gl_FragColor = vec4(mix(pow(t.rgb, vec3(2.2)) * uTint, uFog, clamp(uHaze + (1.0 - smoothstep(0.0, .28, vUv.y)) * .35, 0.0, 1.0)), 1.0); }`,
    }));
    m.position.y = h / 2 - 3;
    m.renderOrder = -1;
    scene.add(m);
  });

  const tile = pixelTexture(groundTile(), true);
  tile.colorSpace = T.SRGBColorSpace;
  tile.repeat.set(20, 20);
  tile.anisotropy = 8;
  const ground = new T.Mesh(new T.PlaneGeometry(640, 640).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: tile }));
  ground.material.onBeforeCompile = (s) => {
    s.uniforms.uTime = view.uTime;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vW;\nvoid main() { vW = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec2 vW; uniform float uTime;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {`).replace('#include <map_fragment>', `#include <map_fragment>
      vec2 cell = floor(vW * 8.0) / 8.0;
      float big = n2(cell * .045) * .6 + n2(cell * .17) * .4;
      diffuseColor.rgb *= mix(vec3(.72, .84, .62), vec3(1.22, 1.08, .92), floor(big * 7.0 + mod(floor(vW.x * 8.0) + floor(vW.y * 8.0), 2.0) * .5) / 7.0);
      // 馬が駆ける戦列の前は踏み固められた土の道にする
      float road = smoothstep(5.0, 2.2, abs(cell.y + 4.5 + sin(cell.x * .07) * 1.2 + (n2(cell * .7) - .5) * 3.0));
      vec3 dirt = vec3(.43, .30, .165) * (.78 + .4 * h2(floor(vW * 16.0)) * step(.5, h2(floor(vW * 5.0))) + .2 * n2(cell * 2.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, dirt, floor(road * 4.0 + .5) / 4.0 * .8);
      // 流れる雲の影
      diffuseColor.rgb *= 1.0 - .26 * smoothstep(.52, .66, n2(cell * .022 + uTime * vec2(.03, .012)));`);
  };
  scene.add(ground);

  const rnd = random(5);
  const shade = shadowMaterial();
  const solid = (list, material, cast = true) => {
    const g = join(list);
    scene.add(new T.Mesh(g, material));
    if (!cast) return;
    const s = new T.Mesh(g, shade);
    s.renderOrder = 2;
    scene.add(s);
  };

  // 背後の陣営: 革の天幕、柵、かがり火
  const tents = { hide: [], red: [] };
  for (let i = 0; i < 26; i++) {
    const x = (i % 13 - 6) * 13 + rnd() * 3;
    const z = 60 + Math.floor(i / 13) * 15 + rnd() * 4;
    tents[i % 5 === 2 ? 'red' : 'hide'].push(uv2(new T.CylinderGeometry(2.9, 2.9, 6.4, 3, 1).rotateX(Math.PI / 2), 6, 3).translate(x, 1.45, z));
  }
  solid(tents.hide, surface('hide'));
  solid(tents.red, surface('red'));
  const stakes = [];
  for (let i = 0; i < 130; i++) {
    const h = 2.3 + rnd() * 0.5;
    stakes.push(new T.CylinderGeometry(0.17, 0.19, h, 5).translate((i - 65) * 1.35, h / 2, 49), new T.ConeGeometry(0.17, 0.5, 5).translate((i - 65) * 1.35, h + 0.25, 49));
  }
  solid(stakes, surface('wood'));

  // 左右の段丘。角ばった崖を積み、上を草地にする
  const cliff = [];
  const lawn = [];
  const list = [];
  const sheet = propSheet();
  const plant = (name, x, z, y = 0, size = 1, sway = 0) => list.push({ rect: sheet.rect[name], x, z, y, size, sway, flip: rnd() > 0.5 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 20; i++) {
      for (let k = 0; k < 3; k++) {
        const w = 15;
        const x = s * (122 + k * 14 + Math.sin(i * 1.7) * 6);
        const z = 72 - i * 13;
        const h = 2.5 + k * 4 + Math.floor(rnd() * 3) * 1.6;
        for (const [rx, dx, dz, len] of [[0, 0, 6.5, w], [Math.PI, 0, -6.5, w], [Math.PI / 2, w / 2, 0, 13], [-Math.PI / 2, -w / 2, 0, 13]]) {
          cliff.push(uv2(new T.PlaneGeometry(len, h), len / 9, h / 4.5).rotateY(rx).translate(x + dx, h / 2, z + dz));
        }
        for (const p of [cliff[cliff.length - 1], cliff[cliff.length - 2], cliff[cliff.length - 3], cliff[cliff.length - 4]]) {
          const a = p.attributes.uv;
          const top = h / 4.5;
          for (let j = 0; j < a.count; j++) a.setY(j, a.getY(j) + 1 - top);
        }
        lawn.push(uv2(new T.PlaneGeometry(w, 13), w / 32, 13 / 32).rotateX(-Math.PI / 2).translate(x, h, z));
        for (let n = 0; n < 2; n++) plant(['cypressA', 'pine', 'olive', 'bush', 'cypressB', 'bush', 'rockA'][(rnd() * 7) | 0], x + (rnd() - 0.5) * 11, z + (rnd() - 0.5) * 9, h, 0.75 + rnd() * 0.4, 0.06);
      }
    }
  }
  const turf = tile.clone();
  turf.repeat.set(1, 1);
  solid(cliff, surface('cliff'), false);
  solid(lawn, new T.MeshLambertMaterial({ map: turf }), false);

  // 折り返し地点の目印になる神殿跡
  const marble = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = s * (91 + (i % 2) * 9);
      const z = 12 - Math.floor(i / 2) * 9;
      const h = [7.5, 7.5, 7.5, 3.2, 7.5, 5, 2][i];
      marble.push(uv2(new T.CylinderGeometry(0.55, 0.68, h, 12), 3, h / 2).translate(x, h / 2 + 0.5, z), new T.BoxGeometry(1.9, 0.5, 1.9).translate(x, 0.25, z));
      if (h > 7) marble.push(new T.BoxGeometry(1.8, 0.45, 1.8).translate(x, h + 0.7, z));
    }
    marble.push(uv2(new T.BoxGeometry(11.5, 1.1, 1.6), 3, 1).translate(s * 95.5, 9, 12), uv2(new T.CylinderGeometry(0.6, 0.6, 5, 12), 3, 2).rotateZ(Math.PI / 2).rotateY(0.5).translate(s * 88, 0.6, -24));
  }
  solid(marble, surface('marble'));

  for (let i = 0; i < 54; i++) plant(i % 3 ? 'cypressA' : i % 2 ? 'pine' : 'olive', (rnd() - 0.5) * 215, 86 + rnd() * 50, 0, 0.9 + rnd() * 0.3, 0.06);
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) plant(['cypressB', 'olive', 'bush', 'rockA', 'pine', 'bush'][i % 6], s * (99 + rnd() * 13), 60 - i * 8.5, 0, 0.75 + rnd() * 0.3, 0.05);
  for (let i = 0; i < 40; i++) plant(['rockB', 'rockA', 'bush'][i % 3], (rnd() - 0.5) * 180, i % 2 ? 30 + rnd() * 16 : -138 - rnd() * 60, 0, 0.6 + rnd() * 0.5);
  const sheetTex = pixelTexture(sheet.canvas);
  const tall = createProps(sheetTex, PROPS.width, PROPS.height, list, PROPS.scale, true);
  tall[1].renderOrder = 2;
  scene.add(...tall);
  const tufts = [];
  for (let i = 0; i < 3400; i++) {
    const z = 40 - rnd() * 200;
    if (Math.abs(z + 4.5) < 3.4 && rnd() > 0.12) continue;
    tufts.push({ rect: sheet.rect[`grass${(rnd() * 6) | 0}`], x: (rnd() - 0.5) * 200, z, size: 0.55 + rnd() * 0.5, sway: 0.1 });
  }
  scene.add(...createProps(sheetTex, PROPS.width, PROPS.height, tufts, PROPS.scale, false));

  // かがり火: 鉄籠と、コマ送りの炎
  const stand = [];
  const fires = [];
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 19;
    stand.push([new T.CylinderGeometry(0.07, 0.1, 1.5, 5).translate(x, 0.75, 45), '#3a3338'], [new T.CylinderGeometry(0.5, 0.26, 0.5, 7, 1, true).translate(x, 1.7, 45), '#4a3d3a']);
    fires.push(x, 2.3, 45);
  }
  scene.add(new T.Mesh(merge(stand), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
  const fireGeo = new T.BufferGeometry();
  fireGeo.setAttribute('position', new T.Float32BufferAttribute(fires, 3));
  const scale = { value: 600 };
  scene.add(new T.Points(fireGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: view.uTime, uScale: scale },
    vertexShader: 'varying float vS; uniform float uScale; void main() { vS = position.x; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = 2.2 * uScale / -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying float vS; uniform float uTime; void main() {
      vec2 p = (floor(gl_PointCoord * 18.0) + .5) / 18.0; float t = floor(uTime * 9.0) + vS; float y = 1.0 - p.y;
      float w = (.34 - y * .34) * (1.0 + .5 * sin(t * 2.3 + y * 9.0)); float d = abs(p.x - .5 + sin(t * 1.7 + y * 6.0) * .07 * y);
      if (d > w) discard; gl_FragColor = vec4(mix(vec3(3.2, .7, .12), vec3(4.0, 2.6, 1.0), step(d, w * .5) * step(y, .55)), 1.0); }`,
  })));

  // 光の粒。カメラの周りを漂う
  const MOTES = 130;
  const seeds = new Float32Array(MOTES * 3).map(() => Math.random());
  const moteGeo = new T.BufferGeometry();
  moteGeo.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const motes = new T.Points(moteGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uTime: view.uTime, uScale: scale, uWarm: uniforms.uWarm },
    vertexShader: `uniform float uTime, uScale; varying float vA; void main() {
      vec3 w = position * vec3(44.0, 11.0, 44.0) + vec3(uTime * .9, sin(uTime * .6 + position.x * 40.0) * .5, uTime * .5);
      vec3 o = cameraPosition - vec3(22.0, 0.0, 22.0); w.xz = mod(w.xz - o.xz, 44.0) + o.xz; w.y += .3;
      vec4 p = viewMatrix * vec4(w, 1.0); vA = .5 + .5 * sin(uTime * 2.0 + position.z * 60.0);
      gl_PointSize = clamp(.055 * uScale / max(1.0, -p.z), 2.0, 9.0); gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'varying float vA; uniform float uWarm; void main() { gl_FragColor = vec4(1.0, .76, .42, vA * (.12 + .6 * uWarm)); }',
  }));
  motes.frustumCulled = false;
  motes.renderOrder = 4;
  scene.add(motes);

  let warm = 0;
  return {
    get warm() { return warm; },
    update(dt, target, camera, above, height) {
      // 俯瞰では距離が伸びるぶん、霞を遠ざけて隊を見分けやすくする
      scene.fog.near += ((above ? 110 : 30) - scene.fog.near) * Math.min(1, dt * 2);
      scene.fog.far += ((above ? 330 : 270) - scene.fog.far) * Math.min(1, dt * 2);
      warm += (target - warm) * Math.min(1, dt * 0.9);
      const mix = (c, k) => c.lerpColors(MOOD[k][0], MOOD[k][1], warm);
      mix(scene.fog.color, 'fog');
      mix(sun.color, 'sun');
      mix(hemi.color, 'sky');
      mix(tint.value, 'tint').multiplyScalar((0.98 + warm * 0.14) * (above ? 1.22 : 1));
      sun.intensity = 2.0 + warm * 2.2;
      hemi.intensity = (2.5 - warm * 0.5) * (above ? 1.35 : 1);
      uniforms.uWarm.value = warm;
      scale.value = height;
      view.uFog.value.copy(scene.fog.color);
      view.uRange.value.set(scene.fog.near, scene.fog.far);
      sky.position.copy(camera.position);
    },
  };
}
