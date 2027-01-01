import { EARLY, LATE, good, notes, period, inWindow } from './rhythm.js';
import { speechReady } from './speech.js';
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
    judge(quality, combo) {
      const j = $('judge');
      const text = { perfect: '見事', good: '良し', early: '早い', late: '遅い' }[quality];
      j.textContent = good(quality) && combo > 1 ? `${text} ${combo}連` : text;
      j.className = good(quality) ? '' : 'miss';
      void j.offsetWidth;
      j.classList.add('on');
      if (!good(quality)) return;
      const m = $('mark');
      m.classList.remove('hit');
      void m.offsetWidth;
      m.classList.add('hit');
    },
    beat(r) {
      // 2 拍ぶんの道のりを、印が枠まで流れる
      const step = ($('lane').clientWidth - 34) / 2;
      const px = step / period(r);
      $('zone').style.cssText = `right:${34 - LATE * px}px;width:${(EARLY + LATE) * px}px`;
      const dots = $('lane').querySelectorAll('s');
      notes(r).forEach((n, i) => {
        dots[i].style.transform = `translateX(${-n.left * step}px)`;
        dots[i].style.opacity = n.hit ? 0 : n.left < 0 ? 1 + n.left * 3 : Math.min(1, (2.1 - n.left) * 4);
      });
      document.body.classList.toggle('now', inWindow(r));
    },
    // 妨害の知らせ。残り時間の帯を添え、終わるまで出し続ける
    omen(now) {
      const o = $('omen');
      o.hidden = !now;
      if (!now) return;
      const [title, tip] = { arrows: ['矢の雨', '赤い輪を避けよ'], cry: ['敵の雄叫び', `拍で打ち返せ ${now.hits}/${now.need}`], waver: ['逃げ腰の隊', `${now.side}へ急ぎ、演説か拍で止めよ`] }[now.kind];
      o.children[0].textContent = title;
      o.children[1].textContent = tip;
      o.children[2].style.width = `${Math.max(0, now.left / now.total) * 100}%`;
    },
    tool(t) {
      for (const id of ['sword', 'banner']) $(id).setAttribute('aria-pressed', String(t === id));
    },
    update(b, x, r) {
      const ready = speechReady(b, r);
      for (const id of ['glory', 'home', 'pay']) $(id).disabled = !ready;
      const time = Math.ceil(b.time);
      $('time').textContent = Math.min(TIME_LIMIT, time);
      $('time').classList.toggle('low', time <= 15);
      $('count').textContent = goingCount(b);
      $('charge').hidden = !canCharge(b);
      $('me').style.left = `${Math.max(0, Math.min(1, x / LINE_HALF / 2 + 0.5)) * 100}%`;
      b.units.forEach((u, i) => {
        cells[i].style.setProperty('--m', u.morale.toFixed(2));
        cells[i].classList.toggle('go', u.going);
        cells[i].classList.toggle('flee', !!u.waver);
      });
    },
    result(s) {
      $('rLatin').textContent = s.latin;
      $('rName').textContent = s.name;
      $('rText').textContent = s.text;
      const rows = [['前進した隊', `${s.going} / ${s.total}`], ['響いた演説', `${s.right} / ${s.said}`], ['退けた妨害', `${s.beaten} / ${s.met}`], ['奪った拠点', `${s.taken} / 3`], ['破った敵', `${s.broken} / ${s.foes}`], ['残った兵力', `${s.left}%`], ['得点', s.points]];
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
