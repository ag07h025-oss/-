import * as T from './three.js';
import { loft } from './geometry.js';
import { figureMaterial, pixelTexture, PPM, superTarget, pixelate } from './pixel.js';

// 兵装の 3D 原型を組み、全方向・全動作のドット絵に焼く。兵は -z を向く
export const CELL = { w: 96, h: 144, foot: 0.33 };
export const YAWS = 12;
export const LOW = 0;
export const HIGH = Math.PI / 4;
// 0 直立 / 1-6 行進 / 7,8 投槍を掲げる / 9 構え / 10 突き
export const FRAMES = 11;

const box = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (a, b, h, n, x = 0, y = 0, z = 0) => new T.CylinderGeometry(a, b, h, n).translate(x, y, z);
const ball = (r, sx, sy, sz, x = 0, y = 0, z = 0) => new T.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z);
const C = {
  iron: '#a9b2ba', dark: '#59616a', brass: '#d6a23f', skin: '#c98d63', red: '#a8271c', cloth: '#8f2a1e', linen: '#cdb88f',
  leather: '#6b3f20', sole: '#33211a', wood: '#8a5d33', gap: '#3a2f33',
};

function rig() {
  const root = new T.Group();
  const joints = [];
  const joint = (x, y, z, parent = root) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);
    g.bits = [];
    joints.push(g);
    return g;
  };
  const put = (j, geo, color, mat = 0) => j.bits.push([geo, new T.Color(color), mat]);
  const finish = (material) => {
    for (const j of joints) {
      const a = { position: [], normal: [], uv: [], color: [], aMat: [] };
      for (const [geo, c, m] of j.bits) {
        const g = geo.index ? geo.toNonIndexed() : geo;
        const n = g.attributes.position.count;
        a.position.push(...g.attributes.position.array);
        a.normal.push(...g.attributes.normal.array);
        if (g.attributes.uv) a.uv.push(...g.attributes.uv.array);
        else for (let i = 0; i < n * 2; i++) a.uv.push(0);
        for (let i = 0; i < n; i++) { a.color.push(c.r, c.g, c.b); a.aMat.push(m); }
      }
      if (!a.aMat.length) continue;
      const out = new T.BufferGeometry();
      for (const k in a) out.setAttribute(k, new T.Float32BufferAttribute(a[k], k === 'uv' ? 2 : k === 'aMat' ? 1 : 3));
      const mesh = new T.Mesh(out, material);
      mesh.frustumCulled = false;
      j.add(mesh);
    }
    return root;
  };
  return { root, joint, put, finish };
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

// 方形盾の絵柄: 翼と稲妻、または月桂冠。縁は真鍮
function scutumArt(field, motif) {
  return canvas(80, 112, (g, w, h) => {
    g.fillStyle = field;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff14';
    for (let i = 0; i < 60; i++) g.fillRect((i * 37) % w, (i * 53) % h, 3, 1);
    g.strokeStyle = '#c99534';
    g.lineWidth = 7;
    g.strokeRect(2, 2, w - 4, h - 4);
    g.strokeStyle = '#f1cf78';
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
    g.fillStyle = g.strokeStyle = '#eec25a';
    g.lineWidth = 3;
    if (motif === 'bolt') {
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          g.beginPath();
          g.moveTo(w / 2 + s * 9, h / 2 - 9 - k * 2);
          g.quadraticCurveTo(w / 2 + s * 22, h / 2 - 15 - k * 8, w / 2 + s * 30, h / 2 - 8 - k * 9);
          g.stroke();
          g.beginPath();
          g.moveTo(w / 2 + s * 9, h / 2 + 9 + k * 2);
          g.quadraticCurveTo(w / 2 + s * 22, h / 2 + 15 + k * 8, w / 2 + s * 30, h / 2 + 8 + k * 9);
          g.stroke();
        }
        g.beginPath();
        g.moveTo(w / 2, h / 2 + s * 14);
        g.lineTo(w / 2 + 6, h / 2 + s * 24);
        g.lineTo(w / 2 - 6, h / 2 + s * 32);
        g.lineTo(w / 2, h / 2 + s * 46);
        g.stroke();
      }
    } else {
      for (let a = 0.35; a < Math.PI * 2 - 0.3; a += 0.33) {
        const x = w / 2 + Math.sin(a) * 25;
        const y = h / 2 - Math.cos(a) * 33;
        g.save();
        g.translate(x, y);
        g.rotate(a);
        g.fillRect(-2, -6, 4, 11);
        g.fillRect(-6, -2, 11, 3);
        g.restore();
      }
      for (const y of [12, h - 15]) g.fillRect(w / 2 - 14, y, 28, 3);
    }
  });
}

