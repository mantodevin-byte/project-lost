// Own body: monkey torso, arms that follow the hands, walking legs and a tail.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export function createBody(scene) {
  const fur = new THREE.MeshLambertMaterial({ color: 0x4a2f1d, emissive: 0x0d0703 });
  const light = new THREE.MeshLambertMaterial({ color: 0x8a6244, emissive: 0x120a05 });
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const tube = (r1, r2, mat = fur) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, 1, 8), mat);
    group.add(m);
    return m;
  };
  const ball = (r, mat = fur) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    group.add(m);
    return m;
  };
  const d = new THREE.Vector3();
  function between(mesh, a, b) {
    d.subVectors(b, a);
    const len = d.length();
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.scale.set(1, len, 1);
    if (len > 1e-4) mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
  }

  // Two-bone joint: finds the elbow or knee between start and end
  const dir = new THREE.Vector3(), side = new THREE.Vector3();
  function joint(out, a, b, l1, l2, pole) {
    dir.subVectors(b, a);
    let dist = dir.length();
    dir.normalize();
    const stretch = Math.max(1, dist / (l1 + l2));
    l1 *= stretch; l2 *= stretch;
    dist = THREE.MathUtils.clamp(dist, 0.05, l1 + l2 - 0.001);
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const out2 = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    side.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    out.copy(a).addScaledVector(dir, along).addScaledVector(side, out2);
  }

  const torso = tube(0.1, 0.14);
  const chest = ball(0.14);
  const belly = ball(0.11, light);
  const hips = ball(0.12);
  const arms = [-1, 1].map((s) => ({ s, shoulder: ball(0.07), upper: tube(0.05, 0.062), elbow: ball(0.047), lower: tube(0.033, 0.047), wrist: ball(0.033) }));
  const legs = [-1, 1].map((s) => ({ s, upper: tube(0.055, 0.075), knee: ball(0.055), lower: tube(0.04, 0.053), foot: ball(0.07, light) }));
  const tail = Array.from({ length: 6 }, (_, i) => tube(0.03 - i * 0.003, 0.028 - i * 0.003));

  const f = new THREE.Vector3(0, 0, -1), r = new THREE.Vector3(), want = new THREE.Vector3();
  const neck = new THREE.Vector3(), hip = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const mid = new THREE.Vector3(), pole = new THREE.Vector3(), move = new THREE.Vector3();
  let phase = 0, time = 0;

  function update(dt, head, headQuat, hands, velocity) {
    time += dt;
    want.set(0, 0, -1).applyQuaternion(headQuat);
    want.y = 0;
    if (want.lengthSq() > 0.05) f.lerp(want.normalize(), 1 - Math.exp(-7 * dt)).normalize();
    r.set(-f.z, 0, f.x);

    neck.copy(head).addScaledVector(f, -0.17);
    neck.y = head.y - 0.22;
    hip.copy(neck).addScaledVector(f, -0.04);
    hip.y = Math.max(0.18, neck.y - 0.5);

    a.copy(neck); a.y -= 0.14;
    chest.position.copy(a);
    chest.scale.set(1.1, 0.85, 0.8);
    chest.rotation.y = Math.atan2(-f.x, -f.z);
    between(torso, hip, a);
    belly.position.lerpVectors(hip, a, 0.55).addScaledVector(f, 0.085);
    belly.scale.set(1, 1.5, 0.6);
    belly.rotation.y = chest.rotation.y;
    hips.position.copy(hip);

    arms.forEach((arm) => {
      const hand = hands[arm.s < 0 ? 0 : 1];
      a.copy(neck).addScaledVector(r, arm.s * 0.19); a.y -= 0.08;
      b.set(0, 0, 0.05).applyQuaternion(hand.quaternion).add(hand.position);
      arm.shoulder.visible = arm.upper.visible = arm.elbow.visible = arm.lower.visible = arm.wrist.visible = hand.active;
      pole.copy(r).multiplyScalar(arm.s * 0.7).addScaledVector(f, -0.5); pole.y -= 0.8;
      joint(mid, a, b, 0.29, 0.28, pole);
      arm.shoulder.position.copy(a);
      between(arm.upper, a, mid);
      arm.elbow.position.copy(mid);
      between(arm.lower, mid, b);
      arm.wrist.position.copy(b);
    });

    const speed = Math.hypot(velocity.x, velocity.z);
    phase += speed * dt * 4;
    const amount = Math.min(speed / 2.5, 1);
    move.copy(velocity).setY(0).normalize();
    legs.forEach((leg) => {
      const p = phase + (leg.s > 0 ? Math.PI : 0);
      a.copy(hip).addScaledVector(r, leg.s * 0.1);
      b.copy(a).addScaledVector(move, Math.sin(p) * 0.25 * amount).addScaledVector(f, 0.03);
      b.y = 0.05 + Math.max(0, Math.cos(p)) * 0.13 * amount;
      const bone = hip.y * 0.5 + 0.03;
      pole.copy(f);
      joint(mid, a, b, bone, bone, pole);
      between(leg.upper, a, mid);
      leg.knee.position.copy(mid);
      between(leg.lower, mid, b);
      leg.foot.position.copy(b).addScaledVector(f, 0.05);
      leg.foot.scale.set(0.8, 0.5, 1.3);
      leg.foot.rotation.y = chest.rotation.y;
    });

    a.copy(hip).addScaledVector(f, -0.1);
    tail.forEach((piece, i) => {
      b.copy(a).addScaledVector(f, -0.09).addScaledVector(r, Math.sin(time * 2 + i * 0.7) * 0.03);
      b.y += i < 2 ? -0.05 : (i - 2) * 0.03;
      b.y = Math.max(0.04, b.y);
      between(piece, a, b);
      a.copy(b);
    });
  }

  return { group, update };
}
