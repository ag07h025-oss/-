// 太鼓の拍と、掲げるタイミングの判定。phase は 2π で 1 拍、π/2 が打点(兵が盾を打つ瞬間)
const TURN = Math.PI * 2;
// 押してよい範囲(秒)。画面の枠の幅もこの値から描くので、見た目と判定は必ず一致する
export const EARLY = 0.2;
export const LATE = 0.22;
const PERFECT = 0.09;

export const createRhythm = () => ({ phase: -Math.PI, rate: 4.6, combo: 0, hits: 0, used: -9 });
export const tempo = (share) => 4.6 + share * 2;

const beats = (r) => (r.phase - Math.PI / 2) / TURN;
const nearest = (r) => Math.round(beats(r));
export const period = (r) => TURN / r.rate;
// 直近の打点とのずれ(秒)。負なら早い
export const offset = (r) => (beats(r) - nearest(r)) * period(r);
export const inWindow = (r) => nearest(r) !== r.used && offset(r) > -EARLY && offset(r) < LATE;
export const good = (q) => q === 'perfect' || q === 'good';

export function advance(r, dt, rate) {
  r.rate = rate;
  r.phase += dt * rate;
  if (r.combo && nearest(r) - r.used > 2) r.combo = 0;
}

// これから来る拍(と通り過ぎた直後の拍)までの残り拍数
export function notes(r) {
  const now = beats(r);
  const first = Math.ceil(now - 0.3);
  return [0, 1, 2].map((k) => ({ left: first + k - now, hit: first + k === r.used }));
}

export function tap(r) {
  const n = nearest(r);
  if (n === r.used) return 'again';
  const off = offset(r);
  if (off <= -EARLY || off >= LATE) { r.combo = 0; return off < 0 ? 'early' : 'late'; }
  r.used = n;
  r.combo += 1;
  r.hits += 1;
  return Math.abs(off) < PERFECT ? 'perfect' : 'good';
}
