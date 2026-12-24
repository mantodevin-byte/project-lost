// All music and sounds are made in code (original, no files needed).
export function createAudio(settings) {
  let ctx = null, master, musicBus, sfxBus, reverb, noise, meter;
  const tracks = {};
  let current = 'menu';

  const note = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new AudioContext();
    ctx.resume();
    master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    meter = ctx.createAnalyser();
    master.connect(limiter).connect(meter).connect(ctx.destination);
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus.connect(master);
    sfxBus.connect(master);

    // echo of a big concrete room
    reverb = ctx.createConvolver();
    const len = ctx.sampleRate * 3;
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = impulse.getChannelData(c);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    reverb.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    reverb.connect(wet).connect(master);

    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    for (const name of ['menu', 'explore', 'tension']) {
      const gain = ctx.createGain();
      gain.gain.value = name === current ? 1 : 0;
      gain.connect(musicBus);
      const send = ctx.createGain();
      send.gain.value = 0.6;
      gain.connect(send).connect(reverb);
      tracks[name] = { gain, next: ctx.currentTime + 0.1, step: 0 };
    }
    drone(tracks.explore.gain, [33, 33.12, 40], 0.035, 260);
    drone(tracks.tension.gain, [34, 35], 0.06, 420);
    drone(tracks.menu.gain, [45, 52], 0.018, 500);
    volumes();
    setInterval(tick, 100);
  }

  function volumes() {
    if (!ctx) return;
    master.gain.value = settings.master;
    musicBus.gain.value = settings.music;
    sfxBus.gain.value = settings.sfx;
  }

  // endless low tone with a slowly moving filter
  function drone(out, notes, volume, cutoff) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 0.07;
    depth.gain.value = cutoff * 0.5;
    lfo.connect(depth).connect(filter.frequency);
    lfo.start();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    filter.connect(gain).connect(out);
    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = note(n);
      osc.connect(filter);
      osc.start();
    }
  }

  function voice(out, freq, at, length, volume, type = 'sine', attack = 0.01, to = null) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  function hiss(out, at, length, volume, freq, type = 'bandpass') {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(filter).connect(gain).connect(out);
    src.start(at);
    src.stop(at + length);
  }

  // Menu: a broken music box over slow minor chords
  const MELODY = [76, 0, 72, 71, 0, 69, 0, 0, 72, 0, 76, 77, 0, 76, 0, 0, 81, 0, 76, 72, 0, 71, 0, 0, 68, 0, 69, 0, 0, 0, 0, 0];
  const CHORDS = [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]];
  // Explore: rare single piano notes
  const PIANO = [57, 0, 0, 0, 0, 0, 58, 0, 0, 0, 0, 0, 0, 0, 52, 0, 0, 0, 0, 0];

  const patterns = {
    menu: { beat: 0.42, play(t, i, out) {
      const n = MELODY[i % MELODY.length];
      if (n) {
        voice(out, note(n), t, 1.8, 0.09);
        voice(out, note(n + 12) * 1.004, t, 0.9, 0.025);
      }
      if (i % 8 === 0) for (const c of CHORDS[(i / 8) % 4]) voice(out, note(c), t, 3.6, 0.03, 'triangle', 1.2);
    } },
    explore: { beat: 0.8, play(t, i, out) {
      const n = PIANO[i % PIANO.length];
      if (n) { voice(out, note(n), t, 3, 0.1, 'triangle'); voice(out, note(n + 12), t, 1.5, 0.02); }
      if (i % 37 === 20) for (const c of [81, 82, 88]) voice(out, note(c), t, 5, 0.012, 'sawtooth', 2.5);
      if (Math.random() < 0.06) { // distant metal
        const f = 180 + Math.random() * 500;
        voice(out, f, t, 1.6, 0.03, 'square');
        voice(out, f * 1.41, t, 1.2, 0.02);
      }
    } },
    tension: { beat: 0.3, play(t, i, out) {
      if (i % 2 === 0) voice(out, 70, t, 0.22, 0.45, 'sine', 0.01, 40);       // heartbeat
      if (i % 2 === 0) voice(out, 60, t + 0.14, 0.18, 0.3, 'sine', 0.01, 35);
      voice(out, note(i % 8 < 4 ? 46 : 47), t, 0.22, 0.05, 'sawtooth');
      if (i % 16 === 0) for (const c of [70, 71, 77]) voice(out, note(c), t, 4.5, 0.022, 'sawtooth', 2);
    } }
  };

  // plan the next notes a little ahead of time
  function tick() {
    if (!ctx) return;
    for (const [name, track] of Object.entries(tracks)) {
      if (track.next < ctx.currentTime) track.next = ctx.currentTime + 0.05;
      while (track.next < ctx.currentTime + 0.3) {
        if (name === current) patterns[name].play(track.next, track.step, track.gain);
        track.next += patterns[name].beat;
        track.step++;
      }
    }
  }

  function music(name) {
    current = name;
    if (!ctx) return;
    for (const [n, track] of Object.entries(tracks)) {
      track.gain.gain.cancelScheduledValues(ctx.currentTime);
      track.gain.gain.setTargetAtTime(n === name ? 1 : 0, ctx.currentTime, 0.8);
    }
  }

  const fx = (play) => (...args) => { if (ctx) play(ctx.currentTime, ...args); };

  return {
    start, volumes, music, tick,
    get track() { return current; },
    level() { // loudest sample right now, for testing
      if (!meter) return 0;
      const data = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      return data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    },
    step: fx((t) => hiss(sfxBus, t, 0.09, 0.25, 320, 'lowpass')),
    pickup: fx((t) => { voice(sfxBus, 880, t, 0.25, 0.12, 'triangle'); voice(sfxBus, 1320, t + 0.07, 0.3, 0.1, 'triangle'); }),
    beep: fx((t) => voice(sfxBus, 990, t, 0.18, 0.12, 'square')),
    static: fx((t, power) => hiss(sfxBus, t, 0.35, 0.25 * power, 3200)),
    clank: fx((t, power) => { hiss(sfxBus, t, 0.12, 0.3 * power, 2200); voice(sfxBus, 420, t, 0.3, 0.12 * power, 'square'); }),
    blackout: fx((t) => { voice(sfxBus, 90, t, 1.5, 0.5, 'sine', 0.01, 28); hiss(sfxBus, t, 0.6, 0.3, 200, 'lowpass'); }),
    appear: fx((t) => { voice(sfxBus, 140, t, 0.5, 0.35, 'square', 0.01, 50); hiss(sfxBus, t, 1.2, 0.2, 900); }),
    screech: fx((t) => { for (const f of [930, 988, 1400]) voice(sfxBus, f, t, 0.9, 0.16, 'sawtooth', 0.02, f * 0.15); hiss(sfxBus, t, 0.7, 0.35, 3000); }),
    elevator: fx((t) => { voice(sfxBus, 1047, t, 1.2, 0.2); voice(sfxBus, 784, t + 0.4, 1.4, 0.2); voice(sfxBus, 55, t + 0.6, 2.5, 0.25, 'sawtooth', 0.3); })
  };
}
