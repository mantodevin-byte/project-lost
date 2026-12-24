// Animated monkey hands: fingers curl with trigger, grip and thumb buttons.
// Local axes: fingers point to -Z, thumb is up (+Y), palm faces inward.
import * as THREE from 'three';

const fur = new THREE.MeshLambertMaterial({ color: 0x5a3a24, emissive: 0x140b05 });
const skin = new THREE.MeshLambertMaterial({ color: 0xa8775a, emissive: 0x1c100a });

function segment(length, radius, material) {
  const geo = new THREE.CapsuleGeometry(radius, length - radius, 2, 6);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, -length / 2);
  return new THREE.Mesh(geo, material);
}

function finger(length, radius) {
  const base = new THREE.Group();
  const tip = new THREE.Group();
  base.add(segment(length, radius, fur));
  tip.position.z = -length;
  tip.add(segment(length * 0.8, radius * 0.9, skin));
  base.add(tip);
  return { base, tip };
}

export function createHand(side) {
  const s = side === 'left' ? 1 : -1; // direction of the palm
  const group = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), fur);
  palm.scale.set(0.45, 0.95, 0.95);
  const pad = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), skin);
  pad.scale.set(0.35, 1, 1);
  pad.position.x = s * 0.016;
  group.add(palm, pad);

  const fingers = [0.03, 0.01, -0.01, -0.03].map((y, i) => {
    const f = finger([0.04, 0.045, 0.042, 0.033][i], 0.0095);
    f.base.position.set(0, y, -0.038);
    group.add(f.base);
    return f;
  });
  const thumb = finger(0.036, 0.012);
  thumb.base.position.set(s * 0.012, 0.038, 0.008);
  group.add(thumb.base);

  const curl = { index: 0, rest: 0, thumb: 0 };

  return {
    group, curl,
    // wanted values from 0 (open) to 1 (closed)
    animate(dt, index, rest, thumbDown, time) {
      const k = 1 - Math.exp(-18 * dt);
      curl.index += (index - curl.index) * k;
      curl.rest += (rest - curl.rest) * k;
      curl.thumb += (thumbDown - curl.thumb) * k;
      const idle = Math.sin(time * 1.7) * 0.04 + 0.12;
      fingers.forEach((f, i) => {
        const value = (i === 0 ? curl.index : curl.rest);
        const angle = -s * (idle + i * 0.02 + value * 1.35);
        f.base.rotation.y = angle;
        f.tip.rotation.y = angle;
      });
      thumb.base.rotation.set(0.55 - curl.thumb * 0.75, -s * (0.1 + curl.thumb * 0.7), 0);
      thumb.tip.rotation.y = -s * curl.thumb * 0.8;
    }
  };
}
