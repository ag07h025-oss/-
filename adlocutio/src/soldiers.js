import * as T from './three.js';
import { merge } from './geometry.js';
import { KINDS } from './battle.js';
import { createSprites, view } from './sprites.js';
import { pixelTexture } from './pixel.js';

const FILES = 10;
const RANKS = 4;
const ENEMY_FLAG = '#2f7f90';
export const clock = { uTime: view.uTime, uStride: { value: 0 }, uBeat: { value: 0 } };

// 隊旗の図柄。明るい灰で描き、隊の色を掛けて使う
function flagArt(foe) {
  const c = document.createElement('canvas');
  c.width = c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = '#b9b9b9';
  g.fillRect(0, 0, 40, 36);
  g.fillStyle = '#a2a2a2';
  for (let x = 3; x < 40; x += 9) g.fillRect(x, 0, 3, 36);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 40, 2);
  g.fillRect(0, 32, 40, 2);
  for (let x = 0; x < 40; x += 3) g.fillRect(x, 34, 2, 6);
  const art = foe
    ? ['....##....', '...####...', '.##.##.##.', '##.####.##', '#..####..#', '...####...', '..##..##..', '.##....##.']
    : ['#...##...#', '##.####.##', '##########', '.########.', '..######..', '...####...', '..######..', '.##.##.##.'];
  art.forEach((r, y) => [...r].forEach((p, x) => p === '#' && g.fillRect(5 + x * 3, 5 + y * 3, 3, 3)));
  const t = pixelTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

