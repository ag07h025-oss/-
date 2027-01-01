// 背景のドット絵をすべて canvas に描き起こす。画像ファイルは持たない
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
// 毎回同じ景色になるよう、乱数は種つきにする
export function random(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const LEAF = {
  cypress: ['#1d2f22', '#2b4329', '#3f5b31', '#5f7a3d', '#8b9a52'],
  pine: ['#21351f', '#345029', '#4c6b31', '#70883d', '#a3ab5a'],
  olive: ['#353f2c', '#525f3c', '#727c50', '#979e6c', '#c0c08e'],
  bush: ['#2b3820', '#43522a', '#617135', '#8a9145', '#b9b163'],
};

// 葉のかたまり: 影から光へ 5 段の色で、左上に光が当たるように点を重ねる
function foliage(g, pal, cx, cy, rx, ry, rnd, n = 1) {
  for (let t = 0; t < 5; t++) {
    g.fillStyle = pal[t];
    const count = rx * ry * n * [1.7, 1.1, 0.75, 0.38, 0.14][t];
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * (1 - t * 0.07);
      const x = cx + Math.cos(a) * rx * r - t * rx * 0.09;
      const y = cy + Math.sin(a) * ry * r - t * ry * 0.1;
      const s = t < 2 ? 3 : 2;
      g.fillRect(Math.round(x), Math.round(y), s, t < 2 ? 2 : 1);
    }
  }
}
function trunk(g, x, y0, y1, w0, w1, rnd) {
  for (let y = y1; y < y0; y++) {
    const k = (y - y1) / (y0 - y1);
    const w = Math.round(w1 + (w0 - w1) * k);
    const cx = Math.round(x + Math.sin(k * 3) * 2);
    for (let i = 0; i < w; i++) {
      g.fillStyle = ['#a88458', '#86623f', '#644529', '#43301f'][Math.min(3, Math.floor((i / w) * 3 + rnd() * 1.1))];
      g.fillRect(cx - (w >> 1) + i, y, 1, 1);
    }
  }
}

