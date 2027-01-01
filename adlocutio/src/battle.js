import { prepare, stepSpeech } from './speech.js';
import { createTrouble } from './trouble.js';

// 描画に依存しない戦いのルール。数値の調整はここで行う
export const SPACING = 15.5;
export const TIME_LIMIT = 60;
export const HOLD_Z = -45;
export const ENEMY_Z = -125;
export const CLASH_Z = -100;
export const CHARGE_TIME = 8;
export const LINE_HALF = SPACING * 4 + 7;

export const TOOLS = {
  sword: { radius: 14, rate: 0.15 },
  banner: { radius: 27, rate: 0.075 },
};
// gain: 鼓舞の効きやすさ / decay: 1秒あたりの士気低下 / spread: 前進時に隣へ伝わる士気
export const KINDS = {
  recruit: { name: '新兵', gain: 1.3, decay: 0.022, spread: 0.14, color: '#d99a3a' },
  regular: { name: '正規兵', gain: 1, decay: 0.012, spread: 0.18, color: '#c5301f' },
  veteran: { name: '古参兵', gain: 0.68, decay: 0, spread: 0.36, color: '#7d2146' },
};
const FRONT = ['recruit', 'regular', 'veteran', 'regular', 'recruit', 'regular', 'veteran', 'regular', 'recruit'];
const REAR = ['regular', 'recruit', 'regular', 'veteran', 'recruit', 'regular', 'recruit', 'regular'];

export function createBattle() {
  const make = (row) => (kind, i, all) => ({
    row, kind, x: (i - (all.length - 1) / 2) * SPACING, z: row * 16,
    morale: 0.08 + ((i * 7 + row * 3) % 5) * 0.025, pending: 0, side: 0, roar: 0, hailed: 99, going: false, speed: 0, cheer: 0, str: 100, face: 0, home: Math.PI, routed: false,
  });
  const units = [...FRONT.map(make(0)), ...REAR.map(make(1))];
  units.forEach((u, i) => { u.id = i; });
  // 走り出してすぐ一隊が応え、遊び方が伝わるようにする
  units[0].morale = 0.4;
  const enemies = Array.from({ length: 12 }, (_, i) => ({
    id: i, foe: true, kind: 'enemy', row: i < 7 ? 0 : 1, going: true, morale: 0.6, cheer: 0.5, speed: 0, str: 100, routed: false,
    // 前の 7 隊が突撃を受け、残りは砦と本陣を守る
    x: i < 7 ? (i - 3) * 18 : [-46, 46, -9, 9, 0][i - 7], z: i < 7 ? ENEMY_Z : [-134, -134, -172, -172, -152][i - 7], face: Math.PI, home: 0,
  }));
  return { units, enemies, time: TIME_LIMIT, charging: 0, done: false, start: null, fight: null, speech: prepare(units), trouble: createTrouble() };
}

export const goingCount = (b) => b.units.filter((u) => u.going).length;
export const canCharge = (b) => goingCount(b) >= 11;

// 操作がないときに騎手が寄っていく進路。まだ動かない隊の少し前を、前列から順に選ぶ
export function laneZ(b, x) {
  const waiting = b.units.filter((u) => !u.going);
  const row = waiting.some((u) => !u.row) ? 0 : 1;
  const targets = waiting.length ? waiting.filter((u) => u.row === row) : b.units.filter((u) => !u.row);
  let sum = 0;
  let w = 0;
  for (const u of targets) {
    const k = Math.exp(-(((u.x - x) / 9) ** 2)) + 1e-9;
    sum += u.z * k;
    w += k;
  }
  return sum / w - 5;
}

// 拍に合わせて掲げた瞬間の鼓舞。続けて合わせるほど強く響く
export function pulse(b, rider, quality, combo) {
  const tool = TOOLS[rider.tool];
  if (!tool) return;
  const power = (rider.tool === 'sword' ? 0.066 : 0.038) * (quality === 'perfect' ? 1.4 : 1) * (1 + Math.min(combo, 10) * 0.07);
  for (const u of b.units) {
    const d = Math.hypot(Math.max(0, Math.abs(u.x - rider.x) - 4), u.z - rider.z);
    const near = Math.max(0, 1 - (d / (tool.radius * 1.15)) ** 2);
    if (!near) continue;
    u.cheer = 1;
    if (!u.going) u.morale += power * KINDS[u.kind].gain * near ** 0.5;
  }
}

// 剣か旗を掲げて隊の前に差しかかると、その隊が雄叫びで応える。応えた隊を返す
export function hail(b, rider) {
  const tool = TOOLS[rider.tool];
  const out = [];
  for (const u of b.units) {
    const side = Math.sign(rider.x + rider.dir * 6 - u.x);
    const passed = u.side && side !== u.side;
    u.side = side;
    if (!passed || !tool || Math.abs(u.z - rider.z) > tool.radius || u.hailed - b.time < 2.5) continue;
    u.hailed = b.time;
    u.roar = 1;
    out.push(u);
  }
  return out;
}

