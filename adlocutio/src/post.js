import * as T from './three.js';
import { PASS_VERT, runPass } from './pixel.js';

// HD-2D の仕上げ: ミニチュア風のぼかし、光のにじみ、光芒、周辺減光
const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({
  depthTest: false, depthWrite: false, vertexShader: PASS_VERT, fragmentShader, uniforms,
});
const target = (filter = T.LinearFilter) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, minFilter: filter, magFilter: filter });

export function createPost(renderer) {
  const main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, stencilBuffer: true });
  main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedInt248Type);
  main.depthTexture.format = T.DepthStencilFormat;
  const a = target();
  const b = target();
  const c = target();
  const d = target();
  const blur = pass(`
    varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uStep; uniform float uCut;
    vec3 at(vec2 p) { vec3 c = min(texture2D(uSrc, p).rgb, vec3(4.0)); return max(c - uCut, 0.0) * (uCut > 0.0 ? 1.6 : 1.0); }
    void main() {
      vec3 c = at(vUv) * .227;
      c += (at(vUv + uStep * 1.385) + at(vUv - uStep * 1.385)) * .316;
      c += (at(vUv + uStep * 3.231) + at(vUv - uStep * 3.231)) * .0703;
      gl_FragColor = vec4(c, 1.0);
    }`, { uSrc: { value: null }, uStep: { value: new T.Vector2() }, uCut: { value: 0 } });
  const mix = pass(`
    varying vec2 vUv;
    uniform sampler2D uSharp, uSoft, uGlow, uDepth; uniform vec2 uClip, uSun; uniform float uFocus, uTilt, uRays, uWarm;
    void main() {
      float z = texture2D(uDepth, vUv).x * 2.0 - 1.0;
      float dist = 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x));
      float far = smoothstep(uFocus + 16.0, uFocus + 150.0, dist), near = 1.0 - smoothstep(uFocus * .16, uFocus * .42, dist);
      float band = smoothstep(.24, .56, abs(vUv.y - .55));
      float soft = mix(max(far * .78, near), band, uTilt);
      vec3 c = mix(texture2D(uSharp, vUv).rgb, texture2D(uSoft, vUv).rgb, soft);
      c += texture2D(uGlow, vUv).rgb * .38;
      vec2 s = (uSun - vUv) / 12.0; vec3 ray = vec3(0.0); vec2 p = vUv;
      for (int i = 0; i < 12; i++) { p += s * .8; ray += texture2D(uGlow, clamp(p, 0.0, 1.0)).rgb * (1.0 - float(i) / 13.0); }
      c += ray * uRays * vec3(.10, .08, .055);
      vec2 v = vUv - .5;
      c *= 1.0 - dot(v, v) * .62;
      c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.14);
      c = c * (1.0 + c * .12) / (1.0 + c * .28) * 1.16;
      c = mix(c, c * vec3(1.05, 1.0, .93) + vec3(.006, .0, .014), uWarm);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`, {
    uSharp: { value: main.texture }, uSoft: { value: b.texture }, uGlow: { value: d.texture }, uDepth: { value: main.depthTexture },
    uClip: { value: new T.Vector2() }, uSun: { value: new T.Vector2() }, uFocus: { value: 9 }, uTilt: { value: 0 }, uRays: { value: 0 }, uWarm: { value: 0 },
  });
  const u = mix.uniforms;
  const sun = new T.Vector3();
  const go = (src, dest, x, y, cut = 0) => {
    blur.uniforms.uSrc.value = src.texture;
    blur.uniforms.uStep.value.set(x / dest.width, y / dest.height);
    blur.uniforms.uCut.value = cut;
    runPass(renderer, blur, dest);
  };
  return {
    resize(w, h) {
      main.setSize(w, h);
      for (const t of [a, b]) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      for (const t of [c, d]) t.setSize(Math.ceil(w / 8), Math.ceil(h / 8));
    },
    render(scene, camera, { focus, above, warm, sunDir }) {
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
      go(main, a, 1, 0);
      go(a, b, 0, 1);
      go(b, a, 1.2, 0);
      go(a, b, 0, 1.2);
      go(b, c, 1.3, 0, 0.78);
      go(c, d, 0, 1.3);
      go(d, c, 2.2, 0);
      go(c, d, 0, 2.2);
      sun.copy(sunDir).multiplyScalar(500).add(camera.position).project(camera);
      const seen = sun.z < 1 ? Math.max(0, 1 - Math.max(0, Math.hypot(sun.x, sun.y) - 1) * 0.8) : 0;
      u.uSun.value.set(sun.x / 2 + 0.5, sun.y / 2 + 0.5);
      u.uRays.value = seen * warm;
      u.uClip.value.set(camera.near, camera.far);
      u.uFocus.value = focus;
      u.uTilt.value += ((above ? 1 : 0) - u.uTilt.value) * 0.06;
      u.uWarm.value = warm;
      runPass(renderer, mix, null);
    },
  };
}