export const PROPS = { width: 1024, height: 512, scale: 30 };
export function propSheet() {
  const [c, g] = canvas(PROPS.width, PROPS.height);
  const rnd = random(7);
  const rect = {};
  // 糸杉
  ['cypressA', 'cypressB'].forEach((name, k) => {
    const x = 2 + k * 72;
    const h = k ? 250 : 300;
    trunk(g, x + 34, 310, 285, 9, 6, rnd);
    for (let i = 0; i < 20; i++) {
      const t = i / 19;
      const r = Math.sin(Math.min(1, t * 1.25 + 0.06) * Math.PI * 0.72) * 25 + 3;
      foliage(g, LEAF.cypress, x + 34 + Math.sin(i * 2.1) * 2, 310 - h + 12 + t * (h - 42), r, 13, rnd, 0.75);
    }
    rect[name] = [x, 310 - h, 68, h];
  });
  // 傘松
  trunk(g, 262, 310, 130, 15, 9, rnd);
  for (const [dx, y, w] of [[-34, 150, 5], [30, 158, 5]]) for (let i = 0; i < 40; i++) { g.fillStyle = i % 3 ? '#644529' : '#86623f'; g.fillRect(262 + (dx * i) / 40, y - i * 0.8 + 16, w, 3); }
  for (const [dx, dy, rx, ry] of [[-52, 118, 42, 20], [50, 116, 44, 20], [0, 104, 62, 24], [-22, 86, 44, 18], [26, 88, 42, 16]]) foliage(g, LEAF.pine, 262 + dx, dy, rx, ry, rnd, 0.85);
  rect.pine = [160, 62, 204, 248];
  // オリーブ
  trunk(g, 440, 310, 230, 17, 11, rnd);
  for (const [dx, dy, rx, ry] of [[-38, 216, 30, 23], [36, 212, 32, 24], [0, 192, 42, 28], [-10, 228, 36, 18]]) foliage(g, LEAF.olive, 440 + dx, dy, rx, ry, rnd, 0.72);
  rect.olive = [368, 158, 146, 152];
  // 茂み、岩
  foliage(g, LEAF.bush, 548, 292, 27, 17, rnd, 1);
  rect.bush = [518, 272, 62, 38];
  ['rockA', 'rockB'].forEach((name, k) => {
    const x = 588 + k * 66;
    const w = k ? 34 : 58;
    const h = k ? 20 : 36;
    for (let i = 0; i < w; i++) {
      const top = Math.round(h * (1 - Math.abs((i / w) * 2 - 0.85) ** 2.4 * 0.75) - rnd() * 2);
      for (let y = 0; y < top; y++) {
        const t = y / top - (i / w) * 0.55 + (rnd() - 0.5) * 0.25 + (Math.floor(i / 9 + y / 7) % 2) * 0.13;
        g.fillStyle = ['#564d50', '#766b69', '#968a80', '#b9ab98', '#d9ccb3'][Math.max(0, Math.min(4, Math.floor(t * 4 + 1.7)))];
        g.fillRect(x + i, 309 - y, 1, 1);
      }
    }
    for (let i = 0; i < w; i += 2) { g.fillStyle = rnd() > 0.5 ? '#617135' : '#8a9145'; g.fillRect(x + i, 307 - rnd() * 3, 2, 3); }
    rect[name] = [x, 310 - h - 2, w, h + 2];
  });
  // 草むら 6 種(枯れ草、若草、花つき)
  for (let k = 0; k < 6; k++) {
    const x = 4 + k * 34;
    const pal = k < 3 ? ['#6f6030', '#98813e', '#c4a753', '#e6cf7c'] : ['#46542a', '#687637', '#94994a', '#c7bd68'];
    for (let i = 0; i < 17; i++) {
      const bx = x + 5 + rnd() * 20;
      const h = 8 + rnd() * 17;
      const lean = (rnd() - 0.5) * 9;
      for (let y = 0; y < h; y++) {
        g.fillStyle = pal[Math.min(3, Math.floor((y / h) * 3.2 + rnd() * 0.7))];
        g.fillRect(Math.round(bx + lean * (y / h) ** 2), 347 - y, y < h * 0.5 ? 2 : 1, 1);
      }
      if (k % 3 === 2 && i % 3 === 0) {
        g.fillStyle = k === 2 ? '#d8432f' : '#f1e6c8';
        g.fillRect(Math.round(bx + lean) - 1, Math.round(345 - h), 3, 3);
        g.fillStyle = '#3c2222';
        g.fillRect(Math.round(bx + lean), Math.round(346 - h), 1, 1);
      }
    }
    rect[`grass${k}`] = [x, 318, 32, 30];
  }
  return { canvas: c, rect };
}

// 32m 四方の地面。乾いた草原に土・小石・草の株を散らす
export function groundTile() {
  const N = 1024;
  const [c, g] = canvas(N, N);
  const rnd = random(21);
  const put = (x, y, w, h, color) => {
    g.fillStyle = color;
    for (const ox of [0, -N]) for (const oy of [0, -N]) if (x + w + ox > 0 && y + h + oy > 0) g.fillRect(Math.round(x + ox), Math.round(y + oy), w, h);
  };
  g.fillStyle = '#948046';
  g.fillRect(0, 0, N, N);
  const patch = (pal, n, rMin, rMax, density) => {
    for (let i = 0; i < n; i++) {
      const cx = rnd() * N;
      const cy = rnd() * N;
      const r = rMin + rnd() * (rMax - rMin);
      for (let k = 0; k < r * r * density; k++) {
        const a = rnd() * 6.283;
        const d = rnd() ** 0.65 * r;
        put((cx + Math.cos(a) * d * 1.5 + N) % N, (cy + Math.sin(a) * d + N) % N, 2 + (rnd() * 4 | 0), 2, pal[(rnd() * pal.length) | 0]);
      }
    }
  };
  patch(['#857440', '#8c7a44', '#9d884c'], 70, 50, 120, 0.1);
  patch(['#717038', '#7f7c40', '#8f8a49'], 40, 30, 90, 0.14);
  patch(['#a98d5a', '#b89b66', '#9b7f50'], 26, 20, 70, 0.16);
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const pal = i % 3 ? ['#5f5a2c', '#837a3d', '#b5a45a'] : ['#6d5a30', '#a98f4e', '#d1b970'];
    for (let b = 0; b < 4; b++) {
      const bx = x + b * 3 - 4;
      const h = 4 + rnd() * 6;
      put(bx, y - h, 1, h, pal[1]);
      put(bx, y - h, 1, 2, pal[2]);
      put(bx, y - 1, 2, 2, pal[0]);
    }
  }
  for (let i = 0; i < 420; i++) {
    const x = rnd() * N;
    const y = rnd() * N;
    const w = 3 + (rnd() * 6 | 0);
    put(x, y + w * 0.4, w + 1, w * 0.5 | 0, '#4f4430');
    put(x, y, w, Math.max(2, w * 0.6 | 0), '#a79a84');
    put(x, y, Math.max(1, w * 0.5 | 0), 1, '#d9cdb4');
  }
  for (let i = 0; i < 130; i++) put(rnd() * N, rnd() * N, 2, 2, i % 3 ? '#e9dfb9' : '#cf4a33');
  return c;
}