// デュラ・エウロポス出土の盾にならう: 赤地、同心の四角い枠、上に鷲と月桂冠、下に獅子
function duraArt() {
  return canvas(80, 112, (g, w, h) => {
    const frame = (x, y, color) => { g.fillStyle = color; g.fillRect(x, y, w - x * 2, h - y * 2); };
    frame(0, 0, '#6b4a2b');
    frame(2, 2, '#741d2b');
    g.fillStyle = '#e8d3b0';
    for (let y = 6; y < h - 6; y += 6) for (const x of [4, w - 6]) { g.fillRect(x, y, 2, 3); g.fillRect(x + (x < 9 ? 2 : -2), y + 3, 2, 2); }
    frame(10, 27, '#e8d3b0');
    frame(11, 28, '#2f3a36');
    frame(15, 32, '#c39a4e');
    g.fillStyle = '#4a3a2a';
    for (let x = 17; x < w - 17; x += 4) for (const y of [34, h - 36]) g.fillRect(x, y, 2, 2);
    for (let y = 36; y < h - 36; y += 4) for (const x of [17, w - 19]) g.fillRect(x, y, 2, 2);
    frame(21, 38, '#232a2b');
    frame(24, 41, '#d9cbae');
    frame(25, 42, '#741d2b');
    const draw = (rows, x0, y0, size, color) => { g.fillStyle = color; rows.forEach((r, y) => [...r].forEach((p, x) => p === '#' && g.fillRect(x0 + x * size, y0 + y * size, size, size))); };
    draw(['##...........##', '####...#...####', '.#####.##.####.', '..###########..', '....#######....', '.....#####.....', '....##.#.##....'], w / 2 - 15, 8, 2, '#e6c27a');
    draw(['.###.........', '######....#..', '.##########.#', '..#########.#', '..#########..', '..#.#...#.#..', '.##.#..##.#..'], w / 2 - 13, h - 23, 2, '#e0b878');
  });
}

function gaulArt() {
  return canvas(64, 112, (g, w, h) => {
    g.fillStyle = '#2b6a78';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9c68f';
    g.lineWidth = 4;
    for (const s of [-1, 1]) {
      for (const y of [26, h - 26]) {
        g.beginPath();
        for (let a = 0; a < 9; a += 0.3) g.lineTo(w / 2 + s * (12 + Math.cos(a) * a * 1.1), y + Math.sin(a) * a * 1.3);
        g.stroke();
      }
    }
    g.fillStyle = '#163d49';
    g.fillRect(w / 2 - 2, 0, 4, h);
  });
}

