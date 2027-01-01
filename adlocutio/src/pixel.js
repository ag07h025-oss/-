import * as T from './three.js';

// 3D の人物を「ドット絵」に変える共通部分。高解像度で描き、色をまとめて縮小し、輪郭線を付ける
export const PPM = 44; // 1m あたりのドット数。兵士と将でそろえる
export const tint = { value: new T.Color('#ffffff') };

const FIG_VERT = `
  varying vec3 vN, vC, vP; varying float vM; varying vec2 vUv;
  #ifdef SINGLE
    uniform vec3 uColor; uniform float uMat;
  #else
    attribute vec3 color; attribute float aMat;
  #endif
  void main() {
    #ifdef SINGLE
      vC = uColor; vM = uMat;
    #else
      vC = color; vM = aMat;
    #endif
    vN = mat3(modelMatrix) * normal; vP = position; vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
// 質感: 0 布・肌 / 1 磨いた金属 / 2 鎖帷子 / 3 絵柄つき / 4 格子柄の布 / 5 革 / 6 両面の絵柄
const FIG_FRAG = `
  varying vec3 vN, vC, vP; varying float vM; varying vec2 vUv;
  uniform sampler2D uMap; uniform vec3 uSun, uView, uTint;
  void main() {
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    vec3 base = vC;
    bool metal = vM > 0.5 && vM < 2.5;
    if (vM > 1.5 && vM < 2.5) {
      float row = vP.y * 24.0, ring = fract(atan(vP.x, vP.z) * 5.5 + floor(row) * 0.5);
      base *= mix(0.5, 1.25, step(0.34, fract(row)) * step(0.3, ring));
    } else if (vM > 2.5 && vM < 3.5) {
      base = gl_FrontFacing ? pow(texture2D(uMap, vUv).rgb, vec3(2.2)) : vec3(0.20, 0.10, 0.045);
    } else if (vM > 5.5) {
      base = pow(texture2D(uMap, vUv).rgb, vec3(2.2));
    } else if (vM > 3.5 && vM < 4.5) {
      vec2 g = fract(vec2(atan(vP.x, vP.z) * 2.2, vP.y * 6.5));
      base *= 0.72 + 0.55 * step(0.62, g.x) + 0.4 * step(0.62, g.y);
    }
    float d = max(dot(n, uSun), 0.0);
    d = mix(d, floor(d * 4.0 + 0.5) / 4.0, 0.55);
    vec3 light = mix(vec3(0.30, 0.25, 0.30), vec3(0.58, 0.62, 0.76), n.y * 0.5 + 0.5) + vec3(1.30, 1.12, 0.88) * d;
    vec3 c = base * light;
    if (metal) {
      vec3 r = reflect(-uView, n);
      float env = mix(0.28, 1.15, smoothstep(-0.25, 0.65, r.y));
      c = base * (light * 0.45 + env * 0.75) + mix(vec3(1.0), base, 0.5) * pow(max(dot(r, uSun), 0.0), 14.0) * (vM < 1.5 ? 1.5 : 0.35);
    } else c += base * pow(1.0 - max(dot(n, uView), 0.0), 3.0) * 0.5;
    gl_FragColor = vec4(c * uTint, 1.0);
  }`;

export function figureMaterial({ color, mat = 0, map = null, sun, view, light = { value: new T.Color(1, 1, 1) } }) {
  return new T.ShaderMaterial({
    side: T.DoubleSide, vertexShader: FIG_VERT, fragmentShader: FIG_FRAG,
    defines: color ? { SINGLE: 1 } : {},
    uniforms: { uColor: { value: new T.Color(color || '#fff') }, uMat: { value: mat }, uMap: { value: map }, uSun: sun, uView: view, uTint: light },
  });
}

export function pixelTexture(canvas, repeat) {
  const t = new T.CanvasTexture(canvas);
  t.magFilter = T.NearestFilter;
  t.minFilter = T.NearestMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

// 画面全体を覆う 1 枚で変換処理を走らせる
const passCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const passMesh = new T.Mesh(new T.PlaneGeometry(2, 2));
passMesh.frustumCulled = false;
const passScene = new T.Scene();
passScene.add(passMesh);
export const PASS_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export function runPass(renderer, material, target) {
  passMesh.material = material;
  renderer.setRenderTarget(target);
  renderer.render(passScene, passCam);
}

const S = 3;
const shrink = new T.ShaderMaterial({
  depthTest: false, depthWrite: false, vertexShader: PASS_VERT,
  uniforms: { uSrc: { value: null }, uSize: { value: new T.Vector2() } },
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uSize;
    vec4 cell(vec2 p) {
      vec4 s = vec4(0.0);
      for (int y = 0; y < ${S}; y++) for (int x = 0; x < ${S}; x++) {
        vec4 t = texture2D(uSrc, (p * ${S}.0 + vec2(x, y) + 0.5) / (uSize * ${S}.0));
        s += vec4(t.rgb * t.a, t.a);
      }
      return s;
    }
    void main() {
      vec2 p = floor(vUv * uSize);
      vec4 s = cell(p);
      if (s.a > ${(S * S * 0.42).toFixed(2)}) {
        vec3 c = pow(s.rgb / s.a, vec3(1.0 / 2.2));
        c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.16);
        gl_FragColor = vec4(floor(c * 26.0 + 0.5) / 26.0, 1.0);
        return;
      }
      float near = max(max(cell(p + vec2(1, 0)).a, cell(p - vec2(1, 0)).a), max(cell(p + vec2(0, 1)).a, cell(p - vec2(0, 1)).a));
      gl_FragColor = vec4(0.13, 0.07, 0.08, near > ${(S * S * 0.42).toFixed(2)} ? 1.0 : 0.0);
    }`,
});
export const superTarget = (w, h) => new T.WebGLRenderTarget(w * S, h * S, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, type: T.HalfFloatType });
export function pixelate(renderer, src, dest) {
  shrink.uniforms.uSrc.value = src.texture;
  shrink.uniforms.uSize.value.set(src.width / S, src.height / S);
  runPass(renderer, shrink, dest);
}

// 影: 重なっても濃くならないよう、ステンシルで 1 画素 1 回だけ暗くする
export const shadowState = {
  transparent: true, depthWrite: false, stencilWrite: true, stencilRef: 0,
  stencilFunc: T.EqualStencilFunc, stencilZPass: T.IncrementStencilOp,
};
