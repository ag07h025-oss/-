// 突撃後の会戦。隊どうしの移動・交戦・潰走だけを扱い、描画には依存しない
export const FIGHT_TIME = 50;
export const AURA = 20;
export const ORDERS = {
  push: { name: '突撃', time: 6 },
  wall: { name: '亀甲', time: 7 },
};
const MAX_POINTS = 5;
const DPS = 2.3;

const alive = (u) => u.str > 0 && !u.routed;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// face 0 が敵側(-z)を向く。隊の正面方向
const facing = (u) => [-Math.sin(u.face), -Math.cos(u.face)];

export function beginFight(b, hits) {
  const drive = Math.min(1, hits / 22);
  const own = b.units.filter((u) => u.going);
  for (const u of own) Object.assign(u, { morale: 0.8 + b.start.order * 0.2, atk: (u.kind === 'veteran' ? 1.25 : u.kind === 'recruit' ? 0.88 : 1) * (1 + drive * 0.2) });
  for (const e of b.enemies) Object.assign(e, { morale: 0.9, atk: 1.42 });
  for (const u of [...own, ...b.enemies]) Object.assign(u, { target: null, order: null, slot: 0, engaged: false, buff: null, buffTime: 0, speed: 0 });
  b.fight = { own, foes: b.enemies, time: FIGHT_TIME, points: 2 + drive, over: null };
  return b.fight;
}

export function command(f, u, kind) {
  if (!u || !alive(u) || f.points < 1 || f.over) return false;
  f.points -= 1;
  u.buff = kind;
  u.buffTime = ORDERS[kind].time;
  return true;
}
export function order(u, foe) { u.order = foe; u.target = null; }

// 0 正面 / 1,2 側面 / 3 背後。同じ敵に向かう味方が違う面へ回り、自然に挟撃になる
const SLOTS = [[0, 2.6], [9, -2.5], [-9, -2.5], [0, -9]];
function slotPoint(t, slot) {
  const [fx, fz] = facing(t);
  const [side, ahead] = SLOTS[slot];
  return { x: t.x + fx * ahead - fz * side, z: t.z + fz * ahead + fx * side };
}

function retarget(u, mates, foes) {
  let best = null;
  let low = Infinity;
  for (const e of foes) {
    if (!alive(e)) continue;
    const crowd = mates.filter((m) => m !== u && alive(m) && m.target === e).length;
    if (crowd >= SLOTS.length && u.order !== e) continue;
    const cost = dist(u, e) + crowd * 11 - (u.order === e ? 1e4 : 0) - (e.target === u ? 8 : 0);
    if (cost < low) { low = cost; best = e; }
  }
  u.target = best;
  if (!best) return;
  const used = mates.filter((m) => m !== u && alive(m) && m.target === best).map((m) => m.slot);
  const free = [0, 1, 2, 3].filter((s) => !used.includes(s));
  u.slot = (free.length ? free : [3]).sort((a, c) => dist(u, slotPoint(best, a)) - dist(u, slotPoint(best, c)) + (a - c) * 2)[0];
}

const turnTo = (u, want, rate) => {
  const d = Math.atan2(Math.sin(want - u.face), Math.cos(want - u.face));
  u.face += Math.max(-rate, Math.min(rate, d));
};

function act(u, mates, foes, dt, general, events) {
  if (u.routed) {
    turnTo(u, u.home, dt * 4);
    const [fx, fz] = facing(u);
    u.x += fx * 7 * dt;
    u.z += fz * 7 * dt;
    u.speed = 1.6;
    return;
  }
  if (u.order && !alive(u.order)) u.order = null;
  u.think = (u.think || 0) - dt;
  if (!u.target || !alive(u.target) || (u.think <= 0 && !u.engaged)) { retarget(u, mates, foes); u.think = 1.2; }
  u.buffTime -= dt;
  if (u.buffTime <= 0) u.buff = null;
  const near = general && Math.hypot(u.x - general.x, u.z - general.z) < AURA;
  u.led = near;
  if (near) u.morale = Math.min(1, u.morale + 0.035 * dt);
  const t = u.target;
  if (!t) { u.speed = 0; u.engaged = false; return; }
  const p = slotPoint(t, u.slot);
  let dx = p.x - u.x;
  let dz = p.z - u.z;
  const d = Math.hypot(dx, dz);
  u.engaged = d < 3.2;
  const want = u.engaged || d < 6 ? [t.x - u.x - facing(t)[0] * 3, t.z - u.z - facing(t)[1] * 3] : [dx, dz];
  turnTo(u, Math.atan2(-want[0], -want[1]), dt * 2.2);
  for (const m of mates) {
    if (m === u || !alive(m)) continue;
    const gap = dist(u, m);
    if (gap < 9 && gap > 0.01) { dx += ((u.x - m.x) / gap) * (9 - gap) * 0.7; dz += ((u.z - m.z) / gap) * (9 - gap) * 0.7; }
  }
  const l = Math.hypot(dx, dz) || 1;
  const v = Math.min(u.buff === 'push' ? 9 : u.buff === 'wall' ? 3.5 : 6, l * 1.5) * (u.engaged ? 0.25 : 1);
  u.x += (dx / l) * v * dt;
  u.z += (dz / l) * v * dt;
  u.speed = Math.min(1.5, v / 3);
  u.cheer += ((u.engaged ? 0.85 : 0.35) - u.cheer) * Math.min(1, dt * 3);
  if (!u.engaged) return;
  const hit = DPS * dt * u.atk * (0.4 + u.morale * 0.7) * (0.45 + u.str / 182) * (u.slot ? 1.45 : 1)
    * (u.buff === 'push' ? 1.9 : u.buff === 'wall' ? 0.7 : 1) * (near ? 1.25 : 1) * (t.buff === 'wall' ? 0.35 : 1);
  t.str = Math.max(0, t.str - hit);
  t.morale = Math.max(0, t.morale - hit * (u.slot ? 0.0075 : 0.005));
  if (!t.routed && (t.str < 22 || t.morale < 0.16)) {
    t.routed = true;
    t.engaged = false;
    t.buff = null;
    events.push(t);
    for (const f of foes) if (alive(f) && dist(f, t) < 24) f.morale = Math.max(0, f.morale - 0.05);
    for (const m of mates) if (alive(m) && dist(m, t) < 24) m.morale = Math.min(1, m.morale + 0.06);
  }
}

export const strength = (list) => list.reduce((s, u) => s + (u.routed ? 0 : u.str), 0);

export function stepFight(f, dt, general) {
  const events = [];
  f.time = Math.max(0, f.time - dt);
  f.points = Math.min(MAX_POINTS, f.points + dt / 4.5);
  for (const u of f.own) act(u, f.own, f.foes, dt, general, events);
  for (const e of f.foes) act(e, f.foes, f.own, dt, null, events);
  f.points = Math.min(MAX_POINTS, f.points + events.filter((e) => e.foe).length * 0.5);
  if (!f.over) {
    const own = f.own.some(alive);
    const foe = f.foes.some(alive);
    if (!foe) f.over = 'win';
    else if (!own) f.over = 'lose';
    // 日没までに決着しなければ、残った兵力の割合で判定する
    else if (f.time <= 0) f.over = strength(f.own) / (f.own.length * 100) >= strength(f.foes) / (f.foes.length * 100) ? 'win' : 'lose';
  }
  return events;
}
