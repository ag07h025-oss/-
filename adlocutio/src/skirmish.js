// 突撃後の会戦。将の声が届く隊だけを動かし、砦と本陣を奪い合う。描画には依存しない
export const FIGHT_TIME = 100;
export const AURA = 21;
export const HOLD = 12;
const DPS = 2.3;
const REGROUP = 14;

export const SITES = [
  { id: 'camp', name: '味方の本陣', x: 0, z: -58, main: true, mine: true },
  { id: 'left', name: '左の砦', x: -46, z: -134, main: false, mine: false },
  { id: 'right', name: '右の砦', x: 46, z: -134, main: false, mine: false },
  { id: 'hq', name: '敵の本陣', x: 0, z: -174, main: true, mine: false },
];

export const alive = (u) => u.str > 0 && !u.routed;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// face 0 が敵側(-z)を向く。隊の正面方向
const facing = (u) => [-Math.sin(u.face), -Math.cos(u.face)];

export function beginFight(b, hits) {
  const drive = Math.min(1, hits / 22);
  const own = b.units.filter((u) => u.going);
  const sites = SITES.map((s) => ({ ...s, take: 0 }));
  const [camp, left, right, hq] = sites;
  for (const u of own) Object.assign(u, { morale: 0.8 + b.start.order * 0.2, atk: (u.kind === 'veteran' ? 1.25 : u.kind === 'recruit' ? 0.88 : 1) * (1 + drive * 0.2), task: { type: 'hold', x: u.x, z: u.z } });
  b.enemies.forEach((e, i) => Object.assign(e, { morale: 0.9, atk: i < 7 ? 1.45 : 1.7, task: i < 7 ? { type: 'attack' } : { type: 'site', site: [left, right, hq, hq, camp][i - 7] } }));
  for (const u of [...own, ...b.enemies]) Object.assign(u, { target: null, slot: 0, engaged: false, buff: null, buffTime: 0, speed: 0, regroup: 0, returned: false, think: (u.id % 6) * 0.2 });
  b.fight = { own, foes: b.enemies, sites, time: FIGHT_TIME, hp: 100, down: 0, raid: 16, over: null };
  return b.fight;
}

export const inVoice = (f, r) => (f.down ? [] : f.own.filter((u) => alive(u) && dist(u, r) < AURA));

// 声の届く隊すべてに命じ、従った数を返す。target は敵の隊か拠点
export function command(f, r, type, target) {
  if (f.over) return 0;
  const list = inVoice(f, r);
  list.forEach((u, i) => {
    u.target = null;
    u.think = 0;
    u.buff = type === 'hold' ? 'wall' : type === 'follow' ? null : 'push';
    u.buffTime = type === 'hold' ? Infinity : 6;
    u.task = type === 'hold' ? { type, x: u.x, z: u.z } : type === 'follow' ? { type, i } : target ? (target.foe ? { type: 'foe', foe: target } : { type: 'site', site: target }) : { type: 'attack' };
  });
  return list.length;
}

// 0 正面 / 1,2 側面 / 3 背後。同じ敵に向かう味方が違う面へ回り、自然に挟撃になる
const SLOTS = [[0, 2.6], [9, -2.5], [-9, -2.5], [0, -9]];
function slotPoint(t, slot) {
  const [fx, fz] = facing(t);
  const [side, ahead] = SLOTS[slot];
  return { x: t.x + fx * ahead - fz * side, z: t.z + fz * ahead + fx * side };
}

