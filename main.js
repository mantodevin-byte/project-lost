// PROJECT LOST - start point. Connects all modules.
import * as THREE from 'three';
import { createPhysics } from './physics.js?v=3';
import { createWorld } from './world.js?v=6';
import { createPlayer } from './player.js?v=3';
import { createItems } from './items.js?v=8';
import { createHorror } from './horror.js?v=6';
import { createAudio } from './audio.js?v=6';
import { createMirror } from './mirror.js?v=10';
import { createAvatar } from './avatar.js?v=10';
import { createToys } from './toys.js?v=9';
import { createVRUI } from './vrui.js?v=7';
import { createUI, loadSettings } from './ui.js?v=3';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1); // sharper in the middle, faster at the edges
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020304);
scene.fog = new THREE.Fog(0x020304, 8, 30);
const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 60);
camera.position.set(0, 1.6, 0);

const settings = loadSettings();
const audio = createAudio(settings);
const ui = createUI(settings, audio);
const physics = createPhysics();
const world = createWorld(scene, physics, audio);
const player = createPlayer(renderer, scene, camera, physics, audio, settings);
const horror = createHorror(scene, camera, world, physics, audio);
const items = createItems(scene, physics, player, world, horror, audio);
const mirror = createMirror(scene, camera, player);
const avatar = createAvatar(scene, camera, renderer, player, mirror.mesh);
const toys = createToys(scene, physics, player, items, world, horror, audio);
const vrui = createVRUI(renderer, scene, camera, player, settings, audio);

window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let loaded = false;
let time = 0;
const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  const dt = Math.min(timer.getDelta(), 0.05);
  time += dt;
  audio.tick();
  if (renderer.xr.isPresenting) {
    player.update(dt);
    vrui.update(dt);
    mirror.update();
    avatar.update();
    toys.update(dt);
    items.update(dt);
    world.update(dt);
    horror.update(dt);
  } else {
    player.update(dt);
    camera.rotation.set(-0.05, Math.sin(time * 0.12) * 0.5, 0); // slow look around behind the menu
  }
  renderer.render(scene, camera);
});

// ---------- Start button: asks the Quest for permission to enter VR ----------
const button = document.getElementById('start');
const info = document.getElementById('status');

button.addEventListener('click', async () => {
  button.disabled = true;
  try {
    audio.start();
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    session.addEventListener('end', () => {
      document.getElementById('menu').hidden = false;
      camera.position.set(0, 1.6, 0);
      button.disabled = false;
      button.textContent = 'WEITER (VR)';
      audio.music('menu');
      for (const hand of player.hands) hand.model.group.visible = false;
    });
    await renderer.xr.setSession(session);
    document.getElementById('menu').hidden = true;
    audio.music(['flicker', 'dark', 'watching'].includes(horror.state) ? 'tension' : 'explore');
  } catch (e) {
    info.textContent = 'VR konnte nicht starten: ' + e.name + ' - ' + e.message;
    button.disabled = false;
  }
});

async function boot() {
  ui.show('loading');
  try {
    await world.load(ui.progress);
  } catch (e) {
    ui.progress(0, 'bunker.glb konnte nicht geladen werden: ' + e.message);
    return;
  }
  loaded = true;
  ui.show('main');
  const vr = navigator.xr && await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (vr) {
    info.textContent = 'Bereit. Drücke START und erlaube den VR-Zugriff.';
    button.textContent = 'START (VR)';
    button.disabled = false;
  } else {
    info.textContent = 'VR geht in diesem Fenster nicht. Öffne die Adresse direkt im Meta Quest Browser.';
    button.textContent = 'VR nicht verfügbar';
  }
}
boot();

// Used for testing
window.__game = { THREE, scene, camera, renderer, world, player, items, horror, physics, audio, settings, get loaded() { return loaded; } };
