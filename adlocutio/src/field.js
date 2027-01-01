import * as T from './three.js';
import { KINDS } from './battle.js';
import { strength, FIGHT_TIME, AURA } from './skirmish.js';

const $ = (id) => document.getElementById(id);
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII'];
const KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

// 会戦の盤面: 隊の札、選択の輪、攻撃目標への矢印、将の影響範囲
export function createField(scene, camera) {
  const flat = (geo, color, opacity) => {
    const m = new T.Mesh(geo.rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, side: T.DoubleSide }));
    m.visible = false;
    scene.add(m);
    return m;
  };
  const ring = flat(new T.RingGeometry(8.3, 9, 48), '#ffd887', 0.95);
  const aura = flat(new T.RingGeometry(AURA - 0.5, AURA, 64), '#fff6e6', 0.55);
  const shape = new T.Shape([[-0.55, 0], [-0.55, 0.8], [-1.5, 0.8], [0, 1], [1.5, 0.8], [0.55, 0.8], [0.55, 0]].map(([x, y]) => new T.Vector2(x, y)));
  const arrow = flat(new T.ShapeGeometry(shape), '#ffd887', 0.8);
  for (const m of [ring, aura, arrow]) m.position.y = 0.12;
  for (let i = 0; i < 5; i++) $('pips').append(document.createElement('i'));

  let tags = new Map();
  let picked = null;
  const v = new T.Vector3();
  const center = (u) => v.set(u.x + Math.sin(u.face) * 2.2, 0, u.z + Math.cos(u.face) * 2.2);
  const usable = (u) => u && u.str > 0 && !u.routed;
  const name = (u) => (u.foe ? `敵${KANJI[u.id]}番隊` : `第${ROMAN[u.id]}隊`);

  return {
    get picked() { return usable(picked) ? picked : null; },
    name,
    news(text) {
      const n = $('news');
      n.textContent = text;
      n.classList.remove('on');
      void n.offsetWidth;
      n.classList.add('on');
    },
    open(f, x) {
      tags = new Map();
      $('tags').replaceChildren(...[...f.own, ...f.foes].map((u) => {
        const d = document.createElement('div');
        d.textContent = u.foe ? KANJI[u.id] : ROMAN[u.id];
        d.style.setProperty('--c', u.foe ? '#245965' : KINDS[u.kind].color === '#d99a3a' ? '#9a6213' : KINDS[u.kind].color);
        tags.set(u, { el: d, x: 0, y: 0 });
        return d;
      }));
      picked = [...f.own].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0] || null;
      $('tip').classList.remove('off');
    },
    close() {
      $('tags').replaceChildren();
      tags.clear();
      ring.visible = aura.visible = arrow.visible = false;
    },
    // 指の近くの隊を返す。札が小さくても押しやすいよう範囲で拾う
    at(x, y) {
      let best = null;
      let low = 46;
      for (const [u, t] of tags) {
        const d = usable(u) ? Math.hypot(t.x - x, t.y - 12 - y) : Infinity;
        if (d < low) { low = d; best = u; }
      }
      return best;
    },
    pick(u) { picked = u; },
    next(f) {
      const list = f.own.filter(usable);
      if (list.length) picked = list[(list.indexOf(picked) + 1) % list.length];
    },
    update(f, general) {
      const w = innerWidth;
      const h = innerHeight;
      if (!usable(picked) && !f.over) picked = [...f.own].filter(usable).sort((a, b) => Math.hypot(a.x - general.x, a.z - general.z) - Math.hypot(b.x - general.x, b.z - general.z))[0] || null;
      const aim = picked && (picked.order || picked.target);
      for (const [u, t] of tags) {
        center(u).setY(3.5).project(camera);
        t.x = (v.x + 1) * w / 2;
        t.y = (1 - v.y) * h / 2;
        t.el.hidden = !usable(u) || v.z > 1;
        t.el.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px)`;
        t.el.style.setProperty('--s', u.str.toFixed(0));
        t.el.className = [u === picked && 'sel', u === aim && 'aim', u.buff].filter(Boolean).join(' ');
      }
      ring.visible = !!picked;
      arrow.visible = !!aim && !picked?.engaged;
      if (picked) {
        center(picked);
        ring.position.x = v.x;
        ring.position.z = v.z;
      }
      if (arrow.visible) {
        const dx = aim.x - picked.x;
        const dz = aim.z - picked.z;
        arrow.position.x = picked.x;
        arrow.position.z = picked.z;
        arrow.rotation.y = Math.atan2(-dx, -dz);
        arrow.scale.z = Math.max(1, Math.hypot(dx, dz) - 2);
      }
      aura.visible = true;
      aura.position.x = general.x;
      aura.position.z = general.z;
      const own = strength(f.own);
      const foe = strength(f.foes);
      $('ownLeft').textContent = Math.round(own * 5);
      $('foeLeft').textContent = Math.round(foe * 5);
      $('scale').firstElementChild.style.width = `${(own / (own + foe || 1)) * 100}%`;
      $('sun').textContent = `残り ${Math.ceil(f.time)}秒`;
      $('tip').classList.toggle('off', f.time < FIGHT_TIME - 8);
      $('who').textContent = picked ? `${name(picked)} ${KINDS[picked.kind].name}` : '';
      [...$('pips').children].forEach((p, i) => p.classList.toggle('on', f.points >= i + 1));
      $('push').disabled = $('wall').disabled = f.points < 1 || !picked || !!f.over;
    },
  };
}
