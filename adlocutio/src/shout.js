import * as T from './three.js';

// 雄叫びの文字を、叫んだ隊の頭上に出す
export function createShouts(camera) {
  const box = document.getElementById('shouts');
  const pool = Array.from({ length: 5 }, () => {
    const el = document.createElement('b');
    el.hidden = true;
    box.append(el);
    return { el, u: null, life: 0 };
  });
  const v = new T.Vector3();
  let next = 0;
  return {
    add(u, power) {
      const s = pool[next++ % pool.length];
      Object.assign(s, { u, life: 1, power });
      s.el.textContent = power > 0.9 ? 'ウオオオーッ！' : power > 0.5 ? 'オオオーッ！' : 'オオッ！';
      s.el.style.fontSize = `${17 + power * 13}px`;
      s.el.hidden = false;
    },
    update(dt) {
      for (const s of pool) {
        if (s.life <= 0) continue;
        s.life -= dt / 1.5;
        v.set(s.u.x, 3.2 + (1 - s.life) * 1.2, s.u.z).project(camera);
        // 隊が画面の端へ流れても読めるよう、左右は画面内に留める
        const half = s.el.offsetWidth / 2 + 10;
        const x = Math.max(half, Math.min(innerWidth - half, (v.x + 1) * innerWidth / 2));
        // 上の号令文とも重ねない
        const y = Math.max(innerHeight * 0.25, 155, (1 - v.y) * innerHeight / 2);
        s.el.hidden = s.life <= 0 || v.z > 1;
        s.el.style.opacity = Math.min(1, s.life * 2.5);
        s.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1 + Math.max(0, s.life - 0.85) * 3})`;
      }
    },
    clear() { for (const s of pool) { s.life = 0; s.el.hidden = true; } },
  };
}
