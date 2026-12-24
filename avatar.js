// Main character from spieler.glb (no skeleton, so it glides instead of walking).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function createAvatar(scene, camera, renderer, player, mirror) {
  // the controller hands get the old man's skin
  for (const hand of player.hands) hand.model.group.traverse((o) => {
    if (!o.isMesh) return;
    o.material.map = null;
    o.material.color.setHex(0xa8705a);
    o.material.emissive.setHex(0x150a06);
    o.material.needsUpdate = true;
  });

  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  let mesh = null, full = null, own = null;

  new GLTFLoader().load('./spieler.glb', (gltf) => {
    gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
    const map = mesh.material.map;
    mesh.material = new THREE.MeshLambertMaterial({ map, emissive: 0x222222, emissiveMap: map });
    full = mesh.geometry;
    // what you see yourself: no head, beard or stiff arms in your face
    const pos = full.attributes.position, index = full.index.array, keep = [];
    const hidden = (i) => pos.getY(i) > 1.15 || Math.abs(pos.getX(i)) > 0.27;
    for (let i = 0; i < index.length; i += 3) {
      if (!hidden(index[i]) && !hidden(index[i + 1]) && !hidden(index[i + 2])) keep.push(index[i], index[i + 1], index[i + 2]);
    }
    own = full.clone();
    own.setIndex(keep);
    mesh.geometry = own;
    group.add(gltf.scene);
  });

  const render = mirror.onBeforeRender;
  mirror.onBeforeRender = function (...args) {
    if (mesh) mesh.geometry = full; // the mirror shows all of him
    render.apply(this, args);
    if (mesh) mesh.geometry = own;
  };

  const head = new THREE.Vector3(), forward = new THREE.Vector3();
  function update() {
    group.visible = !!mesh && renderer.xr.isPresenting;
    if (!mesh) return; // until it has loaded, the old body stays
    player.body.group.visible = false;
    camera.getWorldPosition(head);
    camera.getWorldDirection(forward).setY(0).normalize();
    const floor = player.rig.position.y;
    const size = THREE.MathUtils.clamp((head.y - floor) / 1.65, 0.55, 1.1);
    group.scale.setScalar(size);
    group.position.set(head.x - forward.x * 0.16, floor, head.z - forward.z * 0.16);
    group.rotation.y = Math.atan2(forward.x, forward.z);
  }

  return { update };
}