function head(put, j, helmet) {
  put(j, ball(0.115, 0.92, 1.12, 1, 0, 0.13, -0.005), C.skin);
  put(j, box(0.028, 0.05, 0.04, 0, 0.125, -0.12), '#d99c72');
  for (const s of [-1, 1]) {
    put(j, box(0.032, 0.02, 0.02, s * 0.043, 0.152, -0.108), '#2a1712');
    put(j, box(0.045, 0.014, 0.02, s * 0.043, 0.178, -0.108), '#4a2a1a');
  }
  put(j, box(0.055, 0.012, 0.02, 0, 0.072, -0.108), '#8a4a38');
  put(j, cyl(0.075, 0.085, 0.1, 10, 0, 0, 0.01), C.skin);
  if (!helmet) return;
  const metal = helmet === 'bronze' ? '#c79a4c' : C.iron;
  put(j, new T.SphereGeometry(0.158, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.96, 1.05, 1.08).translate(0, 0.17, 0.005), metal, 1);
  put(j, cyl(0.16, 0.16, 0.022, 16, 0, 0.18, 0.005), C.brass, 1);
  // 額の補強、首の後ろの張り出し、頬当て、耳覆い
  put(j, new T.TorusGeometry(0.158, 0.016, 5, 14, Math.PI).rotateX(-Math.PI / 2).translate(0, 0.215, -0.008), C.brass, 1);
  put(j, new T.CylinderGeometry(0.165, 0.255, 0.05, 14, 1, false, -1.25, 2.5).translate(0, 0.045, 0.03), metal, 1);
  put(j, new T.CylinderGeometry(0.258, 0.262, 0.016, 14, 1, true, -1.25, 2.5).translate(0, 0.022, 0.03), C.brass, 1);
  put(j, new T.CylinderGeometry(0.158, 0.165, 0.12, 12, 1, true, -1.2, 2.4).translate(0, 0.12, 0.01), metal, 1);
  for (const s of [-1, 1]) {
    put(j, box(0.018, 0.155, 0.095, s * 0.113, 0.085, -0.045).rotateY(s * 0.12), metal, 1);
    put(j, box(0.022, 0.155, 0.014, s * 0.108, 0.085, -0.098), C.brass, 1);
    put(j, box(0.05, 0.02, 0.06, s * 0.155, 0.165, 0.005), C.brass, 1);
    for (const [y, z] of [[0.035, -0.055], [0.12, -0.03]]) put(j, ball(0.017, 0.6, 1, 1, s * 0.126, y, z), C.brass, 1);
    // 額の眉形の打ち出し
    put(j, new T.TorusGeometry(0.045, 0.008, 4, 8, Math.PI * 0.8).rotateZ(0.3).translate(s * 0.06, 0.245, -0.145), '#6d757d', 1);
  }
}

function crest(put, j, color, across) {
  const s = new T.Shape();
  s.absarc(0, 0, 0.3, -0.12, Math.PI * 0.94);
  s.absarc(0, 0, 0.19, Math.PI * 0.94, -0.12, true);
  const g = new T.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.035);
  if (!across) g.rotateY(-Math.PI / 2);
  put(j, g.translate(0, 0.185, 0.01), color);
  put(j, box(across ? 0.2 : 0.03, 0.03, across ? 0.03 : 0.2, 0, 0.345, 0.01), C.brass, 1);
}

function leg(r, side, style) {
  const { joint, put } = r;
  const hip = joint(side * 0.105, 0.84, 0);
  put(hip, loft([[0.02, 0, 0.088, 0.1], [-0.2, 0, 0.076, 0.088], [-0.42, 0, 0.056, 0.064]], 10), style.trousers || C.skin, style.trousers ? 4 : 0);
  if (!style.trousers) put(hip, loft([[0.02, 0, 0.094, 0.106], [-0.2, 0, 0.086, 0.097]], 10), style.tunic);
  const knee = joint(0, -0.42, 0, hip);
  put(knee, loft([[0.02, 0, 0.056, 0.064], [-0.14, 0.014, 0.06, 0.072], [-0.35, 0, 0.038, 0.045]], 10), style.trousers || C.skin, style.trousers ? 4 : 0);
  if (style.greaves) {
    put(knee, new T.CylinderGeometry(0.072, 0.052, 0.34, 10, 1, true, Math.PI - 1.5, 3).translate(0, -0.17, 0), C.iron, 1);
    put(knee, ball(0.05, 1, 1, 0.7, 0, 0.01, -0.06), C.brass, 1);
  }
  // 軍靴: 鋲打ちの底と、すねへ編み上げる革紐
  put(knee, box(0.1, 0.028, 0.27, 0, -0.406, -0.045), C.sole, 5);
  put(knee, loft([[-0.395, -0.05, 0.042, 0.1], [-0.35, -0.02, 0.042, 0.07]], 8), C.skin);
  for (const [y, z, l] of [[-0.368, -0.1, 0.05], [-0.36, -0.045, 0.05], [-0.335, 0.02, 0.08]]) put(knee, box(0.1, 0.045, l * 0.55, 0, y, z), C.leather, 5);
  for (const y of [-0.3, -0.24, -0.18]) if (!style.greaves) put(knee, cyl(0.053 - y * -0.02, 0.05, 0.018, 10, 0, y, 0.005), C.leather, 5);
  return { hip, knee };
}

