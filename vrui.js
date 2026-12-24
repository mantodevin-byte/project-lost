// VR menu (X), crouch (A), skin colour and the name screen.
import * as THREE from 'three';

const TONES = [null, 0xf1c9a5, 0xc68642, 0x8d5524, 0x4a2a18, 0x5f7f4a, 0x4a6a9a, 0x8a3030];

export function createVRUI(renderer, scene, camera, player, settings, audio) {
  for (const [k, v] of Object.entries({ height: 0, tone: 0, crouch: true, name: 'SPIELER' })) if (settings[k] === undefined) settings[k] = v;
  const save = () => { try { localStorage.setItem('lost.settings', JSON.stringify(settings)); } catch (e) { /* not saved */ } };

  // body and hand materials, remembered with their first colour
  const mats = new Map();
  for (const root of [player.body.group, ...player.hands.map((h) => h.model.group)]) root.traverse((o) => {
    if (o.isMesh && !o.material.userData.noTint && !mats.has(o.material)) mats.set(o.material, { color: o.material.color.clone(), emissive: o.material.emissive.clone() });
  });
  function paint() {
    const tone = TONES[settings.tone];
    for (const [m, first] of mats) {
      if (tone === null || tone === undefined) { m.color.copy(first.color); m.emissive.copy(first.emissive); continue; }
      m.color.setHex(tone);
      if (first.color.r > 0.15) m.color.multiplyScalar(1.3); // palms and belly a bit lighter
      m.emissive.copy(m.color).multiplyScalar(0.08);
    }
  }
  paint();

  function panel(width, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 768;
    const g = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.75),
      new THREE.MeshBasicMaterial({ map: texture, fog: false, toneMapped: false }));
    scene.add(mesh);
    const p = { mesh, buttons: [], hover: null };
    const text = (s, x, y, size = 40, color = '#cfe8d4', align = 'center') => {
      g.fillStyle = color; g.font = 'bold ' + size + 'px monospace'; g.textAlign = align; g.textBaseline = 'middle';
      g.fillText(s, x, y);
    };
    const button = (label, x, y, w, h, fn, fill) => {
      p.buttons.push({ x, y, w, h, fn, label });
      g.fillStyle = fill || (p.hover === label + x + y ? '#a81c1c' : '#1d2a25'); g.fillRect(x, y, w, h);
      g.strokeStyle = p.hover === label + x + y ? '#fff' : '#4d7a62'; g.lineWidth = 4; g.strokeRect(x, y, w, h);
      text(label, x + w / 2, y + h / 2, 38);
    };
    p.redraw = () => {
      p.buttons = [];
      g.fillStyle = '#060b09'; g.fillRect(0, 0, 1024, 768);
      g.strokeStyle = '#a81c1c'; g.lineWidth = 12; g.strokeRect(6, 6, 1012, 756);
      draw(g, text, button);
      texture.needsUpdate = true;
    };
    return p;
  }

  const change = (key, step, min, max) => () => {
    settings[key] = Math.round(THREE.MathUtils.clamp(settings[key] + step, min, max) * 100) / 100;
    audio.volumes(); save();
  };

  const menu = panel(0.9, (g, text, button) => {
    text('PROJECT LOST // ' + settings.name, 512, 60, 44, '#ff6060');
    [['Größe', 'height', 0.05, -0.3, 0.5, (v) => (v >= 0 ? '+' : '') + Math.round(v * 100) + ' cm'],
      ['Lautstärke', 'master', 0.1, 0, 1, (v) => Math.round(v * 100) + ' %'],
      ['Musik', 'music', 0.1, 0, 1, (v) => Math.round(v * 100) + ' %'],
      ['Tempo', 'speed', 0.25, 1.5, 4.5, (v) => v.toFixed(2) + ' m/s']].forEach(([label, key, step, min, max, show], i) => {
      const y = 120 + i * 100;
      text(label, 60, y + 40, 40, '#cfe8d4', 'left');
      button('-', 380, y, 100, 80, change(key, -step, min, max));
      text(show(settings[key]), 640, y + 40);
      button('+', 800, y, 100, 80, change(key, step, min, max));
    });
    text('Hautfarbe', 60, 555, 40, '#cfe8d4', 'left');
    TONES.forEach((tone, i) => {
      const x = 320 + i * 82;
      button(tone === null ? 'O' : ' ', x, 520, 70, 70, () => { settings.tone = i; paint(); save(); },
        tone === null ? '#4a2f1d' : '#' + tone.toString(16).padStart(6, '0'));
      if (settings.tone === i) { g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(x - 4, 516, 78, 78); }
    });
    button('Ducken mit A: ' + (settings.crouch ? 'AN' : 'AUS'), 60, 640, 540, 90, () => { settings.crouch = !settings.crouch; save(); });
    button('SCHLIESSEN', 650, 640, 320, 90, () => { menu.mesh.visible = false; });
  });
  menu.mesh.visible = false;
  menu.mesh.material.depthTest = false;
  menu.mesh.renderOrder = 10;

  // name terminal above the computers on the reception desk
  const terminal = panel(0.8, (g, text, button) => {
    text('PERSONAL-TERMINAL', 512, 60, 44, '#ff6060');
    text('NAME: ' + settings.name + '_', 512, 150, 56);
    ['ABCDEFGHI', 'JKLMNOPQR', 'STUVWXYZ-', '123456789'].forEach((row, r) => [...row].forEach((c, i) =>
      button(c, 40 + i * 106, 220 + r * 100, 94, 88, () => {
        if (settings.name.length < 12) { settings.name += c; save(); }
      })));
    button('LÖSCHEN', 40, 640, 300, 90, () => { settings.name = settings.name.slice(0, -1); save(); });
    button('LEERTASTE', 360, 640, 300, 90, () => { if (settings.name.length < 12) settings.name += ' '; });
    button('NEU', 680, 640, 300, 90, () => { settings.name = ''; save(); });
  });
  terminal.mesh.position.set(-1.52, 1.62, -7.45);
  terminal.redraw();

  const ray = new THREE.Raycaster();
  const lasers = player.hands.map(() => {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({ color: 0xff4040, depthTest: false }));
    line.renderOrder = 11; line.visible = false; scene.add(line);
    return { line, trigger: false };
  });
  const head = new THREE.Vector3(), dir = new THREE.Vector3();
  let menuWas = false, crouchWas = false, crouched = false, drop = 0;

  function update(dt) {
    const pressed = (hand, i) => !!(hand.active && hand.source.gamepad && hand.source.gamepad.buttons[i] && hand.source.gamepad.buttons[i].pressed);
    const [left, right] = player.hands;

    const x = pressed(left, 4);
    if (x && !menuWas) {
      menu.mesh.visible = !menu.mesh.visible;
      camera.getWorldPosition(head);
      camera.getWorldDirection(dir).setY(0).normalize();
      menu.mesh.position.copy(head).addScaledVector(dir, 1.1);
      menu.mesh.lookAt(head.x, head.y, head.z);
    }
    menuWas = x;

    const a = pressed(right, 4);
    if (a && !crouchWas) crouched = !crouched;
    crouchWas = a;
    if (!settings.crouch) crouched = false;
    drop += ((crouched ? 0.6 : 0) - drop) * Math.min(1, dt * 10);
    player.rig.position.y = settings.height - drop;

    const panels = menu.mesh.visible ? [menu] : [terminal];
    const hover = new Map();
    player.hands.forEach((hand, i) => {
      const laser = lasers[i];
      laser.line.visible = false;
      hand.pointing = false;
      if (!hand.active) return;
      hand.controller.getWorldPosition(ray.ray.origin);
      hand.controller.getWorldDirection(ray.ray.direction).negate();
      const hit = ray.intersectObject(panels[0].mesh)[0];
      const down = pressed(hand, 0);
      if (hit && hit.distance < 2.5) {
        const px = hit.uv.x * 1024, py = (1 - hit.uv.y) * 768;
        const b = panels[0].buttons.find((q) => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h);
        hand.pointing = true;
        laser.line.visible = true;
        laser.line.position.copy(ray.ray.origin);
        laser.line.lookAt(hit.point);
        laser.line.rotateY(Math.PI);
        laser.line.scale.z = hit.distance;
        if (b) {
          hover.set(panels[0], b.label + b.x + b.y);
          if (down && !laser.trigger) { b.fn(); player.buzz(hand, 0.4, 30); panels[0].dirty = true; menu.dirty = true; }
        }
      }
      laser.trigger = down;
    });
    for (const p of [menu, terminal]) {
      const h = hover.get(p) || null;
      if (p.mesh.visible && (h !== p.hover || p.dirty || !p.buttons.length)) { p.hover = h; p.dirty = false; p.redraw(); }
    }
  }

  return { update };
}
