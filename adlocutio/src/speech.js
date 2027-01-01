import { KINDS } from './battle.js';

// 演説のルール。兵のつぶやきから心情を読み、響く言葉を選ぶ
export const WORDS = {
  glory: { name: '栄光', call: ['ローマの名を、この地に刻め！', '恐れるな、勝利は我らにある！'] },
  home: { name: '故郷', call: ['勝って、故郷へ帰るぞ！', '家族の待つ家を、ここで守れ！'] },
  pay: { name: '報酬', call: ['勝てば、土地と銀貨を約束する！', '戦利品は、お前たちのものだ！'] },
};
// 正解の言葉ごとのつぶやき。色や印で答えを示さず、読んで判断させる
const MUTTERS = {
  glory: ['敵が多すぎる…', '足が震える…', '勝てるのか…', '槍が怖い…'],
  home: ['妻に会いたい…', '畑が心配だ…', '母の顔が浮かぶ…', '家が恋しい…'],
  pay: ['給金が遅い…', '飯が足りぬ…', 'ただ働きか…', '分け前はあるのか…'],
};
const REACH = 22;
const COOLDOWN = 1.5;

export function prepare(units, rnd = Math.random) {
  const needs = Object.keys(WORDS);
  for (const u of units) {
    u.need = needs[Math.floor(rnd() * 3)];
    u.mutter = MUTTERS[u.need][Math.floor(rnd() * MUTTERS[u.need].length)];
    u.spoken = false;
    u.deaf = 0;
  }
  return { wait: 0, right: 0, said: 0 };
}

const gap = (u, r) => Math.hypot(Math.max(0, Math.abs(u.x - r.x) - 4), u.z - r.z);
// 声をかけられる隊を近い順に返す。通り過ぎた隊より、これから着く隊を優先する
export function listeners(b, r, reach = REACH) {
  const cost = (u) => gap(u, r) + ((u.x - r.x) * r.dir < -5 ? 14 : 0) - (u.waver ? 8 : 0);
  return b.units.filter((u) => !u.going && !u.spoken && !u.deaf && gap(u, r) < reach).sort((a, c) => cost(a) - cost(c));
}

export function stepSpeech(b, dt) {
  b.speech.wait = Math.max(0, b.speech.wait - dt);
  for (const u of b.units) u.deaf = Math.max(0, u.deaf - dt);
}

// 返り値: null(誰もいない・間が足りない) または { u, right }
export function speak(b, r, word) {
  const u = listeners(b, r)[0];
  if (!u || b.speech.wait) return null;
  b.speech.wait = COOLDOWN;
  b.speech.said += 1;
  const right = u.need === word;
  if (!right) {
    u.morale = Math.max(0.05, u.morale - 0.14);
    u.deaf = 3;
    return { u, right };
  }
  b.speech.right += 1;
  u.spoken = true;
  u.waver = false;
  u.morale += 0.2 + 0.12 * KINDS[u.kind].gain;
  u.roar = 1;
  // 同じ思いの隣の隊にも言葉が届く
  for (const n of b.units) if (n !== u && !n.going && n.need === word && Math.abs(n.x - u.x) < 17) n.pending += 0.06;
  return { u, right };
}

export const speechReady = (b, r) => !b.speech.wait && listeners(b, r).length > 0;