function segmentata(put, t) {
  put(t, loft([[0.0, 0, 0.19, 0.13], [0.4, 0, 0.215, 0.14], [0.5, 0, 0.14, 0.1]], 16), C.gap);
  // 胴をめぐる帯金。コルブリッジ型の復元にならい 7 段
  for (let i = 0; i < 7; i++) {
    const w = 0.196 + i * 0.0047;
    put(t, loft([[0.01 + i * 0.053, 0, w + 0.01, 0.148], [0.049 + i * 0.053, 0, w + 0.004, 0.142]], 18), i % 2 ? '#a2abb3' : '#b9c1c7', 1);
    // 前は左右一対の真鍮金具を革紐で結ぶ
    for (const s of [-1, 1]) put(t, box(0.045, 0.022, 0.014, s * 0.042, 0.03 + i * 0.053, -0.154), C.brass, 1);
    put(t, box(0.022, 0.05, 0.014, 0, 0.03 + i * 0.053, -0.152), '#2b1c18');
    put(t, box(0.03, 0.05, 0.012, 0, 0.03 + i * 0.053, 0.15), '#4a4448');
  }
  put(t, loft([[0.37, 0, 0.225, 0.152], [0.45, 0, 0.19, 0.135], [0.49, 0, 0.13, 0.11]], 16), '#aeb7be', 1);
  // 幅広の肩板が外へ段々に張り出し、上端を花形の蝶番で留める
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const wide = 0.168 - k * 0.011;
      const g = new T.CylinderGeometry(wide, wide, 0.092, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
      const edge = new T.CylinderGeometry(wide + 0.004, wide + 0.004, 0.012, 14, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(s * 0.03, 0, 0);
      const place = (p) => p.rotateZ(-s * (0.1 + k * 0.23)).translate(s * (0.1 + k * 0.05), 0.365 - k * k * 0.01, 0);
      put(t, place(g), k % 2 ? '#aab3ba' : '#ccd3d8', 1);
      put(t, place(edge), '#5d636b', 1);
    }
    for (const z of [-0.165, 0.16]) {
      for (const [dx, dy] of [[0, 0], [0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]]) put(t, ball(0.013, 1, 1, 0.6, s * 0.115 + dx, 0.41 + dy, z), C.brass, 1);
      put(t, ball(0.014, 1, 1, 0.6, s * 0.15, 0.33, z), C.brass, 1);
    }
  }
}

// 肩から腰へ斜めに掛ける革帯
function baldric(put, t) {
  const g = new T.TorusGeometry(0.255, 0.02, 5, 28).scale(1, 1, 1.6).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 1, 0.68);
  put(t, g.rotateZ(0.98).translate(0.0, 0.2, 0), '#a8582b', 5);
}

function hamata(put, t) {
  put(t, loft([[-0.2, 0, 0.235, 0.185], [0, 0, 0.198, 0.142], [0.3, 0, 0.218, 0.148], [0.45, 0, 0.18, 0.12], [0.49, 0, 0.12, 0.1]], 18), '#8f979e', 2);
  for (const s of [-1, 1]) {
    put(t, loft([[0.25, -0.115, 0.07, 0.05], [0.44, -0.07, 0.075, 0.06], [0.475, 0.02, 0.075, 0.05], [0.4, 0.1, 0.075, 0.05]], 8, s * 0.13), '#a4acb2', 2);
    put(t, box(0.14, 0.018, 0.02, s * 0.13, 0.245, -0.158), C.leather, 5);
  }
  put(t, box(0.13, 0.022, 0.02, 0, 0.3, -0.155), C.brass, 1);
}

