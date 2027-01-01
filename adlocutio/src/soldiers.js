import * as T from './three.js';
import { merge, shadowMaterial } from './geometry.js';
import { KINDS, ENEMY_Z, CHARGE_TIME } from './battle.js';

const FILES = 10;
const RANKS = 4;
const KIND_ID = { recruit: 0, regular: 1, veteran: 2 };
export const clock = { uTime: { value: 0 }, uStride: { value: 0 }, uBeat: { value: 0 } };

const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (a, b, h, n, x, y, z) => new T.CylinderGeometry(a, b, h, n).translate(x, y, z);

// 部位: 0 胴 / 1,2 脚 / 3 盾(隊の色) / 4 盾の金具 / 5 右腕と槍 / 6 頭
function romanGeometry() {
  const shield = new T.CylinderGeometry(0.52, 0.52, 1.08, 5, 1, true, Math.PI - 0.72, 1.44).translate(-0.24, 1.0, 0.02);
  return merge([
    [cyl(0.24, 0.2, 0.56, 7, 0, 1.18, 0), '#a7a9a8'],
    [cyl(0.27, 0.27, 0.1, 7, 0, 1.43, 0), '#c3c4c0'],
    [cyl(0.2, 0.3, 0.38, 7, 0, 0.77, 0), '#a5372b'],
    [cyl(0.215, 0.215, 0.07, 7, 0, 0.94, 0), '#70451f'],
    [box(0.13, 0.66, 0.16, -0.12, 0.33, 0), '#b57e5c', 1],
    [box(0.14, 0.1, 0.27, -0.12, 0.05, -0.04), '#5a3a22', 1],
    [box(0.13, 0.66, 0.16, 0.12, 0.33, 0), '#b57e5c', 2],
    [box(0.14, 0.1, 0.27, 0.12, 0.05, -0.04), '#5a3a22', 2],
    [shield, '#ffffff', 3],
    [new T.OctahedronGeometry(0.13).scale(1, 1, 0.6).translate(-0.24, 1.0, -0.52), '#e6c36c', 4],
    [box(0.06, 0.94, 0.02, -0.24, 1.0, -0.515), '#dcb35a', 4],
    [box(0.5, 0.05, 0.02, -0.24, 1.0, -0.49), '#dcb35a', 4],
    [box(0.11, 0.42, 0.12, 0.31, 1.27, -0.02), '#a5372b', 5],
    [box(0.09, 0.1, 0.34, 0.31, 1.08, -0.16), '#b57e5c', 5],
    [cyl(0.022, 0.022, 1.5, 4, 0.31, 1.0, -0.32), '#7a5632', 5],
    [cyl(0.012, 0.016, 0.5, 4, 0.31, 1.98, -0.32), '#c9cccb', 5],
    [new T.IcosahedronGeometry(0.13, 0).translate(0, 1.61, -0.02), '#c08a66', 6],
    [new T.SphereGeometry(0.17, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(0, 1.66, 0), '#c8b27a', 6],
    [box(0.3, 0.03, 0.16, 0, 1.62, 0.16), '#b39a5e', 6],
    [box(0.05, 0.13, 0.36, 0, 1.87, 0.02), '#b5271c', 6],
  ]);
}

function enemyGeometry() {
  const shield = new T.CylinderGeometry(0.34, 0.34, 0.05, 8).scale(1, 1, 1.7).rotateX(Math.PI / 2).translate(-0.2, 1, -0.4);
  return merge([
    [cyl(0.24, 0.27, 0.85, 6, 0, 1.05, 0), '#5d6a4c'],
    [box(0.16, 0.66, 0.18, -0.12, 0.33, 0), '#6b5a48', 1],
    [box(0.16, 0.66, 0.18, 0.12, 0.33, 0), '#6b5a48', 2],
    [shield, '#ffffff', 3],
    [new T.OctahedronGeometry(0.12).translate(-0.2, 1, -0.45), '#9b8a66', 4],
    [box(0.1, 0.42, 0.34, 0.31, 1.25, -0.12), '#b98d6e', 5],
    [cyl(0.02, 0.025, 2.1, 4, 0.31, 1.3, -0.3), '#57432d', 5],
    [new T.IcosahedronGeometry(0.16, 0).translate(0, 1.64, 0), '#9a6a45', 6],
  ]);
}

const VERTEX_HEAD = `
  attribute float aPart; attribute vec4 aState; attribute vec2 aSeed;
  uniform float uTime, uStride, uBeat; varying float vMorale; varying vec3 vTint;
  void main() {`;
// aState: 歓声, 歩調, 顔の向き, 士気
const VERTEX_BODY = `
  vec3 transformed = position;
  float cheer = aState.x, pace = aState.y, sd = aSeed.x * 6.283;
  float hit = pow(max(0.0, sin(uBeat + sd * 0.12)), 3.0);
  vMorale = aState.w;
  vTint = vec3(1.0);
  if (aPart > 0.5 && aPart < 2.5) {
    float a = sin(uStride + sd * 0.25 + (aPart > 1.5 ? 3.1416 : 0.0)) * 0.42 * pace;
    float y = transformed.y - 0.72, z = transformed.z;
    transformed.y = 0.72 + y * cos(a) - z * sin(a);
    transformed.z = y * sin(a) + z * cos(a);
  } else if (aPart > 2.5 && aPart < 4.5) {
    if (aPart < 3.5) vTint = aSeed.y < 0.5 ? vec3(.62,.34,.08) : aSeed.y < 1.5 ? vec3(.50,.045,.025) : aSeed.y < 2.5 ? vec3(.20,.02,.075) : vec3(.10,.15,.16);
    transformed.y += -0.12 * (1.0 - vMorale) + cheer * (0.1 + 0.1 * hit);
    transformed.z -= cheer * hit * 0.16;
  } else if (aPart > 4.5 && aPart < 5.5) {
    transformed.y += cheer * (0.3 + 0.32 * hit);
    float a = pace * 0.12 + 0.05 * sin(uTime + sd) - cheer * 0.1;
    transformed.z += (transformed.y - 1.2) * -a;
  } else if (aPart > 5.5) {
    float s = sin(aState.z), c = cos(aState.z);
    transformed.xz = vec2(c * transformed.x + s * transformed.z, -s * transformed.x + c * transformed.z);
    transformed.z -= (1.0 - vMorale) * 0.06;
    transformed.y -= (1.0 - vMorale) * 0.05;
  }
  if (aPart < 0.5 || aPart > 2.5) {
    transformed.y += abs(sin(uStride + sd * 0.25)) * 0.05 * pace + cheer * hit * 0.07;
    transformed.x += sin(uTime * 0.9 + sd) * 0.02;
    transformed.z -= max(0.0, transformed.y - 0.8) * 0.13 * max(0.0, pace - 1.0);
  }`;

function patchVertex(s) {
  Object.assign(s.uniforms, clock);
  s.vertexShader = s.vertexShader.replace('void main() {', VERTEX_HEAD).replace('#include <begin_vertex>', VERTEX_BODY);
}

function bodyMaterial() {
  const m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
  m.onBeforeCompile = (s) => {
    patchVertex(s);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'varying float vMorale; varying vec3 vTint;\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vTint;
        float grey = dot(diffuseColor.rgb, vec3(.3, .55, .15));
        diffuseColor.rgb = mix(mix(vec3(grey), diffuseColor.rgb, .4) * .72, diffuseColor.rgb * 1.18, vMorale);`);
  };
  return m;
}

function instanced(geo, count, withShadow) {
  geo.setAttribute('aState', new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('aSeed', new T.InstancedBufferAttribute(new Float32Array(count * 2), 2));
  const mesh = new T.InstancedMesh(geo, bodyMaterial(), count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  if (withShadow) {
    const sh = new T.InstancedMesh(geo, shadowMaterial(patchVertex), count);
    sh.instanceMatrix = mesh.instanceMatrix;
    sh.frustumCulled = false;
    mesh.add(sh);
  }
  return mesh;
}

export function createArmy(scene, units) {
  const count = units.length * FILES * RANKS;
  const mesh = instanced(romanGeometry(), count, true);
  const state = mesh.geometry.attributes.aState;
  const seed = mesh.geometry.attributes.aSeed;
  const men = [];
  const m4 = new T.Matrix4();
  units.forEach((u, ui) => {
    for (let r = 0; r < RANKS; r++) {
      for (let f = 0; f < FILES; f++) {
        const i = men.length;
        const s = Math.random();
        men.push({ ui, ox: (f - (FILES - 1) / 2) * 1.25 + (Math.random() - 0.5) * 0.18, oz: r * 1.5 + (Math.random() - 0.5) * 0.2, lag: 1.6 + Math.random() * 2.6, z: 0, px: 0, pz: 0, look: 0 });
        seed.setXY(i, s, KIND_ID[u.kind]);
        mesh.setMatrixAt(i, m4);
      }
    }
  });
  scene.add(mesh);

  // 隊旗: 士気が上がるほど高く掲げる
  const poleGeo = merge([
    [cyl(0.035, 0.035, 3.5, 5, 0, 1.75, 0), '#8a6537'],
    [cyl(0.025, 0.025, 1.1, 5, 0, 0, 0).rotateZ(Math.PI / 2).translate(0, 3.25, 0), '#d8b258'],
    [new T.OctahedronGeometry(0.14).scale(0.7, 1.5, 0.7).translate(0, 3.65, 0), '#f0cd74'],
  ]);
  const poles = new T.InstancedMesh(poleGeo, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }), units.length);
  const cloth = new T.PlaneGeometry(0.95, 0.95, 5, 5).translate(0, 2.74, -0.05);
  const clothMat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  clothMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, clock);
    s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += sin(position.x * 4.0 + position.y * 3.0 + uTime * 5.0 + instanceMatrix[3].x) * 0.16 * (3.25 - position.y);');
  };
  const flags = new T.InstancedMesh(cloth, clothMat, units.length);
  poles.frustumCulled = flags.frustumCulled = false;
  scene.add(poles, flags);
  const colors = units.map((u) => new T.Color(KINDS[u.kind].color));
  const dull = new T.Color('#6d625c');
  const tmp = new T.Color();

  function reset(us) {
    for (const s of men) { s.z = us[s.ui].z + s.oz; s.px = s.pz = 0; }
  }
  reset(units);

  function update(us, dt, rider) {
    const a = mesh.instanceMatrix.array;
    men.forEach((s, i) => {
      const u = us[s.ui];
      // 隊の移動に個人差のある遅れで追従させ、前進が波打って伝わるようにする
      s.z += (u.z + s.oz - s.z) * Math.min(1, dt * (u.speed > 1 ? 9 : s.lag));
      const dx = u.x + s.ox - rider.x;
      const dz = s.z - rider.z;
      const d = Math.hypot(dx, dz) || 1;
      // 馬が来たら道を空ける
      const push = Math.max(0, 2.6 - d);
      s.px += ((dx / d) * push - s.px) * Math.min(1, dt * 9);
      s.pz += ((dz / d) * push - s.pz) * Math.min(1, dt * 9);
      const want = d < 34 ? Math.max(-1.25, Math.min(1.25, Math.atan2(dx, dz))) : 0;
      s.look += (want - s.look) * Math.min(1, dt * 5);
      a[i * 16 + 12] = u.x + s.ox + s.px;
      a[i * 16 + 14] = s.z + s.pz;
      state.setXYZW(i, u.cheer, u.speed, s.look, u.morale);
    });
    mesh.instanceMatrix.needsUpdate = true;
    state.needsUpdate = true;
    us.forEach((u, i) => {
      m4.makeTranslation(u.x + 0.6, u.morale * 0.75 + u.cheer * 0.25 * Math.abs(Math.sin(clock.uBeat.value / 2)), u.z - 0.9);
      poles.setMatrixAt(i, m4);
      flags.setMatrixAt(i, m4);
      flags.setColorAt(i, tmp.copy(dull).lerp(colors[i], u.morale));
    });
    poles.instanceMatrix.needsUpdate = flags.instanceMatrix.needsUpdate = flags.instanceColor.needsUpdate = true;
  }
  return { update, reset };
}

export function createEnemy(scene) {
  const count = 420;
  const mesh = instanced(enemyGeometry(), count, false);
  const { aState, aSeed } = mesh.geometry.attributes;
  const m4 = new T.Matrix4();
  for (let i = 0; i < count; i++) {
    m4.makeRotationY(Math.PI + (Math.random() - 0.5) * 0.4);
    m4.setPosition(((i % 105) - 52) * 1.5 + Math.random(), 0, -Math.floor(i / 105) * 2 - Math.random());
    mesh.setMatrixAt(i, m4);
    aSeed.setXY(i, Math.random(), 3);
  }
  scene.add(mesh);
  let run = -1;
  return {
    update(charging) {
      const p = Math.min(1, charging / CHARGE_TIME);
      mesh.position.z = ENEMY_Z + 19 * p ** 2;
      const r = charging > 0 ? 1 : 0;
      if (r === run) return;
      run = r;
      for (let i = 0; i < count; i++) aState.setXYZW(i, 0.5, r * 1.8, 0, 0.55);
      aState.needsUpdate = true;
    },
  };
}
