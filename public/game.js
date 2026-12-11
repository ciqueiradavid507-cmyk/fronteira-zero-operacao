import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const ui = {
  lobby: $('lobby'), game: $('game'), root: $('game-root'),
  start: $('start-button'), pause: $('pause-button'), pauseOverlay: $('pause-overlay'),
  resume: $('resume-button'), exit: $('exit-button'), resultExit: $('result-exit-button'),
  result: $('result-overlay'), resultTitle: $('result-title'), resultKicker: $('result-kicker'),
  resultCopy: $('result-copy'), resultBlue: $('result-blue'), resultRed: $('result-red'),
  again: $('play-again-button'), blue: $('blue-score'), red: $('red-score'), time: $('round-time'),
  health: $('health-value'), healthMeter: $('health-meter'), ammo: $('ammo-value'), reserve: $('reserve-value'),
  weapon: $('weapon-name'), weaponClass: $('weapon-class'), kills: $('personal-kills'), feed: $('kill-feed'), message: $('center-message'),
  hitMarker: $('hit-marker'), fireTouch: $('fire-touch'), reloadTouch: $('reload-touch'), switchTouch: $('switch-touch')
};

const CONFIG = { goal: 15, roundSeconds: 180, playerSpeed: 8.2, sensitivity: 0.0022 };
const WEAPONS = [
  { name: 'AR-4', className: 'RIFLE TÁTICO', magazine: 30, reserve: 90, damage: 36, rate: 145, reload: 1450, spread: 0.004 },
  { name: 'VX-9', className: 'PISTOLA DE SERVIÇO', magazine: 12, reserve: 48, damage: 48, rate: 280, reload: 1050, spread: 0.002 }
];
const COLORS = { blue: 0x69b3d7, red: 0xe36d54, sand: 0x777b68, metal: 0x46534b, dark: 0x252d28, amber: 0xd9a64b };

let scene, camera, renderer, clock, raycaster;
let weaponRig, rifleView, pistolView;
let bots = [], solidMeshes = [], obstacles = [];
let started = false, paused = false, ended = false, pointerLocked = false;
let yaw = -Math.PI / 2, pitch = 0;
let blueScore = 0, redScore = 0, playerKills = 0, health = 100, ammo = WEAPONS[0].magazine, reserve = WEAPONS[0].reserve;
let weaponIndex = 0, secondsLeft = CONFIG.roundSeconds, lastShot = 0, reloadAt = 0, respawnAt = 0;
let fireHeld = false, lastFrame = 0, soundContext = null, isTouch = matchMedia('(pointer: coarse)').matches;
const pressed = new Set();
const player = { x: -27, z: 0 };

function setMessage(text, duration = 1500) {
  ui.message.textContent = text;
  if (duration > 0) window.setTimeout(() => { if (ui.message.textContent === text) ui.message.textContent = ''; }, duration);
}

function playTone(frequency = 160, duration = 0.06, type = 'square', gain = 0.035) {
  try {
    soundContext ||= new AudioContext();
    if (soundContext.state === 'suspended') soundContext.resume();
    const oscillator = soundContext.createOscillator();
    const volume = soundContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, soundContext.currentTime);
    volume.gain.setValueAtTime(gain, soundContext.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, soundContext.currentTime + duration);
    oscillator.connect(volume).connect(soundContext.destination);
    oscillator.start(); oscillator.stop(soundContext.currentTime + duration);
  } catch (_) { /* Áudio opcional do navegador. */ }
}

