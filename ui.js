// Loading screen, start menu and settings.
const $ = (id) => document.getElementById(id);

export function loadSettings() {
  const settings = { master: 0.8, music: 0.7, sfx: 0.9, speed: 3 };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('lost.settings'))); } catch (e) { /* use defaults */ }
  return settings;
}

export function createUI(settings, audio) {
  const show = (id) => {
    for (const screen of ['loading', 'main', 'settings']) $(screen).hidden = screen !== id;
  };

  for (const name of ['master', 'music', 'sfx', 'speed']) {
    const input = $('set-' + name);
    const out = $('out-' + name);
    const label = () => {
      out.textContent = name === 'speed' ? Number(input.value).toFixed(1) + ' m/s' : Math.round(input.value * 100) + ' %';
    };
    input.value = settings[name];
    label();
    input.addEventListener('input', () => {
      settings[name] = Number(input.value);
      label();
      audio.volumes();
      try { localStorage.setItem('lost.settings', JSON.stringify(settings)); } catch (e) { /* not saved */ }
    });
  }
  $('open-settings').addEventListener('click', () => show('settings'));
  $('back').addEventListener('click', () => show('main'));
  // browsers only allow sound after the first tap
  document.addEventListener('pointerdown', () => audio.start());

  return {
    show,
    progress(value, text) {
      $('bar').style.width = Math.round(value * 100) + '%';
      $('loadtext').textContent = text + ' ' + Math.round(value * 100) + ' %';
    }
  };
}
