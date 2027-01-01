const $ = (id) => document.getElementById(id);

// 左右 steer、前後 drive はどちらも -1〜1。タッチとキーボードを同じ値にそろえる
export function createInput(on) {
  const riding = () => ['ride', 'charge', 'battle'].includes(document.body.dataset.phase);
  const keys = new Set();
  const pad = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  const area = $('touch');
  const stick = $('stick');
  const knob = stick.firstElementChild;
  const clamp = (v) => Math.max(-1, Math.min(1, v));

  area.addEventListener('pointerdown', (e) => {
    if (pad.id !== null) return;
    Object.assign(pad, { id: e.pointerId, ox: e.clientX, oy: e.clientY, moved: false });
    area.setPointerCapture(e.pointerId);
    stick.style.left = `${e.clientX}px`;
    stick.style.top = `${e.clientY}px`;
    knob.style.transform = '';
  });
  area.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pad.id) return;
    // 少し動くまではタップとみなし、目標の指定と馬の操作を区別する
    if (!pad.moved && Math.hypot(e.clientX - pad.ox, e.clientY - pad.oy) < 9) return;
    pad.moved = true;
    stick.hidden = !riding();
    pad.x = clamp((e.clientX - pad.ox) / 52);
    pad.y = clamp((pad.oy - e.clientY) / 52);
    knob.style.transform = `translate(${pad.x * 40}px,${-pad.y * 40}px)`;
  });
  const release = (e) => {
    if (e && e.pointerId !== pad.id) return;
    if (e?.type === 'pointerup' && !pad.moved) on.tap(e.clientX, e.clientY);
    Object.assign(pad, { id: null, x: 0, y: 0 });
    stick.hidden = true;
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(n, release);

  const tap = { sword: on.sword, banner: on.banner, turn: on.turn, charge: on.charge, push: on.push, follow: on.follow, wall: on.wall, glory: on.glory, home: on.home, pay: on.pay, skip: on.skip };
  // click を待つと反応が鈍いので押した瞬間に反応させ、キーボード操作の click(detail 0)だけ別に受ける
  for (const [id, fn] of Object.entries(tap)) {
    $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
    $(id).addEventListener('click', (e) => { if (e.detail === 0) fn(); });
  }
  const map = { 1: on.sword, 2: on.banner, ' ': on.turn, q: on.glory, w: on.home, e: on.pay };
  addEventListener('keydown', (e) => {
    if (!riding()) return;
    if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); return; }
    if (e.repeat || e.target.closest?.('button')) return;
    if (document.body.dataset.phase === 'battle') {
      const act = { 1: on.push, 2: on.follow, 3: on.wall }[e.key];
      if (act) { e.preventDefault(); act(); }
    } else if (e.key === 'Enter') on.charge();
    else if (map[e.key]) { e.preventDefault(); map[e.key](); }
  });
  addEventListener('keyup', (e) => keys.delete(e.key));
  addEventListener('blur', () => { keys.clear(); release(); });
  addEventListener('contextmenu', (e) => e.preventDefault());

  const key = (k) => (keys.has(k) ? 1 : 0);
  return {
    get steer() { return clamp(pad.x + key('ArrowRight') - key('ArrowLeft')); },
    get drive() { return clamp(pad.y + key('ArrowUp') - key('ArrowDown')); },
    release,
  };
}
