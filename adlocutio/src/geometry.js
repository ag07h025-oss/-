import * as T from './three.js';

// 円柱状の断面をつないで、馬の胴や首のような滑らかな形を作る。sections: [y, z, rx, ry]
export function loft(sections, seg = 10, x = 0) {
  const pos = [];
  const idx = [];
  sections.forEach(([y, z, rx, ry], i) => {
    const a = sections[Math.max(0, i - 1)];
    const c = sections[Math.min(sections.length - 1, i + 1)];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    const ty = (c[0] - a[0]) / l;
    const tz = (c[1] - a[1]) / l;
    for (let j = 0; j < seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      pos.push(x + Math.cos(t) * rx, y - Math.sin(t) * ry * tz, z + Math.sin(t) * ry * ty);
    }
  });
  const n = sections.length;
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  }
  for (let j = 1; j < seg - 1; j++) {
    idx.push(0, j, j + 1);
    const e = (n - 1) * seg;
    idx.push(e, e + j + 1, e + j);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 色と部位番号を頂点に焼き込み、1 つのジオメトリにまとめる
export function merge(parts) {
  const pos = [];
  const col = [];
  const part = [];
  const c = new T.Color();
  for (const [geo, color, id = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    c.set(color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      col.push(c.r, c.g, c.b);
      part.push(id);
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  out.setAttribute('aPart', new T.Float32BufferAttribute(part, 1));
  out.computeVertexNormals();
  return out;
}

export const SUN = new T.Vector3(-0.5, 0.42, -0.9).normalize();
export const shadowColor = new T.Color('#4a3f2c');

// 影は地面へ押しつぶした不透明の形で描く。シャドウマップよりスマホで軽く、重なっても濃くならない
export function shadowMaterial(patch) {
  const m = new T.MeshBasicMaterial({ side: T.DoubleSide });
  m.color = shadowColor;
  m.onBeforeCompile = (s) => {
    patch?.(s);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelMatrix * mvPosition;
      mvPosition.xz -= vec2(${(SUN.x / SUN.y).toFixed(3)}, ${(SUN.z / SUN.y).toFixed(3)}) * max(mvPosition.y, 0.0);
      mvPosition.y = 0.03;
      mvPosition = viewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
}
