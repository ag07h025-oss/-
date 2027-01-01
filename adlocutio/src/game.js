import * as T from './three.js';
import { createBattle, step, pulse, hail, beginCharge, canCharge, score, goingCount, KINDS } from './battle.js';
import { createRide, ride, roam, reverse } from './ride.js';
import { createRhythm, advance, tap, tempo, good } from './rhythm.js';
import { speak, WORDS } from './speech.js';
import { stepTrouble, answer } from './trouble.js';
import { createVolley } from './volley.js';
import { createMutters } from './mutters.js';
import { beginFight, stepFight, command } from './skirmish.js';
import { createField, ROMAN } from './field.js';
import { createShouts } from './shout.js';
import { createWorld, SUN_DIR } from './world.js';
import { createArmy, clock } from './soldiers.js';
import { bakeAtlas } from './figures.js';
import { createPost } from './post.js';
import { view } from './sprites.js';
import { createRider } from './rider.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';

const $ = (id) => document.getElementById(id);

export async function boot() {
  const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: false, stencil: false, powerPreference: 'high-performance' });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(55, 1, 0.3, 900);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let battle = createBattle();
  let rider = createRide();
  let rhythm = createRhythm();
  let phase = 'title';
  let t = 0;
  let clashAt = 0;
  let overAt = 0;
  let shake = 0;
  let lastHoof = 0;
  let lastBeat = 0;

  renderer.autoClear = true;
  // 兵種ごとにドット絵を焼く。1 種ごとに画面へ制御を返し、進み具合を見せる
  const atlases = {};
  const kinds = ['recruit', 'regular', 'veteran', 'enemy'];
  for (const [i, kind] of kinds.entries()) {
    $('start').textContent = `兵を集めています ${i + 1} / ${kinds.length}`;
    await new Promise((done) => { setTimeout(done, 30); });
    atlases[kind] = bakeAtlas(renderer, kind);
  }
  const post = createPost(renderer);
  const world = createWorld(scene);
  const army = createArmy(scene, battle.units, atlases);
  const enemy = createArmy(scene, battle.enemies, atlases, true);
  const field = createField(scene, camera);
  const shouts = createShouts(camera);
  const mutters = createMutters(camera);
  const volley = createVolley(scene);
  const horse = createRider(scene);
  const fx = createEffects(scene);
  const audio = createAudio();
  const hud = createHud(battle.units);

  const setPhase = (p) => { phase = p; hud.phase(p); };
  const raise = (tool) => () => {
    if (phase !== 'ride' && phase !== 'charge') return;
    const fresh = rider.tool !== tool;
    rider.tool = tool;
    rider.pump = 1;
    if (fresh) { hud.tool(tool); audio.draw(tool); }
    const combo = rhythm.combo;
    const quality = tap(rhythm);
    if (quality === 'again') return;
    // 持ち替えた一手が拍を外れても、連続は切らない
    if (!good(quality) && fresh) { rhythm.combo = combo; return; }
    hud.judge(quality, rhythm.combo);
    if (!good(quality)) return;
    pulse(battle, rider, quality, rhythm.combo);
    if (phase === 'ride') answer(battle, rider);
    audio.hit(quality === 'perfect', rhythm.combo);
    if (quality === 'perfect') fx.ring(rider.x, rider.z);
  };
  const give = (kind) => () => {
    if (phase !== 'battle') return;
    const n = command(battle.fight, rider, kind);
    if (!n) return;
    field.news(`${n}隊、${{ attack: '攻めよ', follow: '我に続け', hold: '守れ' }[kind]}`);
    audio.horn({ attack: 3, follow: 1, hold: 0 }[kind]);
    rider.pump = 1;
  };
  const say = (word) => () => {
    if (phase !== 'ride') return;
    const said = speak(battle, rider, word);
    if (!said) return;
    const { u, right } = said;
    const lines = WORDS[word].call;
    rider.pump = 1;
    hud.call(right ? lines[Math.floor(Math.random() * lines.length)] : '言葉が響かない…');
    if (!right) { audio.hoof(4); return; }
    roar(u, 0.7);
    fx.ring(u.x, u.z);
  };
  function tapField(x, y) {
    if (phase !== 'battle' || battle.fight.over) return;
    const u = field.at(x, y);
    if (!u) return;
    const n = command(battle.fight, rider, 'go', u);
    if (!n) { field.news('声の届く隊がいない'); return; }
    field.aim(u);
    field.news(`${n}隊、${u.foe ? field.name(u) : u.name}へ`);
    rider.pump = 1;
    audio.horn(2);
  }
  function skip() {
    if (phase !== 'battle') return;
    while (!battle.fight.over) stepFight(battle.fight, 1 / 30, rider);
  }
  function charge() {
    if (phase !== 'ride' || !(canCharge(battle) || battle.time <= 0)) return;
    beginCharge(battle);
    rider.tool ||= 'sword';
    hud.tool(rider.tool);
    setPhase('charge');
    hud.omen(null);
    mutters.clear();
    volley.hide();
    input.release();
    for (let i = 0; i < 4; i++) setTimeout(() => audio.horn(i), i * 170);
    for (let i = 0; i < 3; i++) setTimeout(() => audio.roar(1, 0.9 + i * 0.12, i * 0.6 - 0.6), 250 + i * 260);
  }
  const VOICE = { recruit: 1.22, regular: 1, veteran: 0.8 };
  function roar(u, power) {
    // 声は隊のいる側から聞こえるようにする
    const side = Math.sin(rider.heading) * (u.x - rider.x) * -1 + Math.cos(rider.heading) * (u.z - rider.z);
    audio.roar(power, VOICE[u.kind], Math.max(-0.7, Math.min(0.7, side / 14)));
    shouts.add(u, power);
    shake = Math.min(1, shake + power * 0.25);
  }
  const input = createInput({ sword: raise('sword'), banner: raise('banner'), turn: () => phase === 'ride' && reverse(rider), charge, push: give('attack'), follow: give('follow'), wall: give('hold'), glory: say('glory'), home: say('home'), pay: say('pay'), skip, tap: tapField });

  function begin() {
    battle = createBattle();
    rider = createRide();
    rhythm = createRhythm();
    army.reset(battle.units);
    enemy.reset(battle.enemies);
    field.close();
    shouts.clear();
    mutters.clear();
    volley.hide();
    hud.omen(null);
    clashAt = overAt = 0;
    hud.hideResult();
    hud.tool(null);
    setPhase('ride');
    snap = true;
    audio.start();
    hud.call('太鼓に合わせて剣を掲げよ');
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
    post.resize(renderer.domElement.width, renderer.domElement.height);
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
  const aimDir = new T.Vector3();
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
    } else if (phase === 'battle' || phase === 'result') {
      // 縦画面は横幅が狭いので、より高くから将を追って見渡す
      const high = camera.aspect < 1 ? 44 : 30;
      wantEye.set(rider.x, high, rider.z + high * 0.95);
      wantAim.set(rider.x, 0, rider.z + (camera.aspect < 1 ? 0 : -3));
    } else {
      wantEye.set(rider.x + 7, 6.5, rider.z + 15);
      wantAim.set(rider.x - 1, 2, rider.z - 14);
    }
    const k = snap ? 1 : Math.min(1, dt * (phase === 'ride' ? 4.5 : phase === 'charge' ? 3.4 : 2.2));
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
    roar(u, 1);
    const n = goingCount(battle);
    hud.call(n === battle.units.length ? '全軍、奮い立つ' : gone.length > 1 ? `${gone.length}隊、続けて前進` : `第${ROMAN[u.id]}隊 ${KINDS[u.kind].name}、前進`);
  }

  // 会戦の出来事を知らせる
  function report({ type, u, site }) {
    if (type === 'rout') field.news(u.foe ? `${field.name(u)}、潰走` : `${field.name(u)}、退く`);
    if (type === 'return') field.news(u.foe ? `${field.name(u)}が戻った。砦を奪え` : `${field.name(u)}、本陣で立て直す`);
    if (type === 'raid') field.news(`${field.name(u)}、${site.name}へ迫る`);
    if (type === 'down') { field.news('将、負傷。本陣へ運ばれた'); shake = 1; input.release(); }
    if (type === 'up') field.news('将、馬上に戻る');
    if (type === 'take') {
      field.news(site.mine ? `${site.name}を奪った` : `${site.name}を奪われた`);
      fx.ring(site.x, site.z);
      if (site.mine) audio.roar(1, 1, 0);
    }
    if (type === 'take' || (type === 'rout' && u.foe)) audio.horn(2);
  }
  // 騎行中の妨害の始まりと結果を知らせる
  function trouble(e) {
    if (!e) return;
    const { kind } = e.now;
    if (e.type === 'start') {
      if (kind === 'arrows') setTimeout(audio.arrows, 1900);
      if (kind === 'cry') for (let i = 0; i < 3; i++) setTimeout(() => audio.roar(0.8, 0.66, i * 0.5 - 0.5), i * 180);
      if (kind === 'waver') audio.horn(0);
      return;
    }
    if (kind === 'arrows') {
      for (let i = 0; i < 16; i++) fx.puff(e.now.x + (Math.random() - 0.5) * 16, 0.2, e.now.z + (Math.random() - 0.5) * 16, 1.6, 0.35);
      if (e.struck) { shake = 1; rhythm.combo = 0; }
      hud.call(e.struck ? '矢を浴び、馬が怯む' : e.shielded ? '旗のもと、盾で防いだ' : '矢の雨を避けた');
    } else if (kind === 'cry') {
      hud.call(e.ok ? '敵の雄叫びを打ち返した' : '敵の雄叫びに兵が怯む');
      if (e.ok) for (let i = 0; i < 3; i++) audio.roar(0.9, 0.9 + i * 0.15, i * 0.5 - 0.5);
    } else {
      hud.call(e.ok ? '隊が踏みとどまった' : '隊が心を折られた');
      if (e.ok) roar(e.now.u, 0.7);
    }
  }

  function tick(dt) {
    t += dt;
    const share = goingCount(battle) / battle.units.length;
    if (phase === 'ride') {
      ride(rider, battle, input, dt);
      for (const u of hail(battle, rider)) roar(u, 0.3 + u.morale * 0.6);
      announce(step(battle, dt, rider));
      trouble(stepTrouble(battle, dt, rider));
      const now = battle.trouble.now;
      if (now?.u) now.side = (now.u.x - rider.x) * rider.dir > 0 ? '前方' : '後方';
      hud.omen(now);
      hud.update(battle, rider.x, rider);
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
        if (t - clashAt > 0.5) {
          beginFight(battle, rhythm.hits);
          // 土煙と視点の切り替わりに合わせ、将を乱戦の中から味方の後ろへ移す
          rider.z = -89;
          field.open(battle.fight);
          input.release();
          setPhase('battle');
          field.news('砦を奪い、敵の本陣を落とせ');
        }
      }
    } else if (phase === 'battle') {
      const f = battle.fight;
      if (!f.down) roam(rider, input, dt);
      for (const e of stepFight(f, dt, rider)) {
        report(e);
        const u = e.type === 'rout' && e.u;
        if (!u) continue;
        for (let i = 0; i < 10; i++) fx.puff(u.x + (Math.random() - 0.5) * 10, 0.5, u.z + (Math.random() - 0.5) * 8, 3, 0.4);
      }
      for (const u of f.own) {
        if (!u.engaged || u.routed) continue;
        if (Math.random() < dt * 1.4) audio.steel();
        if (Math.random() < dt * 4) fx.puff(u.x + (Math.random() - 0.5) * 11, 0.4, u.z + (Math.random() - 0.5) * 3, 2.4, 0.3);
      }
      if (f.over && !overAt) {
        overAt = t;
        field.news(f.over === 'win' ? '敵、総崩れ' : '味方、崩れる');
        if (f.over === 'win') for (let i = 0; i < 4; i++) setTimeout(() => audio.horn(i), i * 170);
      }
      if (overAt && t - overAt > 2.4) {
        field.close();
        setPhase('result');
        hud.result(score(battle));
      }
    }
    rider.pump = Math.max(0, rider.pump - dt * 3.2);
    const still = phase === 'title' || phase === 'result' || (clashAt && phase === 'charge');
    horse.update(dt, t, still ? { ...rider, speed: 0, turn: 0, tool: phase === 'title' ? 'sword' : rider.tool } : rider);

    advance(rhythm, dt, tempo(share));
    clock.uTime.value = t;
    clock.uStride.value += dt * (battle.charging ? 12 : 7);
    clock.uBeat.value = rhythm.phase;
    if (phase === 'ride' || phase === 'charge') hud.beat(rhythm);
    // 出力の遅れの分だけ早く鳴らし、耳に届く瞬間を画面の打点にそろえる
    const beat = Math.floor((clock.uBeat.value + audio.latency * rhythm.rate - Math.PI / 2) / (Math.PI * 2));
    if (beat !== lastBeat) {
      lastBeat = beat;
      if (phase === 'ride' || phase === 'charge' || phase === 'battle') audio.beat(0.15 + share * 0.85, beat % 4 === 0);
    }
    const hoof = Math.floor(horse.gait / (Math.PI / 2));
    if (hoof !== lastHoof) {
      lastHoof = hoof;
      // 4 拍のうち 1 拍を休ませると駆歩の三拍子になる
      if (!still && rider.speed > 1.5 && hoof % 4) {
        audio.hoof(rider.speed);
        fx.puff(rider.x - Math.cos(rider.heading) * 0.8, 0.15, rider.z - Math.sin(rider.heading) * 0.8, 0.9 + rider.speed * 0.05, 0.32);
      }
    }
    for (const u of battle.units) {
      if (u.speed > 0.2 && phase !== 'result' && Math.random() < dt * 1.6 * u.speed) fx.puff(u.x + (Math.random() - 0.5) * 12, 0.2, u.z + 2 + Math.random() * 4, 1.5, 0.22);
    }
    let cheer = 0;
    for (const u of battle.units) cheer += u.cheer / (1 + Math.abs(u.x - rider.x) * 0.04);
    audio.crowd(phase === 'ride' || phase === 'charge' || phase === 'battle' ? Math.min(1, cheer * 0.085 + (battle.charging ? 0.4 : 0)) : 0.03);

    const fighting = !!battle.fight;
    army.update(battle.units, dt, rider, fighting);
    enemy.update(battle.enemies, dt, rider, fighting);
    fx.update(dt, renderer.domElement.height);
    moveCamera(dt);
    shouts.update(dt);
    volley.update(dt, phase === 'ride' ? battle.trouble.now : null);
    if (phase === 'ride') { camera.updateMatrixWorld(); mutters.update(battle, rider); }
    if (phase === 'battle') {
      camera.updateMatrixWorld();
      field.update(battle.fight, rider, dt, t);
    }
    const pitch = Math.asin(Math.max(0, camera.getWorldDirection(aimDir).y * -1));
    view.uHigh.value = pitch > 0.48 ? 1 : 0;
    world.update(dt, phase === 'title' ? 0.55 : battle.charging ? 1 : Math.min(1, 0.12 + share), camera, fighting, renderer.domElement.height);
  }

  let last = performance.now();
  let slow = 0;
  let frames = 0;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    last = now;
    tick(Math.min(0.05, Math.max(0.001, raw)));
    horse.draw(renderer, camera);
    post.render(scene, camera, { focus: camera.position.distanceTo(horse.root.position), above: !!battle.fight, warm: world.warm, sunDir: SUN_DIR });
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
