// VR player: controllers, hands, body hitbox and movement.
import * as THREE from 'three';
import { createHand } from './hands.js?v=3';
import { createBody } from './body.js?v=3';

const TURN = Math.PI / 6;     // snap turn, 30 degrees
const RADIUS = 0.24;          // body hitbox
const HAND_RADIUS = 0.045;    // hand hitbox
const DEADZONE = 0.18;

export function createPlayer(renderer, scene, camera, physics, audio, settings) {
  const rig = new THREE.Group();
  rig.position.set(0.8, 0, -2.2);
  rig.add(camera);
  scene.add(rig);
  const body = createBody(scene);

  const hands = ['left', 'right'].map((side) => {
    const model = createHand(side);
    model.group.visible = false;
    scene.add(model.group);
    return {
      side, model, active: false, source: null, grip: null, controller: null,
      position: model.group.position, quaternion: model.group.quaternion,
      velocity: new THREE.Vector3(), history: [], holding: null, touching: false,
      onGrab: null, onRelease: null
    };
  });

  // Controller slot 0/1 can be either side, so connect them when they appear
  for (let i = 0; i < 2; i++) {
    const grip = renderer.xr.getControllerGrip(i);
    const controller = renderer.xr.getController(i);
    rig.add(grip, controller);
    let hand = null;
    controller.addEventListener('connected', (e) => {
      hand = hands.find((h) => h.side === e.data.handedness);
      if (!hand) return;
      Object.assign(hand, { source: e.data, grip, controller, active: true });
    });
    controller.addEventListener('disconnected', () => {
      if (hand && hand.holding && hand.onRelease) hand.onRelease(hand, hand.holding.button);
      if (hand) { hand.active = false; hand.source = null; hand.model.group.visible = false; }
    });
    for (const name of ['squeeze', 'select']) { // grip button and trigger
      controller.addEventListener(name + 'start', () => hand && hand.onGrab && hand.onGrab(hand, name));
      controller.addEventListener(name + 'end', () => hand && hand.onRelease && hand.onRelease(hand, name));
    }
  }

  const head = new THREE.Vector3();
  const headQuat = new THREE.Quaternion();
  const forward = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const wanted = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let turnReady = true;
  let sprint = false;
  let walked = 0;
  let time = 0;

  function readHead() {
    rig.updateMatrixWorld(true);
    camera.getWorldPosition(head);
    camera.getWorldQuaternion(headQuat);
  }

  function snapTurn(direction) {
    readHead();
    rig.position.sub(head).applyAxisAngle(UP, -direction * TURN).add(head);
    rig.rotation.y -= direction * TURN;
  }

  function collide() {
    readHead();
    const push = physics.pushBody(head, RADIUS);
    rig.position.x += push.x;
    rig.position.z += push.z;
  }

  function move(dt) {
    wanted.set(0, 0, 0);
    for (const hand of hands) {
      const pad = hand.source && hand.source.gamepad;
      if (!pad || pad.axes.length < 4) continue;
      const x = pad.axes[2], y = pad.axes[3];
      if (hand.side === 'left') {
        const tilt = Math.hypot(x, y);
        if (tilt < DEADZONE) { sprint = false; continue; }
        if (pad.buttons[3] && pad.buttons[3].pressed) sprint = true; // press stick = run
        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        const speed = settings.speed * (sprint ? 1.6 : 1) * Math.min(1, (tilt - DEADZONE) / (0.9 - DEADZONE));
        wanted.set(forward.x * -y - forward.z * x, 0, forward.z * -y + forward.x * x)
          .normalize().multiplyScalar(speed);
      } else {
        if (turnReady && Math.abs(x) > 0.7) { snapTurn(Math.sign(x)); turnReady = false; }
        if (Math.abs(x) < 0.3) turnReady = true;
      }
    }
    velocity.lerp(wanted, 1 - Math.exp(-14 * dt)); // soft start and stop

    // Move in small steps so you can never jump through a wall
    const steps = Math.max(1, Math.ceil(velocity.length() * dt / 0.05));
    readHead();
    const fromX = head.x, fromZ = head.z;
    for (let i = 0; i < steps; i++) {
      rig.position.addScaledVector(velocity, dt / steps);
      collide();
    }
    readHead();
    const moved = Math.hypot(head.x - fromX, head.z - fromZ);
    walked += Math.min(moved, 0.2);
    if (walked > (sprint ? 1.0 : 0.8)) { walked = 0; audio.step(); }
  }

  function updateHands(dt) {
    for (const hand of hands) {
      if (!hand.active) continue;
      hand.model.group.visible = true;
      hand.grip.getWorldPosition(hand.position);
      hand.controller.getWorldQuaternion(hand.quaternion);
      const touching = physics.clampHand(head, hand.position, HAND_RADIUS);
      if (touching && !hand.touching) buzz(hand, 0.25, 30);
      hand.touching = touching;

      // remember where the hand was, to know how fast it throws
      hand.history.push({ p: hand.position.clone().sub(rig.position), t: time });
      while (hand.history.length > 6) hand.history.shift();
      const first = hand.history[0];
      const span = time - first.t;
      if (span > 0) hand.velocity.copy(hand.position).sub(rig.position).sub(first.p).divideScalar(span).add(velocity);

      const buttons = hand.source.gamepad ? hand.source.gamepad.buttons : [];
      const value = (i) => (buttons[i] ? buttons[i].value : 0);
      const thumbDown = [3, 4, 5].some((i) => buttons[i] && (buttons[i].touched || buttons[i].pressed));
      const holds = hand.holding !== null;
      hand.model.animate(dt, Math.max(value(0), holds ? 0.75 : 0), Math.max(value(1), holds ? 0.75 : 0),
        thumbDown || holds ? 1 : 0, time);
    }
  }

  function buzz(hand, strength, ms) {
    const act = hand.source && hand.source.gamepad && hand.source.gamepad.hapticActuators;
    if (act && act[0] && act[0].pulse) act[0].pulse(strength, ms);
  }

  function update(dt) {
    body.group.visible = renderer.xr.isPresenting;
    if (!renderer.xr.isPresenting) return;
    time += dt;
    move(dt);
    updateHands(dt);
    body.update(dt, head, headQuat, hands, velocity);
  }

  return { rig, hands, body, update, buzz, velocity };
}
