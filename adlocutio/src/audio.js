// 音源ファイルを持たず、すべて Web Audio で合成する
export function createAudio() {
  let ctx;
  let out;
  let noise;
  let roar;
  let muted = false;

  function burst({ freq, q = 1, type = 'bandpass', gain, decay, at = 0 }) {
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 1.5, decay);
  }
  function tone({ from, to = from, type = 'sine', gain, attack = 0.005, length, cutoff = 2000, at = 0 }) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + Math.min(length, 0.25));
    const f = ctx.createBiquadFilter();
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + length + 0.05);
  }
  const ready = (fn) => (...a) => { if (ctx && ctx.state === 'running') fn(...a); };

  return {
    start() {
      if (ctx) { ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      ctx.resume();
      const comp = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : 0.8;
      out.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // 群衆の声: 母音「お」の共鳴に近い帯域だけを通したノイズ
      roar = ctx.createGain();
      roar.gain.value = 0;
      for (const [freq, q, g] of [[420, 2.2, 1], [820, 3, 0.7], [2400, 2, 0.12]]) {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        s.loop = true;
        s.playbackRate.value = 0.8 + Math.random() * 0.3;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = freq;
        f.Q.value = q;
        const v = ctx.createGain();
        v.gain.value = g;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 2.5 + Math.random() * 3;
        const depth = ctx.createGain();
        depth.gain.value = g * 0.3;
        lfo.connect(depth).connect(v.gain);
        lfo.start();
        s.connect(f).connect(v).connect(roar);
        s.start();
      }
      roar.connect(out);
    },
    setMuted(m) {
      muted = m;
      if (out) out.gain.value = m ? 0 : 0.8;
    },
    crowd: ready((level) => roar.gain.setTargetAtTime(level, ctx.currentTime, 0.25)),
    hoof: ready((speed) => {
      burst({ freq: 190, q: 1.2, gain: 0.35 + speed * 0.012, decay: 0.09 });
      tone({ from: 95, to: 50, gain: 0.22, length: 0.1 });
    }),
    beat: ready((level, strong) => {
      tone({ from: strong ? 92 : 78, to: 42, gain: 0.25 + level * 0.5, length: 0.45 });
      for (let i = 0; i < 4; i++) burst({ freq: 900 + Math.random() * 700, q: 2.5, gain: level * 0.28, decay: 0.07, at: Math.random() * 0.05 });
    }),
    horn: ready((i = 0) => {
      const f = [146.8, 174.6, 196, 220][i % 4];
      for (const [r, g] of [[1, 0.13], [1.006, 0.1], [0.5, 0.1]]) {
        tone({ from: f * r * 0.94, to: f * r, type: 'sawtooth', gain: g, attack: 0.09, length: 1.25, cutoff: 950 });
      }
    }),
    draw: ready((tool) => {
      if (tool === 'sword') {
        burst({ freq: 5200, q: 6, gain: 0.35, decay: 0.45 });
        tone({ from: 2100, to: 2900, gain: 0.06, length: 0.7, cutoff: 8000 });
      } else burst({ freq: 480, q: 0.8, gain: 0.5, decay: 0.35 });
    }),
    // 拍に合った掲げ: 盾の一斉打ち
    hit: ready((perfect, combo) => {
      for (let i = 0; i < 7; i++) burst({ freq: 700 + Math.random() * 900, q: 2, gain: perfect ? 0.5 : 0.3, decay: 0.1, at: Math.random() * 0.03 });
      if (perfect) tone({ from: 392 * 2 ** (Math.min(combo, 8) / 12), type: 'triangle', gain: 0.1, length: 0.35 });
    }),
    steel: ready(() => burst({ freq: 1200 + Math.random() * 3800, q: 6, gain: 0.16 + Math.random() * 0.16, decay: 0.14 })),
    clash: ready(() => {
      for (let i = 0; i < 26; i++) burst({ freq: 700 + Math.random() * 4200, q: 5, gain: 0.4, decay: 0.2, at: Math.random() ** 2 * 1.5 });
      tone({ from: 80, to: 30, gain: 0.9, length: 1.3 });
    }),
  };
}
