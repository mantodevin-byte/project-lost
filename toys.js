// Movable props, flashlight, inventory (B), drawer, lever and valve.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Swaps the map's telephone for telephone.glb, same size and place.
function newPhone(item, node, size) {
  const textures = new THREE.TextureLoader();
  const map = textures.load('./telefon_farbe.jpg');
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = textures.load('./telefon_normal.jpg');
  map.flipY = normalMap.flipY = false;
  const material = new THREE.MeshLambertMaterial({ map, normalMap });
  material.userData.base = material.emissive.clone();
  new GLTFLoader().load('./telephone.glb', (gltf) => {
    const model = new THREE.Group();
    model.add(gltf.scene);
    gltf.scene.traverse((o) => { if (o.isMesh) o.material = material; });
    let bounds = new THREE.Box3().setFromObject(model);
    const s = bounds.getSize(new THREE.Vector3());
    model.scale.setScalar(Math.max(size.x, size.z) / Math.max(s.x, s.z));
    bounds = new THREE.Box3().setFromObject(model);
    const c = bounds.getCenter(new THREE.Vector3());
    model.position.set(-c.x, -size.y / 2 - bounds.min.y, -c.z);
    node.removeFromParent();
    item.mesh.add(model);
    item.materials.push(material);
  });
}

export function createToys(scene, physics, player, items, world, horror, audio) {
  const lambert = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
  const box = (w, h, d, color, x = 0, y = 0, z = 0, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
    m.position.set(x, y, z); parent.add(m); return m;
  };
  function label(width) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d'), map = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, fog: false }));
    s.scale.set(width, width / 4, 1); scene.add(s);
    let last;
    s.set = (text, color = '#cfe8d4') => {
      if (text === last) return;
      last = text;
      g.fillStyle = '#060b09'; g.fillRect(0, 0, 512, 128);
      g.fillStyle = color; g.font = 'bold 40px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 256, 64, 490); map.needsUpdate = true;
    };
    return s;
  }

  // flashlight: one spotlight that always exists, so shaders never recompile
  const torchMesh = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.18, 10), lambert(0x555b60, 0x15171a));
  tube.rotation.x = Math.PI / 2; torchMesh.add(tube);
  const torch = items.add('torch', torchMesh, 0.04, 0.2, 1.25, -7.05);
  const light = new THREE.SpotLight(0xfff2d0, 0, 14, 0.42, 0.5, 1.4);
  scene.add(light, light.target);
  let charge = 300;

  // drawer cabinet right of the reception desk, battery inside
  box(0.6, 0.7, 0.5, 0x3a423e, 0.85, 0.35, -7.55);
  physics.blockers.push({ minX: 0.55, maxX: 1.15, minZ: -7.8, maxZ: -7.3 });
  const drawer = new THREE.Group(); drawer.position.set(0.85, 0.74, -7.55); scene.add(drawer);
  box(0.54, 0.02, 0.46, 0x59645e, 0, 0, 0, drawer);
  box(0.56, 0.1, 0.03, 0x6d7a72, 0, 0.02, 0.24, drawer);
  const note = label(0.36); note.set('STROM: HEBEL + VENTIL', '#ffbb33');
  const battery = items.add('battery', box(0.05, 0.05, 0.11, 0x33aa55), 0.03, 0.85, 0.78, -7.55);
  battery.asleep = true;
  let inDrawer = true;

  // lever and valve left of the lift
  box(0.2, 0.3, 0.06, 0x3a423e, 1.34, 1.3, -17.9);
  const lever = new THREE.Group(); lever.position.set(1.34, 1.3, -17.84); scene.add(lever);
  box(0.04, 0.04, 0.2, 0xa81c1c, 0, 0, 0.1, lever); lever.rotation.x = -0.8;
  const valve = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 20), lambert(0xa85a1c, 0x1c0c00));
  valve.position.set(0.9, 1.3, -17.83); scene.add(valve);
  box(0.24, 0.03, 0.02, 0xa85a1c, 0, 0, 0, valve); box(0.03, 0.24, 0.02, 0xa85a1c, 0, 0, 0, valve);
  const power = label(0.6); power.position.set(1.12, 1.8, -17.8);
  let leverOn = false, turned = 0;
  world.powered = false;

  let props = null, radio = null;
  function setup() {
    props = [];
    for (const name of ['Stuhl_1', 'Stuhl_2', 'Stuhl_3', 'Telefon', 'Radio', 'Schreibtischlampe']) {
      const node = scene.getObjectByName(name);
      if (!node) continue;
      const bounds = new THREE.Box3().setFromObject(node);
      const center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3());
      const pivot = new THREE.Group(); pivot.position.copy(center); scene.add(pivot); pivot.attach(node);
      node.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
      const item = items.add(name, pivot, Math.min(0.45, Math.max(0.05, size.y / 2)), center.x, center.y, center.z);
      item.asleep = true;
      item.big = name.startsWith('Stuhl');
      props.push(item);
      if (name === 'Telefon') newPhone(item, node, size);
      if (name === 'Radio') radio = item;
    }
  }

  items.onNoise = (pos) => horror.lure(pos);

  const bag = [];
  const inventory = label(0.22);
  const bWas = [false, false];
  let hissIn = 0;
  const head = new THREE.Vector3(), tmp = new THREE.Vector3();
  const names = { torch: 'Lampe', battery: 'Batterie', key: 'Schlüssel', can: 'Dose', Telefon: 'Telefon', Radio: 'Radio', Schreibtischlampe: 'Tischlampe' };

  function stash(hand, i) {
    const item = hand.holding;
    if (item) {
      if (item.big || bag.length >= 4) return;
      hand.holding = null; item.holder = null; item.used = true; scene.remove(item.mesh); bag.push(item);
    } else if (bag.length) {
      const next = bag.shift();
      next.used = false; next.holder = hand; next.button = 'inv'; next.asleep = false; hand.holding = next;
      next.mesh.position.copy(hand.position); scene.add(next.mesh);
    } else return;
    player.buzz(hand, 0.5, 50); audio.pickup();
  }

  function update(dt) {
    if (!props) setup();
    player.hands.forEach((hand, i) => {
      const buttons = hand.active && hand.source.gamepad ? hand.source.gamepad.buttons : [];
      const b = i === 1 && !!(buttons[5] && buttons[5].pressed);
      if (b && !bWas[i]) stash(hand, i);
      bWas[i] = b;
      if (!hand.active || !(buttons[0] && buttons[0].pressed) || hand.pointing || hand.holding) return;
      const near = (p, r) => hand.position.distanceTo(p) < r;
      if (near(tmp.set(drawer.position.x, drawer.position.y, drawer.position.z + 0.26), 0.3)) {
        drawer.position.z = THREE.MathUtils.clamp(hand.position.z - 0.24, -7.55, -7.2);
      }
      if (!leverOn && near(lever.position, 0.4)) { leverOn = true; lever.rotation.x = 0.8; audio.clank(1); player.buzz(hand, 1, 100); }
      if (turned < 2 && near(valve.position, 0.35)) {
        turned += dt; valve.rotation.z -= dt * 4; player.buzz(hand, 0.3, 20);
        if (turned >= 2) audio.beep();
      }
    });
    world.powered = leverOn && turned >= 2;
    power.set(world.powered ? 'STROM AN' : 'STROM AUS: HEBEL + VENTIL', world.powered ? '#44ff66' : '#ff5555');
    note.position.set(0.85, 0.88, drawer.position.z + 0.27);

    if (inDrawer) {
      if (battery.holder) inDrawer = false;
      else { battery.used = drawer.position.z < -7.4; battery.asleep = true; battery.mesh.position.set(0.85, 0.78, drawer.position.z); }
    }
    if (!battery.used && !inDrawer && !torch.used && battery.mesh.position.distanceTo(torch.mesh.position) < 0.15) {
      charge = 300; battery.used = true; scene.remove(battery.mesh);
      if (battery.holder) { battery.holder.holding = null; battery.holder = null; }
      audio.beep();
    }
    const on = !torch.used && charge > 0 && (torch.holder || torch.mesh.position.distanceTo(torch.home) > 0.3);
    if (on) charge -= dt;
    light.intensity = on ? (charge < 30 && Math.random() < 0.3 ? 3 : 25) : 0;
    light.position.copy(torch.mesh.position);
    light.target.position.set(0, 0, -1).applyQuaternion(torch.mesh.quaternion).add(light.position);

    // walking into a chair pushes it
    player.rig.children[0].getWorldPosition(head);
    for (const item of props) {
      if (!item.big || item.holder) continue;
      tmp.subVectors(item.mesh.position, head).setY(0);
      if (tmp.length() < 0.5) { item.velocity.copy(tmp.normalize()).multiplyScalar(1.4); item.asleep = false; }
    }

    hissIn -= dt;
    if (radio && hissIn <= 0 && horror.watcher.visible) {
      const d = horror.watcher.position.distanceTo(radio.mesh.position);
      audio.static(Math.max(0.15, 1 - d / 14)); hissIn = 0.3;
    }

    const left = player.hands[0];
    inventory.visible = left.active && bag.length > 0;
    inventory.position.copy(left.position).y += 0.12;
    inventory.set(bag.map((item) => names[item.kind] || item.kind).join(', '));
  }

  return { update };
}
