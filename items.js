// Objects you can grab, drop and throw. The key opens the elevator.
import * as THREE from 'three';

export function createItems(scene, physics, player, world, horror, audio) {
  const items = [];

  function add(kind, mesh, radius, x, y, z) {
    mesh.position.set(x, y, z);
    scene.add(mesh);
    const materials = [];
    mesh.traverse((o) => {
      if (o.isMesh && !materials.includes(o.material)) {
        o.material.userData.base = o.material.emissive.clone();
        materials.push(o.material);
      }
    });
    const item = {
      kind, mesh, radius, materials, home: mesh.position.clone(),
      velocity: new THREE.Vector3(), holder: null, button: null,
      asleep: false, idle: 0, used: false
    };
    items.push(item);
    return item;
  }

  function makeKey() {
    const g = new THREE.Group();
    const gold = new THREE.MeshPhongMaterial({ color: 0xe0a526, emissive: 0x3a2400, specular: 0xfff0b0, shininess: 90 });
    const gem = new THREE.MeshPhongMaterial({ color: 0xc01818, emissive: 0x600000, specular: 0xffffff, shininess: 120 });
    const part = (geometry, mat, x, y, z) => {
      const m = new THREE.Mesh(geometry, mat);
      m.position.set(x, y, z); g.add(m);
      return m;
    };
    const ring = (r, t, x, z) => { part(new THREE.TorusGeometry(r, t, 10, 24), gold, x, 0, z).rotation.x = Math.PI / 2; };
    ring(0.042, 0.009, 0, 0.085); ring(0.022, 0.005, 0, 0.085);
    for (const x of [-0.045, 0.045]) ring(0.014, 0.005, x, 0.09);
    ring(0.014, 0.005, 0, 0.135);
    part(new THREE.OctahedronGeometry(0.016), gem, 0, 0, 0.085);
    part(new THREE.CylinderGeometry(0.008, 0.008, 0.15, 12), gold, 0, 0, -0.035).rotation.x = Math.PI / 2;
    for (const z of [0.035, 0.015, -0.065]) part(new THREE.CylinderGeometry(0.014, 0.014, 0.008, 12), gold, 0, 0, z).rotation.x = Math.PI / 2;
    for (const [w, z] of [[0.034, -0.103], [0.02, -0.086], [0.028, -0.07]]) part(new THREE.BoxGeometry(w, 0.007, 0.01), gold, w / 2, 0, z);
    return g;
  }

  function makeCan(color) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 12),
      new THREE.MeshLambertMaterial({ color })));
    return g;
  }

  const key = add('key', makeKey(), 0.02, -0.12, 1.0, -7.02);
  add('can', makeCan(0x8a2d22), 0.055, -2.45, 1.05, -7.1);
  add('can', makeCan(0x2d5a7a), 0.055, -4.3, 1.45, -4.4);
  add('can', makeCan(0x6b7a2d), 0.055, -4.1, 1.45, -3.9);

  world.lock.visible = false;
  const socket = new THREE.Group();
  socket.position.copy(world.lock.position);
  const steel = new THREE.MeshPhongMaterial({ color: 0x6d7773, specular: 0x999999 });
  const black = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05), steel);
  plate.position.z = -0.01;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), black);
  hole.position.z = 0.017;
  const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.05), black);
  slot.position.set(0, -0.028, 0.0172);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 24), steel);
  rim.position.z = 0.018;
  socket.add(plate, hole, slot, rim);
  scene.add(socket);
  let inserted = -1;
  const from = new THREE.Vector3(), to = new THREE.Vector3();

  const offset = new THREE.Vector3();
  function reachable(hand) {
    let best = null, bestDist = Infinity;
    for (const item of items) {
      if (item.used || item.holder) continue;
      const p = item.mesh.position;
      // generous reach: roughly next to it is enough, also from above (no bending down)
      const side = Math.hypot(p.x - hand.position.x, p.z - hand.position.z);
      const above = hand.position.y - p.y;
      if (side > 0.45 || above < -0.35 || above > 1.15) continue;
      const d = p.distanceTo(hand.position);
      if (d < bestDist) { best = item; bestDist = d; }
    }
    return best;
  }

  function grab(hand, button) {
    if (hand.holding || hand.pointing) return;
    const item = reachable(hand);
    if (!item) return;
    item.holder = hand;
    item.button = button;
    item.asleep = false;
    hand.holding = item;
    player.buzz(hand, 0.6, 70);
    audio.pickup();
    if (item === key) horror.keyTaken(); // the Watcher comes later, not now
  }

  function release(hand, button) {
    const item = hand.holding;
    if (!item || item.button !== button) return;
    hand.holding = null;
    item.holder = null;
    item.idle = 0;
    item.velocity.copy(hand.velocity).clampLength(0, 7);
  }

  for (const hand of player.hands) {
    hand.onGrab = grab;
    hand.onRelease = release;
  }

  function fall(item, dt) {
    const pos = item.mesh.position;
    item.velocity.y -= 9.8 * dt;
    const steps = Math.min(12, Math.max(1, Math.ceil(item.velocity.length() * dt / (item.radius * 0.6))));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      pos.addScaledVector(item.velocity, h);
      const normal = physics.pushSphere(pos, item.radius);
      if (!normal) continue;
      const into = item.velocity.dot(normal);
      if (into < 0) {
        if (into < -0.9) audio.clank(Math.min(1, -into / 4));
        if (into < -3.6 && item.button && api.onNoise) api.onNoise(pos);
        item.velocity.addScaledVector(normal, -into * (into < -0.9 ? 1.3 : 1)); // small bounce
        item.velocity.multiplyScalar(0.9);                                      // friction
      }
      if (normal.y > 0.7 && item.velocity.length() < 0.25) {
        item.velocity.set(0, 0, 0);
        item.asleep = true;
        break;
      }
    }
  }

  function goHome(item) {
    item.mesh.position.copy(item.home);
    item.mesh.rotation.set(0, 0, 0);
    item.velocity.set(0, 0, 0);
    item.asleep = false;
    item.idle = 0;
  }

  function update(dt) {
    if (inserted >= 0 && inserted < 1.6) {
      inserted += dt;
      key.mesh.position.lerpVectors(from, to, Math.min(1, inserted / 0.7));
      key.mesh.rotation.z = -Math.PI / 2 * THREE.MathUtils.clamp((inserted - 0.8) / 0.6, 0, 1);
      if (inserted >= 1.6) { audio.clank(1); world.callElevator(18); horror.elevatorCalled(); }
    }
    const near = player.hands.filter((h) => h.active && !h.holding).map(reachable);
    for (const item of items) {
      if (item.used) continue;
      const pos = item.mesh.position;
      // glow when a hand is close enough to grab it
      for (const m of item.materials) {
        m.emissive.copy(m.userData.base);
        if (near.includes(item)) m.emissive.addScalar(0.18);
      }
      if (item.holder) {
        offset.set(0, 0, item.kind === 'key' ? -0.09 : -0.045).applyQuaternion(item.holder.quaternion);
        pos.copy(item.holder.position).add(offset);
        item.mesh.quaternion.copy(item.holder.quaternion);
        if (item === key && world.elevator === 'idle' && world.powered && pos.distanceTo(world.lock.position) < 0.3) {
          player.buzz(item.holder, 1, 200);
          item.holder.holding = null;
          item.holder = null;
          item.used = true;
          from.copy(pos);
          to.copy(world.lock.position).z += 0.09; // the tip disappears in the keyhole
          item.mesh.rotation.set(0, 0, 0);
          inserted = 0;
        }
        continue;
      }
      if (!item.asleep) fall(item, dt);
      // nothing gets lost: things that fall out of the map or stay far away come back
      item.idle += dt;
      const far = pos.distanceTo(item.home) > 1;
      if (pos.y < -0.6 || (item === key && far && item.idle > 25)) goHome(item);
    }
  }

  const api = { items, key, update, add, onNoise: null };
  return api;
}
