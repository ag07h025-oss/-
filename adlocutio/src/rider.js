import * as T from './three.js';
import { loft, shadowMaterial } from './geometry.js';

const mat = (color, flat) => new T.MeshLambertMaterial({ color, side: T.DoubleSide, flatShading: !!flat });
const M = {
  coat: mat('#eee7db'), dark: mat('#8c8177'), hoof: mat('#3b3029'), red: mat('#b5221a'), bronze: mat('#cf9a45', true),
  gold: mat('#f1c765', true), skin: mat('#c48b66'), leather: mat('#5b3420'), steel: mat('#f4f6f4', true), wood: mat('#7d5831'), white: mat('#efe3cc'),
};
const shade = shadowMaterial();

function add(parent, geo, material) {
  const m = new T.Mesh(geo, material);
  const s = new T.Mesh(geo, shade);
  m.frustumCulled = s.frustumCulled = false;
  m.add(s);
  parent.add(m);
  return m;
}
function joint(parent, x, y, z) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function createRider(scene) {
  const root = new T.Group();
  scene.add(root);
  const body = joint(root, 0, 0, 0);

  add(body, loft([[1.36, 1.0, 0.06, 0.08], [1.38, 0.92, 0.22, 0.24], [1.36, 0.62, 0.33, 0.36], [1.29, 0.15, 0.32, 0.36], [1.28, -0.3, 0.3, 0.37], [1.33, -0.68, 0.27, 0.35], [1.38, -0.92, 0.14, 0.2]], 14), M.coat);
  const neck = joint(body, 0, 1.45, -0.68);
  add(neck, loft([[-0.12, 0.1, 0.2, 0.34], [0.2, -0.14, 0.16, 0.27], [0.5, -0.36, 0.12, 0.2], [0.72, -0.5, 0.1, 0.15]], 12), M.coat);
  add(neck, loft([[0.1, 0.3, 0.035, 0.1], [0.42, 0.02, 0.05, 0.13], [0.72, -0.24, 0.05, 0.13], [0.86, -0.46, 0.03, 0.07]], 6), M.dark);
  const head = joint(neck, 0, 0.72, -0.48);
  add(head, loft([[0.06, 0.06, 0.08, 0.1], [0.04, -0.08, 0.115, 0.16], [-0.1, -0.26, 0.095, 0.13], [-0.27, -0.46, 0.065, 0.085], [-0.34, -0.54, 0.06, 0.07]], 10), M.coat);
  for (const s of [-1, 1]) {
    add(head, new T.ConeGeometry(0.045, 0.17, 5).translate(s * 0.07, 0.24, 0), M.coat);
    add(head, new T.SphereGeometry(0.022, 6, 4).translate(s * 0.108, 0.02, -0.14), M.hoof);
  }
  add(head, loft([[-0.2, -0.38, 0.085, 0.11], [-0.22, -0.41, 0.085, 0.11]], 10), M.red);
  add(head, loft([[0.05, -0.1, 0.122, 0.168], [0.03, -0.13, 0.12, 0.165]], 10), M.red);
  // 胸帯と金のメダル
  add(body, loft([[1.34, -0.6, 0.292, 0.37], [1.35, -0.68, 0.282, 0.36]], 14), M.red);
  add(body, new T.SphereGeometry(0.08, 8, 6).scale(1, 1, 0.5).translate(0, 1.32, -0.97), M.gold);

  const tail = joint(body, 0, 1.5, 0.95);
  add(tail, loft([[0, 0, 0.05, 0.05], [0, 0.18, 0.08, 0.09], [-0.25, 0.38, 0.1, 0.11], [-0.62, 0.48, 0.07, 0.08], [-0.85, 0.5, 0.01, 0.01]], 7), M.dark);

  const legs = [[-0.17, -0.66, 0], [0.17, -0.66, 0.5], [-0.18, 0.7, 2.9], [0.18, 0.7, 3.4]].map(([x, z, phase]) => {
    const hind = z > 0;
    const hip = joint(body, x, 1.22, z);
    add(hip, loft([[0.16, 0, 0.13, hind ? 0.25 : 0.17], [-0.2, 0, 0.1, 0.14], [-0.56, 0, 0.065, 0.075]], 8), M.coat);
    const knee = joint(hip, 0, -0.55, 0);
    add(knee, loft([[0.04, 0, 0.065, 0.075], [-0.3, 0, 0.045, 0.05], [-0.5, 0, 0.055, 0.06]], 7), M.coat);
    add(knee, new T.CylinderGeometry(0.06, 0.085, 0.13, 8).translate(0, -0.58, -0.02), M.hoof);
    return { hip, knee, phase, hind };
  });

  // 鞍。鐙はまだなく、四本の角で体を支える
  add(body, new T.BoxGeometry(0.74, 0.03, 0.8).translate(0, 1.64, 0.1), M.red);
  for (const s of [-1, 1]) {
    add(body, new T.BoxGeometry(0.03, 0.55, 0.8).translate(s * 0.365, 1.38, 0.1), M.red);
    add(body, new T.BoxGeometry(0.04, 0.05, 0.82).translate(s * 0.37, 1.12, 0.1), M.gold);
    for (const z of [-0.2, 0.36]) add(body, new T.ConeGeometry(0.06, 0.24, 6).translate(s * 0.2, 1.76, z), M.leather);
  }

  const man = joint(body, 0, 1.68, 0.08);
  add(man, loft([[0, 0, 0.2, 0.17], [0.2, 0, 0.17, 0.14], [0.45, -0.01, 0.24, 0.17], [0.58, 0, 0.2, 0.13], [0.64, 0, 0.08, 0.08]], 12), M.bronze);
  add(man, loft([[0.19, 0, 0.18, 0.15], [0.14, 0, 0.19, 0.16]], 12), M.gold);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    add(man, new T.BoxGeometry(0.085, 0.26, 0.02).translate(0, -0.1, 0.22).rotateX(-0.25).rotateY(a), i % 2 ? M.white : M.red);
  }
  for (const s of [-1, 1]) {
    const thigh = joint(man, s * 0.16, 0, -0.02);
    thigh.rotation.set(0.75, 0, s * 0.42);
    add(thigh, loft([[0, 0, 0.11, 0.12], [-0.45, 0, 0.08, 0.09]], 8), M.skin);
    const shin = joint(thigh, 0, -0.43, 0);
    shin.rotation.set(-1.0, 0, -s * 0.3);
    add(shin, loft([[0, 0, 0.075, 0.085], [-0.2, 0.01, 0.075, 0.085], [-0.42, 0, 0.05, 0.055]], 8), M.bronze);
    add(shin, new T.BoxGeometry(0.1, 0.07, 0.26).translate(0, -0.45, -0.06), M.leather);
    add(man, new T.SphereGeometry(0.12, 8, 6).scale(1, 0.8, 1).translate(s * 0.24, 0.54, 0), M.gold);
  }
  const face = joint(man, 0, 0.76, -0.01);
  add(face, new T.SphereGeometry(0.115, 10, 8).scale(0.9, 1.1, 1), M.skin);
  add(face, new T.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52).translate(0, 0.03, 0.01), M.gold);
  add(face, new T.BoxGeometry(0.26, 0.02, 0.1).translate(0, 0.02, 0.15), M.gold);
  const crest = new T.Shape();
  crest.absarc(0, 0, 0.32, -0.25, Math.PI * 0.72);
  crest.absarc(0, 0, 0.16, Math.PI * 0.72, -0.25, true);
  add(face, new T.ExtrudeGeometry(crest, { depth: 0.07, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.035).rotateY(-Math.PI / 2).translate(0, 0.02, 0), M.red);

  const left = joint(man, -0.25, 0.52, 0);
  left.rotation.set(0.75, 0, 0.1);
  add(left, loft([[0, 0, 0.065, 0.07], [-0.3, 0, 0.05, 0.055], [-0.52, -0.05, 0.045, 0.05]], 8), M.skin);

  const arm = joint(man, 0.25, 0.52, 0);
  add(arm, loft([[0, 0, 0.07, 0.075], [-0.28, 0, 0.055, 0.06]], 8), M.skin);
  const fore = joint(arm, 0, -0.28, 0);
  add(fore, loft([[0, 0, 0.055, 0.06], [-0.26, 0, 0.042, 0.045]], 8), M.skin);
  add(fore, new T.SphereGeometry(0.055, 8, 6).translate(0, -0.29, 0), M.skin);
  // 手首を分けておき、腕の角度によらず剣と旗を立てられるようにする
  const grip = joint(fore, 0, -0.29, 0);
  const sword = joint(grip, 0, 0, 0);
  add(sword, new T.BoxGeometry(0.075, 0.78, 0.018).translate(0, 0.5, 0), M.steel);
  add(sword, new T.ConeGeometry(0.053, 0.16, 4).rotateY(Math.PI / 4).scale(1, 1, 0.35).translate(0, 0.97, 0), M.steel);
  add(sword, new T.BoxGeometry(0.2, 0.05, 0.07).translate(0, 0.1, 0), M.gold);
  add(sword, new T.SphereGeometry(0.05, 8, 6).translate(0, -0.1, 0), M.gold);
  const banner = joint(grip, 0, 0, 0);
  add(banner, new T.CylinderGeometry(0.026, 0.026, 3, 6).translate(0, 0.85, 0), M.wood);
  add(banner, new T.CylinderGeometry(0.022, 0.022, 1.15, 6).rotateZ(Math.PI / 2).translate(0, 2.1, 0), M.gold);
  add(banner, new T.ConeGeometry(0.08, 0.32, 4).translate(0, 2.5, 0), M.gold);

  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#b01f17';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#f2c766';
  g.lineWidth = 9;
  g.strokeRect(14, 14, 228, 228);
  g.fillStyle = '#f2c766';
  g.font = '600 72px Cinzel, Georgia, serif';
  g.textAlign = 'center';
  g.fillText('SPQR', 128, 152);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  const clothGeo = new T.PlaneGeometry(1.1, 1.05, 8, 8).translate(0, 1.56, 0);
  add(banner, clothGeo, new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide }));
  const clothRest = clothGeo.attributes.position.array.slice();

  const capeGeo = new T.PlaneGeometry(1, 1, 8, 10);
  add(man, capeGeo, M.red);

  let gait = 0;
  let raised = 0;
  let shown = 'sword';
  sword.visible = true;
  banner.visible = false;

  return {
    root,
    get gait() { return gait; },
    update(dt, t, { x, z, heading, speed, turn, tool, pump: thrust }) {
      const k = Math.min(1, speed / 11);
      gait += dt * (4 + speed * 0.72);
      root.position.set(x, 0, z);
      root.rotation.y = -heading - Math.PI / 2;
      body.rotation.z += (-turn * 0.16 - body.rotation.z) * Math.min(1, dt * 5);
      body.rotation.x = Math.sin(gait + 0.6) * 0.07 * k;
      body.position.y = Math.sin(gait * 1 + 1.9) * 0.09 * k;
      neck.rotation.x = Math.sin(gait + 2.2) * 0.12 * k - 0.1 * k;
      head.rotation.x = -Math.sin(gait + 2.2) * 0.1 * k;
      tail.rotation.x = 0.35 * k + Math.sin(gait) * 0.14;
      tail.rotation.y = Math.sin(t * 2.3) * 0.16;
      for (const l of legs) {
        const p = gait + l.phase;
        l.hip.rotation.x = Math.sin(p) * 0.72 * k + (l.hind ? -0.06 : 0.04);
        const bend = Math.max(0, Math.cos(p)) * 1.25 * k;
        l.knee.rotation.x = l.hind ? -bend * 0.85 : -bend;
      }
      man.position.y = 1.68 + Math.max(0, Math.sin(gait + 1.2)) * 0.07 * k;
      man.rotation.x = -0.1 * k - Math.sin(gait + 0.6) * 0.05 * k;

      raised += ((tool ? 1 : 0) - raised) * Math.min(1, dt * 7);
      if (tool) shown = tool;
      sword.visible = shown === 'sword';
      banner.visible = shown === 'banner';
      const pump = raised * (thrust * 0.5 + Math.sin(t * 2.6) * 0.04);
      arm.rotation.x = 0.35 + raised * 2.35 + pump;
      arm.rotation.z = 0.12 + raised * 0.14;
      fore.rotation.x = 0.9 - raised * (0.35 + thrust * 0.5);
      const tilt = shown === 'sword' ? -0.55 * (1 - raised) - 0.28 * raised : -0.18;
      grip.rotation.x = tilt - arm.rotation.x - fore.rotation.x - man.rotation.x;
      grip.rotation.z = -arm.rotation.z;
      grip.rotation.y = 0;

      const cp = capeGeo.attributes.position;
      for (let j = 0; j <= 10; j++) {
        for (let i = 0; i <= 8; i++) {
          const v = j / 10;
          const u = i / 8 - 0.5;
          const wave = Math.sin(v * 6 - t * 9 + u * 3) * 0.13 * v * (0.3 + k);
          const lift = 0.25 + k * 0.95;
          cp.setXYZ(j * 9 + i, u * (0.44 + v * 0.62), 0.58 - v * 1.15 * Math.cos(lift * v ** 0.4) + wave, 0.14 + v * 1.25 * Math.sin(lift) + Math.cos(u * 9) * 0.05 * v);
        }
      }
      cp.needsUpdate = true;
      capeGeo.computeVertexNormals();
      if (banner.visible) {
        const fp = clothGeo.attributes.position;
        for (let i = 0; i < fp.count; i++) {
          const y = clothRest[i * 3 + 1];
          const drop = (2.1 - y) / 1.05;
          fp.setZ(i, drop * (0.3 * k + 0.13 * Math.sin(t * 8 + y * 5 + clothRest[i * 3] * 3)));
        }
        fp.needsUpdate = true;
        clothGeo.computeVertexNormals();
      }
    },
  };
}
