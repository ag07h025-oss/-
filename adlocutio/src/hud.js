import { KINDS, LINE_HALF, TIME_LIMIT, canCharge, goingCount } from './battle.js';

const $ = (id) => document.getElementById(id);

export function createHud(units) {
  const cells = units.map((u) => {
    const s = document.createElement('s');
    s.style.setProperty('--c', KINDS[u.kind].color);
    $(u.row ? 'rear' : 'front').append(s);
    return s;
  });
  return {
    phase(p) { document.body.dataset.phase = p; },
    call(text) {
      const c = $('call');
      c.textContent = text;
      c.classList.remove('on');
      void c.offsetWidth;
      c.classList.add('on');
    },
    tool(t) {
      for (const id of ['sword', 'banner']) $(id).setAttribute('aria-pressed', String(t === id));
    },
    update(b, x) {
      const time = Math.ceil(b.time);
      $('time').textContent = Math.min(TIME_LIMIT, time);
      $('time').classList.toggle('low', time <= 15);
      $('count').textContent = goingCount(b);
      $('charge').hidden = !canCharge(b);
      $('me').style.left = `${Math.max(0, Math.min(1, x / LINE_HALF / 2 + 0.5)) * 100}%`;
      b.units.forEach((u, i) => {
        cells[i].style.setProperty('--m', u.morale.toFixed(2));
        cells[i].classList.toggle('go', u.going);
      });
    },
    result(s) {
      $('rLatin').textContent = s.latin;
      $('rName').textContent = s.name;
      $('rText').textContent = s.text;
      const rows = [['前進した隊', `${s.going} / ${s.total}`], ['足並み', `${s.order}%`], ['残り時間', `${s.time}秒`], ['得点', s.points]];
      $('rRows').replaceChildren(...rows.map(([k, v]) => {
        const d = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = k;
        dd.textContent = v;
        d.append(dt, dd);
        return d;
      }));
      $('result').hidden = false;
    },
    hideResult() { $('result').hidden = true; },
  };
}
