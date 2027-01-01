import * as T from './three.js';
import { merge, shadowMaterial } from './geometry.js';
import { SITES, HOLD } from './skirmish.js';

const MINE = '#c5301f';
const FOE = '#2f7f90';

// 砦と本陣: 柵の輪、櫓、持ち主の色の旗、奪取の進み具合を示す輪
export function createForts(scene) {
  const solid = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const shade = shadowMaterial();
  const box = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);
  const ring = (a, b, color, opacity) => {
    const m = new T.Mesh(new T.RingGeometry(a, b, 56).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false }));
    m.position.y = 0.1;
    return m;
  };
  const list = SITES.map((s) => {
    const parts = [];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2;
      // 前後は隊が出入りできるよう開けておく
      if (Math.abs(Math.cos(a)) < 0.42) continue;
      const h = 2 + (i % 3) * 0.2;
      parts.push([new T.CylinderGeometry(0.2, 0.24, h, 5).translate(Math.cos(a) * 11, h / 2, Math.sin(a) * 11), i % 2 ? '#7a5330' : '#68452a']);
      parts.push([new T.ConeGeometry(0.2, 0.5, 5).translate(Math.cos(a) * 11, h + 0.25, Math.sin(a) * 11), '#a67a4b']);
    }
    for (const x of s.main ? [-7.5, 7.5] : [0]) {
      for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) parts.push([box(0.32, 5, 0.32, x + px, 2.5, pz), '#6b4629']);
      parts.push([box(3.6, 0.3, 3.6, x, 4.6, 0), '#8a6137']);
      for (const k of [-1, 1]) parts.push([box(3.6, 0.8, 0.2, x, 5.15, k * 1.7), '#7a5330'], [box(0.2, 0.8, 3.6, x + k * 1.7, 5.15, 0), '#7a5330']);
      parts.push([new T.ConeGeometry(3, 1.6, 4).rotateY(Math.PI / 4).translate(x, 7.6, 0), '#8c3b24']);
      for (const k of [-1, 1]) parts.push([box(0.18, 1.8, 0.18, x + k * 1.4, 6.1, -1.4), '#6b4629'], [box(0.18, 1.8, 0.18, x + k * 1.4, 6.1, 1.4), '#6b4629']);
    }
    if (s.main) parts.push([new T.CylinderGeometry(3, 3, 6, 3, 1).rotateX(Math.PI / 2).translate(0, 1.5, 0), '#b9a27c']);
    parts.push([new T.CylinderGeometry(0.11, 0.14, 11, 6).translate(3, 5.5, 2), '#8a6537']);
    const g = new T.Group();
    g.position.set(s.x, 0, s.z);
    const geo = merge(parts);
    const shadow = new T.Mesh(geo, shade);
    shadow.renderOrder = 2;
    const flag = new T.Mesh(new T.PlaneGeometry(4.6, 2.9, 8, 1).translate(2.3, 0, 0), new T.MeshLambertMaterial({ side: T.DoubleSide }));
    flag.position.set(3, 9.3, 2);
    const edge = ring(HOLD - 0.5, HOLD, '#ffffff', 0.75);
    const fill = ring(0.01, HOLD - 0.7, '#ffffff', 0.24);
    g.add(new T.Mesh(geo, solid), shadow, flag, edge, fill);
    g.visible = false;
    scene.add(g);
    return { g, flag, edge, fill };
  });
  return {
    show(on) { for (const p of list) p.g.visible = on; },
    update(sites, t) {
      sites.forEach((s, i) => {
        const p = list[i];
        p.flag.material.color.set(s.mine ? MINE : FOE);
        p.edge.material.color.set(s.mine ? '#ffb39c' : '#9fe3f0');
        p.fill.material.color.set(s.mine ? FOE : MINE);
        p.fill.scale.setScalar(Math.max(0.001, s.take / 100));
        const a = p.flag.geometry.attributes.position;
        for (let k = 0; k < a.count; k++) a.setZ(k, Math.round(Math.sin(a.getX(k) * 1.5 - t * 6 + i) * 3) / 3 * 0.12 * a.getX(k));
        a.needsUpdate = true;
      });
    },
  };
}
