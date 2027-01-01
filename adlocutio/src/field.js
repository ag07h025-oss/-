import * as T from './three.js';
import { KINDS } from './battle.js';
import { strength, alive, FIGHT_TIME, AURA, SITES } from './skirmish.js';
import { createForts } from './forts.js';

const $ = (id) => document.getElementById(id);
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII'];
const KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const TASK = { follow: '続', hold: '守' };
// ミニ地図に映す範囲(m)
const MAP = { x: 78, top: -192, bottom: -44 };

// 会戦の盤面: 隊と拠点の札、将の声の輪、ミニ地図
export function createField(scene, camera) {
  const aura = new T.Mesh(new T.RingGeometry(AURA - 0.6, AURA, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
  aura.position.y = 0.12;
  aura.visible = false;
  scene.add(aura);
  const forts = createForts(scene);

  let tags = new Map();
  let goal = null;
  let shown = 0;
  const v = new T.Vector3();
  const name = (u) => (u.foe ? `敵${KANJI[u.id]}番隊` : `第${ROMAN[u.id]}隊`);
  const map = $('map');
  const g = map.getContext('2d');

  function drawMap(f, general) {
    const w = map.width;
    const h = map.height;
    const px = (o) => [(o.x / MAP.x / 2 + 0.5) * w, ((o.z - MAP.top) / (MAP.bottom - MAP.top)) * h];
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#2a1512c9';
    g.fillRect(0, 0, w, h);
    for (const s of f.sites) {
      const [x, y] = px(s);
      const r = s.main ? 15 : 11;
      g.fillStyle = s.mine ? '#c5301f' : '#2f7f90';
      g.fillRect(x - r, y - r, r * 2, r * 2);
      g.strokeStyle = s.take > 5 && Math.floor(f.time * 4) % 2 ? '#ffffff' : '#f0c368';
      g.lineWidth = s.main ? 4 : 2;
      g.strokeRect(x - r, y - r, r * 2, r * 2);
    }
    for (const u of [...f.foes, ...f.own]) {
      if (!alive(u)) continue;
      const [x, y] = px(u);
      g.fillStyle = u.foe ? '#8fe0f0' : '#ff8d70';
      g.fillRect(x - 5, y - 4, 10, 8);
    }
    const [x, y] = px(general);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y, 6, 0, 7);
    g.fill();
    g.strokeStyle = '#ffe3a0';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, (AURA / MAP.x / 2) * w, 0, 7);
    g.stroke();
  }

  return {
    name,
    news(text) {
      const n = $('news');
      n.textContent = text;
      n.classList.remove('on');
      void n.offsetWidth;
      n.classList.add('on');
    },
    open(f) {
      tags = new Map();
      goal = null;
      const make = (o, text, color, cls = '') => {
        const d = document.createElement('div');
        d.textContent = text;
        d.style.setProperty('--c', color);
        tags.set(o, { el: d, x: 0, y: 0, cls });
        return d;
      };
      $('tags').replaceChildren(
        ...f.sites.map((s) => make(s, SITES.find((p) => p.id === s.id).name, '#2a1512', 'site')),
        ...[...f.own, ...f.foes].map((u) => make(u, u.foe ? KANJI[u.id] : ROMAN[u.id], u.foe ? '#245965' : u.kind === 'recruit' ? '#9a6213' : KINDS[u.kind].color)),
      );
      forts.show(true);
      $('tip').classList.remove('off');
    },
    close() {
      $('tags').replaceChildren();
      tags.clear();
      aura.visible = false;
      forts.show(false);
    },
    // 指の近くの敵か拠点を返す。札が小さくても押しやすいよう範囲で拾う
    at(x, y) {
      let best = null;
      let low = 48;
      for (const [o, t] of tags) {
        if (t.el.hidden || !(t.cls || o.foe)) continue;
        const d = Math.hypot(t.x - x, t.y - 12 - y);
        if (d < low) { low = d; best = o; }
      }
      return best;
    },
    aim(o) { goal = o; shown = 2.5; },
    update(f, general, dt, t) {
      shown -= dt;
      const w = innerWidth;
      const h = innerHeight;
      let reached = 0;
      for (const [o, tag] of tags) {
        const site = tag.cls;
        // 札は隊の後ろ側に置き、ぶつかり合う敵味方の札が重ならないようにする
        if (site) v.set(o.x, 11.5, o.z);
        else v.set(o.x + Math.sin(o.face) * 4, 3.5, o.z + Math.cos(o.face) * 4);
        v.project(camera);
        tag.x = (v.x + 1) * w / 2;
        tag.y = (1 - v.y) * h / 2;
        if (site) {
          // 遠い拠点は画面の端に札を留め、方角を示しつつ目標に選べるようにする
          tag.x = Math.max(54, Math.min(w - 150, tag.x));
          tag.y = Math.max(h < 520 ? 112 : 142, Math.min(h - (h < 520 ? 110 : 190), tag.y));
        }
        const gone = (!site && !alive(o)) || v.z > 1 || tag.x < -40 || tag.x > w + 40;
        if (tag.el.hidden !== gone) tag.el.hidden = gone;
        const led = !site && !o.foe && !f.down && alive(o) && Math.hypot(o.x - general.x, o.z - general.z) < AURA;
        if (led) reached += 1;
        if (gone) continue;
        tag.el.style.transform = `translate(${tag.x.toFixed(1)}px,${tag.y.toFixed(1)}px)`;
        tag.el.style.setProperty('--s', site ? o.take.toFixed(0) : o.str.toFixed(0));
        tag.el.className = [tag.cls, site && (o.mine ? 'mine' : 'foe'), led && 'led', o === goal && shown > 0 && 'aim', o.buff === 'push' && 'push'].filter(Boolean).join(' ');
        if (!site && !o.foe) tag.el.dataset.task = TASK[o.task.type] || '攻';
      }
      aura.visible = !f.down;
      aura.position.x = general.x;
      aura.position.z = general.z;
      forts.update(f.sites, t);
      drawMap(f, general);
      const own = strength(f.own);
      const foe = strength(f.foes);
      $('ownLeft').textContent = Math.round(own * 5);
      $('foeLeft').textContent = Math.round(foe * 5);
      $('scale').firstElementChild.style.width = `${(own / (own + foe || 1)) * 100}%`;
      $('sun').textContent = `日没まで ${Math.ceil(f.time)}秒`;
      $('tip').classList.toggle('off', f.time < FIGHT_TIME - 9);
      $('who').textContent = f.down ? '将、負傷。手当て中' : reached ? `声の届く隊 ${reached}` : '声の届く隊なし';
      $('hp').style.setProperty('--h', f.hp.toFixed(0));
      $('hp').classList.toggle('low', f.hp < 45);
      for (const id of ['follow', 'push', 'wall']) $(id).disabled = !reached || !!f.over;
    },
  };
}
