// Horror events: flickering light and The Watcher. It waits before it comes.
import * as THREE from 'three';

export function createHorror(scene, camera, world, physics, audio) {
  const watcher = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.5, 8), skin);
  body.position.y = 0.95;
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), skin);
  headMesh.position.y = 1.87;
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8fff0, fog: false });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(side * 0.07, 1.9, 0.18);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), skin);
    arm.position.set(side * 0.27, 1.05, 0);
    arm.rotation.z = side * 0.12;
    watcher.add(eye, arm);
  }
  watcher.add(body, headMesh);
  watcher.visible = false;
  scene.add(watcher);

  // idle -> waiting -> flicker -> dark -> watching -> done
  let state = 'idle';
  let time = 0;
  let delay = 0;
  let seenFor = 0;
  const head = new THREE.Vector3();
  const look = new THREE.Vector3();
  const toIt = new THREE.Vector3();
  const spot = new THREE.Vector3();

  function go(next) { state = next; time = 0; }

  // A free spot you can see, as far behind the player as possible
  function placeBehind() {
    camera.getWorldPosition(head);
    camera.getWorldDirection(look);
    look.y = 0;
    look.normalize();
    let best = null, bestScore = Infinity;
    for (let x = -5; x <= 5.5; x += 0.7) {
      for (let z = -17; z <= -1; z += 0.7) {
        toIt.set(x - head.x, 0, z - head.z);
        const d = toIt.length();
        if (d < 3 || d > 8) continue;
        const score = toIt.normalize().dot(look); // -1 is directly behind
        if (score >= bestScore) continue;
        if (physics.closest(spot.set(x, 1.0, z), 0.45)) continue;
        if (!physics.canSee(head, spot.set(x, 1.85, z))) continue;
        bestScore = score;
        best = [x, z];
      }
    }
    if (!best) best = [0, -12];
    watcher.position.set(best[0], 0, best[1]);
    watcher.rotation.y = Math.atan2(head.x - best[0], head.z - best[1]);
  }

  let bait = null, quiet = 0;
  function lure(pos) {
    if (state === 'watching') { bait = pos.clone(); seenFor = 0; time = 0; }
    else if (state !== 'flicker' && state !== 'dark' && quiet <= 0) { bait = pos.clone(); quiet = 25; audio.music('tension'); go('flicker'); }
  }

  function update(dt) {
    time += dt;
    quiet -= dt;
    if (state === 'watching' && bait) {
      toIt.set(bait.x - watcher.position.x, 0, bait.z - watcher.position.z);
      const d = toIt.length();
      if (d > 0.3) watcher.position.addScaledVector(toIt, Math.min(d, 2 * dt) / d);
    }
    if (state === 'idle' || state === 'done') {
      world.setLight(Math.random() < 0.006 ? 0.35 : 1);
    } else if (state === 'waiting') {
      // calm, then the lights get nervous shortly before it appears
      world.setLight(Math.random() < (delay - time < 6 ? 0.08 : 0.01) ? 0.3 : 1);
      if (time > delay) { audio.music('tension'); go('flicker'); }
    } else if (state === 'flicker') {
      world.setLight(Math.random() < 0.5 ? 0.1 : 1);
      if (time > 1.8) { world.setLight(0); audio.blackout(); go('dark'); }
    } else if (state === 'dark') {
      world.setLight(0);
      if (time > 2) {
        placeBehind();
        if (bait) watcher.position.set(bait.x, 0, bait.z);
        watcher.visible = true;
        seenFor = 0;
        audio.appear();
        go('watching');
      }
    } else if (state === 'watching') {
      world.setLight(Math.random() < 0.1 ? 0.15 : 0.6);
      camera.getWorldPosition(head);
      camera.getWorldDirection(look);
      toIt.set(watcher.position.x, 1.7, watcher.position.z).sub(head).normalize();
      if (look.dot(toIt) > 0.82) seenFor += dt;
      if (seenFor > 0.7 || time > 15) {
        if (seenFor > 0.7) audio.screech();
        watcher.visible = false;
        bait = null;
        audio.music('explore');
        go('done');
      }
    }
  }

  return {
    watcher, update, lure,
    get state() { return state; },
    get delay() { return delay; },
    keyTaken() {
      if (state !== 'idle') return;
      delay = 30 + Math.random() * 20; // 30 to 50 seconds
      go('waiting');
    },
    elevatorCalled() {
      // make sure it still shows up while you wait for the lift
      if (state === 'waiting' && delay - time > 7) delay = time + 7;
    }
  };
}