function createWorld() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x879080);
  scene.fog = new THREE.Fog(0x879080, 34, 90);
  camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.1, 120);
  camera.rotation.order = 'YXZ';
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.55));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  ui.root.replaceChildren(renderer.domElement);
  clock = new THREE.Clock();
  raycaster = new THREE.Raycaster();
  raycaster.far = 80;

  scene.add(new THREE.HemisphereLight(0xcbd8c7, 0x31392f, 2.1));
  const sun = new THREE.DirectionalLight(0xffe0a8, 2.15);
  sun.position.set(-18, 35, -20); scene.add(sun);
  scene.add(camera);
  createWeaponModels();

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(84, 84), new THREE.MeshStandardMaterial({ color: 0x555e51, roughness: 0.96 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08; scene.add(ground);
  const grid = new THREE.GridHelper(84, 42, 0x7b826e, 0x697261); grid.position.y = -0.045; grid.material.opacity = 0.23; grid.material.transparent = true; scene.add(grid);

  // Perímetro e coberturas da Doca 07, montados com geometria original.
  addBox(0, 2.4, -37, 76, 4.8, 2, 0x333e37);
  addBox(0, 2.4, 37, 76, 4.8, 2, 0x333e37);
  addBox(-37, 2.4, 0, 2, 4.8, 76, 0x333e37);
  addBox(37, 2.4, 0, 2, 4.8, 76, 0x333e37);
  addBox(-14, 1.6, -10, 11, 3.2, 4.2, 0x566452);
  addBox(13, 1.6, 10, 12, 3.2, 4.2, 0x755344);
  addBox(0, 1.15, 0, 10, 2.3, 2.3, 0x59645a);
  addBox(-3, 0.65, -20, 6.5, 1.3, 2.2, 0x777765);
  addBox(4, 0.65, 20, 6.5, 1.3, 2.2, 0x777765);
  addBox(-24, 0.9, 14, 4.4, 1.8, 4.4, 0x76694e);
  addBox(23, 0.9, -14, 4.4, 1.8, 4.4, 0x765649);
  addBox(-9, 0.6, 13, 3.2, 1.2, 2.4, 0x5c6357);
  addBox(8, 0.6, -13, 3.2, 1.2, 2.4, 0x5c6357);
  addBox(-29, 3.5, -24, 12, 7, 2, 0x3c4940, false);
  addBox(29, 3.5, 24, 12, 7, 2, 0x4c4039, false);
  addCoverMark(-6, 0, -8, 0x6e8066); addCoverMark(7, 0, 8, 0x967254);

  for (let i = 0; i < 12; i++) {
    const x = -31 + (i % 6) * 12.4;
    const z = i < 6 ? -35.7 : 35.7;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x51564a, roughness: 0.8 }));
    pole.position.set(x, 1.6, z); scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.5), new THREE.MeshBasicMaterial({ color: 0xc6a46a }));
    lamp.position.set(x, 3.2, z); scene.add(lamp);
  }
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 10), new THREE.MeshBasicMaterial({ color: 0xd8b371 }));
  sunDisc.position.set(-28, 28, -60); scene.add(sunDisc);
}

function createWeaponModels() {
  weaponRig = new THREE.Group();
  camera.add(weaponRig);
  const part = (group, size, position, color, metalness = 0.48) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.12, metalness, roughness: 0.42, depthTest: false }));
    mesh.position.set(...position); mesh.renderOrder = 5; group.add(mesh);
  };
  rifleView = new THREE.Group();
  part(rifleView, [.17,.17,.57], [.27,-.20,-.60], 0x49564c, .65);
  part(rifleView, [.13,.12,.28], [.27,-.20,-.83], 0x68735d, .35);
  part(rifleView, [.065,.065,.42], [.27,-.17,-1.12], 0x343d37, .78);
  part(rifleView, [.12,.22,.17], [.27,-.34,-.61], 0x3b453e, .38);
  part(rifleView, [.09,.19,.13], [.34,-.34,-.48], 0x323a32, .42);
  part(rifleView, [.08,.07,.28], [.27,-.08,-.61], 0x39423b, .65);
  part(rifleView, [.12,.1,.14], [.27,-.015,-.62], 0x424c42, .48);
  part(rifleView, [.035,.035,.035], [.27,-.015,-.62], 0xb7a36a, .2);
  pistolView = new THREE.Group();
  part(pistolView, [.15,.13,.36], [.27,-.22,-.59], 0x475348, .7);
  part(pistolView, [.09,.2,.12], [.27,-.35,-.48], 0x303831, .38);
  part(pistolView, [.065,.055,.2], [.27,-.18,-.85], 0x343d37, .78);
  part(pistolView, [.17,.045,.25], [.27,-.135,-.62], 0x687267, .58);
  weaponRig.add(rifleView, pistolView); weaponRig.position.set(.12, -.12, -.65); weaponRig.scale.setScalar(.76);
  rifleView.visible = true; pistolView.visible = false;
}