function belt(put, t) {
  put(t, loft([[-0.035, 0, 0.212, 0.158], [0.02, 0, 0.21, 0.156]], 18), C.leather, 5);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    put(t, box(0.05, 0.042, 0.012, 0, -0.008, 0).translate(0, 0, 0.215).rotateY(a).scale(1, 1, 0.75), i % 2 ? C.brass : C.iron, 1);
  }
  // 前に垂れる鋲打ちの帯
  for (let i = -2; i <= 2; i++) {
    put(t, box(0.036, 0.32, 0.012, i * 0.043, -0.195, -0.222), '#6a3a20', 5);
    for (let k = 0; k < 6; k++) put(t, box(0.022, 0.024, 0.014, i * 0.043, -0.06 - k * 0.051, -0.23), '#e3e6e6', 1);
    put(t, ball(0.019, 1, 1.3, 0.5, i * 0.043, -0.365, -0.224), C.brass, 1);
  }
}

function skirt(put, t, color, length = 0.42) {
  const seg = 20;
  const g = loft([[0.03, 0, 0.19, 0.14], [-length * 0.5, 0, 0.215, 0.175], [-length, 0, 0.25, 0.21]], seg);
  const p = g.attributes.position;
  for (let i = seg; i < p.count; i++) {
    const k = i % 2 ? 1.06 : 0.93;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  put(t, g, color);
}

function roman(kind) {
  const r = rig();
  const { joint, put } = r;
  const look = {
    recruit: { tunic: '#b4683a', body: hamata, helmet: 'bronze' },
    regular: { tunic: C.cloth, body: segmentata, helmet: 'iron', crest: '#b3261b' },
    veteran: { tunic: '#7a1c2c', body: segmentata, helmet: 'iron', crest: '#ece0c8', greaves: true, manica: true },
  }[kind];
  const t = joint(0, 0.94, 0);
  skirt(put, t, look.tunic);
  look.body(put, t);
  belt(put, t);
  baldric(put, t);
  put(t, new T.TorusGeometry(0.085, 0.034, 6, 12).rotateX(Math.PI / 2).scale(1, 0.9, 1).translate(0, 0.505, -0.005), kind === 'recruit' ? '#e0cfa6' : '#b8382a');
  // 腰の短剣
  put(t, box(0.045, 0.2, 0.03, -0.215, -0.11, -0.03), C.brass, 1);
  put(t, box(0.03, 0.09, 0.025, -0.215, 0.035, -0.03), C.wood);
  const h = joint(0, 0.53, 0, t);
  h.scale.setScalar(1.13);
  head(put, h, look.helmet);
  if (look.crest) crest(put, h, look.crest, false);
  else { put(h, ball(0.03, 1, 1.2, 1, 0, 0.35, 0.005), C.brass, 1); put(h, loft([[0.37, 0.01, 0.02, 0.02], [0.43, 0.04, 0.035, 0.05], [0.4, 0.13, 0.02, 0.03]], 7), '#7c3b22'); }
  const legs = [leg(r, -1, look), leg(r, 1, look)];

  const arm = joint(0.262, 0.4, 0, t);
  put(arm, loft([[0.03, 0, 0.072, 0.08], [-0.17, 0, 0.078, 0.085]], 10), look.tunic);
  put(arm, loft([[-0.1, 0, 0.05, 0.055], [-0.27, 0, 0.043, 0.047]], 9), C.skin);
  const fore = joint(0, -0.26, 0, arm);
  put(fore, loft([[0.01, 0, 0.044, 0.047], [-0.22, 0, 0.032, 0.035]], 9), C.skin);
  put(fore, ball(0.043, 0.9, 1.1, 1, 0, -0.25, 0), C.skin);
  if (look.manica) for (let i = 0; i < 5; i++) put(i < 2 ? arm : fore, cyl(0.06 - i * 0.003, 0.063 - i * 0.003, 0.038, 10, 0, i < 2 ? -0.19 - i * 0.045 : -0.02 - (i - 2) * 0.05, 0), i % 2 ? '#98a1aa' : '#bdc5ca', 1);
  else put(fore, cyl(0.039, 0.037, 0.05, 9, 0, -0.18, 0), C.leather, 5);

  const grip = joint(0, -0.25, 0, fore);
  const pilum = joint(0, 0, 0, grip);
  put(pilum, cyl(0.017, 0.019, 1.28, 7, 0, -0.28, 0), C.wood);
  put(pilum, cyl(0.014, 0.022, 0.09, 6, 0, -0.95, 0), C.dark, 1);
  put(pilum, new T.CylinderGeometry(0.02, 0.042, 0.13, 4).translate(0, 0.4, 0), '#6d4726');
  put(pilum, cyl(0.017, 0.018, 0.56, 6, 0, 0.71, 0), C.dark, 1);
  put(pilum, new T.ConeGeometry(0.026, 0.12, 4).translate(0, 1.01, 0), '#dfe5e8', 1);
  const blade = joint(0, 0, 0, grip);
  put(blade, box(0.07, 0.44, 0.032, 0, 0.29, 0), '#e4eaec', 1);
  put(blade, new T.ConeGeometry(0.05, 0.13, 4).rotateY(Math.PI / 4).scale(1, 1, 0.45).translate(0, 0.57, 0), '#e4eaec', 1);
  put(blade, box(0.1, 0.035, 0.05, 0, 0.055, 0), C.wood);
  put(blade, ball(0.032, 1, 1, 1, 0, -0.07, 0), C.wood);
  const hilt = joint(0.235, -0.04, 0.03, t);
  put(hilt, box(0.04, 0.5, 0.06, 0, -0.24, 0), kind === 'veteran' ? '#4a1626' : '#5b2b1c', 5);
  for (const y of [-0.02, -0.16, -0.48]) put(hilt, box(0.048, 0.03, 0.068, 0, y, 0), C.brass, 1);
  const handle = joint(0.235, -0.04, 0.03, t);
  put(handle, cyl(0.02, 0.02, 0.1, 7, 0, 0.07, 0), C.linen);
  put(handle, ball(0.032, 1, 1, 1, 0, 0.14, 0), C.wood);

  const left = joint(-0.255, 0.4, 0, t);
  put(left, loft([[0.03, 0, 0.072, 0.08], [-0.17, -0.01, 0.078, 0.085]], 10), look.tunic);
  put(left, loft([[-0.1, 0, 0.05, 0.055], [-0.26, -0.05, 0.043, 0.047], [-0.34, -0.24, 0.034, 0.036]], 9), C.skin);
  const shield = joint(-0.16, 1.0, 0, r.root);
  put(shield, new T.CylinderGeometry(0.43, 0.43, 1.06, 18, 1, true, Math.PI - 0.92, 1.84).translate(0, -0.02, 0.06), '#ffffff', 3);
  put(shield, box(0.17, 0.2, 0.02, 0, 0, -0.375), C.brass, 1);
  put(shield, ball(0.085, 1, 1, 0.85, 0, 0, -0.385), C.iron, 1);
  const art = { recruit: scutumArt('#a86f1c', 'bolt'), regular: scutumArt('#9c1d14', 'bolt'), veteran: duraArt() }[kind];
  return { ...r, t, h, legs, arm, fore, grip, shield, left, stowed: [handle], held: pilum, drawn: blade, art, lift: 0 };
}

function gaul() {
  const r = rig();
  const { joint, put } = r;
  const style = { trousers: '#8a7a4e', tunic: '#3f6f66' };
  const t = joint(0, 0.94, 0);
  skirt(put, t, style.tunic, 0.3);
  put(t, loft([[-0.02, 0, 0.198, 0.145], [0.3, 0, 0.225, 0.15], [0.44, 0, 0.19, 0.125], [0.49, 0, 0.1, 0.09]], 16), style.tunic, 4);
  put(t, loft([[-0.035, 0, 0.21, 0.155], [0.015, 0, 0.208, 0.153]], 14), C.leather, 5);
  put(t, box(0.07, 0.055, 0.02, 0, -0.01, -0.158), C.brass, 1);
  // 肩で留めた格子柄の外套
  put(t, loft([[0.5, 0.03, 0.12, 0.1], [0.42, 0.05, 0.25, 0.14], [0.1, 0.13, 0.25, 0.1], [-0.42, 0.2, 0.29, 0.08]], 14), '#7b4a35', 4);
  put(t, ball(0.03, 1, 1, 0.5, 0.13, 0.42, -0.135), C.brass, 1);
  put(t, new T.TorusGeometry(0.088, 0.016, 6, 14).rotateX(Math.PI / 2 - 0.25).translate(0, 0.49, -0.015), '#eec25a', 1);
  const h = joint(0, 0.53, 0, t);
  h.scale.setScalar(1.13);
  head(put, h, null);
  const hair = '#b57a35';
  put(h, new T.SphereGeometry(0.135, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.17, 0.015), '#b08a46', 1);
  put(h, cyl(0.14, 0.145, 0.03, 14, 0, 0.17, 0.015), '#8a6a34', 1);
  put(h, new T.ConeGeometry(0.03, 0.13, 7).translate(0, 0.35, 0.015), '#d6a23f', 1);
  put(h, loft([[0.17, 0.05, 0.115, 0.09], [0.02, 0.085, 0.125, 0.07], [-0.1, 0.1, 0.08, 0.04]], 10), hair);
  for (const s of [-1, 1]) put(h, box(0.05, 0.025, 0.025, s * 0.03, 0.088, -0.118).rotateZ(-s * 0.1), hair);
  put(h, box(0.02, 0.06, 0.02, 0.06, 0.055, -0.1), hair);
  const legs = [leg(r, -1, style), leg(r, 1, style)];
  const arm = joint(0.262, 0.4, 0, t);
  put(arm, loft([[0.03, 0, 0.074, 0.08], [-0.12, 0, 0.072, 0.078]], 10), style.tunic, 4);
  put(arm, loft([[-0.08, 0, 0.054, 0.06], [-0.27, 0, 0.045, 0.05]], 9), C.skin);
  const fore = joint(0, -0.26, 0, arm);
  put(fore, loft([[0.01, 0, 0.046, 0.05], [-0.22, 0, 0.034, 0.037]], 9), C.skin);
  put(fore, ball(0.044, 0.9, 1.1, 1, 0, -0.25, 0), C.skin);
  put(fore, cyl(0.045, 0.043, 0.035, 9, 0, -0.15, 0), C.brass, 1);
  const grip = joint(0, -0.25, 0, fore);
  const spear = joint(0, 0, 0, grip);
  put(spear, cyl(0.017, 0.02, 1.75, 7, 0, -0.06, 0), '#75502c');
  put(spear, new T.ConeGeometry(0.05, 0.27, 4).scale(1, 1, 0.35).translate(0, 0.94, 0), '#cfd6da', 1);
  const left = joint(-0.255, 0.4, 0, t);
  put(left, loft([[0.03, 0, 0.074, 0.08], [-0.26, -0.05, 0.046, 0.05], [-0.34, -0.22, 0.034, 0.036]], 9), C.skin);
  const shield = joint(-0.16, 1.0, 0, r.root);
  const disc = new T.CircleGeometry(0.5, 22).scale(0.56, 1.08, 1).rotateY(Math.PI).translate(0, 0, -0.33);
  put(shield, disc, '#ffffff', 3);
  put(shield, new T.TorusGeometry(0.5, 0.02, 5, 26).scale(0.56, 1.08, 1).translate(0, 0, -0.33), C.leather, 5);
  put(shield, ball(0.1, 0.62, 1.9, 0.6, 0, 0, -0.34), '#c2a66a', 1);
  put(shield, box(0.2, 0.06, 0.03, 0, 0, -0.37), C.dark, 1);
  return { ...r, t, h, legs, arm, fore, grip, shield, left, stowed: [], held: spear, drawn: null, art: gaulArt() };
}

function pose(m, f) {
  const walk = f >= 1 && f <= 6 ? ((f - 1) / 6) * Math.PI * 2 : null;
  const fight = f >= 9;
  const set = (o, x, y = 0, z = 0) => o.rotation.set(x, y, z);
  m.held.visible = !fight || !m.drawn;
  // 長槍は中ほどを握って突く
  m.held.position.y = fight ? -0.42 : 0;
  if (m.drawn) m.drawn.visible = fight;
  for (const s of m.stowed) s.visible = !fight;
  m.legs.forEach((l, i) => {
    const p = walk === null ? 0 : walk + i * Math.PI;
    const swing = walk === null ? (fight ? (i ? -0.38 : 0.34) : (i ? -0.05 : 0.06)) : Math.sin(p) * 0.52;
    set(l.hip, swing, 0, walk === null ? (i ? 0.06 : -0.06) : 0);
    set(l.knee, walk === null ? (fight ? -0.18 : 0) : -Math.max(0, Math.cos(p)) * 0.85);
  });
  m.root.position.y = walk === null ? (fight ? -0.03 : 0) : Math.abs(Math.cos(walk)) * 0.03 - 0.015;
  set(m.t, walk === null ? (f === 10 ? -0.2 : 0) : -0.07, f === 10 ? 0.35 : 0);
  set(m.h, f === 8 ? 0.28 : f === 7 ? 0.14 : 0);
  // 腕 [肩, 肘]。槍は腕の角度によらず立てる
  const [a, b, lean] = { 7: [1.5, 1.05, -0.06], 8: [2.25, 0.5, -0.1], 9: [0.1, 1.45, -1.25], 10: [0.85, 0.75, -1.45] }[f] || [0.25 + (walk === null ? 0 : Math.sin(walk) * 0.12), 1.0, -0.03];
  set(m.arm, a, 0, f === 7 || f === 8 ? 0.16 : 0.05);
  set(m.fore, b);
  set(m.grip, lean - a - b - m.t.rotation.x);
  m.shield.position.y = 1.0 + (f === 8 ? 0.16 : f === 7 ? 0.08 : fight ? 0.07 : 0) + m.root.position.y;
  m.shield.position.z = fight ? -0.05 : 0;
}

export const SUN_OWN = new T.Vector3(-0.55, 0.72, -0.55).normalize();
const SUN_FOE = new T.Vector3(0.5, 0.8, -0.15).normalize();

// 1 兵種ぶんのドット絵一覧。列が動作、行が向き(前半が水平視点、後半が見下ろし)
export function bakeAtlas(renderer, kind) {
  const model = kind === 'enemy' ? gaul() : roman(kind);
  const map = pixelTexture(model.art);
  const view = { value: new T.Vector3() };
  const scene = new T.Scene();
  scene.add(model.finish(figureMaterial({ map, view, sun: { value: kind === 'enemy' ? SUN_FOE : SUN_OWN } })));
  const { w, h, foot } = CELL;
  const cam = new T.OrthographicCamera(-w / 2 / PPM, w / 2 / PPM, h / PPM - foot, -foot, 0.1, 30);
  const row = superTarget(w * FRAMES, h);
  const atlas = new T.WebGLRenderTarget(w * FRAMES, h * YAWS * 2, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.NearestFilter });
  const old = renderer.getClearColor(new T.Color());
  const auto = renderer.autoClear;
  renderer.setClearColor('#2a1a18', 0);
  renderer.autoClear = false;
  const s = row.height / h;
  for (let r = 0; r < YAWS * 2; r++) {
    const a = ((r % YAWS) / YAWS) * Math.PI * 2;
    const p = r < YAWS ? 0.14 : HIGH;
    view.value.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p));
    cam.position.copy(view.value).multiplyScalar(12);
    cam.lookAt(0, 0, 0);
    row.scissorTest = false;
    renderer.setRenderTarget(row);
    renderer.clear();
    for (let f = 0; f < FRAMES; f++) {
      pose(model, f);
      row.viewport.set(f * w * s, 0, w * s, h * s);
      row.scissor.copy(row.viewport);
      row.scissorTest = true;
      renderer.setRenderTarget(row);
      renderer.render(scene, cam);
    }
    row.viewport.set(0, 0, row.width, row.height);
    row.scissorTest = false;
    atlas.viewport.set(0, r * h, atlas.width, h);
    pixelate(renderer, row, atlas);
  }
  renderer.setRenderTarget(null);
  renderer.setClearColor(old, 1);
  renderer.autoClear = auto;
  row.dispose();
  scene.traverse((o) => o.geometry?.dispose());
  return atlas.texture;
}
