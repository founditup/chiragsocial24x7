import * as THREE from '../vendor/three.module.js';

document.head.insertAdjacentHTML('beforeend','<link rel="stylesheet" href="/breaksy-games/run/mobile.css">');

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const number = (key, fallback) => { const raw = query.get(key); const value = raw === null || raw.trim() === '' ? fallback : Number(raw); return Math.max(0, Math.min(100000, Number.isFinite(value) ? value : fallback)); };
const days = number('days', 1), level = number('level', 1);
const worlds = ['Dirty City', 'Cleaner City', 'Green Park', 'Futuristic City', 'Paradise'];
const worldIndex = days >= 30 ? 4 : days >= 14 ? 3 : days >= 7 ? 2 : days >= 3 ? 1 : 0;
const evolution = level >= 50 ? 'Legendary Fox' : level >= 20 ? 'Super Fox' : level >= 10 ? 'Ninja Fox' : level >= 5 ? 'Runner Fox' : 'Tired Fox';
const storageKey = `breaksy.run.v1.${encodeURIComponent(query.get('userId') || 'guest')}`;
const lanes = [-2.65, 0, 2.65];
const powerNames = ['Fresh Air', 'Water Boost', 'Exercise Boost', 'Health Shield', 'Mind Power'];
const powerColors = [0x73fbd1, 0x40bcff, 0xffdb3f, 0xf277a6, 0xb593ff];
let best = 0;
try { best = Number(localStorage.getItem(storageKey)) || 0; } catch { /* Storage can be disabled in embedded browsers. */ }
const state = { phase: 'menu', lane: 1, y: 0, vy: 0, roll: 0, distance: 0, coins: 0, score: 0, elapsed: 0, hits: 0, invincible: 0, slow: 0, boost: 0, shield: false, mind: 0, cooldown: 0, spawn: 0, powerSpawn: 0, survived: 0, runId: null };
let renderer, scene, camera, fox, tail, monster, aura, clock, anim = 0, sound = false, audio;
try { sound = localStorage.getItem(`${storageKey}.sound`) === 'true'; } catch { /* Default to quiet when storage is unavailable. */ }
const limbs = [], blocks = [], actors = [], actorPool = new Map(), materials = new Map(), geometries = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function bridge(type, extra = {}) {
  const payload = { type: `breaksy:game-${type}`, game: 'run', ...extra };
  if (parent !== window) parent.postMessage(payload, '*');
  window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
}
function exitGame() {
  bridge('exit');
  if (parent === window && !window.ReactNativeWebView) location.assign('/play');
}
function material(color) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: .65 }));
  return materials.get(color);
}
function mesh(parent, kind, color, position, scale) {
  if (!geometries.has(kind)) geometries.set(kind, kind === 'sphere' ? new THREE.SphereGeometry(1, 12, 9) : kind === 'cone' ? new THREE.ConeGeometry(1, 1, 4) : kind === 'cylinder' ? new THREE.CylinderGeometry(1, 1, 1, 16) : new THREE.BoxGeometry(1, 1, 1));
  const object = new THREE.Mesh(geometries.get(kind), material(color));
  object.position.set(...position); object.scale.set(...scale); object.castShadow = true; object.receiveShadow = true; parent.add(object); return object;
}
function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
function label(parent, text, x, y, z, width = 2, background = '#158f96') {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = background; ctx.fillRect(0, 0, 256, 64); ctx.fillStyle = '#ffffff'; ctx.font = '900 30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 34, 245);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4), new THREE.MeshBasicMaterial({ map: texture })); sign.position.set(x, y, z); parent.add(sign);
}
function buildFox() {
  fox = group(scene, 0, 0, 2); const orange = 0xf27d29, cream = 0xffedcc, dark = 0x273c4d;
  const shirt = level >= 50 ? 0xffd34d : level >= 20 ? 0x418bea : level >= 10 ? 0x384159 : 0x41bba3;
  mesh(fox, 'sphere', orange, [0, 1.18, 0], [.43, .6, .32]);
  mesh(fox, 'sphere', shirt, [0, 1.38, 0], [.51, .53, .35]);
  // Hood, stitched back panel and cuffs make the rear silhouette readable at speed.
  mesh(fox, 'sphere', shirt, [0, 1.73, .19], [.43, .27, .3]);
  mesh(fox, 'sphere', 0x234a57, [0, 1.78, .29], [.29, .13, .18]);
  mesh(fox, 'box', 0xe9f8e4, [0, 1.4, .35], [.25, .3, .035]);
  mesh(fox, 'box', 0x40af9a, [0, 1.4, .38], [.075, .22, .025]);
  mesh(fox, 'box', 0x40af9a, [0, 1.4, .38], [.18, .065, .025]);
  mesh(fox, 'sphere', cream, [0, 1.4, -.28], [.3, .36, .12]);
  mesh(fox, 'sphere', orange, [0, 2.12, -.01], [.61, .5, .45]);
  for (const side of [-1, 1]) {
    const ear = mesh(fox, 'cone', orange, [side * .42, 2.64, -.01], [.35, .85, .35]); ear.rotation.z = -side * .2;
    mesh(fox, 'cone', 0x813c35, [side * .42, 2.68, -.19], [.2, .5, .08]).rotation.z = -side * .2;
    mesh(fox, 'sphere', cream, [side * .3, 1.96, -.31], [.33, .23, .26]);
    const cheek = mesh(fox, 'cone', orange, [side * .48, 1.98, .02], [.28, .43, .3]); cheek.rotation.z = side * 1.15;
    mesh(fox, 'sphere', dark, [side * .27, 2.22, -.41], [.085, .12, .06]);
    mesh(fox, 'sphere', 0xffffff, [side * .28, 2.25, -.46], [.028, .035, .02]);
    const arm = group(fox, side * .48, 1.65, 0); mesh(arm, 'sphere', shirt, [side * .05, -.12, 0], [.2, .29, .21]); mesh(arm, 'sphere', orange, [side * .12, -.39, 0], [.14, .3, .14]); mesh(arm, 'sphere', dark, [side * .15, -.62, -.02], [.17, .18, .18]); limbs.push(arm);
    const leg = group(fox, side * .24, .93, 0); mesh(leg, 'sphere', dark, [0, -.28, 0], [.2, .39, .21]); mesh(leg, 'sphere', orange, [0, -.56, .015], [.14, .22, .14]); mesh(leg, 'sphere', 0xffffff, [0, -.74, -.1], [.21, .14, .34]); mesh(leg, 'box', shirt, [0, -.78, -.12], [.41, .09, .55]); limbs.push(leg);
  }
  mesh(fox, 'sphere', cream, [0, 1.96, -.49], [.23, .18, .25]); mesh(fox, 'sphere', dark, [0, 2.03, -.7], [.13, .09, .09]);
  mesh(fox, 'box', dark, [0, 1.77, .08], [.7, .13, .51]);
  mesh(fox, 'box', 0xffcf4d, [.21, 1.77, .355], [.18, .13, .035]);
  tail = group(fox, 0, .98, .23); tail.rotation.x = .5;
  mesh(tail, 'sphere', orange, [0, .25, .48], [.3, .37, .62]); mesh(tail, 'sphere', cream, [0, .28, .94], [.23, .28, .32]);
  aura = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x65f5d0, transparent: true, opacity: .15, wireframe: true })); aura.scale.set(1, 1.6, .9); aura.position.y = 1.3; aura.visible = false; fox.add(aura);
  monster = group(scene, -1.65, 0, 5.1);
  mesh(monster, 'sphere', 0x795a91, [0, 1.2, 0], [1, 1.15, .68]);
  for (const side of [-1, 1]) { mesh(monster, 'sphere', 0x795a91, [side * .9, 1, 0], [.3, .72, .35]); mesh(monster, 'sphere', 0xffffdd, [side * .35, 1.64, .58], [.24, .27, .09]); mesh(monster, 'sphere', 0xe04f80, [side * .35, 1.64, .67], [.1, .14, .03]); mesh(monster, 'cone', 0xc9b8e2, [side * .65, 2.3, 0], [.3, .7, .3]); }
}
function tree(parent, x, z, seed) {
  const t = group(parent, x, 0, z); mesh(t, 'cylinder', 0x9c765c, [0, 1.05, 0], [.15, 2.1, .15]);
  if (worldIndex === 4) {
    for (let leaf = 0; leaf < 5; leaf++) { const angle = leaf * Math.PI * 2 / 5; const frond = mesh(t, 'sphere', 0x38bb83, [Math.sin(angle) * .62, 2.8, Math.cos(angle) * .62], [.25, .15, 1.12]); frond.rotation.y = angle; }
  } else {
    mesh(t, 'sphere', worldIndex === 0 ? 0x79b65f : seed % 2 ? 0x63c83f : 0x33b970, [0, 2.6, 0], [.9, 1.45, .9]); mesh(t, 'sphere', 0x8bdd4d, [.25, 3.3, 0], [.6, .9, .62]);
  }
  mesh(t, 'box', 0xe3eee7, [0, .18, 0], [1.65, .36, 1.65]); mesh(t, 'box', 0x62bb65, [0, .38, 0], [1.4, .08, 1.4]);
}
function car(parent, x, z, color) {
  const c = group(parent, x, 0, z); mesh(c, 'box', color, [0, .62, 0], [1.75, .63, 3.1]); mesh(c, 'box', color, [0, 1.08, -.25], [1.5, .65, 1.65]); mesh(c, 'box', 0x9fdef2, [0, 1.12, .59], [1.31, .46, .04]);
  mesh(c, 'box', 0xe7f9ff, [0, .5, 1.57], [1.6, .13, .1]);
  for (const s of [-1, 1]) { mesh(c, 'box', 0xffe782, [s * .6, .76, 1.57], [.35, .2, .06]); for (const z1 of [-1, 1]) mesh(c, 'sphere', 0x263843, [s * .85, .3, z1], [.17, .31, .31]); }
  return c;
}
function buildCity() {
  const palette = [0xfa8e85, 0x61c9d2, 0xffd66d, 0x91b6eb, 0xbb9edc, 0xf1b8ab];
  for (let i = 0; i < 14; i++) {
    const block = group(scene, 0, 0, 12 - i * 14); blocks.push(block);
    mesh(block, 'box', worldIndex === 0 ? 0x65737e : worldIndex === 3 ? 0x759da7 : 0x758991, [0, -.13, 0], [8.7, .24, 14]);
    for (const x of [-1.325, 1.325]) for (const z of [-5, 0, 5]) mesh(block, 'box', 0xf4eedc, [x, .005, z], [.095, .025, 2.2]);
    if (i % 4 === 0) for (let x = -3.5; x < 4; x += 1) mesh(block, 'box', 0xe6ece6, [x, .009, -5.5], [.5, .025, 2.2]);
    for (const side of [-1, 1]) {
      mesh(block, 'box', 0xe3ded9, [side * 5.65, .06, 0], [2.65, .4, 14]); mesh(block, 'box', 0xf9f8ee, [side * 4.4, .22, 0], [.25, .2, 14]);
      const height = 5 + ((i * 7 + (side + 1) * 3) % 11);
      const building = group(block, side * 9, 0, -2);
      mesh(building, 'box', worldIndex === 3 ? 0xb1e0ed : palette[(i + side + 7) % palette.length], [0, height / 2, 0], [4.6, height, 8.5]);
      mesh(building, 'box', 0xf9f5ed, [0, height + .12, 0], [4.9, .3, 8.8]);
      for (let y = 2.8; y < height - .5; y += 1.65) for (const z of [-4, -1.7, .6, 2.9]) { mesh(building, 'box', 0xbceef3, [-side * 2.32, y, z], [.055, .95, 1.35]); mesh(building, 'box', 0xffffff, [-side * 2.36, y - .52, z], [.12, .08, 1.5]); }
      mesh(building, 'box', 0x368d9d, [0, 1, 4.27], [3.9, 1.8, .06]);
      for (let aw = 0; aw < 6; aw++) mesh(building, 'box', aw % 2 ? 0xfff6da : palette[i % 6], [-1.9 + aw * .76, 2.12, 4.65], [.75, .22, 1.1]);
      label(building, ['BLOOM', 'FRESH', 'BREAKSY', 'SUNRISE'][i % 4], 0, 2.65, 4.3, 3.6);
      tree(block, side * 5.6, 4, i); if (worldIndex >= 2) tree(block, side * 6.1, -3, i + 1);
      if (i % 3 === 0) car(block, side * 5.65, -3.2, [0xffc942, 0x59c7df, 0xf57c72][i % 3]);
      const lamp = group(block, side * 4.8, 0, -5); mesh(lamp, 'cylinder', 0x69848d, [0, 2, 0], [.07, 4, .07]); mesh(lamp, 'box', 0x69848d, [-side * .34, 4, 0], [.75, .1, .1]); mesh(lamp, 'box', 0xffefac, [-side * .64, 3.96, 0], [.48, .13, .27]);
      if (i % 4 === 0) {
        mesh(lamp, 'box', 0x344651, [0, 2.85, .15], [.4, .95, .25]);
        [0xf16c65, 0xfbd161, 0x62ecad].forEach((color, n) => mesh(lamp, 'sphere', color, [0, 3.12 - n * .27, .3], [.11, .11, .04]));
      } else if (i % 3 === 1) {
        mesh(lamp, 'box', i % 2 ? 0xf296ae : 0x54bccc, [side * .42, 2.8, 0], [.7, 1.1, .05]);
        label(lamp, 'B', side * .42, 2.85, .035, .5);
      }
    }
  }
  mesh(scene, 'box', worldIndex >= 2 ? 0x79ca71 : 0xadc4b9, [0, -.34, -70], [180, .2, 240]);
  for (let i = 0; i < 13; i++) mesh(scene, 'sphere', 0xffffff, [(i % 2 ? -1 : 1) * (13 + i * 3), 19 + i % 3, -55 - i * 8], [5, 1.2, 1.7]);
  // Batch repeated city geometry within each recycled block to reduce draw calls.
  for (const block of blocks) {
    block.updateMatrixWorld(true);
    const inverse = block.matrixWorld.clone().invert(), batches = new Map();
    block.traverse(object => {
      if (!object.isMesh || ![...geometries.values()].includes(object.geometry)) return;
      const key = `${object.geometry.uuid}:${object.material.uuid}`;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(object);
    });
    for (const objects of batches.values()) {
      const batch = new THREE.InstancedMesh(objects[0].geometry, objects[0].material, objects.length);
      objects.forEach((object, index) => { batch.setMatrixAt(index, new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld)); object.removeFromParent(); });
      batch.castShadow = true; batch.receiveShadow = true; block.add(batch);
    }
  }
}
function actorModel(type, variant) {
  const g = new THREE.Group();
  if (type === 'coin') {
    const coin = mesh(g, 'cylinder', 0xffcc28, [0, 0, 0], [.43, .13, .43]); coin.rotation.x = Math.PI / 2;
    const inset = mesh(g, 'cylinder', 0xffe76a, [0, 0, .08], [.32, .025, .32]); inset.rotation.x = Math.PI / 2;
    mesh(g, 'sphere', 0xe8a80e, [0, -.03, .11], [.13, .14, .04]); for (const x of [-.14, 0, .14]) mesh(g, 'sphere', 0xe8a80e, [x, .17, .11], [.06, .065, .025]);
  } else if (type === 'power') {
    mesh(g, 'sphere', powerColors[variant], [0, 0, 0], [.52, .52, .52]);
    mesh(g, 'box', 0xffffff, [0, 0, .5], [.12, .56, .07]); mesh(g, 'box', 0xffffff, [0, 0, .5], [.48, .12, .07]);
  } else if (type === 'car') car(g, 0, 0, 0xffb82d);
  else if (type === 'smoke') {
    for (let i = 0; i < 5; i++) mesh(g, 'sphere', i % 2 ? 0x9d92b9 : 0xbcb2ce, [(i - 2) * .38, 1.65 + (i % 2) * .2, 0], [.51, .45, .5]);
    mesh(g, 'box', 0xec809e, [0, 2.23, 0], [2.05, .18, .3]);
  } else if (type === 'bottle') {
    mesh(g, 'cylinder', 0x559d72, [0, .62, 0], [.52, 1.22, .52]); mesh(g, 'cylinder', 0x559d72, [0, 1.4, 0], [.23, .5, .23]); mesh(g, 'cylinder', 0xecd479, [0, 1.67, 0], [.24, .09, .24]); mesh(g, 'box', 0xffefcf, [0, .65, .52], [.65, .58, .02]); label(g, '0%', 0, .65, .54, .6, '#bd5a68');
  } else if (type === 'glass') {
    mesh(g, 'cylinder', 0xafd7e1, [0, .7, 0], [.58, 1.2, .58]); mesh(g, 'cylinder', 0xe5a240, [0, .72, 0], [.59, .7, .59]); mesh(g, 'cylinder', 0xffefd3, [0, 1.18, 0], [.6, .2, .6]);
  } else if (type === 'vape') {
    mesh(g, 'box', 0xbe8ec8, [0, .66, 0], [1, 1.3, .7]); mesh(g, 'box', 0x3e5169, [0, 1.44, 0], [.6, .25, .5]); mesh(g, 'box', 0x71ebe2, [0, .8, .36], [.45, .4, .03]);
  } else if (type === 'shop') {
    mesh(g, 'box', 0xc57583, [0, 1.25, 0], [1.95, 2.5, 1.4]); mesh(g, 'box', 0x344a5b, [0, .85, .72], [1.25, 1.65, .04]); label(g, variant ? 'BAR' : 'TOBACCO', 0, 2.1, .73, 1.8, '#973e61');
  } else {
    mesh(g, 'box', 0xfff0d7, [0, .58, 0], [1.65, 1.14, .8]); mesh(g, 'box', 0xda6570, [0, .89, .415], [1.65, .48, .04]); label(g, 'CRAVING', 0, .89, .445, 1.5, '#da6570');
  }
  return g;
}
function spawn(type, lane, z, variant = 0) {
  const key = `${type}:${variant}`, pool = actorPool.get(key) || [];
  actorPool.set(key, pool); const object = pool.pop() || actorModel(type, variant);
  object.userData = { type, variant, key, checked: false }; object.position.set(lanes[lane], type === 'coin' || type === 'power' ? 1.15 : 0, z); object.rotation.set(0, 0, 0); object.visible = true; scene.add(object); actors.push(object);
}
function recycle(index) { const a = actors[index]; scene.remove(a); actorPool.get(a.userData.key).push(a); actors.splice(index, 1); }
function pattern() {
  const safe = Math.floor(Math.random() * 3), danger = (safe + 1 + Math.floor(Math.random() * 2)) % 3;
  const journey = $('journey').value;
  const types = journey === 'alcohol' ? ['bottle', 'glass', 'smoke', 'shop', 'car'] : journey === 'vaping' ? ['vape', 'smoke', 'vape', 'shop', 'car'] : journey === 'both' ? ['pack', 'bottle', 'glass', 'smoke', 'shop', 'vape', 'car'] : ['pack', 'smoke', 'pack', 'shop', 'car'];
  spawn(types[Math.floor(Math.random() * types.length)], danger, -96, journey === 'alcohol' ? 1 : 0);
  if (state.elapsed > 25 && Math.random() < .4) spawn(types[0], 3 - safe - danger, -96);
  for (let i = 0; i < 6; i++) spawn('coin', safe, -93 - i * 1.8);
}
function toast(text) { $('toast').textContent = text; $('toast').classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('toast').classList.remove('show'), 1600); }
function tone(frequency) { if (!sound || !audio) return; const o = audio.createOscillator(), g = audio.createGain(); o.connect(g); g.connect(audio.destination); o.frequency.value = frequency; g.gain.setValueAtTime(.035, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .13); o.start(); o.stop(audio.currentTime + .15); }
function phase(value) { state.phase = value; document.body.dataset.phase = value; $('menu').hidden = value !== 'menu'; $('paused').hidden = value !== 'paused'; $('result').hidden = value !== 'ended'; $('pause').disabled = value !== 'playing'; }
function start() {
  if (sound) enableAudio();
  while (actors.length) recycle(actors.length - 1);
  Object.assign(state, { lane: 1, y: 0, vy: 0, roll: 0, distance: 0, coins: 0, score: 0, elapsed: 0, hits: 0, invincible: 0, slow: 0, boost: 0, shield: false, mind: 0, cooldown: 0, spawn: 2, powerSpawn: 3, survived: 0, runId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}` });
  fox.position.x = 0; fox.scale.set(1, 1, 1); blocks.forEach((b, i) => { b.position.z = 12 - i * 14; });
  for (let i = 0; i < 12; i++) spawn('coin', 1, -6 - i * 2);
  phase('playing'); clock.getDelta(); bridge('start', { runId: state.runId }); tone(440); updateHUD();
}
function finish() {
  if (!['playing', 'paused'].includes(state.phase)) return;
  const record = state.score > best; best = Math.max(best, state.score);
  try { localStorage.setItem(storageKey, String(best)); } catch { /* Keep playing without persistence. */ }
  phase('ended'); $('record').textContent = record ? 'NEW PERSONAL BEST' : 'EVERY STEP COUNTS'; $('final-score').textContent = state.score.toLocaleString(); $('summary').textContent = `I survived ${state.survived} cravings. ${Math.floor(state.distance)}m run. ${state.coins} coins.`; $('result-best').textContent = best.toLocaleString(); $('best').textContent = best.toLocaleString();
  bridge('complete', { score: state.score, runId: state.runId });
}
function action(name) {
  if (state.phase !== 'playing') return;
  if (name === 'left' || name === 'right') state.lane = THREE.MathUtils.clamp(state.lane + (name === 'left' ? -1 : 1), 0, 2);
  if (name === 'jump' && state.y === 0 && state.roll <= 0) { state.vy = 10; tone(400); }
  if (name === 'roll' && state.y < .1) state.roll = .85;
}
function pickup(variant) {
  if (variant === 0) state.invincible = 8;
  if (variant === 1) state.slow = 8;
  if (variant === 2) { state.boost = 10; state.invincible = Math.max(state.invincible, 10); }
  if (variant === 3) state.shield = true;
  if (variant === 4) { state.mind = 2; for (const a of actors) if (!['coin', 'power'].includes(a.userData.type) && a.position.z > -65 && !a.userData.checked) { a.visible = false; a.userData.checked = true; state.survived++; } }
  state.hits = Math.max(0, state.hits - .25); toast(powerNames[variant]); tone(880);
}
function updateHUD() {
  $('score').textContent = state.score.toLocaleString(); $('coins').textContent = state.coins; $('pressure').style.width = `${15 + state.hits * 28}%`;
  const entries = [[0, state.invincible], [1, state.slow], [2, state.boost], [3, state.shield ? -1 : 0], [4, state.mind]];
  const html = entries.filter(([, time]) => time !== 0).map(([i, time]) => `<span style="--power:#${powerColors[i].toString(16).padStart(6, '0')}">${powerNames[i]}${time > 0 ? ` ${Math.ceil(time)}s` : ''}</span>`).join('');
  if ($('powers').innerHTML !== html) $('powers').innerHTML = html;
}
function update(dt) {
  state.elapsed += dt;
  for (const key of ['roll', 'invincible', 'slow', 'boost', 'mind', 'cooldown']) state[key] = Math.max(0, state[key] - dt);
  const mode = $('mode').value;
  const speed = (Math.min(34, (mode === 'zen' ? 12 : mode === 'challenge' ? 20 : 16) + state.elapsed * .13)) * (state.slow > 0 ? .55 : state.boost > 0 ? 1.5 : 1);
  state.distance += speed * dt; state.score = Math.floor(state.distance * 3 + state.coins * 25 + state.survived * 50);
  state.spawn -= speed * dt; if (state.spawn <= 0) { pattern(); state.spawn = 24 + Math.random() * 9; }
  state.powerSpawn -= dt; if (state.powerSpawn <= 0) { spawn('power', Math.floor(Math.random() * 3), -88, Math.floor(state.elapsed / 13) % 5); state.powerSpawn = 13; }
  if (state.y > 0 || state.vy > 0) { state.vy -= 24 * dt; state.y = Math.max(0, state.y + state.vy * dt); if (state.y === 0) state.vy = 0; }
  fox.position.x = THREE.MathUtils.damp(fox.position.x, lanes[state.lane], 14, dt);
  fox.position.y = state.y; fox.scale.y = state.roll > 0 ? .4 : 1;
  fox.rotation.z = THREE.MathUtils.damp(fox.rotation.z, (lanes[state.lane] - fox.position.x) * -.1, 10, dt);
  for (const b of blocks) { b.position.z += speed * dt; if (b.position.z > 26) b.position.z -= 196; }
  for (let i = actors.length - 1; i >= 0; i--) {
    const a = actors[i], d = a.userData; const previous = a.position.z; a.position.z += speed * dt;
    if (d.type === 'coin' || d.type === 'power') { a.rotation.y += dt * 2.8; a.position.y = 1.15 + Math.sin(anim * 3 + i) * .09; }
    // Swept longitudinal collision avoids tunnelling as the run accelerates.
    const close = previous < 3.1 && a.position.z > .9 && Math.abs(a.position.x - fox.position.x) < .92;
    if (!d.checked && close) {
      if (d.type === 'coin' || d.type === 'power') { if (state.y < 1.55) { d.checked = true; a.visible = false; if (d.type === 'coin') { state.coins++; tone(680 + state.coins % 5 * 60); } else pickup(d.variant); } }
      else {
        d.checked = true;
        const clear = d.type === 'smoke' ? state.roll > 0 : ['car', 'shop'].includes(d.type) ? false : state.y > 1.25;
        if (clear || state.invincible > 0 || state.mind > 0) { state.survived++; if (!clear) a.visible = false; }
        else if (state.cooldown <= 0) {
          state.cooldown = 1.7;
          if (state.shield) { state.shield = false; toast('Shield saved you'); }
          else { state.hits++; toast(mode === 'zen' ? 'Keep going' : state.hits >= 2 ? 'The craving is close!' : 'Find your stride'); tone(130); document.body.classList.add('hit'); setTimeout(() => document.body.classList.remove('hit'), 250); if (mode !== 'zen' && state.hits >= 3) finish(); if (mode === 'zen') state.hits = Math.min(2, state.hits); }
        }
      }
    }
    if (a.position.z > 5 && !d.checked && !['coin', 'power'].includes(d.type)) { d.checked = true; state.survived++; }
    if (a.position.z > 14) recycle(i);
  }
  aura.visible = state.shield || state.invincible > 0 || state.mind > 0; aura.rotation.y += dt;
  monster.position.z = THREE.MathUtils.damp(monster.position.z, 5.1 - state.hits * .4, 2, dt);
  monster.position.x = THREE.MathUtils.damp(monster.position.x, fox.position.x - 1.65, 2, dt);
  updateHUD();
}
function animateFox(dt) {
  anim += dt; const stride = Math.sin(anim * 13);
  if (state.phase !== 'paused' && state.phase !== 'ended') {
    limbs.forEach((limb, i) => { limb.rotation.x = stride * (i < 2 ? 1 : -1) * (i % 2 ? -.7 : .7); });
    tail.rotation.z = Math.sin(anim * 7) * .19; fox.position.y = state.y + (state.roll > 0 ? .08 : Math.abs(stride) * .055);
    monster.position.y = Math.abs(Math.sin(anim * 8)) * .13;
  }
}
function resize() { camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < 600 ? 62 : 51; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); }
function loop() {
  const dt = Math.min(clock.getDelta(), .04);
  if (state.phase === 'playing') update(dt);
  animateFox(dt); camera.position.x = THREE.MathUtils.damp(camera.position.x, fox.position.x * .23, 3, dt);
  camera.position.y = innerWidth < 600 ? 4.9 : 4.6; camera.position.z = innerWidth < 600 ? 10 : 9.5;
  camera.lookAt(camera.position.x * .5, 1.7, -13); renderer.render(scene, camera);
}
function init() {
  renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6)); renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15; renderer.shadowMap.enabled = !reducedMotion; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); scene.background = new THREE.Color(worldIndex === 4 ? 0x81dded : 0x64cbed); scene.fog = new THREE.Fog(scene.background, 48, 145);
  const skyCanvas = document.createElement('canvas'); skyCanvas.width = 8; skyCanvas.height = 256;
  const skyContext = skyCanvas.getContext('2d'); const sky = skyContext.createLinearGradient(0, 0, 0, 256); sky.addColorStop(0, '#269bdc'); sky.addColorStop(.55, '#67d4f0'); sky.addColorStop(1, '#c0eee9'); skyContext.fillStyle = sky; skyContext.fillRect(0, 0, 8, 256);
  const skyTexture = new THREE.CanvasTexture(skyCanvas); skyTexture.colorSpace = THREE.SRGBColorSpace; scene.background = skyTexture;
  scene.add(new THREE.HemisphereLight(0xc8eeff, 0x928d74, 1.7));
  const sun = new THREE.DirectionalLight(0xffefce, 2.6); sun.position.set(-16, 28, 15); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 22, bottom: -22, far: 90 }); sun.shadow.bias = -.001; scene.add(sun);
  camera = new THREE.PerspectiveCamera(60, 1, .1, 240); buildCity(); buildFox(); clock = new THREE.Clock(); resize(); renderer.setAnimationLoop(loop);
  $('world').textContent = `${worlds[worldIndex]} / Day ${days}`; $('evolution').textContent = `${evolution} / Level ${level}`; $('best').textContent = best.toLocaleString();
  if (['smoking', 'alcohol', 'vaping', 'both'].includes(query.get('journey'))) $('journey').value = query.get('journey');
  if (['classic', 'zen', 'challenge'].includes(query.get('mode'))) $('mode').value = query.get('mode');
  phase('menu'); $('start').disabled = false; bridge('ready');
}
$('start').onclick = $('replay').onclick = $('restart').onclick = start;
$('exit').onclick = exitGame;
$('pause').onclick = () => { if (state.phase === 'playing') phase('paused'); };
$('resume').onclick = () => { if (state.phase === 'paused') { phase('playing'); clock.getDelta(); } };
$('change').onclick = () => phase('menu');
$('finish').onclick = finish;
function enableAudio() { const Audio = window.AudioContext || window.webkitAudioContext; if (Audio) { audio ||= new Audio(); audio.resume().catch(() => {}); } }
function soundUI() { $('sound').setAttribute('aria-label', sound ? 'Mute sound' : 'Enable sound'); $('sound').setAttribute('aria-pressed', String(sound)); }
$('sound').onclick = () => { sound = !sound; if (sound) enableAudio(); try { localStorage.setItem(`${storageKey}.sound`, String(sound)); } catch { /* Preference remains available for this session. */ } soundUI(); tone(660); };
soundUI();
document.querySelectorAll('[data-action]').forEach(button => { button.onclick = () => action(button.dataset.action); });
addEventListener('keydown', e => {
  if (e.target instanceof HTMLSelectElement) return;
  const keys = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'jump', w: 'jump', ' ': 'jump', ArrowDown: 'roll', s: 'roll' };
  if (keys[e.key]) { e.preventDefault(); if (!e.repeat) action(keys[e.key]); }
  if (e.key === 'Escape' || e.key === 'p') { if (state.phase === 'playing') phase('paused'); else if (state.phase === 'paused') $('resume').click(); }
});
let swipe;
$('scene').addEventListener('pointerdown', e => { swipe = [e.clientX, e.clientY]; $('scene').setPointerCapture(e.pointerId); });
$('scene').addEventListener('pointerup', e => { if (!swipe) return; const dx = e.clientX - swipe[0], dy = e.clientY - swipe[1]; if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) action(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy < 0 ? 'jump' : 'roll'); swipe = null; });
$('scene').addEventListener('pointercancel', () => { swipe = null; });
addEventListener('resize', () => { if (renderer) resize(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state.phase === 'playing') phase('paused'); });
addEventListener('pagehide', () => { audio?.suspend(); });
try { init(); } catch (error) { $('start').disabled = true; $('evolution').textContent = '3D graphics unavailable on this device'; bridge('error', { message: error.message }); console.error(error); }