function addBox(x, y, z, width, height, depth, color, solid = true) {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.16 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0x1a211d, transparent: true, opacity: 0.34 }));
  edge.position.copy(mesh.position); edge.rotation.copy(mesh.rotation); scene.add(edge);
  if (solid) {
    solidMeshes.push(mesh);
    obstacles.push({ x, z, width, depth });
  }
  return mesh;
}

function addCoverMark(x, y, z, color) {
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 2.34), new THREE.MeshBasicMaterial({ color }));
  stripe.position.set(x, y + 1.15, z); scene.add(stripe);
}

function createBot(team, name, x, z, index) {
  const group = new THREE.Group();
  const baseColor = team === 'blue' ? COLORS.blue : COLORS.red;
  const armorMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.67, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x27302b, roughness: 0.9 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: team === 'blue' ? 0x4f7790 : 0x914e3d, roughness: 0.78 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.95, 0.42), armorMat); torso.position.y = 1.2;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 0.45), darkMat); chest.position.set(0, 1.35, -0.015);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), helmetMat); head.position.y = 1.92;
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.62, 0.28), darkMat); leftLeg.position.set(-0.2, 0.39, 0);
  const rightLeg = leftLeg.clone(); rightLeg.position.x = 0.2;
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.25), armorMat); leftArm.position.set(-0.52, 1.2, -0.02); leftArm.rotation.z = -0.12;
  const rightArm = leftArm.clone(); rightArm.position.x = 0.52; rightArm.rotation.z = 0.12;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.8), new THREE.MeshStandardMaterial({ color: 0x1c211e, metalness: 0.6, roughness: 0.45 }));
  rifle.position.set(0.04, 1.23, -0.47);
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.12, 0.025), new THREE.MeshBasicMaterial({ color: team === 'blue' ? 0xa5d8eb : 0xffb39b }));
  badge.position.set(0, 1.38, -0.23);
  const parts = [torso, chest, head, leftLeg, rightLeg, leftArm, rightArm, rifle, badge];
  parts.forEach((part) => { part.castShadow = true; group.add(part); });
  group.position.set(x, 0, z); scene.add(group);
  return { team, name, group, parts, hp: 100, alive: true, respawnAt: 0, fireAt: performance.now() + 800 + index * 450, moveSeed: index * 1.73, x, z };
}

function createTeams() {
  bots = [];
  const blueSpawns = [[-24,-8],[-22,9],[-29,13]];
  const redSpawns = [[25,-9],[28,6],[23,15],[30,-17]];
  blueSpawns.forEach(([x,z], i) => bots.push(createBot('blue', ['RANGER','ECHO','NOVA'][i], x, z, i)));
  redSpawns.forEach(([x,z], i) => bots.push(createBot('red', ['RAIDER','VEX','KRAIT','SHADE'][i], x, z, i + 3)));
}

