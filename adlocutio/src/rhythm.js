// 太鼓の拍と、掲げるタイミングの判定。phase は 2π で 1 拍、π/2 が打点(兵が盾を打つ瞬間)
const TURN = Math.PI * 2;
export const createRhythm = () => ({ phase: 0, rate: 5.2, combo: 0, hits: 0, used: -1 });

const nearest = (r) => Math.round((r.phase - Math.PI / 2) / TURN);

export function advance(r, dt, rate) {
  r.rate = rate;
  r.phase += dt * rate;
  if (r.combo && nearest(r) - r.used > 2) r.combo = 0;
}

// 次の打点までの残り 0〜1
export const untilBeat = (r) => 1 - ((((r.phase - Math.PI / 2) / TURN) % 1) + 1) % 1;

// 音は画面より遅れて聞こえる端末があるので、遅い側の許容を広くとる
export function tap(r) {
  const n = nearest(r);
  const late = (r.phase - Math.PI / 2 - n * TURN) / r.rate;
  const ok = n !== r.used && late > -0.16 && late < 0.22;
  r.used = n;
  if (!ok) { r.combo = 0; return null; }
  r.combo += 1;
  r.hits += 1;
  return late > -0.07 && late < 0.12 ? 'perfect' : 'good';
}
