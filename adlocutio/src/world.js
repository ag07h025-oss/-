import * as T from './three.js';
import { merge, SUN, shadowColor, shadowMaterial } from './geometry.js';

const pair = (a, b) => [new T.Color(a), new T.Color(b)];
// 士気 0 の曇った明け方から、士気 1 の朝日へ
const MOOD = { fog: pair('#a89ba0', '#f2b273'), sun: pair('#b3a8b4', '#ffd199'), sky: pair('#8f93a6', '#b6b4d0'), shade: pair('#5c5340', '#6b4c26') };

const SKY = `
  varying vec3 vDir; uniform float uWarm, uTime; uniform vec3 uFog, uSun;
  float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec3 d = normalize(vDir);
    float y = max(d.y, 0.0);
    vec3 top = mix(vec3(.15, .17, .26), vec3(.08, .19, .40), uWarm);
    vec3 c = mix(uFog, top, pow(smoothstep(0.0, 0.75, y), 0.6));
    float s = max(dot(d, uSun), 0.0);
    c += vec3(1.0, .50, .16) * pow(s, 7.0) * (0.10 + 0.45 * uWarm);
    c += vec3(1.0, .82, .5) * smoothstep(.9989, .9994, s) * uWarm;
    vec2 p = d.xz / (y + 0.16) * 1.3 + uTime * 0.008;
    float cl = n(p) * .55 + n(p * 2.3) * .3 + n(p * 5.1) * .15;
    cl = smoothstep(mix(.34, .52, uWarm), .85, cl) * smoothstep(0.02, 0.2, y);
    c = mix(c, mix(vec3(.20, .19, .23), vec3(1.0, .56, .34), uWarm), cl * .75);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#9b8654';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = ['#7f7343', '#b39a63', '#8d7a49', '#a78f5a', '#6f6a3c'][i % 5];
    g.globalAlpha = 0.28;
    g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 2 + Math.random() * 7);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(75, 75);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createWorld(scene) {
  scene.fog = new T.Fog('#857d86', 30, 260);
  const hemi = new T.HemisphereLight('#9aa0b8', '#7a6640', 1.7);
  const sun = new T.DirectionalLight('#ffffff', 2);
  sun.position.copy(SUN);
  scene.add(hemi, sun);

  const uniforms = { uWarm: { value: 0 }, uTime: { value: 0 }, uFog: { value: scene.fog.color }, uSun: { value: new T.Vector3(-0.5, 0.2, -0.9).normalize() } };
  const sky = new T.Mesh(new T.SphereGeometry(600, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms, fragmentShader: SKY,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const ground = new T.Mesh(new T.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: groundTexture() }));
  scene.add(ground);

  const hills = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const r = 245 + (i % 3) * 45;
    hills.push([new T.SphereGeometry(1, 14, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(60 + (i * 37) % 40, 12 + (i * 23) % 26, 45).translate(Math.cos(a) * r, -2, Math.sin(a) * r), i % 2 ? '#5d6048' : '#6c6a50']);
  }
  scene.add(new T.Mesh(merge(hills), new T.MeshLambertMaterial({ vertexColors: true, fog: true })));

  // 背後の陣営: 革の天幕と柵、糸杉
  const camp = [];
  for (let i = 0; i < 24; i++) {
    const x = (i % 12 - 5.5) * 14;
    const z = 62 + Math.floor(i / 12) * 15 + (i % 3);
    camp.push([new T.CylinderGeometry(2.9, 2.9, 6, 3).rotateX(Math.PI / 2).translate(x, 1.45, z), i % 4 ? '#b89e72' : '#9c4636']);
  }
  for (let i = 0; i < 110; i++) camp.push([new T.ConeGeometry(0.28, 2.6, 4).translate((i - 55) * 1.6, 1.3, 50), '#64492e']);
  for (let i = 0; i < 46; i++) {
    const s = i % 2 ? 1 : -1;
    const h = 7 + (i * 13) % 6;
    camp.push([new T.ConeGeometry(1.3, h, 7).translate(s * (100 + (i * 29) % 75), h / 2, 90 - i * 5), '#3d4a32']);
  }
  const campGeo = merge(camp);
  scene.add(new T.Mesh(campGeo, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })), new T.Mesh(campGeo, shadowMaterial()));

  const blades = [];
  for (let i = 0; i < 3; i++) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-0.05, 0, 0, 0.05, 0, 0, 0.1 * (i - 1), 0.42, 0.06 * i], 3));
    blades.push([g.rotateY(i * 1.1).translate(i * 0.07, 0, 0), i ? '#a8934f' : '#8a8447']);
  }
  const N = 2600;
  const grass = new T.InstancedMesh(merge(blades), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), N);
  const o = new T.Object3D();
  for (let i = 0; i < N; i++) {
    o.position.set((Math.random() - 0.5) * 190, 0, 34 - Math.random() * 195);
    o.rotation.y = Math.random() * 6;
    o.scale.setScalar(0.6 + Math.random() * 1.1);
    o.updateMatrix();
    grass.setMatrixAt(i, o.matrix);
  }
  grass.frustumCulled = false;
  scene.add(grass);

  let warm = 0;
  return {
    update(dt, t, target, camera, above) {
      // 俯瞰では距離が伸びるぶん、霞を遠ざけて隊を見分けやすくする
      scene.fog.near += ((above ? 110 : 30) - scene.fog.near) * Math.min(1, dt * 2);
      scene.fog.far += ((above ? 330 : 260) - scene.fog.far) * Math.min(1, dt * 2);
      warm += (target - warm) * Math.min(1, dt * 0.9);
      const mix = (c, k) => c.lerpColors(MOOD[k][0], MOOD[k][1], warm);
      mix(scene.fog.color, 'fog');
      mix(sun.color, 'sun');
      mix(hemi.color, 'sky');
      mix(shadowColor, 'shade');
      sun.intensity = 1.9 + warm * 1.4;
      hemi.intensity = (above ? 3 : 2.7) - warm * (above ? 0 : 1.2);
      uniforms.uWarm.value = warm;
      uniforms.uTime.value = t;
      sky.position.copy(camera.position);
    },
  };
}