export function step(b, dt, rider) {
  const gone = [];
  if (b.charging) {
    b.charging += dt;
    const p = Math.min(1, b.charging / CHARGE_TIME);
    for (const u of b.units) {
      if (!u.going) continue;
      const end = CLASH_Z + u.row * 9;
      u.z = u.z0 + (end - u.z0) * p ** 1.35;
      u.speed = 2;
      u.cheer = 1;
    }
    for (const e of b.enemies) {
      if (e.row) continue;
      e.z = ENEMY_Z + (CLASH_Z - 3.5 - ENEMY_Z) * p ** 2;
      e.speed = 1.8;
    }
    b.done = p >= 1;
    return gone;
  }
  b.time = Math.max(0, b.time - dt);
  stepSpeech(b, dt);
  const tool = TOOLS[rider.tool];
  for (const u of b.units) {
    const kind = KINDS[u.kind];
    const d = Math.hypot(Math.max(0, Math.abs(u.x - rider.x) - 4), u.z - rider.z);
    const near = tool ? Math.max(0, 1 - (d / tool.radius) ** 2) : 0;
    if (!u.going) {
      if (near > 0) u.morale += tool.rate * kind.gain * near ** 0.5 * dt;
      if (!(near > 0 && rider.tool === 'banner')) u.morale = Math.max(0.05, u.morale - kind.decay * dt);
      const heard = Math.min(u.pending, 0.3 * dt);
      u.pending -= heard;
      u.morale += heard;
      if (u.morale >= 1) gone.push(u);
    }
    const want = u.going ? 0.45 + near * 0.55 : near > 0 ? 0.25 + u.morale * 0.75 : Math.max(0, u.morale - 0.45) * 0.6;
    u.cheer += (want - u.cheer) * Math.min(1, dt * 3);
    // 逃げ腰の隊は背を向けていき、立ち直ると向き直る
    u.face += Math.max(-dt * 4, Math.min(dt * 0.35, (u.waver ? 2.6 : 0) - u.face));
    u.roar = Math.max(0, u.roar - dt / 1.6);
    u.cheer = Math.max(u.cheer, Math.min(1.45, u.roar * 2));
  }
  for (const u of gone) {
    u.going = true;
    u.waver = false;
    u.morale = 1;
    u.roar = 1;
    for (const n of b.units) {
      if (n.going || Math.abs(n.x - u.x) > SPACING * 1.1) continue;
      // 一度に足さず少しずつ伝えると、前進が隣へ順に広がって見える
      n.pending += KINDS[u.kind].spread * (n.row === u.row ? 1 : 0.7);
    }
  }
  for (const u of b.units) {
    if (!u.going) continue;
    // 前進する仲間の背中を見て、待つ隊も少しずつ奮い立つ
    for (const n of b.units) {
      if (!n.going && Math.abs(n.x - u.x) < SPACING * 1.1) n.morale += 0.007 * dt;
    }
    let stop = HOLD_Z;
    if (u.row) {
      for (const f of b.units) if (!f.row && Math.abs(f.x - u.x) < SPACING) stop = Math.max(stop, f.z + 14);
    }
    const v = u.z > stop ? Math.min(2.3, (u.z - stop) * 1.2) : 0;
    u.z -= v * dt;
    u.speed = Math.min(1, v / 1.4);
  }
  return gone;
}

export function beginCharge(b) {
  const front = b.units.filter((u) => u.going && !u.row).map((u) => u.z);
  const gap = front.length ? Math.max(...front) - Math.min(...front) : 45;
  b.start = { going: goingCount(b), time: b.time, order: Math.max(0, 1 - gap / 45) };
  b.charging = 1e-6;
  for (const u of b.units) { u.z0 = u.z; u.face = 0; u.waver = false; }
  b.trouble.now = null;
}

const RANKS = [
  [84, 'Triumphus', '凱旋', '全軍が一つの波となり、敵の戦列を打ち破った。'],
  [66, 'Victoria', '勝利', '号令は届いた。敵は押され、ついに退いた。'],
  [-1, 'Pugna', '辛勝', '多くの血を流し、かろうじて踏みとどまった。'],
];
// 鼓舞(50点)と会戦(50点)の合計。会戦に敗れたら点数によらず敗走
export function score(b) {
  const { going, time, order } = b.start;
  const { own, foes, sites, over } = b.fight;
  const taken = sites.slice(1).filter((s) => s.mine).length;
  const left = own.reduce((s, u) => s + (u.routed ? 0 : u.str), 0) / (Math.max(1, own.length) * 100);
  const broken = foes.filter((e) => e.routed || e.returned).length;
  const rally = (going / b.units.length) * 33 + order * 5 + Math.min(1, time / 30) * 12;
  const points = Math.round(rally + (taken / 3) * 18 + (broken / foes.length) * 12 + left * 20);
  const [, latin, name, text] = over === 'win' ? RANKS.find((r) => points >= r[0]) : [0, 'Clades', '敗走', '先陣は持ちこたえられず、軍旗は後方へ退いた。'];
  return { points, latin, name, text, going, total: b.units.length, right: b.speech.right, said: b.speech.said, beaten: b.trouble.beaten, met: b.trouble.met, taken, order: Math.round(order * 100), broken, foes: foes.length, left: Math.round(left * 100) };
}
