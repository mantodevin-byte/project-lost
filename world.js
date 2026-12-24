// Environment: bunker map, lights, lock and elevator.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export function makeSign(text, width, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const g = canvas.getContext('2d');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 4),
    new THREE.MeshBasicMaterial({ map, transparent: true }));
  mesh.setText = (t, col = color) => {
    g.clearRect(0, 0, 512, 128);
    g.fillStyle = col;
    g.font = 'bold 48px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, 256, 64, 500);
    map.needsUpdate = true;
  };
  mesh.setText(text);
  return mesh;
}

export function createWorld(scene, physics, audio) {
  let doorL = null, doorR = null;

  // Invisible walls: room border, the two fences and the closed elevator
  const wall = (minX, maxX, minZ, maxZ) => {
    const b = { minX, maxX, minZ, maxZ };
    physics.blockers.push(b);
    return b;
  };
  wall(-7.6, -6.95, -20, 1); wall(6.95, 7.6, -20, 1); wall(-7.6, 7.6, -0.05, 1);
  wall(-7.6, 1.55, -18.3, -17.95); wall(3.45, 7.6, -18.3, -17.95);
  wall(-3.15, -0.45, -17.9, -17.75); wall(3.9, 6.6, -17.9, -17.75);
  const doorWall = wall(1.55, 3.45, -18.1, -17.9);

  async function load(onProgress) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync('./bunker.glb', (e) =>
      onProgress(Math.min(1, e.loaded / (e.total || 5832772)) * 0.85, 'Map wird geladen...'));
    const cheap = new Map(); // simpler materials run much faster on the Quest 2
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (!cheap.has(m)) {
        cheap.set(m, new THREE.MeshLambertMaterial({
          name: m.name, color: m.color, map: m.map, normalMap: m.normalMap,
          emissive: m.emissive, emissiveMap: m.emissiveMap,
          emissiveIntensity: m.emissiveIntensity, side: m.side, vertexColors: m.vertexColors
        }));
      }
      o.material = cheap.get(m);
    });
    scene.add(gltf.scene);
    doorL = gltf.scene.getObjectByName('Aufzugtuer_L');
    doorR = gltf.scene.getObjectByName('Aufzugtuer_R');
    onProgress(0.9, 'Hitboxen werden berechnet...');
    await new Promise((r) => setTimeout(r, 50)); // lets the loading bar draw
    physics.build(gltf.scene, ['Aufzugtuer_L', 'Aufzugtuer_R', 'Stuhl_1', 'Stuhl_2', 'Stuhl_3', 'Telefon', 'Radio', 'Schreibtischlampe']);
    onProgress(1, 'Fertig');
  }

  // Elevator cabin behind the doors
  const metal = new THREE.MeshLambertMaterial({ color: 0x4d5752 });
  for (const [sx, sy, sz, x, y, z, blocks] of [
    [0.1, 2.8, 1.6, 1.6, 1.4, -18.85, true], [0.1, 2.8, 1.6, 3.4, 1.4, -18.85, true],
    [1.9, 2.8, 0.1, 2.5, 1.4, -19.65, true],
    [1.9, 0.1, 1.6, 2.5, -0.05, -18.85, false], [1.9, 0.1, 1.6, 2.5, 2.8, -18.85, false]
  ]) {
    const part = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), metal);
    part.position.set(x, y, z);
    scene.add(part);
    if (blocks) wall(x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2);
  }
  const end = makeSign('ENDE DER DEMO', 1.4, '#ff6060');
  end.position.set(2.5, 1.6, -19.58);
  scene.add(end);

  // Elevator call panel = the lock
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.04),
    new THREE.MeshBasicMaterial({ color: 0xaa1111 }));
  lock.position.set(3.66, 1.5, -17.82);
  const lockSign = makeSign('KEY', 0.55, '#ff5555');
  lockSign.position.set(3.66, 2.0, -17.8);
  scene.add(lock, lockSign);

  // Lights
  const ambient = new THREE.HemisphereLight(0xb8d0c4, 0x2a241c, 0.5);
  scene.add(ambient);
  const lamps = [
    [0xdbffe6, 13, 0, 3.6, -3.5], [0xdbffe6, 13, -2.5, 3.6, -9.5],
    [0xdbffe6, 13, 2.5, 3.6, -14], [0xff2010, 8, 0, 3.2, -18.6]
  ].map(([color, power, x, y, z]) => {
    const lamp = new THREE.PointLight(color, power, 13, 1.8);
    lamp.position.set(x, y, z);
    lamp.userData.power = power;
    scene.add(lamp);
    return lamp;
  });

  // idle -> coming -> open
  let elevator = 'idle';
  let countdown = 0;
  let opened = 0;
  let shown = -1;

  return {
    lock, load,
    get elevator() { return elevator; },
    setLight(power) {
      for (const lamp of lamps) lamp.intensity = lamp.userData.power * power;
      ambient.intensity = 0.15 + 0.35 * power;
    },
    callElevator(seconds) {
      if (elevator !== 'idle') return;
      elevator = 'coming';
      countdown = seconds;
      lock.material.color.set(0xffaa00);
      audio.beep();
    },
    update(dt) {
      if (elevator === 'coming') {
        countdown -= dt;
        const s = Math.max(0, Math.ceil(countdown));
        if (s !== shown) { shown = s; lockSign.setText('LIFT ' + s, '#ffbb33'); if (s % 2 === 0) audio.beep(); }
        if (countdown <= 0) {
          elevator = 'open';
          lockSign.setText('OFFEN', '#44ff66');
          lock.material.color.set(0x11cc33);
          physics.blockers.splice(physics.blockers.indexOf(doorWall), 1);
          audio.elevator();
        }
      }
      if (elevator === 'open' && doorL && opened < 0.78) {
        const step = dt * 0.4;
        opened += step;
        doorL.position.x -= step;
        doorR.position.x += step;
      }
    }
  };
}
