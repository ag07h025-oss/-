import { laneZ, LINE_HALF } from './battle.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// heading は 0 が +x(右)、-π/2 が敵側(-z)、-π が -x(左)。
// この範囲だけで扱うと、折り返しは必ず敵側を回り、角度の回り込み処理も要らない
export const createRide = () => ({ x: -LINE_HALF - 6, z: -5, heading: 0, dir: 1, speed: 3, turn: 0, tool: null, pump: 0, stun: 0 });

export function reverse(r) { r.dir *= -1; }

export function ride(r, b, input, dt) {
  const old = r.heading;
  if (b.charging) {
    // 隊列の数歩前に付き、軍と同じ速さで進む。左右と前後の微調整は操作に任せる
    const going = b.units.filter((u) => u.going);
    const lead = going.some((u) => !u.row) ? going.filter((u) => !u.row) : going;
    // 全軍の平均ではなく、すぐ後ろの隊を基準にする。隊列が乱れていても将だけが突出しない
    let front = 0;
    let near = 0;
    for (const u of lead) {
      const k = Math.exp(-(((u.x - r.x) / 10) ** 2)) + 1e-9;
      front += u.z * k;
      near += k;
    }
    front /= near;
    const was = r.z;
    r.z += clamp(front - 3.5 - input.drive * 2 - r.z, -24 * dt, 24 * dt);
    r.heading += clamp((-Math.PI / 2 + input.steer * 0.6 - r.heading) * 4, -3, 3) * dt;
    r.x = clamp(r.x + Math.cos(r.heading) * 12 * dt, -LINE_HALF, LINE_HALF);
    r.speed += (Math.max(4, Math.abs(r.z - was) / dt) - r.speed) * Math.min(1, dt * 4);
    r.turn = clamp((r.heading - old) / dt, -1, 1);
    return;
  }
  if (r.x > LINE_HALF + 8) r.dir = -1;
  if (r.x < -LINE_HALF - 8) r.dir = 1;
  r.stun = Math.max(0, r.stun - dt);
  const want = r.stun ? 1.5 : 11 + (input.drive > 0 ? input.drive * 5 : input.drive * 6);
  r.speed += (want - r.speed) * Math.min(1, dt * (r.stun ? 8 : 1.8));
  let goal = r.dir > 0 ? 0 : -Math.PI;
  if (Math.abs(input.steer) > 0.12) goal += input.steer * 0.8;
  else goal += clamp((laneZ(b, r.x + r.dir * 7) - r.z) * 0.09, -0.6, 0.6) * r.dir;
  r.heading += clamp((goal - r.heading) * 4, -2.3, 2.3) * dt;
  r.turn = clamp((r.heading - old) / dt / 2, -1, 1);
  r.x += Math.cos(r.heading) * r.speed * dt;
  r.z = clamp(r.z + Math.sin(r.heading) * r.speed * dt, -70, 26);
}

// 会戦中は画面の向きのまま自由に動かせる
export function roam(r, input, dt) {
  const l = Math.hypot(input.steer, input.drive);
  const want = l > 0.15 ? Math.min(1, l) * 20 : 0;
  r.speed += (want - r.speed) * Math.min(1, dt * 4);
  r.turn = 0;
  if (want) {
    const d = Math.atan2(-input.drive, input.steer) - r.heading;
    const turn = Math.atan2(Math.sin(d), Math.cos(d));
    r.heading += clamp(turn * 6, -5, 5) * dt;
    r.turn = clamp(turn, -1, 1);
  }
  r.x = clamp(r.x + Math.cos(r.heading) * r.speed * dt, -90, 90);
  r.z = clamp(r.z + Math.sin(r.heading) * r.speed * dt, -186, -52);
}
