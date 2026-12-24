// Physics: real collision against the triangles of the map (three-mesh-bvh).
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export function createPhysics() {
  let bvh = null;
  const blockers = []; // invisible walls on the floor plan: {minX,maxX,minZ,maxZ}
  const target = {};
  const n = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ray = new THREE.Ray();

  // Collect every triangle of the map (except moving parts) into one collision mesh
  function build(root, skipNames) {
    root.updateMatrixWorld(true);
    const meshes = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      for (let p = o; p; p = p.parent) if (skipNames.includes(p.name)) return;
      meshes.push(o);
    });
    const count = meshes.reduce((s, m) => s + (m.geometry.index || m.geometry.attributes.position).count, 0);
    const data = new Float32Array(count * 3);
    let i = 0;
    for (const m of meshes) {
      const pos = m.geometry.attributes.position;
      const index = m.geometry.index;
      const total = index ? index.count : pos.count;
      for (let k = 0; k < total; k++) {
        c.fromBufferAttribute(pos, index ? index.getX(k) : k).applyMatrix4(m.matrixWorld);
        data[i++] = c.x; data[i++] = c.y; data[i++] = c.z;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data, 3));
    bvh = new MeshBVH(geo);
  }

  function closest(point, radius) {
    return bvh ? bvh.closestPointToPoint(point, target, 0, radius) : null;
  }

  // Push a ball out of the map. Returns the surface normal if it touched.
  function pushSphere(pos, radius) {
    let touched = null;
    for (let i = 0; i < 3; i++) {
      const hit = closest(pos, radius);
      if (!hit || hit.distance >= radius) break;
      n.subVectors(pos, hit.point);
      const d = n.length();
      if (d < 1e-6) n.set(0, 1, 0); else n.divideScalar(d);
      pos.addScaledVector(n, radius - d);
      touched = n;
    }
    return touched;
  }

  // Body hitbox: a standing capsule made of three balls, pushed only sideways
  function pushBody(head, radius) {
    const x0 = head.x, z0 = head.z;
    let x = x0, z = z0;
    const heights = [0.45, Math.max(0.6, head.y * 0.6), Math.max(0.7, head.y - 0.15)];
    for (let round = 0; round < 3; round++) {
      for (const h of heights) {
        c.set(x, h, z);
        const hit = closest(c, radius);
        if (!hit) continue;
        const dx = x - hit.point.x, dy = h - hit.point.y, dz = z - hit.point.z;
        const flat = Math.hypot(dx, dz);
        if (flat < 1e-4) continue;
        const need = Math.sqrt(Math.max(0, radius * radius - dy * dy)) - flat;
        if (need > 0) { x += dx / flat * need; z += dz / flat * need; }
      }
      for (const b of blockers) {
        const dx = x - THREE.MathUtils.clamp(x, b.minX, b.maxX);
        const dz = z - THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
        const d = Math.hypot(dx, dz);
        if (d > 0 && d < radius) { x += dx / d * (radius - d); z += dz / d * (radius - d); }
      }
    }
    return { x: x - x0, z: z - z0 };
  }

  // A hand cannot go through walls or tables
  function clampHand(head, hand, radius) {
    if (!bvh) return false;
    ray.origin.copy(head);
    ray.direction.subVectors(hand, head);
    const length = ray.direction.length();
    if (length < 1e-4) return false;
    ray.direction.divideScalar(length);
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    let touched = false;
    if (hit && hit.distance < length) {
      hand.copy(hit.point).addScaledVector(ray.direction, -radius);
      touched = true;
    }
    return pushSphere(hand, radius) !== null || touched;
  }

  // Is there a free line between two points?
  function canSee(from, to) {
    if (!bvh) return true;
    ray.origin.copy(from);
    ray.direction.subVectors(to, from);
    const length = ray.direction.length();
    ray.direction.divideScalar(length);
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    return !hit || hit.distance > length;
  }

  return { build, pushSphere, pushBody, clampHand, canSee, closest, blockers };
}
