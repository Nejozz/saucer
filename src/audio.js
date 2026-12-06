// Tiny synth for Act 1: no audio files, everything is built from oscillators and noise.
// Chirps, pings, the HOP whump, the probe's thin repeating tone, and a "voice" for each
// character (short pitched blips per syllable, like old games).
export function makeAudio() {
  let ctx = null, master = null, muted = false, probe = null, lastTick = -1, held = false;
  const ok = () => {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return false; }
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    }
    return ctx.state === 'running' && !muted && !held;   // held: paused, or the silent free-flight mode
  };
  const tone = (f, dur, { type = 'sine', vol = 0.2, at = 0, f1 = null, attack = 0.005 } = {}) => {
    if (!ok()) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.05);
  };
  const noise = (dur, { vol = 0.2, at = 0, lp = 800 } = {}) => {
    if (!ok()) return;
    const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * dur);
    const b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = lp; g.gain.value = vol;
    s.connect(f).connect(g).connect(master); s.start(t);
  };
  const VOICE = { andre: [150, 'triangle', 0.07], botch: [330, 'square', 0.035], hubert: [620, 'sine', 0.05], record: [300, 'sine', 0.035], translator: [210, 'square', 0.018], sultan: [92, 'sawtooth', 0.035], vizier: [128, 'sawtooth', 0.03] };
  return {
    unlock() { ok(); if (!held && ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    // pause: the sound stops where it is and carries on when released
    hold(on) { held = on; if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    toggle() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; },
    voice(who, text) {
      const v = VOICE[who]; if (!v) return;
      const syl = Math.min(14, Math.ceil(text.length / 5));
      for (let i = 0; i < syl; i++) tone(v[0] * (1 + 0.18 * Math.sin(i * 2.7 + text.length)), 0.07, { type: v[1], vol: v[2], at: i * 0.085 });
    },
    click() { tone(900, 0.04, { type: 'square', vol: 0.05 }); },
    tick() { tone(1400, 0.05, { vol: 0.08 }); tone(1800, 0.05, { vol: 0.06, at: 0.05 }); },
    chirp() { tone(1500, 0.06, { vol: 0.12 }); tone(2100, 0.08, { vol: 0.1, at: 0.07 }); },
    ping() { tone(1250, 1.2, { vol: 0.22 }); tone(2500, 0.6, { vol: 0.05 }); },
    dun() { for (let i = 0; i < 3; i++) { const f = [98, 92.5, 73.4][i], at = i * 0.3; tone(f, i === 2 ? 1.1 : 0.27, { type: 'sawtooth', vol: 0.16, at }); tone(f * 2, i === 2 ? 0.9 : 0.24, { type: 'square', vol: 0.05, at }); } },
    zap() { noise(0.16, { vol: 0.3, lp: 5200 }); tone(1800, 0.14, { type: 'sawtooth', vol: 0.06, f1: 180 }); },
    crunch() { noise(0.06, { vol: 0.08, lp: 3400 }); noise(0.05, { vol: 0.05, lp: 2600, at: 0.1 }); },
    grind() { tone(62, 1.1, { type: 'sawtooth', vol: 0.13, f1: 38 }); noise(0.9, { vol: 0.14, lp: 620 }); },
    crackle() { for (let i = 0; i < 7; i++) noise(0.025, { vol: 0.05, lp: 5200, at: i * 0.13 + (i % 3) * 0.03 }); },
    // an original few bars in the spirit of an old trumpet record
    jazz() {
      [[233, 0, .5], [277, .42, .26], [311, .68, .7], [277, 1.32, .26], [233, 1.58, .3], [208, 1.88, .95]].forEach(([f, at, d]) => tone(f, d, { type: 'triangle', vol: 0.11, at, attack: 0.05 }));
      [[116, 0], [139, .66], [104, 1.32], [116, 1.98]].forEach(([f, at]) => tone(f, 0.5, { vol: 0.09, at }));
    },
    boink() { tone(420, 0.16, { type: 'triangle', vol: 0.16, f1: 860 }); },
    clunk() { tone(90, 0.25, { type: 'square', vol: 0.15, f1: 50 }); noise(0.2, { vol: 0.35, lp: 1200 }); },
    whump() { tone(140, 1.1, { vol: 0.5, f1: 32 }); noise(0.9, { vol: 0.4, lp: 400 }); tone(2400, 0.7, { vol: 0.05, f1: 300 }); },
    alarm() { for (let i = 0; i < 3; i++) { tone(880, 0.18, { type: 'sawtooth', vol: 0.08, at: i * 0.42 }); tone(660, 0.18, { type: 'sawtooth', vol: 0.08, at: i * 0.42 + 0.2 }); } },
    prompt() { tone(1000, 0.1, { type: 'square', vol: 0.08 }); tone(1300, 0.1, { type: 'square', vol: 0.08, at: 0.12 }); },
    radarTick(n) { if (n === lastTick) return; lastTick = n; tone(n <= 3 ? 1600 : 1100, 0.07, { vol: 0.1 }); },
    yank() {
      noise(0.5, { vol: 0.3, lp: 900 }); tone(70, 1.6, { type: 'sawtooth', vol: 0.12, f1: 140 });
      // the probe's tone sweeps past: high, then dropping away (Doppler)
      tone(1500, 1.4, { vol: 0.12, at: 0.5, f1: 520, attack: 0.25 });
    },
    // the faint repeating signal from the object (on/off)
    probeTone(on) {
      if (probe) { clearInterval(probe); probe = null; }   // must stop even while the sound is held
      if (on) probe = setInterval(() => { tone(980, 0.12, { vol: 0.04 }); tone(980, 0.12, { vol: 0.04, at: 0.2 }); tone(1310, 0.2, { vol: 0.04, at: 0.4 }); }, 1600);
    }
  };
}
