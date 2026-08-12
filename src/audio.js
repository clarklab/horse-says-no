/* HORSE SAYS NO -- a plinky, discordant, badly-loved toy piano and friends. */
(function () {
  const HSN = (window.HSN = window.HSN || {});

  const A = {
    ctx: null, master: null, wet: null, ready: false, muted: false,
    intensity: 0, // 0 idle .. 1 panic
    _step: 0, _next: 0, _timer: null, _bar: 0,
  };

  // A deliberately wrong scale: minor 2nds and tritones, stacked on purpose.
  const CLUSTER = [0, 1, 6, 7, 11, 13, 18, 23];
  const BASS = [0, 6, 1, 8];

  function ensure() {
    if (A.ctx) return A.ctx;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    const ctx = new C();
    A.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.34;
    master.connect(ctx.destination);
    A.master = master;

    // A cheap shimmering room, made from decaying noise.
    const len = Math.floor(ctx.sampleRate * 1.9);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * (i < 400 ? i / 400 : 1);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    wet.connect(conv);
    conv.connect(master);
    A.wet = wet;

    A.ready = true;
    return ctx;
  }

  function resume() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  const hz = (semi) => 261.63 * Math.pow(2, semi / 12);

  /* One toy-piano plink: inharmonic partials, hammer thunk, sour detune. */
  function plink(semi, when, vel, opts) {
    const ctx = A.ctx; if (!ctx || A.muted) return;
    opts = opts || {};
    when = Math.max(when, ctx.currentTime + 0.001);
    const f = hz(semi) * (1 + (Math.random() - 0.5) * (opts.sour || 0.012));
    const dur = opts.dur || (1.4 + Math.random() * 1.1);
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(A.master);
    out.connect(A.wet);

    const parts = [1, 2.004, 3.03, 4.12, 5.41, 7.09];
    for (let i = 0; i < parts.length; i++) {
      const o = ctx.createOscillator();
      o.type = i > 3 ? 'triangle' : 'sine';
      o.frequency.value = f * parts[i];
      const g = ctx.createGain();
      const amp = (vel * 0.34) / Math.pow(i + 1, 1.35);
      const d = dur * Math.pow(0.62, i);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(amp, when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.08, d));
      o.connect(g); g.connect(out);
      o.start(when); o.stop(when + d + 0.05);
    }
    // hammer / felt thunk
    const nb = ctx.createBufferSource();
    const n = ctx.createBuffer(1, 800, ctx.sampleRate);
    const nd = n.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
    nb.buffer = n;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = f * 2.4; bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vel * 0.3, when);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);
    nb.connect(bp); bp.connect(ng); ng.connect(out);
    nb.start(when);
  }

  /* ------------------------------------------------------------ sequencer -- */
  function schedule() {
    const ctx = A.ctx; if (!ctx) return;
    const spb = 0.5 - A.intensity * 0.13; // seconds per 8th
    while (A._next < ctx.currentTime + 0.25) {
      const s = A._step;
      const t = A._next;
      const beat = s % 8;
      const dense = 0.42 + A.intensity * 0.4;

      if (beat === 0) {
        A._bar++;
        const b = BASS[A._bar % BASS.length] - 24;
        plink(b, t, 0.6, { dur: 2.6, sour: 0.02 });
        if (A._bar % 4 === 3) plink(b + 13, t + 0.02, 0.4, { dur: 2.2 });
      }
      if (Math.random() < dense) {
        const oct = 12 * (1 + ((Math.random() * 3) | 0));
        const n = CLUSTER[(Math.random() * CLUSTER.length) | 0] + oct;
        plink(n, t, 0.32 + Math.random() * 0.3);
        // sour grace note a semitone off, sometimes
        if (Math.random() < 0.28) plink(n + (Math.random() < 0.5 ? 1 : -1), t + 0.055, 0.2);
      }
      if (Math.random() < 0.07) {
        // a small handful of wrong keys at once
        for (let i = 0; i < 3; i++) plink(CLUSTER[i] + 24 + ((Math.random() * 12) | 0), t, 0.18, { dur: 0.9 });
      }
      A._step++;
      A._next += spb * (Math.random() < 0.12 ? 0.5 : 1);
    }
  }

  function startMusic() {
    if (!resume() || A._timer) return;
    A._next = A.ctx.currentTime + 0.05;
    A._timer = setInterval(schedule, 40);
  }
  function stopMusic() {
    if (A._timer) { clearInterval(A._timer); A._timer = null; }
  }

  /* ------------------------------------------------------------------ sfx -- */
  function tone(type, f0, f1, dur, vel, when) {
    const ctx = A.ctx; if (!ctx || A.muted) return;
    when = when || ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, when);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(vel, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(A.master); g.connect(A.wet);
    o.start(when); o.stop(when + dur + 0.02);
  }

  const SFX = {
    thunk() { tone('triangle', 220, 60, 0.16, 0.3); },
    whoosh() {
      const ctx = A.ctx; if (!ctx || A.muted) return;
      const n = ctx.createBufferSource();
      const b = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      n.buffer = b;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(600, ctx.currentTime);
      f.frequency.exponentialRampToValueAtTime(2600, ctx.currentTime + 0.25);
      const g = ctx.createGain(); g.gain.value = 0.14;
      n.connect(f); f.connect(g); g.connect(A.master);
      n.start();
    },
    ding() {
      const t = A.ctx ? A.ctx.currentTime : 0;
      [0, 7, 12, 19].forEach((s, i) => plink(s + 24, t + i * 0.06, 0.5, { dur: 1.6, sour: 0.004 }));
    },
    buzz() {
      tone('square', 150, 70, 0.42, 0.18);
      tone('sawtooth', 146, 66, 0.42, 0.12);
    },
    sparkle() {
      const t = A.ctx ? A.ctx.currentTime : 0;
      for (let i = 0; i < 6; i++) plink(36 + ((Math.random() * 20) | 0), t + i * 0.04, 0.16, { dur: 0.5 });
    },
    stamp() { tone('square', 400, 90, 0.2, 0.2); SFX.thunk(); },
    lose() {
      const t = A.ctx ? A.ctx.currentTime : 0;
      [18, 13, 7, 1, -6].forEach((s, i) => plink(s, t + i * 0.16, 0.55, { dur: 2.4, sour: 0.05 }));
    },
    /* Horse noise. Not accurate. Very committed. */
    whinny() {
      const ctx = A.ctx; if (!ctx || A.muted) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(760, t);
      o.frequency.exponentialRampToValueAtTime(300, t + 0.55);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 26;
      const lg = ctx.createGain(); lg.gain.value = 90;
      lfo.connect(lg); lg.connect(o.frequency);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(f); f.connect(g); g.connect(A.master); g.connect(A.wet);
      o.start(t); lfo.start(t); o.stop(t + 0.62); lfo.stop(t + 0.62);
    },
    /* Backup "no" for browsers with no speech synth. Formants, sort of. */
    synthNo(pitch) {
      const ctx = A.ctx; if (!ctx || A.muted) return;
      const t = ctx.currentTime;
      const base = 120 * (pitch || 1);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 1.15, t);
      o.frequency.linearRampToValueAtTime(base * 0.82, t + 0.42);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.03); // nn
      g.gain.linearRampToValueAtTime(0.3, t + 0.13);  // ooo
      g.gain.setValueAtTime(0.3, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
      const mk = (freq, q, gain, f2) => {
        const b = ctx.createBiquadFilter();
        b.type = 'bandpass'; b.Q.value = q;
        b.frequency.setValueAtTime(freq, t);
        b.frequency.linearRampToValueAtTime(f2 || freq, t + 0.3);
        const bg = ctx.createGain(); bg.gain.value = gain;
        b.connect(bg); bg.connect(g);
        return b;
      };
      const f1 = mk(300, 7, 1, 480);
      const f2 = mk(1100, 9, 0.5, 820);
      const f3 = mk(2500, 10, 0.16, 2400);
      o.connect(f1); o.connect(f2); o.connect(f3);
      g.connect(A.master); g.connect(A.wet);
      o.start(t); o.stop(t + 0.5);
    },
  };

  function setMuted(m) {
    A.muted = m;
    if (A.master) A.master.gain.value = m ? 0 : 0.34;
  }

  HSN.AUDIO = Object.assign(A, {
    ensure, resume, startMusic, stopMusic, plink, setMuted, sfx: SFX,
    setIntensity(v) { A.intensity = Math.max(0, Math.min(1, v)); },
  });
})();