export function createArmy(scene, units, atlases, foe = false) {
  const men = [];
  const groups = {};
  units.forEach((u, ui) => {
    const g = (groups[u.kind] ||= { n: 0 });
    const squad = [];
    for (let r = 0; r < RANKS; r++) {
      for (let f = 0; f < FILES; f++) {
        squad.push({
          ui, g, i: g.n++, seed: Math.random(), ox: (f - (FILES - 1) / 2) * 1.25 + (Math.random() - 0.5) * 0.18, oz: r * 1.5 + (Math.random() - 0.5) * 0.2,
          lag: 1.6 + Math.random() * 2.6, x: 0, z: 0, px: 0, pz: 0, look: 0, fall: 0, rank: Math.random(),
        });
      }
    }
    // 兵力が減ったとき、隊のあちこちから均等に欠けるよう倒れる順を決めておく
    [...squad].sort((a, b) => a.rank - b.rank).forEach((m, k) => { m.rank = (k + 1) / squad.length; });
    men.push(...squad);
  });
  for (const [kind, g] of Object.entries(groups)) {
    Object.assign(g, createSprites(atlases[kind], g.n));
    g.body.renderOrder = 1;
    g.shadow.renderOrder = 2;
    scene.add(g.body, g.shadow);
  }

  // 隊旗: 士気が上がるほど高く掲げる
  const rod = (a, b, h, x, y, z) => new T.CylinderGeometry(a, b, h, 6).translate(x, y, z);
  const poles = new T.InstancedMesh(merge([
    [rod(0.032, 0.038, 3.5, 0, 1.75, 0), '#8a6537'],
    [rod(0.026, 0.026, 1.16, 0, 0, 0).rotateZ(Math.PI / 2).translate(0, 3.25, 0), '#e0b658'],
    ...[2.0, 1.72, 1.44].map((y) => [rod(0.13, 0.13, 0.045, 0, 0, 0).rotateX(Math.PI / 2).translate(0, y, -0.05), '#e7c062']),
    [new T.OctahedronGeometry(0.14).scale(0.7, 1.5, 0.7).translate(0, 3.65, 0), '#f6d684'],
  ]), new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }), units.length);
  const clothMat = new T.MeshLambertMaterial({ side: T.DoubleSide, map: flagArt(foe), alphaTest: 0.5 });
  clothMat.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock.uTime;
    s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uTime;\nvoid main() {')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += sin(position.x * 4.0 + position.y * 3.0 + uTime * 5.0 + instanceMatrix[3].x) * 0.16 * (3.25 - position.y);');
  };
  const flags = new T.InstancedMesh(new T.PlaneGeometry(1, 1, 6, 6).translate(0, 2.72, -0.06), clothMat, units.length);
  poles.frustumCulled = flags.frustumCulled = false;
  scene.add(poles, flags);
  const colors = units.map((u) => new T.Color(foe ? ENEMY_FLAG : KINDS[u.kind].color).multiplyScalar(1.25));
  const dull = new T.Color('#857a72');
  const tmp = new T.Color();
  const m4 = new T.Matrix4();

  const spot = (u, s, out) => {
    const c = Math.cos(u.face);
    const n = Math.sin(u.face);
    out.x = u.x + s.ox * c + s.oz * n;
    out.z = u.z - s.ox * n + s.oz * c;
    return out;
  };
  const goal = { x: 0, z: 0 };
  function reset(us) {
    for (const s of men) {
      spot(us[s.ui], s, s);
      s.px = s.pz = s.fall = 0;
    }
  }
  reset(units);

  // figures.js の動作番号を選ぶ
  function frameOf(s, u, hit) {
    if (u.engaged && !u.routed) return Math.sin(clock.uTime.value * 7 + s.seed * 40) > 0.35 ? 10 : 9;
    if (u.speed < 1.2 && hit > 0.1) return hit > 0.42 ? 8 : 7;
    if (u.speed > 0.12) return 1 + (Math.floor((clock.uStride.value + s.seed * 1.6) / (Math.PI / 3)) % 6);
    return 0;
  }

  function update(us, dt, rider, fighting) {
    for (const g of Object.values(groups)) g.shadow.visible = !foe || fighting;
    for (const s of men) {
      const u = us[s.ui];
      const { g, i } = s;
      const down = s.rank > u.str / 100;
      if (down) s.fall = Math.min(1, s.fall + dt * 2.2);
      else {
        // 立て直した隊は本陣に並び直して現れる
        if (s.fall > 0 || Math.hypot(s.x - u.x, s.z - u.z) > 40) { s.fall = 0; spot(u, s, s); }
        // 隊の移動に個人差のある遅れで追従させ、前進が波打って伝わるようにする
        const k = Math.min(1, dt * (fighting ? 5 : u.speed > 1 ? 9 : s.lag));
        spot(u, s, goal);
        s.x += (goal.x - s.x) * k;
        s.z += (goal.z - s.z) * k;
      }
      const dx = s.x - rider.x;
      const dz = s.z - rider.z;
      const d = Math.hypot(dx, dz) || 1;
      // 馬が来たら道を空ける
      const push = down ? 0 : Math.max(0, 2.6 - d);
      s.px += ((dx / d) * push - s.px) * Math.min(1, dt * 9);
      s.pz += ((dz / d) * push - s.pz) * Math.min(1, dt * 9);
      // 立ち止まっている兵は、通り過ぎる将へ体を向ける
      const want = !foe && !fighting && d < 30 && u.speed < 0.3 ? Math.max(-0.75, Math.min(0.75, Math.atan2(dx, dz) * 0.6)) : 0;
      s.look += (want - s.look) * Math.min(1, dt * 5);
      const hit = Math.max(0, Math.sin(clock.uBeat.value + s.seed * 0.75)) ** 3 * u.cheer;
      g.base.setXYZ(i, s.x + s.px, down ? 0 : hit * 0.1, s.z + s.pz);
      g.yaw.setX(i, u.face + s.look);
      g.frame.setX(i, down ? 0 : frameOf(s, u, hit));
      g.mood.setXY(i, down ? 0.1 : u.morale, s.fall);
    }
    for (const g of Object.values(groups)) g.base.needsUpdate = g.yaw.needsUpdate = g.frame.needsUpdate = g.mood.needsUpdate = true;
    us.forEach((u, i) => {
      const c = Math.cos(u.face);
      const n = Math.sin(u.face);
      const lift = u.routed ? -9 : u.morale * 0.75 + u.cheer * 0.25 * Math.abs(Math.sin(clock.uBeat.value / 2));
      m4.makeRotationY(u.face);
      m4.setPosition(u.x + 0.6 * c - 0.9 * n, lift, u.z - 0.6 * n - 0.9 * c);
      poles.setMatrixAt(i, m4);
      flags.setMatrixAt(i, m4);
      flags.setColorAt(i, tmp.copy(dull).lerp(colors[i], u.morale));
    });
    poles.instanceMatrix.needsUpdate = flags.instanceMatrix.needsUpdate = flags.instanceColor.needsUpdate = true;
  }
  return { update, reset };
}
