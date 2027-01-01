import { laneZ, LINE_HALF, TIME_LIMIT, TOOLS } from './battle.js';

// 騎行中の敵の妨害。予告 → 対処 → 結果の順に進む
export const ARROW = { radius: 10, warn: 3 };
const CRY = { need: 3, time: 5.6 };
const WAVER = { time: 10, reach: 15 };
const GAP = 6.5;

export const createTrouble = (rnd = Math.random) => ({ rnd, bag: ['arrows'], next: 9, now: null, beaten: 0, met: 0 });

const shuffle = (list, rnd) => list.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function start(b, r) {
  const t = b.trouble;
  if (!t.bag.length) t.bag = shuffle(['arrows', 'cry', 'waver'], t.rnd);
  const kind = t.bag.shift();
  if (kind === 'waver') {
    const far = b.units.filter((u) => !u.going && Math.abs(u.x - r.x) > 18 && Math.abs(u.x - r.x) < 75);
    if (!far.length) return null;
    const u = far[Math.floor(t.rnd() * far.length)];
    u.waver = true;
    return { kind, u, left: WAVER.time, total: WAVER.time };
  }
  if (kind === 'cry') return { kind, left: CRY.time, total: CRY.time, hits: 0, need: CRY.need };
  // そのまま走ると着く場所を狙う。速度か進路を変えないと避けられない
  const x = clamp(r.x + r.dir * 11 * ARROW.warn, -LINE_HALF, LINE_HALF);
  return { kind, x, z: laneZ(b, x) + 1, left: ARROW.warn, total: ARROW.warn };
}

const shaken = (u, n) => { if (!u.going) u.morale = Math.max(0.05, u.morale - n); };

function finish(b, r) {
  const n = b.trouble.now;
  if (n.kind === 'arrows') {
    const struck = Math.hypot(r.x - n.x, r.z - n.z) < ARROW.radius;
    const shielded = !struck && r.tool === 'banner' && Math.hypot(r.x - n.x, r.z - n.z) < TOOLS.banner.radius;
    if (struck) r.stun = 1.5;
    for (const u of b.units) if (Math.hypot(Math.max(0, Math.abs(u.x - n.x) - 5), u.z - n.z) < ARROW.radius) shaken(u, shielded ? -0.06 : 0.16);
    return { ok: !struck, struck, shielded };
  }
  if (n.kind === 'cry') {
    const ok = n.hits >= n.need;
    for (const u of b.units) { shaken(u, ok ? -0.09 : 0.13); if (ok) u.cheer = 1.2; }
    return { ok };
  }
  const ok = !n.u.waver;
  if (ok) { n.u.morale += 0.2; n.u.roar = 1; } else {
    n.u.waver = false;
    shaken(n.u, 1);
    for (const u of b.units) if (u !== n.u && Math.abs(u.x - n.u.x) < 17) shaken(u, 0.1);
  }
  return { ok };
}

// 拍に合った掲げを妨害への対処に使う
export function answer(b, r) {
  const n = b.trouble.now;
  if (!n) return;
  if (n.kind === 'cry') n.hits += 1;
  if (n.kind === 'waver' && Math.hypot(Math.max(0, Math.abs(n.u.x - r.x) - 4), n.u.z - r.z) < WAVER.reach) n.u.waver = false;
}

// 始まりと終わりの出来事を返す
export function stepTrouble(b, dt, r) {
  const t = b.trouble;
  if (!t.now) {
    if (TIME_LIMIT - b.time < t.next || b.time < 5) return null;
    t.now = start(b, r);
    return t.now && { type: 'start', now: t.now };
  }
  const n = t.now;
  n.left -= dt;
  const early = (n.kind === 'waver' && !n.u.waver) || (n.kind === 'cry' && n.hits >= n.need);
  if (n.left > 0 && !early) return null;
  const result = finish(b, r);
  t.met += 1;
  if (result.ok) t.beaten += 1;
  t.now = null;
  t.next = TIME_LIMIT - b.time + GAP;
  return { type: 'end', now: n, ...result };
}