function initGame() {
  ui.lobby.classList.add('hidden'); ui.game.classList.remove('hidden');
  if (!renderer) {
    try { createWorld(); createTeams(); }
    catch (error) { console.error(error); setMessage('Seu navegador não conseguiu iniciar o modo 3D.'); return; }
    addEventListeners();
    window.addEventListener('resize', resizeRenderer);
    requestAnimationFrame(frame);
  }
  resetMatch();
  started = true; paused = false; ended = false;
  ui.pauseOverlay.classList.add('hidden'); ui.result.classList.add('hidden');
  setMessage('PREPARE-SE', 1600);
  playTone(520, 0.09, 'triangle', 0.045);
  if (!isTouch && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
  else ui.root.focus?.();
}

function resetMatch() {
  blueScore = 0; redScore = 0; playerKills = 0; health = 100; secondsLeft = CONFIG.roundSeconds;
  weaponIndex = 0; ammo = WEAPONS[0].magazine; reserve = WEAPONS[0].reserve;
  if (rifleView) { rifleView.visible = true; pistolView.visible = false; weaponRig.position.set(.12, -.12, -.65); weaponRig.rotation.x = 0; }
  player.x = -27; player.z = 0; yaw = -Math.PI / 2; pitch = 0;
  bots.forEach((bot, i) => {
    bot.hp = 100; bot.alive = true; bot.group.visible = true;
    const spawn = bot.team === 'blue' ? [[-24,-8],[-22,9],[-29,13]][i] : [[25,-9],[28,6],[23,15],[30,-17]][i - 3];
    bot.x = spawn[0]; bot.z = spawn[1]; bot.group.position.set(bot.x, 0, bot.z); bot.fireAt = performance.now() + 1500 + i * 350;
  });
  syncHud();
}

function addEventListeners() {
  document.addEventListener('keydown', (event) => {
    if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)) event.preventDefault();
    pressed.add(event.code);
    if (!started || paused || ended) return;
    if (event.code === 'KeyR') reload();
    if (event.code === 'Digit1') switchWeapon(0);
    if (event.code === 'Digit2') switchWeapon(1);
  });
  document.addEventListener('keyup', (event) => pressed.delete(event.code));
  document.addEventListener('mousemove', (event) => {
    if (!pointerLocked || paused || ended) return;
    yaw -= event.movementX * CONFIG.sensitivity;
    pitch = THREE.MathUtils.clamp(pitch - event.movementY * CONFIG.sensitivity, -1.35, 1.35);
  });
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === renderer.domElement;
    if (!pointerLocked && started && !paused && !ended && !isTouch) showPause();
  });
  renderer.domElement.addEventListener('mousedown', (event) => {
    if (event.button === 0 && !isTouch && started && !paused && !ended) { fireHeld = true; shoot(); }
  });
  document.addEventListener('mouseup', (event) => { if (event.button === 0) fireHeld = false; });
  renderer.domElement.addEventListener('click', () => {
    if (!isTouch && started && !paused && !ended && !pointerLocked && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
  });
  renderer.domElement.addEventListener('touchstart', (event) => {
    if (!isTouch || paused || ended) return;
    if (event.touches.length === 1) lastTouch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  renderer.domElement.addEventListener('touchmove', (event) => {
    if (!isTouch || !lastTouch || paused || ended || event.touches.length !== 1) return;
    const touch = event.touches[0];
    yaw -= (touch.clientX - lastTouch.x) * 0.006;
    pitch = THREE.MathUtils.clamp(pitch - (touch.clientY - lastTouch.y) * 0.006, -1.25, 1.25);
    lastTouch = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  renderer.domElement.addEventListener('touchend', () => { lastTouch = null; });
  ui.fireTouch.addEventListener('pointerdown', (event) => { event.preventDefault(); fireHeld = true; shoot(); });
  ['pointerup','pointercancel','pointerleave'].forEach((name) => ui.fireTouch.addEventListener(name, () => { fireHeld = false; }));
  ui.reloadTouch.addEventListener('click', reload);
  ui.switchTouch.addEventListener('click', () => switchWeapon((weaponIndex + 1) % WEAPONS.length));
  document.querySelectorAll('[data-move]').forEach((button) => {
    const codeByMove = { forward:'KeyW', back:'KeyS', left:'KeyA', right:'KeyD' };
    const code = codeByMove[button.dataset.move];
    button.addEventListener('pointerdown', (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); pressed.add(code); });
    ['pointerup','pointercancel','lostpointercapture'].forEach((type) => button.addEventListener(type, () => pressed.delete(code)));
  });
}

let lastTouch = null;
function resizeRenderer() {
  if (!renderer || !camera) return;
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.55)); renderer.setSize(innerWidth, innerHeight);
}

function showPause() {
  if (!started || ended) return;
  paused = true; fireHeld = false; ui.pauseOverlay.classList.remove('hidden');
}
function resumeGame() {
  if (ended) return;
  paused = false; ui.pauseOverlay.classList.add('hidden');
  if (!isTouch && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
}
function returnToLobby() {
  started = false; paused = false; ended = false; fireHeld = false;
  if (document.pointerLockElement) document.exitPointerLock();
  ui.game.classList.add('hidden'); ui.lobby.classList.remove('hidden'); ui.pauseOverlay.classList.add('hidden'); ui.result.classList.add('hidden');
}

function reload() {
  if (!started || paused || ended || reloadAt > performance.now()) return;
  const weapon = WEAPONS[weaponIndex];
  if (ammo >= weapon.magazine || reserve <= 0) return;
  reloadAt = performance.now() + weapon.reload;
  setMessage('RECARREGANDO', weapon.reload);
  playTone(300, 0.08, 'triangle', 0.025);
  window.setTimeout(() => {
    if (!started || ended) return;
    const needed = weapon.magazine - ammo;
    const amount = Math.min(needed, reserve);
    ammo += amount; reserve -= amount; reloadAt = 0; syncHud();
  }, weapon.reload);
}

function switchWeapon(index) {
  if (index === weaponIndex || !WEAPONS[index] || paused || ended) return;
  weaponIndex = index; ammo = WEAPONS[index].magazine; reserve = WEAPONS[index].reserve;
  if (rifleView) { rifleView.visible = index === 0; pistolView.visible = index === 1; }
  reloadAt = 0; syncHud(); setMessage(WEAPONS[index].name, 850); playTone(220, 0.04, 'triangle', 0.02);
}

function shoot() {
  if (!started || paused || ended || health <= 0 || reloadAt > performance.now()) return;
  const now = performance.now(), weapon = WEAPONS[weaponIndex];
  if (now - lastShot < weapon.rate) return;
  if (ammo <= 0) { playTone(90, 0.035, 'square', 0.025); setMessage('SEM MUNIÇÃO · R PARA RECARREGAR', 900); return; }
  lastShot = now; ammo--; syncHud(); playTone(weaponIndex === 0 ? 115 : 175, 0.055, 'sawtooth', 0.022);
  if (weaponRig) { weaponRig.position.z = -0.57; weaponRig.rotation.x = -0.045; }
  const direction = new THREE.Vector3(); camera.getWorldDirection(direction);
  direction.x += (Math.random() - .5) * weapon.spread; direction.y += (Math.random() - .5) * weapon.spread; direction.z += (Math.random() - .5) * weapon.spread; direction.normalize();
  raycaster.set(camera.position, direction);
  const targets = [...solidMeshes, ...bots.filter((bot) => bot.alive && bot.team === 'red').flatMap((bot) => bot.parts)];
  const hit = raycaster.intersectObjects(targets, false)[0];
  if (hit) {
    const bot = bots.find((candidate) => candidate.team === 'red' && candidate.parts.includes(hit.object));
    if (bot) { flashHit(); damageBot(bot, weapon.damage); }
  }
  if (ammo === 0) setMessage('CARREGADOR VAZIO · R', 950);
}

function flashHit() {
  ui.hitMarker.classList.remove('active'); void ui.hitMarker.offsetWidth; ui.hitMarker.classList.add('active');
}
function damageBot(bot, damage) {
  if (!bot.alive) return;
  bot.hp -= damage;
  bot.group.children.forEach((part) => { part.material.emissive?.setHex(0x44160b); window.setTimeout(() => part.material.emissive?.setHex(0x000000), 90); });
  if (bot.hp <= 0) {
    bot.alive = false; bot.group.visible = false; bot.respawnAt = performance.now() + 4200;
    blueScore++; playerKills++; syncHud(); addFeed('FZ ALFA', bot.name, 'blue'); setMessage('ALVO ELIMINADO', 800); playTone(590, 0.14, 'triangle', 0.05);
    checkMatchEnd();
  }
}

function addFeed(team, target, color) {
  const row = document.createElement('div'); row.className = 'feed-item';
  const teamClass = color === 'blue' ? 'feed-blue' : 'feed-red';
  row.innerHTML = `<span class="${teamClass}">${team}</span> <span>eliminou</span> <strong>${target}</strong>`;
  ui.feed.prepend(row); while (ui.feed.children.length > 4) ui.feed.lastElementChild.remove();
  window.setTimeout(() => row.remove(), 4200);
}

function movePlayer(delta) {
  if (health <= 0) return;
  let forward = (pressed.has('KeyW') || pressed.has('ArrowUp') ? 1 : 0) - (pressed.has('KeyS') || pressed.has('ArrowDown') ? 1 : 0);
  let strafe = (pressed.has('KeyD') || pressed.has('ArrowRight') ? 1 : 0) - (pressed.has('KeyA') || pressed.has('ArrowLeft') ? 1 : 0);
  if (!forward && !strafe) return;
  const mag = Math.hypot(forward, strafe); forward /= mag; strafe /= mag;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const speed = CONFIG.playerSpeed * (pressed.has('ShiftLeft') ? 1.35 : 1) * delta;
  const nextX = player.x + (fx * forward + rx * strafe) * speed;
  const nextZ = player.z + (fz * forward + rz * strafe) * speed;
  if (!blocked(nextX, player.z)) player.x = nextX;
  if (!blocked(player.x, nextZ)) player.z = nextZ;
}
function blocked(x, z) {
  if (Math.abs(x) > 34.2 || Math.abs(z) > 34.2) return true;
  return obstacles.some((box) => Math.abs(x - box.x) < box.width / 2 + .46 && Math.abs(z - box.z) < box.depth / 2 + .46);
}

function nearestEnemy(bot) {
  const candidates = bot.team === 'red'
    ? [{ player: true, x: player.x, z: player.z, alive: health > 0 }, ...bots.filter((other) => other.team === 'blue')]
    : bots.filter((other) => other.team === 'red');
  return candidates.filter((target) => target.alive).map((target) => ({ target, distance: Math.hypot(target.x - bot.x, target.z - bot.z) })).sort((a,b) => a.distance - b.distance)[0];
}
function updateBots(now, delta) {
  bots.forEach((bot) => {
    if (!bot.alive) {
      if (now >= bot.respawnAt) respawnBot(bot);
      return;
    }
    const nearest = nearestEnemy(bot); if (!nearest) return;
    const { target, distance } = nearest;
    const dx = target.x - bot.x, dz = target.z - bot.z;
    if (distance > 7.4) {
      const speed = bot.team === 'red' ? 2.25 : 2.0;
      const nextX = bot.x + dx / distance * speed * delta;
      const nextZ = bot.z + dz / distance * speed * delta;
      if (!blocked(nextX, bot.z)) bot.x = nextX;
      if (!blocked(bot.x, nextZ)) bot.z = nextZ;
      bot.group.position.x = bot.x; bot.group.position.z = bot.z;
    }
    bot.group.rotation.y = Math.atan2(-dx, -dz);
    const aimHeight = 1.28 + Math.sin(now * 0.004 + bot.moveSeed) * .06;
    bot.group.position.y = Math.sin(now * 0.004 + bot.moveSeed) * .025;
    bot.group.children[0].position.y = aimHeight;
    if (distance < 27 && now > bot.fireAt) {
      bot.fireAt = now + (bot.team === 'red' ? 1100 + Math.random() * 700 : 2600 + Math.random() * 1000);
      if (target.player) takeDamage(9 + Math.random() * 8, bot.name);
      else if (target.alive) damageBotFromBot(target, 9 + Math.floor(Math.random() * 9), bot);
    }
  });
}
function damageBotFromBot(target, damage, attacker) {
  target.hp -= damage;
  if (target.hp <= 0) {
    target.alive = false; target.group.visible = false; target.respawnAt = performance.now() + 4200;
    if (attacker.team === 'blue') blueScore++; else redScore++;
    syncHud(); addFeed(attacker.name, target.name, attacker.team); checkMatchEnd();
  }
}
function respawnBot(bot) {
  bot.hp = 100; bot.alive = true; bot.group.visible = true;
  const spawn = bot.team === 'blue' ? [[-24,-8],[-22,9],[-29,13]][bots.filter((x) => x.team === 'blue').indexOf(bot)] : [[25,-9],[28,6],[23,15],[30,-17]][bots.filter((x) => x.team === 'red').indexOf(bot)];
  bot.x = spawn[0]; bot.z = spawn[1]; bot.group.position.set(bot.x, 0, bot.z); bot.fireAt = performance.now() + 1600;
}
function takeDamage(amount, attacker) {
  if (health <= 0 || ended) return;
  health = Math.max(0, health - amount); syncHud();
  if (health <= 0) {
    redScore++; syncHud(); addFeed(attacker, 'VOCÊ', 'red'); setMessage('OPERADOR FORA DE COMBATE', 1600); respawnAt = performance.now() + 2400; checkMatchEnd();
  }
}
function respawnPlayer() {
  health = 100; player.x = -27; player.z = Math.random() * 9 - 4.5; yaw = -Math.PI / 2; pitch = 0; syncHud(); setMessage('DE VOLTA À OPERAÇÃO', 1100);
}

function update(delta, now) {
  if (!started || paused || ended) return;
  secondsLeft = Math.max(0, secondsLeft - delta);
  if (health <= 0 && now > respawnAt) respawnPlayer();
  movePlayer(delta); updateBots(now, delta);
  if (weaponRig) { weaponRig.position.z += (-.65 - weaponRig.position.z) * Math.min(1, delta * 11); weaponRig.rotation.x += (0 - weaponRig.rotation.x) * Math.min(1, delta * 10); }
  if (fireHeld && now - lastShot > WEAPONS[weaponIndex].rate) shoot();
  camera.position.set(player.x, 1.66, player.z); camera.rotation.set(pitch, yaw, 0, 'YXZ');
  if (secondsLeft === 0) finishMatch(blueScore >= redScore);
  syncHud();
}
function checkMatchEnd() {
  if (blueScore >= CONFIG.goal || redScore >= CONFIG.goal) finishMatch(blueScore > redScore);
}
function finishMatch(won) {
  if (ended) return;
  ended = true; paused = false; fireHeld = false;
  if (document.pointerLockElement) document.exitPointerLock();
  ui.resultTitle.textContent = won ? 'VITÓRIA' : 'DERROTA';
  ui.resultKicker.textContent = won ? 'SETOR GARANTIDO · FZ ALFA' : 'OPERAÇÃO ENCERRADA';
  ui.resultCopy.textContent = won ? 'Sua unidade dominou a Doca 07.' : 'O esquadrão Bravo tomou a dianteira. Reagrupe e tente de novo.';
  ui.resultBlue.textContent = String(blueScore).padStart(2, '0'); ui.resultRed.textContent = String(redScore).padStart(2, '0');
  ui.result.classList.remove('hidden'); playTone(won ? 680 : 120, .25, 'triangle', .05);
}
function syncHud() {
  ui.blue.textContent = String(blueScore).padStart(2, '0'); ui.red.textContent = String(redScore).padStart(2, '0');
  const mins = Math.floor(secondsLeft / 60), secs = Math.floor(secondsLeft % 60);
  ui.time.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  ui.health.textContent = Math.ceil(health); ui.healthMeter.style.width = `${health}%`;
  ui.healthMeter.style.background = health > 55 ? 'var(--green)' : health > 25 ? 'var(--amber)' : 'var(--red)';
  ui.ammo.textContent = String(ammo).padStart(2, '0'); ui.reserve.textContent = String(reserve).padStart(2, '0');
  ui.weapon.textContent = WEAPONS[weaponIndex].name; ui.weaponClass.textContent = WEAPONS[weaponIndex].className;
  ui.kills.textContent = String(playerKills);
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!renderer || !scene) return;
  const delta = Math.min(clock.getDelta(), .045);
  update(delta, now || performance.now());
  renderer.render(scene, camera);
}

ui.start.addEventListener('click', initGame);
ui.pause.addEventListener('click', showPause);
ui.resume.addEventListener('click', resumeGame);
ui.exit.addEventListener('click', returnToLobby);
ui.resultExit.addEventListener('click', returnToLobby);
ui.again.addEventListener('click', initGame);
document.addEventListener('visibilitychange', () => { if (document.hidden && started && !paused && !ended) showPause(); });
