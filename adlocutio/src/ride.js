import { laneZ, LINE_HALF, CHARGE_TIME, CLASH_Z } from './battle.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// heading は 0 が +x(右)、-π/2 が敵側(-z)、-π が -x(左)。
// この範囲だけで扱うと、折り返しは必ず敵側を回り、角度の回り込み処理も要らない
export const createRide = () => ({ x: -LINE_HALF - 6, z: -5, heading: 0, dir: 1, speed: 3, turn: 0, tool: null, z0: 0, h0: 0 });

export function reverse(r) { r.dir *= -1; }

export function ride(r, b, input, dt) {
  const old = r.heading;
  if (b.charging) {
    const p = Math.min(1, b.charging / CHARGE_TIME);
    r.heading += (-Math.PI / 2 - r.heading) * Math.min(1, dt * 3);
    r.z = r.z0 + (CLASH_Z - 7 - r.z0) * p ** 0.75;
    r.x += (-r.x * 0.55 + Math.cos(r.heading) * 8) * dt;
    r.speed += (14 - r.speed) * Math.min(1, dt * 2);
    r.turn = clamp((r.heading - old) / dt, -1, 1);
    return;
  }
  if (r.x > LINE_HALF + 8) r.dir = -1;
  if (r.x < -LINE_HALF - 8) r.dir = 1;
  const want = 11 + (input.drive > 0 ? input.drive * 5 : input.drive * 6);
  r.speed += (want - r.speed) * Math.min(1, dt * 1.8);
  let goal = r.dir > 0 ? 0 : -Math.PI;
  if (Math.abs(input.steer) > 0.12) goal += input.steer * 0.8;
  else goal += clamp((laneZ(b, r.x + r.dir * 7) - r.z) * 0.09, -0.6, 0.6) * r.dir;
  r.heading += clamp((goal - r.heading) * 4, -2.3, 2.3) * dt;
  r.turn = clamp((r.heading - old) / dt / 2, -1, 1);
  r.x += Math.cos(r.heading) * r.speed * dt;
  r.z = clamp(r.z + Math.sin(r.heading) * r.speed * dt, -70, 26);
}
