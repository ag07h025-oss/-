import * as T from './three.js';

export function createEffects(scene) {
  const N = 320;
  const pos = new Float32Array(N * 3).fill(-99);
  const look = new Float32Array(N * 2);
  const dust = Array.from({ length: N }, () => ({ life: 0 }));
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('aLook', new T.BufferAttribute(look, 2));
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 }, uColor: { value: new T.Color('#d8b88a') } },
    vertexShader: `attribute vec2 aLook; varying float vA; uniform float uScale;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vA = aLook.y; gl_PointSize = min(aLook.x * uScale / max(0.5, -p.z), 220.0); 
      // 地面との交差で四角く切れないよう、奥行きだけ手前へずらす
      gl_Position = projectionMatrix * p; vec4 q = projectionMatrix * vec4(p.xy, p.z + aLook.x * 1.2, 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }`,
    fragmentShader: `varying float vA; uniform vec3 uColor;
      void main() { vec2 q = (floor(gl_PointCoord * 11.0) + .5) / 11.0; float d = length(q - .5) * 2.0;
        float a = floor(pow(max(0.0, 1.0 - d), 1.1) * 4.0 + mod(floor(gl_PointCoord.x * 11.0) + floor(gl_PointCoord.y * 11.0), 2.0) * .5) / 4.0;
        if (a <= 0.0) discard; gl_FragColor = vec4(uColor * (1.25 - q.y * .5), vA * a * .8);
      #include <colorspace_fragment>
      }`,
  });
  const points = new T.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  scene.add(points);
  let next = 0;

  const rings = Array.from({ length: 6 }, () => {
    const m = new T.Mesh(new T.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffd887', transparent: true, depthWrite: false, fog: false }));
    m.visible = false;
    scene.add(m);
    return { m, t: 1 };
  });
  let ring = 0;

  return {
    puff(x, y, z, size = 1, strength = 0.35) {
      const p = dust[next];
      next = (next + 1) % N;
      Object.assign(p, { life: 1, x, y, z, size, strength, vx: (Math.random() - 0.5) * 1.6, vy: 0.5 + Math.random() * 0.9, vz: (Math.random() - 0.5) * 1.6 });
    },
    ring(x, z) {
      const r = rings[ring++ % rings.length];
      r.t = 0;
      r.m.position.set(x, 0.08, z);
      r.m.visible = true;
    },
    update(dt, height) {
      mat.uniforms.uScale.value = height;
      dust.forEach((p, i) => {
        if (p.life <= 0) { look[i * 2 + 1] = 0; return; }
        p.life -= dt * 0.75;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        pos.set([p.x, p.y, p.z], i * 3);
        look[i * 2] = p.size * (1.9 - p.life);
        look[i * 2 + 1] = Math.max(0, p.life) * p.strength;
      });
      geo.attributes.position.needsUpdate = geo.attributes.aLook.needsUpdate = true;
      for (const r of rings) {
        if (!r.m.visible) continue;
        r.t += dt * 0.9;
        r.m.scale.setScalar(2 + r.t * 17);
        r.m.material.opacity = Math.max(0, 0.55 * (1 - r.t));
        r.m.visible = r.t < 1;
      }
    },
  };
}
