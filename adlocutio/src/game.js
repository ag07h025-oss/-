import * as T from './three.js';
import { createBattle, step, beginCharge, canCharge, score, goingCount, KINDS } from './battle.js';
import { createRide, ride, reverse } from './ride.js';
import { createWorld } from './world.js';
import { createArmy, createEnemy, clock } from './soldiers.js';
import { createRider } from './rider.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII'];
const $ = (id) => document.getElementById(id);

export function boot() {
  const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(55, 1, 0.3, 900);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let battle = createBattle();
  let rider = createRide();
  let phase = 'title';
  let t = 0;
  let clashAt = 0;
  let shake = 0;
  let lastHoof = 0;
  let lastBeat = 0;

  const world = createWorld(scene);
  const army = createArmy(scene, battle.units);
  const enemy = createEnemy(scene);
  const horse = createRider(scene);
  const fx = createEffects(scene);
  const audio = createAudio();
  const hud = createHud(battle.units);

  const setPhase = (p) => { phase = p; hud.phase(p); };
  const raise = (tool) => () => {
    if (phase !== 'ride') return;
    rider.tool = rider.tool === tool ? null : tool;
    hud.tool(rider.tool);
    if (rider.tool) audio.draw(tool);
  };
  function charge() {
    if (phase !== 'ride' || !(canCharge(battle) || battle.time <= 0)) return;
    beginCharge(battle);
    rider.z0 = rider.z;
    rider.tool ||= 'sword';
    setPhase('charge');
    input.release();
    for (let i = 0; i < 4; i++) setTimeout(() => audio.horn(i), i * 170);
  }
  const input = createInput({ sword: raise('sword'), banner: raise('banner'), turn: () => phase === 'ride' && reverse(rider), charge });

  function begin() {
    battle = createBattle();
    rider = createRide();
    army.reset(battle.units);
    clashAt = 0;
    hud.hideResult();
    hud.tool(null);
    setPhase('ride');
    snap = true;
    audio.start();
    hud.call('剣か旗を掲げよ');
  }
  $('start').addEventListener('click', begin);
  $('again').addEventListener('click', begin);
  $('mute').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    audio.setMuted(on);
  });

  let ratio = Math.min(devicePixelRatio, 2);
  function resize() {
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 66 : 50;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const eye = new T.Vector3();
  const aim = new T.Vector3();
  const wantEye = new T.Vector3();
  const wantAim = new T.Vector3();
  let snap = true;
  function moveCamera(dt) {
    const fx_ = Math.cos(rider.heading);
    const fz = Math.sin(rider.heading);
    if (phase === 'title') {
      wantEye.set(rider.x + 5.6 + Math.sin(t * 0.25) * 0.5, 1.5, rider.z - 5.2);
      wantAim.set(rider.x + 0.8, camera.aspect < 1 ? 2 : 1.7, rider.z + 1);
    } else if (phase === 'ride') {
      // 敵側の肩越しに構え、画面の片側を味方の戦列で埋める
      wantEye.set(rider.x - fx_ * 7.2, 3.3, rider.z - fz * 7.2 - 2.9 * Math.abs(fx_));
      wantAim.set(rider.x + fx_ * 7, 1.5, rider.z + fz * 7 + (camera.aspect < 1 ? 2.6 : 4) * Math.abs(fx_));
    } else {
      wantEye.set(rider.x + 7, 6.5, rider.z + 15);
      wantAim.set(rider.x - 1, 2, rider.z - 14);
    }
    const k = snap ? 1 : Math.min(1, dt * (phase === 'ride' ? 4.5 : 2.6));
    snap = false;
    eye.lerp(wantEye, k);
    aim.lerp(wantAim, k);
    camera.position.copy(eye);
    shake = Math.max(0, shake - dt * 1.6);
    if (!calm) {
      camera.position.y += Math.sin(t * 47) * 0.09 * shake + Math.sin(horse.gait) * 0.025 * (phase === 'ride' ? 1 : 0);
      camera.position.x += Math.sin(t * 39) * 0.07 * shake;
    }
    camera.lookAt(aim);
  }

  function announce(gone) {
    for (const u of gone) {
      fx.ring(u.x, u.z);
      for (let i = 0; i < 9; i++) fx.puff(u.x + (Math.random() - 0.5) * 12, 0.3, u.z + Math.random() * 3, 1.6, 0.3);
      audio.horn(goingCount(battle));
      shake = Math.min(1, shake + 0.5);
    }
    if (!gone.length) return;
    const u = gone[gone.length - 1];
    const n = goingCount(battle);
    hud.call(n === battle.units.length ? '全軍、奮い立つ' : gone.length > 1 ? `${gone.length}隊、続けて前進` : `第${ROMAN[u.id]}隊 ${KINDS[u.kind].name}、前進`);
  }

  function tick(dt) {
    t += dt;
    const share = goingCount(battle) / battle.units.length;
    if (phase === 'ride') {
      ride(rider, battle, input, dt);
      announce(step(battle, dt, rider));
      hud.update(battle, rider.x);
      if (battle.time <= 0) charge();
    } else if (phase === 'charge') {
      ride(rider, battle, input, dt);
      step(battle, dt, rider);
      if (battle.done) {
        if (!clashAt) {
          clashAt = t;
          shake = 1;
          audio.clash();
          for (let i = 0; i < 90; i++) fx.puff(rider.x + (Math.random() - 0.5) * 50, Math.random() * 2, rider.z - Math.random() * 9, 4, 0.5);
        }
        if (t - clashAt > 1.3) {
          setPhase('result');
          hud.result(score(battle));
        }
      }
    }
    const still = phase === 'title' || phase === 'result' || (clashAt && phase === 'charge');
    horse.update(dt, t, still ? { ...rider, speed: 0, turn: 0, tool: phase === 'title' ? 'sword' : rider.tool } : rider);

    const beatRate = 5.2 + share * 3.4 + (battle.charging ? 3 : 0);
    clock.uTime.value = t;
    clock.uStride.value += dt * (battle.charging ? 12 : 7);
    clock.uBeat.value += dt * beatRate;
    const beat = Math.floor((clock.uBeat.value - Math.PI / 2) / (Math.PI * 2));
    if (beat !== lastBeat) {
      lastBeat = beat;
      if (phase === 'ride' || phase === 'charge') audio.beat(0.15 + share * 0.85, beat % 4 === 0);
    }
    const hoof = Math.floor(horse.gait / (Math.PI / 2));
    if (hoof !== lastHoof) {
      lastHoof = hoof;
      // 4 拍のうち 1 拍を休ませると駆歩の三拍子になる
      if (!still && hoof % 4) {
        audio.hoof(rider.speed);
        fx.puff(rider.x - Math.cos(rider.heading) * 0.8, 0.15, rider.z - Math.sin(rider.heading) * 0.8, 0.9 + rider.speed * 0.05, 0.32);
      }
    }
    for (const u of battle.units) {
      if (u.speed > 0.2 && phase !== 'result' && Math.random() < dt * 1.6 * u.speed) fx.puff(u.x + (Math.random() - 0.5) * 12, 0.2, u.z + 2 + Math.random() * 4, 1.5, 0.22);
    }
    let cheer = 0;
    for (const u of battle.units) cheer += u.cheer / (1 + Math.abs(u.x - rider.x) * 0.04);
    audio.crowd(phase === 'ride' || phase === 'charge' ? Math.min(1, cheer * 0.085 + (battle.charging ? 0.4 : 0)) : 0.03);

    army.update(battle.units, dt, rider);
    enemy.update(battle.charging);
    fx.update(dt, renderer.domElement.height);
    moveCamera(dt);
    world.update(dt, t, phase === 'title' ? 0.55 : battle.charging ? 1 : Math.min(1, 0.12 + share), camera);
  }

  let last = performance.now();
  let slow = 0;
  let frames = 0;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    last = now;
    tick(Math.min(0.05, Math.max(0.001, raw)));
    renderer.render(scene, camera);
    // 遅い端末では解像度を段階的に下げて滑らかさを優先する
    if (raw < 0.25) { slow += raw; frames += 1; }
    if (frames === 60) {
      if (slow / frames > 0.024 && ratio > 0.9) {
        ratio = Math.max(0.9, ratio * 0.82);
        resize();
      }
      slow = frames = 0;
    }
  });
  $('start').disabled = false;
  $('start').textContent = '馬を駆る';
}