// 崖の側面(上端に草が垂れる)と、大理石・革・木の面
export function wall(kind) {
  const W = kind === 'cliff' ? 256 : 64;
  const H = kind === 'cliff' ? 128 : 64;
  const [c, g] = canvas(W, H);
  const rnd = random(kind.length * 13);
  const pal = { cliff: ['#4e3f3a', '#6d5849', '#8a715a', '#a98d6d', '#c9ae88'], marble: ['#8d8582', '#b3aaa2', '#cfc6b9', '#e6dece', '#f6f0e2'], hide: ['#71583a', '#8c6e48', '#a5855a', '#bb9b6d', '#cfb385'], red: ['#56211d', '#742b24', '#8f382c', '#a64a38', '#bd6149'], wood: ['#3c2a1c', '#553c27', '#6f5033', '#8a6742', '#a78356'] }[kind];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let t;
      if (kind === 'cliff') {
        const row = Math.floor((y + Math.sin(x * 0.05) * 5) / 17);
        const col = Math.floor((x + row * 23 + Math.sin(y * 0.1) * 4) / 29);
        const ex = ((x + row * 23 + Math.sin(y * 0.1) * 4) % 29) / 29;
        const ey = (((y + Math.sin(x * 0.05) * 5) % 17) + 17) % 17 / 17;
        t = 3.2 - ex * 1.3 - ey * 1.5 + Math.sin(col * 7 + row * 3) * 0.6;
        if (ex < 0.06 || ey < 0.1) t = 0;
      } else if (kind === 'marble') {
        const f = (x % 8) / 8;
        t = 4.2 - Math.abs(f - 0.35) * 5 - (x / W) * 0.8 + Math.sin(y * 0.3 + x) * 0.3;
      } else if (kind === 'wood') t = 2.6 - (x % 16) / 9 + Math.sin(y * 0.2 + Math.floor(x / 16) * 9) * 0.5;
      else t = 3 - (x % 32) / 20 - (y % 21 < 1 ? 1.5 : 0) + Math.sin(x * 0.3 + y * 0.12) * 0.35;
      g.fillStyle = pal[Math.max(0, Math.min(4, Math.floor(t + rnd() * 0.9)))];
      g.fillRect(x, y, 1, 1);
    }
  }
  if (kind === 'cliff') {
    for (let x = 0; x < W; x += 2) {
      const h = 7 + Math.sin(x * 0.17) * 3 + rnd() * 9;
      for (let y = 0; y < h; y++) { g.fillStyle = ['#a7a052', '#7f7d3d', '#5d6231', '#434a28'][Math.min(3, Math.floor((y / h) * 3.4 + rnd() * 0.6))]; g.fillRect(x, y, 2, 1); }
    }
  }
  return c;
}

