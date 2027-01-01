import * as T from './three.js';
import { ARROW } from './trouble.js';

const COUNT = 90;
const FLIGHT = 1.1;

// 矢の雨: 落ちる場所の予告の輪と、敵陣から弧を描いて刺さる矢
export function createVolley(scene) {
  const flat = (a, opacity) => {
    const m = new T.Mesh(new T.RingGeometry(a, ARROW.radius, 56).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff4a2e', transparent: true, opacity, depthWrite: false, fog: false }));
    m.visible = false;
    scene.add(m);
    return m;
  };
  const edge = flat(ARROW.radius - 0.45, 0.95);
  const fill = flat(0.01, 0.34);
  const arrows = new T.InstancedMesh(new T.BoxGeometry(0.06, 0.06, 1.3), new T.MeshBasicMaterial({ color: '#2b1a14' }), COUNT);
  arrows.frustumCulled = false;
  arrows.visible = false;
  scene.add(arrows);
  const seeds = Array.from({ length: COUNT }, () => {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * ARROW.radius;
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, lag: Math.random() * 0.3 };
  });
  const o = new T.Object3D();
  const spot = { x: 0, z: 0 };
  let left = 0;
  let stuck = 0;
  const hide = () => { edge.visible = fill.visible = arrows.visible = false; stuck = 0; };
  const path = (s, p, out) => out.set(spot.x + s.x, Math.sin(p * Math.PI) * 24 + (1 - p) * 2 + 0.35, spot.z + s.z - (1 - p) * 75);
  const here = new T.Vector3();
  const next = new T.Vector3();
  return {
    hide,
    update(dt, now) {
      const live = now?.kind === 'arrows';
      if (live) {
        spot.x = now.x;
        spot.z = now.z;
        left = now.left;
        stuck = 1.6;
      } else { left = 0; stuck -= dt; }
      edge.visible = fill.visible = live;
      arrows.visible = live ? left < FLIGHT : stuck > 0;
      if (live) {
        for (const m of [edge, fill]) m.position.set(spot.x, 0.11, spot.z);
        fill.scale.setScalar(Math.max(0.001, 1 - left / now.total));
      }
      if (!arrows.visible) return;
      seeds.forEach((s, i) => {
        const p = Math.max(0, Math.min(1, (FLIGHT - left - s.lag * (live ? 1 : 0)) / (FLIGHT - 0.3)));
        path(s, p, here);
        path(s, p + 0.02, next);
        o.position.copy(here);
        o.lookAt(next);
        o.updateMatrix();
        arrows.setMatrixAt(i, o.matrix);
      });
      arrows.instanceMatrix.needsUpdate = true;
    },
  };
}