function retarget(u, mates, foes, range) {
  const wish = u.task.type === 'foe' ? u.task.foe : null;
  let best = null;
  let low = Infinity;
  for (const e of foes) {
    if (!alive(e)) continue;
    const d = dist(u, e);
    if (d > range && e !== wish) continue;
    const crowd = mates.filter((m) => m !== u && alive(m) && m.target === e).length;
    if (crowd >= SLOTS.length && wish !== e) continue;
    const cost = d + crowd * 11 - (wish === e ? 1e4 : 0) - (e.target === u ? 8 : 0);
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

// 命令から、自分で敵に向かう距離と、敵がいないときの行き先を決める
const RANGE = { attack: 42, foe: 12, site: 14, hold: 13, follow: 9 };
function destination(u, f, r) {
  const k = u.task;
  if (k.type === 'hold') return k;
  if (k.type === 'follow') return { x: r.x + ((k.i % 3) - 1) * 10, z: r.z + 8 + Math.floor(k.i / 3) * 8 };
  let s = k.site;
  if (!s) {
    const wanted = f.sites.filter((p) => p.mine === !!u.foe);
    s = wanted.sort((a, b) => dist(u, a) - dist(u, b))[0];
  }
  return s ? { x: s.x + Math.cos(u.id * 2.4) * 6, z: s.z + Math.sin(u.id * 2.4) * 6 } : u;
}

function act(u, mates, foes, f, dt, r, events) {
  if (u.routed) {
    u.regroup += dt;
    const base = f.sites[u.foe ? 3 : 0];
    turnTo(u, u.home, dt * 4);
    const [fx, fz] = facing(u);
    u.x += fx * 7 * dt;
    u.z += fz * 7 * dt;
    u.speed = 1.6;
    // 砦を一つでも持つ側だけが、崩れた隊を一度だけ本陣で立て直せる
    if (u.regroup < REGROUP || u.returned || !f.sites.some((s) => !s.main && s.mine === !u.foe)) return;
    Object.assign(u, { routed: false, returned: true, str: 50, morale: 0.7, regroup: 0, x: base.x + (u.id % 3 - 1) * 10, z: base.z + (u.foe ? -4 : 4), face: u.foe ? Math.PI : 0, target: null, engaged: false });
    u.task = u.foe ? { type: 'attack' } : { type: 'hold', x: u.x, z: u.z };
    events.push({ type: 'return', u });
    return;
  }
  if (u.task.type === 'foe' && !alive(u.task.foe)) u.task = { type: 'hold', x: u.x, z: u.z };
  u.think -= dt;
  if (!u.target || !alive(u.target) || (u.think <= 0 && !u.engaged)) {
    if (u.think <= 0 || u.target) { retarget(u, mates, foes, RANGE[u.task.type]); u.think = 0.8; }
  }
  u.buffTime -= dt;
  if (u.buffTime <= 0) u.buff = null;
  const near = !u.foe && !f.down && dist(u, r) < AURA;
  const home = f.sites.find((s) => s.mine === !u.foe && dist(u, s) < HOLD);
  if (near) u.morale = Math.min(1, u.morale + 0.035 * dt);
  const t = u.target;
  const p = t ? slotPoint(t, u.slot) : destination(u, f, r);
  let dx = p.x - u.x;
  let dz = p.z - u.z;
  const d = Math.hypot(dx, dz);
  u.engaged = !!t && d < 3.2;
  if (t) {
    const want = u.engaged || d < 6 ? [t.x - u.x - facing(t)[0] * 3, t.z - u.z - facing(t)[1] * 3] : [dx, dz];
    turnTo(u, Math.atan2(-want[0], -want[1]), dt * 2.2);
  } else turnTo(u, d > 3 ? Math.atan2(-dx, -dz) : u.foe ? Math.PI : 0, dt * 2.6);
  for (const m of mates) {
    if (m === u || !alive(m)) continue;
    const gap = dist(u, m);
    if (gap < 9 && gap > 0.01) { dx += ((u.x - m.x) / gap) * (9 - gap) * 0.7; dz += ((u.z - m.z) / gap) * (9 - gap) * 0.7; }
  }
  const l = Math.hypot(dx, dz);
  const v = l < 0.6 ? 0 : Math.min(u.buff === 'push' ? 9 : u.task.type === 'follow' ? 10 : 6.5, l * 1.5) * (u.engaged ? 0.25 : 1);
  if (v) { u.x += (dx / l) * v * dt; u.z += (dz / l) * v * dt; }
  u.speed = Math.min(1.5, v / 3);
  u.cheer += ((u.engaged ? 0.85 : 0.35) - u.cheer) * Math.min(1, dt * 3);
  if (!u.engaged) {
    if (home) { u.str = Math.min(100, u.str + 3.2 * dt); u.morale = Math.min(1, u.morale + 0.02 * dt); }
    return;
  }
  const cover = f.sites.some((s) => s.mine === !t.foe && dist(t, s) < HOLD) ? 0.8 : 1;
  const hit = DPS * dt * u.atk * (0.4 + u.morale * 0.7) * (0.45 + u.str / 182) * (u.slot ? 1.45 : 1)
    * (u.buff === 'push' ? 1.7 : u.buff === 'wall' ? 0.7 : 1) * (near ? 1.3 : 1) * (t.buff === 'wall' ? 0.5 : 1) * cover;
  t.str = Math.max(0, t.str - hit);
  t.morale = Math.max(0, t.morale - hit * (u.slot ? 0.0075 : 0.005));
  if (t.routed || (t.str >= 22 && t.morale >= 0.16)) return;
  Object.assign(t, { routed: true, engaged: false, buff: null, regroup: 0 });
  events.push({ type: 'rout', u: t });
  for (const e of foes) if (alive(e) && dist(e, t) < 24) e.morale = Math.max(0, e.morale - 0.05);
  for (const m of mates) if (alive(m) && dist(m, t) < 24) m.morale = Math.min(1, m.morale + 0.06);
}

export const strength = (list) => list.reduce((s, u) => s + (u.routed ? 0 : u.str), 0);

function hold(f, dt, r, events) {
  for (const s of f.sites) {
    const own = f.own.filter((u) => alive(u) && dist(u, s) < HOLD).length;
    const foe = f.foes.filter((u) => alive(u) && dist(u, s) < HOLD).length;
    const attackers = s.mine ? foe : own;
    if (attackers && !(s.mine ? own : foe)) s.take += dt * (s.main ? 11 : 17) * (1 + (attackers - 1) * 0.4) * (!s.mine && !f.down && dist(r, s) < AURA ? 1.5 : 1);
    else if (!attackers) s.take = Math.max(0, s.take - dt * 12);
    if (s.take < 100) continue;
    s.take = 0;
    s.mine = !s.mine;
    events.push({ type: 'take', site: s });
    for (const u of s.mine ? f.own : f.foes) if (alive(u)) u.morale = Math.min(1, u.morale + 0.15);
    for (const u of s.mine ? f.foes : f.own) u.morale = Math.max(0.2, u.morale - 0.08);
  }
}

function endanger(f, dt, r, events) {
  const camp = f.sites[0];
  if (f.down) {
    f.down = Math.max(0, f.down - dt);
    if (!f.down) events.push({ type: 'up' });
    return;
  }
  const risk = f.foes.filter((e) => alive(e) && dist(e, r) < 7.5).length;
  const safe = f.sites.some((s) => s.mine && dist(r, s) < HOLD);
  f.hp = Math.min(100, f.hp + dt * (risk ? -15 * risk : safe ? 14 : 3));
  if (f.hp > 0) return;
  f.hp = 60;
  f.down = 4;
  r.x = camp.x;
  r.z = camp.z + 3;
  r.speed = 0;
  for (const u of f.own) {
    u.morale = Math.max(0.2, u.morale - 0.12);
    // 付いてきていた隊まで本陣へ引き返さないよう、その場を守らせる
    if (u.task.type === 'follow') u.task = { type: 'hold', x: u.x, z: u.z };
  }
  events.push({ type: 'down' });
}

export function stepFight(f, dt, r) {
  const events = [];
  f.time = Math.max(0, f.time - dt);
  // 守りに残った敵も、折を見て砦や味方の本陣を奪いに来る
  f.raid -= dt;
  if (f.raid <= 0) {
    f.raid = 20;
    const e = f.foes.find((u) => alive(u) && !u.engaged && u.task.type === 'attack') || f.foes.find((u) => alive(u) && !u.engaged && u.task.site?.main === false);
    const site = f.sites.find((s) => !s.main && s.mine) || f.sites[0];
    if (e) { e.task = { type: 'site', site }; e.target = null; events.push({ type: 'raid', u: e, site }); }
  }
  for (const u of f.own) act(u, f.own, f.foes, f, dt, r, events);
  for (const e of f.foes) act(e, f.foes, f.own, f, dt, r, events);
  hold(f, dt, r, events);
  endanger(f, dt, r, events);
  if (!f.over) {
    if (f.sites[3].mine || !f.foes.some(alive)) f.over = 'win';
    else if (!f.sites[0].mine || !f.own.some(alive)) f.over = 'lose';
    // 日没までに決着しなければ判定。砦を一つも奪えず守っただけでは勝てない
    else if (f.time <= 0) {
      const forts = f.sites.filter((s) => !s.main && s.mine).length;
      f.over = forts && strength(f.own) / (f.own.length * 100) + forts * 0.15 >= strength(f.foes) / (f.foes.length * 100) + (2 - forts) * 0.15 ? 'win' : 'lose';
    }
  }
  return events;
}
