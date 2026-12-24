// Mirror near the start, a face for the mirror image, and fur texture.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export function createMirror(scene, camera, player) {
  // fine hair strokes, drawn in code
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const v = 150 + Math.random() * 105 | 0;
    g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 5 + Math.random() * 7);
  }
  const hair = new THREE.CanvasTexture(c);
  hair.colorSpace = THREE.SRGBColorSpace;
  hair.wrapS = hair.wrapT = THREE.RepeatWrapping;

  const fur = player.body.group.children[0].material;   // torso
  const light = player.body.group.children[2].material; // belly
  for (const root of [player.body.group, ...player.hands.map((h) => h.model.group)]) root.traverse((o) => {
    if (o.isMesh) { o.material.map = hair; o.material.needsUpdate = true; }
  });

  const head = new THREE.Group();
  head.visible = false; // only the mirror sees it, otherwise it would block your eyes
  player.body.group.add(head);
  const part = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); head.add(m);
    return m;
  };
  const white = new THREE.MeshLambertMaterial({ color: 0xf4f1e8, emissive: 0x333333 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x120a06 });
  white.userData.noTint = dark.userData.noTint = true;
  part(0.13, fur, 0, -0.01, 0.02);
  part(0.095, light, 0, -0.02, -0.055, 1, 1.05, 0.7);       // face
  part(0.06, light, 0, -0.065, -0.11, 1.15, 0.75, 0.8);     // muzzle
  for (const s of [-1, 1]) {
    part(0.045, fur, s * 0.135, 0, 0.02, 0.5, 1, 1);        // ears
    part(0.026, light, s * 0.147, 0, 0.01, 0.4, 1, 1);
    part(0.022, white, s * 0.038, 0.01, -0.115, 1, 1, 0.5); // eyes
    part(0.011, dark, s * 0.036, 0.01, -0.128, 1, 1, 0.5);
    part(0.007, dark, s * 0.014, -0.05, -0.158);            // nostrils
  }
  part(0.03, dark, 0, -0.085, -0.152, 1.3, 0.18, 0.4);      // mouth

  const mirror = new Reflector(new THREE.PlaneGeometry(1.4, 2), { textureWidth: 512, textureHeight: 768, color: 0x9aa4a0 });
  mirror.position.set(0.8, 1.15, -0.2);
  mirror.rotation.y = Math.PI;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 0.04), new THREE.MeshLambertMaterial({ color: 0x3a423e }));
  frame.position.set(0.8, 1.15, -0.17);
  scene.add(frame, mirror);

  const render = mirror.onBeforeRender;
  mirror.onBeforeRender = function (...args) {
    head.visible = true; head.updateMatrixWorld(true);
    render.apply(this, args);
    head.visible = false;
  };

  const eye = new THREE.Vector3();
  function update() {
    camera.getWorldPosition(head.position);
    camera.getWorldQuaternion(head.quaternion);
    camera.getWorldPosition(eye);
    mirror.visible = eye.distanceTo(mirror.position) < 4.5; // saves performance far away
  }

  return { update, mesh: mirror };
}
