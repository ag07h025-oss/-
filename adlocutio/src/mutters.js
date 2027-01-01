import * as T from './three.js';
import { listeners } from './speech.js';

// 兵のつぶやきの吹き出し。次に声が届く隊だけを大きく示す
export function createMutters(camera) {
  const box = document.getElementById('mutters');
  const pool = Array.from({ length: 3 }, () => {
    const el = document.createElement('p');
    el.hidden = true;
    box.append(el);
    return el;
  });
  const v = new T.Vector3();
  return {
    clear() { for (const el of pool) el.hidden = true; },
    update(b, rider) {
      const near = listeners(b, rider)[0];
      const list = [near, ...listeners(b, rider, 46).filter((u) => u !== near)].slice(0, 3);
      const floor = innerHeight * (innerHeight < 520 ? 0.47 : 0.3);
      const used = [];
      pool.forEach((el, i) => {
        const u = list[i];
        if (u) v.set(u.x, 3.4, u.z).project(camera);
        el.hidden = !u || v.z > 1 || (i > 0 && Math.abs(v.x) > 1);
        if (el.hidden) return;
        if (el.textContent !== u.mutter) el.textContent = u.mutter;
        el.className = u === near ? 'near' : '';
        const half = el.offsetWidth / 2 + 10;
        const x = Math.max(half, Math.min(innerWidth - half, (v.x + 1) * innerWidth / 2));
        let y = Math.max(floor, (1 - v.y) * innerHeight / 2);
        // 吹き出しどうしが重なるときは上へ逃がし、場所がなければ遠いほうを隠す
        for (const p of used) if (Math.abs(p.x - x) < p.half + half && Math.abs(p.y - y) < 38) y = p.y - 38;
        if (y < floor - 42) { el.hidden = true; return; }
        used.push({ x, y, half });
        el.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
      });
    },
  };
}
