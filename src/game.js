/* HORSE SAYS NO -- three cups, one ball, and a horse with strong opinions. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const { rgb, mix, rainbow } = HSN;

  const SLOTS = [-96, 0, 96];
  const CUP_Z = 20;
  const CAM0 = { x: 0, y: 96, z: -238, yaw: 0, pitch: -0.115, f: 300 };

  const RANKS = [
    [0, 'SUGAR CUBE'],
    [400, 'CARROT GREMLIN'],
    [1000, 'GLITTER FOAL'],
    [2000, 'CUP WHISPERER'],
    [3400, 'NO NEGOTIATOR'],
    [5200, 'PRISMATIC STALLION'],
  ];
  function rankFor(score) {
    let r = RANKS[0][1];
    for (const [s, n] of RANKS) if (score >= s) r = n;
    return r;
  }

  const G = {
    state: 'title', st: 0, t: 0, frame: 0,
    round: 1, score: 0, hearts: 3, streak: 0, bestStreak: 0, refusals: 0,
    rounds: 0, correct: 0, noMeter: 0, best: 0,
    cups: [], ball: 0, picked: -1, mod: null,
    swaps: [], swap: null, refusedThisRound: false,
    pickAt: 0, pickLimit: 5, lastResult: null,
    horse: { mood: 'smug', headYaw: 0, headNod: 0, bob: 0, agitate: 0, shakeT: 0, moodT: 0 },
    banner: null, bannerT: 0, bubbles: [], confetti: [], timers: [],
    camShake: 0, hover: -1, ptr: { x: 192, y: 150, on: false }, trail: [],
    idleNoAt: 2, pix: null, ready: false,
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  const lerp = (a, b, t) => a + (b - a) * t;

  function after(d, fn) { G.timers.push({ at: G.t + d, fn }); }
  function clearTimers() { G.timers.length = 0; }

  function banner(text, dur, col) {
    G.banner = { text, col: col || null };
    G.bannerT = dur || 1.4;
  }

  function setState(s) {
    G.state = s; G.st = 0;
    if (ENTER[s]) ENTER[s]();
  }

  /* ------------------------------------------------------------- the NOs --- */
  function bubble(text) {
    G.bubbles.push({ text: text.toUpperCase().slice(0, 14), born: G.t, life: 1.15, sx: (Math.random() - 0.5) * 30 });
    if (G.bubbles.length > 4) G.bubbles.shift();
  }
  function sayNo(level, text) {
    let line;
    if (text) {
      // a scripted line still counts as a no, and still gets said out loud
      line = text;
      HSN.VOICE.count++;
      HSN.VOICE.say(text, { pitch: level >= 2 ? 0.35 : 0.9, rate: level >= 2 ? 0.7 : 1 });
      if (level >= 2) HSN.AUDIO.sfx.whinny();
    } else {
      line = HSN.VOICE.no(level);
    }
    bubble(line);
    G.horse.mood = 'no'; G.horse.moodT = 0.6;
    G.horse.shakeT = Math.max(G.horse.shakeT, 0.55);
    G.horse.agitate = 1;
    G.noMeter += level >= 2 ? 9 : 6;
    if (level >= 2) G.camShake = Math.max(G.camShake, 3);
    if (G.noMeter >= 100) loveEvent();
  }
  function noBarrage(n, level, gap) {
    for (let i = 0; i < n; i++) after(i * (gap || 0.34), () => sayNo(level === undefined ? (i > 1 ? 2 : 1) : level));
  }
  function loveEvent() {
    G.noMeter = 0;
    if (G.hearts < 5) G.hearts++;
    banner('SO MANY NOS IT LOVES YOU +1 @', 2.2, HSN.MODELS.COL.LEMON);
    G.horse.mood = 'love'; G.horse.moodT = 2;
    HSN.AUDIO.sfx.sparkle();
    HSN.VOICE.say('no... but also, i love you', { pitch: 1.5, rate: 0.9 });
    for (let i = 0; i < 40; i++) spawnConfetti(192, 90);
  }

  function spawnConfetti(x, y) {
    G.confetti.push({
      x, y,
      vx: (Math.random() - 0.5) * 180,
      vy: -Math.random() * 150 - 40,
      c: rainbow(Math.random(), 1),
      s: 1 + ((Math.random() * 3) | 0),
      life: 1.2 + Math.random(),
      sp: Math.random() < 0.3,
    });
  }

  /* ------------------------------------------------------------- rounds ---- */
  function resetCups() {
    G.cups = [0, 1, 2].map((i) => ({
      slot: i, lift: 0, liftTarget: 0, tilt: 0, spin: 0, nope: 0, glow: 0,
      x: SLOTS[i], y: 0, z: CUP_Z, screen: null,
    }));
  }

  function newGame() {
    clearTimers();
    G.round = 1; G.score = 0; G.hearts = 3; G.streak = 0; G.bestStreak = 0;
    G.refusals = 0; G.rounds = 0; G.correct = 0; G.noMeter = 0;
    G.confetti.length = 0; G.bubbles.length = 0;
    HSN.VOICE.count = 0;
    resetCups();
    HSN.AUDIO.startMusic();
    if (HSN.onGameStart) HSN.onGameStart();
    setState('intro');
  }

  function pickModifier() {
    G.mod = null;
    const r = Math.random();
    if (G.round >= 4 && r < 0.09) G.mod = 'ate';
    else if (G.round >= 3 && r < 0.28) G.mod = 'fast';
    else if (G.round >= 3 && r < 0.42) G.mod = 'spin';
    else if (G.round >= 5 && r < 0.54) G.mod = 'float';
  }

  const MOD_TEXT = {
    fast: 'THE HORSE SAYS NO TO SLOW',
    spin: 'THE HORSE SAYS NO TO PHYSICS',
    float: 'THE HORSE SAYS NO TO GRAVITY',
  };

  const ENTER = {
    title() {
      resetCups();
      G.horse.mood = 'smug';
      G.cups.forEach((c) => (c.liftTarget = 0));
    },
    intro() {
      G.rounds++;
      G.picked = -1;
      G.refusedThisRound = false;
      pickModifier();
      G.cups.forEach((c) => { c.nope = 0; c.glow = 0; c.tilt = 0; });
      banner('ROUND ' + G.round, 1.1);
      if (G.mod && MOD_TEXT[G.mod]) after(0.75, () => banner(MOD_TEXT[G.mod], 1.5, HSN.MODELS.COL.CYAN));
      HSN.AUDIO.setIntensity(clamp((G.round - 1) / 9, 0, 1));
      after(0.35, () => HSN.VOICE.line(G.round === 1 ? 'no. i mean. hello. no.' : 'round ' + G.round + '. no.', { pitch: 0.9 }));
      after(1.15, () => setState('hide'));
    },
    hide() {
      G.ball = (Math.random() * 3) | 0;
      G.cups.forEach((c) => (c.liftTarget = 60));
      after(0.15, () => HSN.AUDIO.sfx.whoosh());
      after(0.5, () => sayNo(0, 'watch the ball. no. WATCH IT'));
      after(1.15, () => {
        G.cups.forEach((c) => (c.liftTarget = 0));
        HSN.AUDIO.sfx.thunk();
      });
      after(1.6, () => setState('shuffle'));
    },
    shuffle() {
      const n = 3 + Math.min(9, G.round) + (G.mod === 'fast' ? 3 : 0);
      const dur = Math.max(0.12, (G.mod === 'fast' ? 0.28 : 0.4) - G.round * 0.018);
      G.swaps = [];
      let last = -1;
      for (let i = 0; i < n; i++) {
        let a, b;
        do { a = (Math.random() * 3) | 0; b = (Math.random() * 3) | 0; } while (a === b || a * 3 + b === last);
        last = a * 3 + b;
        G.swaps.push({ a, b, dur });
      }
      G.swap = null;
      G.idleNoAt = G.t + 0.9;
    },
    pick() {
      G.pickAt = G.t;
      G.pickLimit = Math.max(2.4, 5.2 - G.round * 0.22);
      G.horse.mood = 'smug';
      G.idleNoAt = G.t + 0.8;
    },
    refuse() {
      G.refusals++;
      G.refusedThisRound = true;
      if (G.picked < 0) G.picked = 0;
      const c = G.cups[G.picked];
      c.nope = 1;
      HSN.AUDIO.sfx.stamp();
      sayNo(2, 'NO. not that one.');
      after(0.4, () => sayNo(2));
      banner('THE HORSE REJECTS YOUR CUP', 1.3, HSN.MODELS.COL.HOTPINK);
      G.picked = -1;
      after(1.15, () => setState('pick'));
    },
    drama() {
      if (G.picked < 0) G.picked = (Math.random() * 3) | 0;
      const c = G.cups[G.picked];
      c.glow = 1;
      noBarrage(2 + ((Math.random() * 3) | 0), undefined, 0.36);
      after(1.45, () => setState('reveal'));
    },
    reveal() {
      if (G.picked < 0) G.picked = (Math.random() * 3) | 0;
      const c = G.cups[G.picked];
      c.liftTarget = 66;
      c.tilt = 0.25;
      HSN.AUDIO.sfx.whoosh();
      const ate = G.mod === 'ate';
      const win = ate || G.picked === G.ball;
      G.lastResult = ate ? 'ate' : win ? 'win' : 'lose';

      if (win) {
        G.correct++;
        G.streak++;
        G.bestStreak = Math.max(G.bestStreak, G.streak);
        const spent = clamp((G.pickAt ? G.t - G.pickAt : 0) / G.pickLimit, 0, 1);
        const speed = Math.round((1 - spent) * 120);
        const gain = 100 * G.round + speed + G.streak * 25 + (ate ? 150 : 0);
        G.score += gain;
        HSN.AUDIO.sfx.ding();
        const sc = c.screen || { x: 192, y: 140 };
        for (let i = 0; i < 46; i++) spawnConfetti(sc.x, sc.y - 20);
        banner(ate ? 'THE HORSE ATE IT. +' + gain : '+' + gain + ' YES!', 1.7, HSN.MODELS.COL.LEMON);
        if (ate) {
          after(0.25, () => HSN.VOICE.say('the horse ate the ball. you win. no.', { pitch: 0.7, rate: 0.85 }));
        } else {
          after(0.3, () => HSN.VOICE.yes());
          after(0.9, () => sayNo(1));
        }
        G.horse.mood = 'love'; G.horse.moodT = 1.2;
      } else {
        G.streak = 0;
        G.hearts--;
        G.camShake = 6;
        HSN.AUDIO.sfx.buzz();
        banner('NO.', 1.6, HSN.MODELS.COL.HOTPINK);
        noBarrage(3, 2, 0.3);
        after(0.5, () => {
          const bc = G.cups[G.ball];
          bc.liftTarget = 66; bc.tilt = -0.22; bc.glow = 1;
        });
      }
      after(2.3, () => {
        if (G.hearts <= 0) setState('gameover');
        else { G.round++; setState('intro'); }
      });
    },
    gameover() {
      clearTimers();
      G.cups.forEach((c) => { c.liftTarget = 0; c.tilt = 0; });
      HSN.AUDIO.stopMusic();
      HSN.AUDIO.sfx.lose();
      HSN.VOICE.cut();
      G.horse.mood = 'smug';
      after(0.4, () => HSN.VOICE.say('no more. the horse says no more.', { pitch: 0.5, rate: 0.8 }));
      G.best = Math.max(G.best, G.score);
      try { localStorage.setItem('hsn.best', String(G.best)); } catch (e) {}
      if (HSN.onGameOver) HSN.onGameOver(stats());
    },
  };

  function stats() {
    return {
      score: G.score, round: G.round, rounds: G.rounds, correct: G.correct,
      nos: HSN.VOICE.count, refusals: G.refusals, streak: G.bestStreak,
      best: G.best, rank: rankFor(G.score),
    };
  }

  /* -------------------------------------------------------------- input ---- */
  function pickCup(i) {
    if (G.state !== 'pick') return;
    if (i < 0 || i > 2) return;
    const c = G.cups[i];
    if (c.nope) { HSN.AUDIO.sfx.buzz(); sayNo(2); return; }
    G.picked = i;
    HSN.AUDIO.sfx.thunk();
    if (!G.refusedThisRound && G.round >= 2 && Math.random() < 0.34) setState('refuse');
    else setState('drama');
  }

  function press(x, y) {
    HSN.AUDIO.resume();
    if (G.state === 'title') { HSN.VOICE.warm(); newGame(); return; }
    if (G.state === 'gameover') {
      if (G.st > 1.4) newGame();          // let the score card land first
      return;
    }
    if (G.state !== 'pick') return;
    let bi = -1, bd = 1e9;
    for (let i = 0; i < 3; i++) {
      const s = G.cups[i].screen;
      if (!s) continue;
      const d = Math.hypot(s.x - x, s.y - y + 14);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi >= 0 && bd < 74) pickCup(bi);
  }

  function key(k) {
    if (k === '1' || k === '2' || k === '3') {
      if (G.state === 'title') { HSN.AUDIO.resume(); HSN.VOICE.warm(); newGame(); }
      else pickCup(parseInt(k, 10) - 1);
      return;
    }
    if (k === ' ' || k === 'Enter') {
      HSN.AUDIO.resume();
      if (G.state === 'title') { HSN.VOICE.warm(); newGame(); }
      else if (G.state === 'gameover') newGame();
    }
  }

  /* ------------------------------------------------------------- update ---- */
  function update(dt) {
    G.t += dt; G.st += dt; G.frame++;

    for (let i = G.timers.length - 1; i >= 0; i--) {
      if (G.t >= G.timers[i].at) { const f = G.timers[i].fn; G.timers.splice(i, 1); f(); }
    }

    // horse animation
    const h = G.horse;
    h.moodT -= dt;
    if (h.moodT <= 0 && h.mood !== 'idle') h.mood = G.state === 'pick' || G.state === 'title' ? 'smug' : 'idle';
    h.shakeT = Math.max(0, h.shakeT - dt);
    h.headYaw = h.shakeT > 0 ? Math.sin(G.t * 27) * 0.42 * Math.min(1, h.shakeT * 3) : Math.sin(G.t * 0.7) * 0.06;
    h.headNod = Math.sin(G.t * 1.6) * 0.03 + (h.shakeT > 0 ? Math.sin(G.t * 13) * 0.05 : 0);
    h.agitate = Math.max(0, h.agitate - dt * 1.6);

    // cups
    for (const c of G.cups) {
      c.lift += (c.liftTarget - c.lift) * Math.min(1, dt * 11);
      c.glow *= 1 - Math.min(1, dt * 2.2);
      if (G.mod === 'float' && (G.state === 'shuffle' || G.state === 'pick')) c.spin += dt * 1.7;
      else c.spin *= 1 - Math.min(1, dt * 4);
    }

    // shuffle stepper
    if (G.state === 'shuffle') {
      if (!G.swap) {
        if (G.swaps.length) {
          G.swap = Object.assign({ p: 0 }, G.swaps.shift());
          HSN.AUDIO.sfx.thunk();
        } else { setState('pick'); }
      }
      if (G.swap) {
        G.swap.p += dt / G.swap.dur;
        if (G.swap.p >= 1) {
          const a = G.cups[G.swap.a], b = G.cups[G.swap.b];
          const s = a.slot; a.slot = b.slot; b.slot = s;
          G.swap = null;
        }
      }
    }

    // cup positions
    for (const c of G.cups) { c.x = SLOTS[c.slot]; c.z = CUP_Z; c.y = 0; }
    if (G.swap) {
      const e = ease(clamp(G.swap.p, 0, 1));
      const a = G.cups[G.swap.a], b = G.cups[G.swap.b];
      const xa = SLOTS[a.slot], xb = SLOTS[b.slot];
      a.x = lerp(xa, xb, e); b.x = lerp(xb, xa, e);
      const arc = Math.sin(e * Math.PI);
      a.z = CUP_Z - arc * 46; b.z = CUP_Z + arc * 46;
      a.y = arc * 6; b.y = arc * 3;
    }
    if (G.mod === 'float' && (G.state === 'shuffle' || G.state === 'pick')) {
      for (let i = 0; i < 3; i++) G.cups[i].y += 16 + Math.sin(G.t * 2.4 + i * 2) * 9;
    }

    // idle taunting -- the horse must say no often
    if (G.state === 'shuffle' || G.state === 'pick') {
      if (G.t > G.idleNoAt) {
        G.idleNoAt = G.t + 1.1 + Math.random() * 1.6;
        sayNo(0);
      }
    }
    // pick timeout
    if (G.state === 'pick' && G.t - G.pickAt > G.pickLimit) {
      G.picked = (Math.random() * 3) | 0;
      if (G.picked === G.ball) G.picked = (G.picked + 1) % 3;
      banner('TOO SLOW. NO.', 1.4, HSN.MODELS.COL.HOTPINK);
      setState('drama');
    }

    // fx
    G.bannerT = Math.max(0, G.bannerT - dt);
    G.camShake *= 1 - Math.min(1, dt * 4);
    for (let i = G.confetti.length - 1; i >= 0; i--) {
      const p = G.confetti[i];
      p.vy += 260 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0 || p.y > 260) G.confetti.splice(i, 1);
    }
    for (let i = G.bubbles.length - 1; i >= 0; i--) {
      if (G.t - G.bubbles[i].born > G.bubbles[i].life) G.bubbles.splice(i, 1);
    }
    if (G.ptr.on) {
      G.trail.push({ x: G.ptr.x, y: G.ptr.y, t: G.t });
      if (G.trail.length > 14) G.trail.shift();
    }
    // hover
    G.hover = -1;
    if (G.state === 'pick' && G.ptr.on) {
      let bd = 1e9;
      for (let i = 0; i < 3; i++) {
        const s = G.cups[i].screen;
        if (!s) continue;
        const d = Math.hypot(s.x - G.ptr.x, s.y - G.ptr.y + 14);
        if (d < bd && d < 74) { bd = d; G.hover = i; }
      }
    }
  }

  /* --------------------------------------------------------------- draw ---- */
  function drawScene(pix, opts) {
    const R = HSN.R3D, M = HSN.MODELS, C = M.COL;
    R.begin(pix);

    const sh = G.camShake;
    const cam = Object.assign({}, CAM0);
    cam.x += (Math.random() - 0.5) * sh * 2;
    cam.y += (Math.random() - 0.5) * sh * 2;
    if (G.mod === 'spin' && (G.state === 'shuffle' || G.state === 'pick')) {
      cam.yaw = Math.sin(G.t * 0.9) * 0.22;
      cam.x += Math.sin(G.t * 0.9) * 30;
    }
    if (G.state === 'title') {
      cam.yaw = Math.sin(G.t * 0.25) * 0.1;
      cam.y = 104;
    }
    R.setCam(cam);

    // Sky first, but only down to the horizon -- the floor covers the rest.
    const hz = R.project([0, M.FLOOR_Y, 1700]);
    M.drawSky(pix, G.t, hz ? hz.y : pix.h);

    M.drawFloor(R, G.t);
    M.drawStage(R, G.t);

    // contact shadows first, so the cups and ball feel like they touch the table
    for (const c of G.cups) M.shadowAt(R, c.x, c.z, 26 - c.lift * 0.08, clamp(0.6 * (1 - c.lift / 80), 0.1, 0.6));

    // the ball, when the world allows it
    const showBall =
      G.state === 'hide' ||
      G.state === 'title' ||
      (G.state === 'reveal' && G.lastResult !== 'ate');
    if (showBall) {
      const bc = G.cups[G.state === 'title' ? 1 : G.ball];
      const bob = G.state === 'hide' ? Math.abs(Math.sin(G.t * 5)) * 8 : 0;
      M.shadowAt(R, bc.x, bc.z, 13 - bob * 0.3, 0.5);
      M.drawBall(R, bc.x, 14 + bob, bc.z, G.t, { r: 13 });
    }

    for (let i = 0; i < 3; i++) {
      const c = G.cups[i];
      M.drawCup(R, c.x, c.y + c.lift, c.z, i, {
        tilt: c.tilt * (c.lift / 60), spin: c.spin, glow: c.glow * 0.6 + (G.hover === i ? 0.25 : 0),
      });
      c.screen = R.project([c.x, c.y + c.lift + 24, c.z]) || c.screen;
      c.base = R.project([c.x, 2, c.z]) || c.base;
      c.front = R.project([c.x, c.y + c.lift + 20, c.z - 21]) || c.front;
    }

    const face = M.drawHorse(R, {
      x: G.state === 'title' ? 104 : 0, z: G.state === 'title' ? 214 : 248, scale: 1.06,
      mood: G.horse.mood, headYaw: G.horse.headYaw, headNod: G.horse.headNod,
      agitate: G.horse.agitate,
    }, G.t);
    return { face, C };
  }

  function drawHUD(pix, C, face) {
    const M = HSN.MODELS;
    // hover ring + numbers
    for (let i = 0; i < 3; i++) {
      const c = G.cups[i], b = c.base;
      if (!b) continue;
      // a little heart decal, painted on the cup that faces you
      if (c.lift < 10 && c.front) {
        pix.text('@', Math.round(c.front.x - 5), Math.round(c.front.y - 7), {
          scale: 2, color: mix(C.CREAM, M.CUP_SKINS[i].rim, 0.35),
        });
      }
      if (G.state === 'pick') {
        const on = G.hover === i;
        const rw = on ? 34 + Math.sin(G.t * 9) * 3 : 28;
        for (let a = 0; a < 34; a++) {
          const an = (a / 34) * Math.PI * 2;
          const col = on ? rainbow(a * 0.03 + G.t * 0.6, 1) : mix(C.CREAM, C.PINK, 0.5);
          if (!on && a % 3) continue;
          pix.px(b.x + Math.cos(an) * rw, b.y + Math.sin(an) * rw * 0.34, col);
        }
        pix.textCenter(String(i + 1), b.x, b.y + 6, {
          scale: 2, color: on ? C.LEMON : C.CREAM, outline: C.DARK, outlineW: 2,
        });
      }
      if (c.nope) {
        const x = c.screen ? c.screen.x : b.x, y = (c.screen ? c.screen.y : b.y) - 6;
        const w = pix.textW('NO', 2) + 8;
        pix.panel(x - w / 2, y - 6, w, 16, C.HOTPINK, C.CREAM);
        pix.textCenter('NO', x, y - 2, { scale: 2, color: C.CREAM });
        for (let k = -w / 2; k < w / 2; k++) pix.px(x + k, y + 2 + k * 0.15, C.CREAM);
      }
    }

    // speech bubbles by the horse's head
    if (face) {
      for (let i = 0; i < G.bubbles.length; i++) {
        const b = G.bubbles[i];
        const age = (G.t - b.born) / b.life;
        const s = age < 0.18 ? age / 0.18 : 1;
        const sc = b.text.length > 5 ? 1 : 2;
        const tw = pix.textW(b.text, sc);
        const w = tw + 10, hh = 7 * sc + 8;
        const wob = Math.sin(G.t * 18 + i) * 2;
        const bx = clamp(Math.round(face.x + b.sx + 52 + (i % 2 ? 14 : -10) + wob), w / 2 + 2, pix.w - w / 2 - 2);
        const by = Math.max(30, Math.round(face.y - 30 - i * 20 - age * 12));
        if (s < 1) continue;
        pix.panel(bx - w / 2, by, w, hh, C.CREAM, C.DARK);
        pix.rect(bx - 3, by + hh - 1, 6, 3, C.CREAM);
        pix.rect(bx - 2, by + hh + 2, 3, 2, C.CREAM);
        pix.textCenter(b.text, bx, by + (hh - 7 * sc) / 2, { scale: sc, color: C.HOTPINK });
      }
    }

    // confetti
    for (const p of G.confetti) {
      if (p.sp) pix.star(p.x, p.y, 2, p.c);
      else pix.rect(p.x, p.y, p.s, p.s, p.c);
    }

    if (G.state === 'title') return;

    // top bar
    const BH = 24;
    pix.rect(0, 0, pix.w, BH, mix(C.DARK, HSN.rgb(90, 20, 110), 0.45));
    for (let x = 0; x < pix.w; x++) pix.rect(x, BH, 1, 2, rainbow(x * 0.006 + G.t * 0.25));

    for (let i = 0; i < 5; i++) {
      const on = i < G.hearts;
      pix.text('@', 4 + i * 12, 3, {
        scale: 2, color: on ? HSN.rgb(255, 62, 142) : mix(C.DARK, C.CREAM, 0.18),
      });
    }
    pix.text('RND ' + G.round, 4, 16, { scale: 1, color: C.CYAN });
    pix.textCenter(String(G.score), pix.w / 2, 4, { scale: 2, color: C.CREAM, outline: C.DARK, outlineW: 1 });
    const nt = 'NOS ' + HSN.VOICE.count;
    pix.text(nt, pix.w - pix.textW(nt, 2) - 4, 3, { scale: 2, color: C.LEMON });
    // NO-meter
    const mw = 74;
    pix.rect(pix.w - mw - 4, 17, mw, 4, mix(C.DARK, C.CREAM, 0.22));
    for (let x = 0; x < (mw * G.noMeter) / 100; x++) pix.rect(pix.w - mw - 4 + x, 17, 1, 4, rainbow(x * 0.02 + G.t));

    if (G.state === 'pick') {
      const left = clamp(1 - (G.t - G.pickAt) / G.pickLimit, 0, 1);
      const bw = 130;
      const bx = Math.round(pix.w / 2 - bw / 2);
      pix.panel(bx - 2, pix.h - 12, bw + 4, 10, C.DARK, C.CREAM);
      for (let x = 0; x < bw * left; x++) {
        pix.rect(bx + x, pix.h - 10, 1, 6, left < 0.3 ? HSN.rgb(255, 60, 60) : rainbow(x * 0.014 + G.t * 0.5));
      }
    }

    // banner
    if (G.bannerT > 0 && G.banner) {
      const a = Math.min(1, G.bannerT * 3);
      const sc = 2;
      const tw = pix.textW(G.banner.text, sc);
      const w = Math.min(pix.w - 8, tw + 16);
      const y = 26;
      pix.panel(pix.w / 2 - w / 2, y, w, 7 * sc + 10, mix(C.DARK, C.HOTPINK, 0.35), C.CREAM);
      pix.textCenter(G.banner.text, pix.w / 2, y + 5 + Math.sin(G.t * 10) * (a > 0.9 ? 1 : 0), {
        scale: sc, color: G.banner.col || C.CREAM,
      });
    }
  }

  const TITLE_X = 132; // the wordmark lives left of centre; the horse gets the right

  function drawTitle(pix, C) {
    // wash: heavy behind the wordmark, a light veil over everything else
    for (let y = 0; y < pix.h; y++) {
      const a = y < 130 ? 0.58 - (y / 130) * 0.26 : 0.2;
      for (let x = 0; x < pix.w; x++) {
        // ramp the veil off toward the right so the horse stays bright, with no seam
        const l = a * (1 - 0.6 * clamp((x - 200) / 90, 0, 1));
        pix.px(x, y, mix(pix.get(x, y), C.DARK, l * (y & 1 ? 1 : 0.85)));
      }
    }
    HSN.LOGO.draw(pix, TITLE_X, 12, G.t, { big: 6 });

    const prompt = 'CLICK A CUP TO PLAY';
    const pw = pix.textW(prompt, 2) + 16, py = pix.h - 54;
    if (Math.sin(G.t * 4) > -0.3) {
      pix.panel(Math.round(pix.w / 2 - pw / 2), py, pw, 22, mix(C.DARK, C.HOTPINK, 0.4), C.CREAM);
      pix.textCenter(prompt, pix.w / 2, py + 8, { scale: 2, color: C.LEMON });
    }
    pix.textCenter('FIND THE BALL. THE HORSE WILL SAY NO.', pix.w / 2, pix.h - 24, {
      scale: 1, color: C.CREAM, outline: C.DARK, outlineW: 1,
    });
    pix.textCenter('CLICK OR PRESS 1 2 3   *   SOUND ON', pix.w / 2, pix.h - 12, {
      scale: 1, color: C.CYAN, outline: C.DARK, outlineW: 1,
    });
    if (G.best) {
      pix.text('BEST ' + G.best, 4, 4, { scale: 1, color: C.LEMON, outline: C.DARK, outlineW: 1 });
    }
  }

  function drawGameOver(pix, C) {
    // smooth dim + soft scanlines: dithering this heavily just looks like static
    for (let y = 0; y < pix.h; y++) {
      const a = y & 1 ? 0.74 : 0.62;
      for (let x = 0; x < pix.w; x++) pix.px(x, y, mix(pix.get(x, y), C.DARK, a));
    }
    const s = stats();
    const w = 250, h = 150;
    const x = (pix.w - w) / 2, y = 26;
    pix.panel(x, y, w, h, mix(C.DARK, HSN.rgb(80, 10, 90), 0.4), C.CREAM);
    for (let i = 0; i < w - 4; i++) pix.rect(x + 2 + i, y + 2, 1, 3, rainbow(i * 0.012 + G.t * 0.4));

    pix.textCenter('THE HORSE SAID NO', pix.w / 2, y + 12, { scale: 2, color: C.HOTPINK, outline: C.CREAM, outlineW: 1 });
    pix.textCenter(String(s.score), pix.w / 2, y + 30, { scale: 5, sp: 2, rainbow: true, t: G.t, outline: C.DARK, outlineW: 2 });
    pix.textCenter(s.rank, pix.w / 2, y + 70, { scale: 2, color: C.LEMON });

    const rows = [
      ['NOS ENDURED', s.nos],
      ['ROUNDS', s.rounds],
      ['BEST STREAK', s.streak],
      ['CUPS REFUSED', s.refusals],
    ];
    rows.forEach((r, i) => {
      const yy = y + 90 + i * 11;
      pix.text(r[0], x + 22, yy, { scale: 1.2, color: C.CREAM });
      const v = String(r[1]);
      pix.text(v, x + w - 22 - pix.textW(v, 1.2), yy, { scale: 1.2, color: C.CYAN });
    });
    if (s.best) pix.textCenter('BEST ' + s.best, pix.w / 2, y + h - 12, { scale: 1.2, color: C.LEMON });
    pix.textCenter('PRESS SPACE TO PLAY AGAIN', pix.w / 2, pix.h - 12, { scale: 1.2, color: C.CREAM, outline: C.DARK, outlineW: 1 });
  }

  function drawCursor(pix, C) {
    if (!G.ptr.on) return;
    for (let i = 0; i < G.trail.length; i++) {
      const p = G.trail[i];
      const a = i / G.trail.length;
      if (a < 0.35) continue;
      pix.px(p.x, p.y, mix(C.CREAM, rainbow(i * 0.1 + G.t), 0.6));
    }
    pix.star(G.ptr.x, G.ptr.y, 4, C.CREAM);
    pix.star(G.ptr.x, G.ptr.y, 2, C.LEMON);
  }

  function draw(pix) {
    const { face, C } = drawScene(pix);
    drawHUD(pix, C, face);
    if (G.state === 'title') drawTitle(pix, C);
    if (G.state === 'gameover') drawGameOver(pix, C);
    drawCursor(pix, C);
  }

  resetCups();
  try { G.best = parseInt(localStorage.getItem('hsn.best') || '0', 10) || 0; } catch (e) {}

  HSN.GAME = { G, update, draw, press, key, newGame, setState, stats, rankFor, RANKS };
})();
