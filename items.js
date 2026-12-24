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
    const gold = new THREE.MeshLambertMaterial({ color: 0xffcc33, emissive: 0x886600 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 8, 16), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = 0.07;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.14), gold);
    shaft.position.z = -0.04;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.018), gold);
    tooth.position.set(0.028, 0, -0.1);
    g.add(ring, shaft, tooth);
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
        if (item === key && world.elevator === 'idle' && pos.distanceTo(world.lock.position) < 0.3) {
          player.buzz(item.holder, 1, 200);
          item.holder.holding = null;
          item.holder = null;
          item.used = true;
          scene.remove(item.mesh);
          world.callElevator(18);
          horror.elevatorCalled();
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

  return { items, key, update };
}