// 遠景の輪。奥から 山並み / 丘と水道橋 / 森と集落
export function horizon(layer) {
  const W = 2048;
  const H = 128;
  const [c, g] = canvas(W, H);
  const rnd = random(31 + layer * 17);
  const wave = (x, parts) => parts.reduce((s, [f, a, p]) => s + Math.sin((x / W) * Math.PI * 2 * f + p) * a, 0);
  const jag = Array.from({ length: 65 }, () => rnd());
  const ridge = (x) => {
    if (layer === 0) {
      const u = (x / W) * 64;
      const i = Math.floor(u);
      const k = u - i;
      return 62 + wave(x, [[3, 14, 1], [7, 8, 2]]) + (jag[i % 64] * (1 - k) + jag[(i + 1) % 64] * k) * 34 - 12;
    }
    return layer === 1 ? 42 + wave(x, [[4, 11, 0], [9, 6, 2], [17, 2.5, 4]]) : 20 + wave(x, [[6, 6, 3], [13, 4, 1]]);
  };
  const pal = [['#6c6685', '#7f7793', '#988ba0', '#b9a6ac', '#dcc8c0'], ['#54603f', '#69734a', '#828657', '#a09c68', '#bfb27c'], ['#33452c', '#465735', '#5f6c3e', '#7f854b', '#a09d5c']][layer];
  for (let x = 0; x < W; x++) {
    const h = ridge(x);
    const slope = ridge(x + 5) - ridge(x - 5);
    for (let y = 0; y < h; y++) {
      const depth = (h - y) / h;
      let t = 2.4 - slope * (layer ? 0.45 : 0.14) - depth * 1.6 + Math.sin(x * 0.13 + y * 0.21 + Math.sin(y * 0.2) * 2) * 0.55;
      // 2 色の境目を市松で混ぜる
      if ((x + y) % 2) t += 0.45;
      g.fillStyle = pal[Math.max(0, Math.min(4, Math.floor(t)))];
      g.fillRect(x, H - y - 1, 1, 1);
    }
  }
  if (layer === 1) {
    // 二段アーチの水道橋
    for (let x = 1180; x < 1520; x++) {
      const k = (x - 1180) % 17;
      for (let y = 26; y < 84; y++) {
        const up = y > 60;
        const arch = k > 3 && k < 16 && (up ? y < 74 - Math.abs(k - 9.5) * 0.9 : y < 54 - Math.abs(k - 9.5));
        if (arch) continue;
        g.fillStyle = k < 2 || y === 60 || y === 83 ? '#ead2a4' : k === 3 || y === 59 ? '#8d7660' : '#c6a983';
        g.fillRect(x, H - y, 1, 1);
      }
    }
  }
  if (layer === 2) {
    for (let i = 0; i < 620; i++) {
      const x = rnd() * W;
      const y = H - ridge(x) + 3;
      if (i % 4 === 0) { for (let k = 0; k < 20; k++) { g.fillStyle = k % 3 ? '#2b3d28' : '#4f6236'; g.fillRect(x - Math.min(k, 9) * 0.22, y - 20 + k, 1 + Math.min(k, 9) * 0.45, 1); } } else foliage(g, LEAF.pine, x, y, 5 + rnd() * 5, 4, rnd, 1);
    }
    for (const base of [300, 980, 1700]) {
      for (let i = 0; i < 9; i++) {
        const x = base + i * 13 + rnd() * 6;
        const y = H - ridge(x) + 4;
        const w = 9 + rnd() * 6;
        const h = 7 + rnd() * 9;
        g.fillStyle = '#e9d6b2';
        g.fillRect(x, y - h, w, h);
        g.fillStyle = '#a88f76';
        g.fillRect(x + w * 0.65, y - h, w * 0.35, h);
        g.fillStyle = '#b5573a';
        g.fillRect(x - 1, y - h - 3, w + 2, 3);
        g.fillStyle = '#56403a';
        g.fillRect(x + 2, y - h + 3, 2, 2);
      }
    }
  }
  return c;
}
