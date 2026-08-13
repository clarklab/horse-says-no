/* HORSE SAYS NO -- three cups, one ball, three rounds, and a horse with
   strong opinions. Portrait-first: the screen is 240x384. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const { rgb, mix, rainbow } = HSN;

  const ROUNDS = 3;                 // a run is exactly this long
  const SLOTS = [-66, 0, 66];       // left, middle, right -- these are positions
  const CUP_Z = 20;
  const CAM0 = { x: 0, y: 96, z: -250, yaw: 0, pitch: 0, f: 300 };

  const RANKS = [
    [0, 'SUGAR CUBE'],
    [200, 'CARROT GREMLIN'],
    [500, 'GLITTER FOAL'],
    [800, 'CUP WHISPERER'],
    [1050, 'NO NEGOTIATOR'],
    [1300, 'PRISMATIC STALLION'],
  ];
  function rankFor(score) {
    let r = RANKS[0][1];
    for (const [s, n] of RANKS) if (score >= s) r = n;
    return r;
  }

  const G = {
    state: 'title', st: 0, t: 0, frame: 0,
    round: 1, score: 0, streak: 0, bestStreak: 0, refusals: 0,
    won: 0, noMeter: 0, best: 0,
    cups: [], ball: 0, picked: -1, mod: null, refuseRound: 2, skin: 0,
    swaps: [], swap: null, refusedThisRound: false,
    pickAt: 0, pickWindow: 6, lastResult: null,
    horse: { mood: 'smug', headYaw: 0, headNod: 0, bob: 0, agitate: 0, shakeT: 0, moodT: 0 },
    banner: null, bannerT: 0, bubbles: [], confetti: [], timers: [],
    camShake: 0, hover: -1, ptr: { x: 120, y: 240, on: false }, trail: [],
    idleNoAt: 2, pix: null,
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
    G.bubbles.push({ text: text.toUpperCase().slice(0, 14), born: G.t, life: 1.15, sx: (Math.random() - 0.5) * 22 });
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
    G.score += 250;
    banner('IT LOVES YOU NOW +250', 2.2, HSN.MODELS.COL.LEMON);
    G.horse.mood = 'love'; G.horse.moodT = 2;
    HSN.AUDIO.sfx.sparkle();
    HSN.VOICE.say('no... but also, i love you', { pitch: 1.5, rate: 0.9 });
    for (let i = 0; i < 40; i++) spawnConfetti(120, 150);
  }

  function spawnConfetti(x, y) {
    G.confetti.push({
      x, y,
      vx: (Math.random() - 0.5) * 150,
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
      x: SLOTS[i], y: 0, z: CUP_Z, screen: null, base: null, front: null,
    }));
  }
  // The cup currently sitting in a given slot. Slots are what the player sees
  // and taps; cup identity is what the ball is tied to. Never confuse the two.
  const cupInSlot = (slot) => G.cups.find((c) => c.slot === slot);

  function newGame() {
    clearTimers();
    G.round = 1; G.score = 0; G.streak = 0; G.bestStreak = 0;
    G.refusals = 0; G.won = 0; G.noMeter = 0;
    G.confetti.length = 0; G.bubbles.length = 0;
    G.refuseRound = 1 + ((Math.random() * ROUNDS) | 0); // everyone gets refused once
    HSN.VOICE.count = 0;
    resetCups();
    HSN.AUDIO.startMusic();
    if (HSN.onGameStart) HSN.onGameStart();
    setState('intro');
  }

  const MOD_TEXT = {
    fast: 'THE HORSE SAYS NO TO SLOW',
    spin: 'THE HORSE SAYS NO TO PHYSICS',
    float: 'THE HORSE SAYS NO TO GRAVITY',
  };
  function pickModifier() {
    // round 1 teaches, round 2 twists, round 3 shows off
    if (G.round === 1) G.mod = null;
    else if (G.round === 2) G.mod = Math.random() < 0.5 ? 'fast' : 'spin';
    else {
      const r = Math.random();
      G.mod = r < 0.25 ? 'ate' : r < 0.65 ? 'float' : 'spin';
    }
  }

  const ENTER = {
    title() {
      resetCups();
      G.horse.mood = 'smug';
    },
    intro() {
      G.picked = -1;
      G.refusedThisRound = false;
      pickModifier();
      G.cups.forEach((c) => { c.nope = 0; c.glow = 0; c.tilt = 0; });
      // all three cups share one colour, or you could just follow the colour
      G.skin = (G.skin + 1 + ((Math.random() * 2) | 0)) % 3;
      banner('ROUND ' + G.round + ' OF ' + ROUNDS, 1.1);
      if (G.mod && MOD_TEXT[G.mod]) after(0.75, () => banner(MOD_TEXT[G.mod], 1.5, HSN.MODELS.COL.CYAN));
      HSN.AUDIO.setIntensity((G.round - 1) / (ROUNDS - 1));
      after(0.35, () => HSN.VOICE.line(G.round === 1 ? 'no. i mean. hello. no.' : 'round ' + G.round + '. no.', { pitch: 0.9 }));
      after(1.15, () => setState('hide'));
    },
    hide() {
      G.ball = (Math.random() * 3) | 0;
      G.cups.forEach((c) => (c.liftTarget = 56));
      after(0.15, () => HSN.AUDIO.sfx.whoosh());
      after(0.5, () => sayNo(0, 'watch the ball. no. WATCH IT'));
      after(1.25, () => {
        G.cups.forEach((c) => (c.liftTarget = 0));
        HSN.AUDIO.sfx.thunk();
      });
      after(1.7, () => setState('shuffle'));
    },
    shuffle() {
      const n = [3, 5, 7][G.round - 1] + (G.mod === 'fast' ? 2 : 0);
      const dur = [0.34, 0.28, 0.24][G.round - 1] * (G.mod === 'fast' ? 0.72 : 1);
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
      // never leave a half-finished swap frozen in the position solver
      G.swap = null; G.swaps.length = 0;
      G.pickAt = G.t;
      G.pickWindow = 6;              // speed bonus only -- picking never times out
      G.horse.mood = 'smug';
      G.idleNoAt = G.t + 0.8;
    },
    refuse() {
      G.refusals++;
      G.refusedThisRound = true;
      const c = G.cups[G.picked];
      c.nope = 1;
      HSN.AUDIO.sfx.stamp();
      sayNo(2, 'NO. not that one.');
      after(0.4, () => sayNo(2));
      banner('THE HORSE REJECTS THAT CUP', 1.3, HSN.MODELS.COL.HOTPINK);
      G.picked = -1;
      after(1.15, () => setState('pick'));
    },
    drama() {
      const c = G.cups[G.picked];
      c.glow = 1;
      noBarrage(2 + ((Math.random() * 2) | 0), undefined, 0.36);
      after(1.3, () => setState('reveal'));
    },
    reveal() {
      const c = G.cups[G.picked];
      c.liftTarget = 62;
      c.tilt = 0.25;
      HSN.AUDIO.sfx.whoosh();
      const ate = G.mod === 'ate';
      const win = ate || G.picked === G.ball;   // cup identity, not slot
      G.lastResult = ate ? 'ate' : win ? 'win' : 'lose';

      if (win) {
        G.won++;
        G.streak++;
        G.bestStreak = Math.max(G.bestStreak, G.streak);
        const spent = clamp((G.t - G.pickAt) / G.pickWindow, 0, 1);
        const speed = Math.round((1 - spent) * 120);
        const gain = 100 * G.round + speed + G.streak * 25 + (ate ? 150 : 0);
        G.score += gain;
        HSN.AUDIO.sfx.ding();
        const sc = c.screen || { x: 120, y: 240 };
        for (let i = 0; i < 46; i++) spawnConfetti(sc.x, sc.y - 20);
        banner(ate ? 'THE HORSE ATE IT +' + gain : 'YES! +' + gain, 1.7, HSN.MODELS.COL.LEMON);
        if (ate) {
          after(0.25, () => HSN.VOICE.say('the horse ate the ball. you win. no.', { pitch: 0.7, rate: 0.85 }));
        } else {
          after(0.3, () => HSN.VOICE.yes());
          after(0.9, () => sayNo(1));
        }
        G.horse.mood = 'love'; G.horse.moodT = 1.2;
      } else {
        G.streak = 0;
        G.camShake = 6;
        HSN.AUDIO.sfx.buzz();
        banner('NO.', 1.6, HSN.MODELS.COL.HOTPINK);
        noBarrage(3, 2, 0.3);
        after(0.5, () => {
          const bc = G.cups[G.ball];
          bc.liftTarget = 62; bc.tilt = -0.22; bc.glow = 1;
        });
      }
      after(2.4, () => {
        if (G.round >= ROUNDS) setState('gameover');
        else { G.round++; setState('intro'); }
      });
    },
    gameover() {
      clearTimers();
      G.cups.forEach((c) => { c.liftTarget = 0; c.tilt = 0; });
      HSN.AUDIO.stopMusic();
      HSN.VOICE.cut();
      const perfect = G.won === ROUNDS;
      if (perfect) {
        HSN.AUDIO.sfx.ding();
        for (let i = 0; i < 60; i++) spawnConfetti(120, 120);
        after(0.4, () => HSN.VOICE.say('you won. i refuse to be happy about it.', { pitch: 0.8, rate: 0.9 }));
      } else {
        HSN.AUDIO.sfx.lose();
        after(0.4, () => HSN.VOICE.say('no more. the horse says no more.', { pitch: 0.5, rate: 0.8 }));
      }
      G.horse.mood = perfect ? 'love' : 'smug';
      G.best = Math.max(G.best, G.score);
      try { localStorage.setItem('hsn.best', String(G.best)); } catch (e) {}
      if (HSN.onGameOver) HSN.onGameOver(stats());
    },
  };

  function stats() {
    return {
      score: G.score, won: G.won, total: ROUNDS,
      nos: HSN.VOICE.count, refusals: G.refusals, streak: G.bestStreak,
      best: G.best, rank: rankFor(G.score), perfect: G.won === ROUNDS,
    };
  }

  /* -------------------------------------------------------------- input ---- */
  /* Takes a CUP (not an index, not a slot) so every caller has to be explicit
     about which of the three it means. */
  function pickCup(c) {
    if (G.state !== 'pick' || !c) return;
    if (c.nope) { HSN.AUDIO.sfx.buzz(); sayNo(2); return; }
    G.picked = G.cups.indexOf(c);
    HSN.AUDIO.sfx.thunk();
    // The horse only ever refuses a cup that is NOT hiding the ball. Refusing the
    // right cup would make the round unwinnable, and it would read as the game
    // failing to credit a correct pick.
    const canRefuse = !G.refusedThisRound && G.round === G.refuseRound && G.picked !== G.ball;
    if (canRefuse) setState('refuse');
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
    // nearest cup wins, and the whole column counts as the cup -- fat fingers
    // on a phone should never cost you a round
    let best = null, bd = 1e9;
    for (const c of G.cups) {
      const s = c.screen;
      if (!s) continue;
      const d = Math.hypot((s.x - x) * 1.15, (s.y - y + 10) * 0.55);
      if (d < bd) { bd = d; best = c; }
    }
    if (best && bd < 120) pickCup(best);
  }

  function key(k) {
    if (k === '1' || k === '2' || k === '3') {
      if (G.state === 'title') { HSN.AUDIO.resume(); HSN.VOICE.warm(); newGame(); }
      else pickCup(cupInSlot(parseInt(k, 10) - 1)); // 1/2/3 = left/middle/right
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
    h.headYaw = h.shakeT > 0 ? Math.sin(G.t * 27) * 0.4 * Math.min(1, h.shakeT * 3) : Math.sin(G.t * 0.7) * 0.06;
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
      a.z = CUP_Z - arc * 40; b.z = CUP_Z + arc * 40;
      a.y = arc * 6; b.y = arc * 3;
    }
    if (G.mod === 'float' && (G.state === 'shuffle' || G.state === 'pick')) {
      for (let i = 0; i < 3; i++) G.cups[i].y += 14 + Math.sin(G.t * 2.4 + i * 2) * 8;
    }

    // idle taunting -- the horse must say no often
    if (G.state === 'shuffle' || G.state === 'pick') {
      if (G.t > G.idleNoAt) {
        G.idleNoAt = G.t + 1.1 + Math.random() * 1.6;
        sayNo(0);
      }
    }

    // fx
    G.bannerT = Math.max(0, G.bannerT - dt);
    G.camShake *= 1 - Math.min(1, dt * 4);
    for (let i = G.confetti.length - 1; i >= 0; i--) {
      const p = G.confetti[i];
      p.vy += 260 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0 || p.y > (G.pix ? G.pix.h + 16 : 400)) G.confetti.splice(i, 1);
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
        const d = Math.hypot((s.x - G.ptr.x) * 1.15, (s.y - G.ptr.y + 10) * 0.55);
        if (d < bd && d < 120) { bd = d; G.hover = i; }
      }
    }
  }

  /* --------------------------------------------------------------- draw ---- */
  function drawScene(pix) {
    const R = HSN.R3D, M = HSN.MODELS, C = M.COL;
    R.begin(pix);

    const sh = G.camShake;
    const cam = Object.assign({}, CAM0);
    cam.x += (Math.random() - 0.5) * sh * 2;
    cam.y += (Math.random() - 0.5) * sh * 2;
    if (G.mod === 'spin' && (G.state === 'shuffle' || G.state === 'pick')) {
      cam.yaw = Math.sin(G.t * 0.9) * 0.2;
      cam.x += Math.sin(G.t * 0.9) * 26;
    }
    if (G.state === 'title') cam.yaw = Math.sin(G.t * 0.25) * 0.08;
    // keep the table the same distance off the bottom edge at any screen height
    cam.cy = pix.h - 204;
    R.setCam(cam);

    // Sky first, but only down to the horizon -- the floor covers the rest.
    const hz = R.project([0, M.FLOOR_Y, 1700]);
    M.drawSky(pix, G.t, hz ? hz.y : pix.h);

    M.drawFloor(R, G.t);
    M.drawStage(R, G.t);

    // contact shadows, so the cups and ball feel like they touch the table
    for (const c of G.cups) M.shadowAt(R, c.x, c.z, 24 - c.lift * 0.08, clamp(0.6 * (1 - c.lift / 80), 0.1, 0.6));

    const showBall =
      G.state === 'hide' ||
      G.state === 'title' ||
      (G.state === 'reveal' && G.lastResult !== 'ate');
    if (showBall) {
      const bc = G.cups[G.state === 'title' ? 1 : G.ball];
      const bob = G.state === 'hide' ? Math.abs(Math.sin(G.t * 5)) * 8 : 0;
      M.shadowAt(R, bc.x, bc.z, 14 - bob * 0.3, 0.55);
      M.drawBall(R, bc.x, 15 + bob, bc.z, G.t, { r: 14 });
    }

    for (let i = 0; i < 3; i++) {
      const c = G.cups[i];
      M.drawCup(R, c.x, c.y + c.lift, c.z, G.skin, {
        tilt: c.tilt * (c.lift / 60), spin: c.spin, glow: c.glow * 0.6 + (G.hover === i ? 0.25 : 0),
      });
      c.screen = R.project([c.x, c.y + c.lift + 24, c.z]) || c.screen;
      c.base = R.project([c.x, 2, c.z]) || c.base;
      c.front = R.project([c.x, c.y + c.lift + 20, c.z - 21]) || c.front;
    }

    const face = M.drawHorse(R, {
      x: 0, z: 180, scale: 1.22,
      mood: G.horse.mood, headYaw: G.horse.headYaw, headNod: G.horse.headNod,
      agitate: G.horse.agitate,
    }, G.t);
    return { face, C };
  }

  function drawHUD(pix, C, face) {
    const M = HSN.MODELS;
    for (let i = 0; i < 3; i++) {
      const c = G.cups[i], b = c.base;
      if (!b) continue;
      // a little heart decal, painted on the cup that faces you
      if (c.lift < 10 && c.front) {
        pix.text('@', Math.round(c.front.x - 5), Math.round(c.front.y - 7), {
          scale: 2, color: mix(C.CREAM, M.CUP_SKINS[G.skin].rim, 0.35),
        });
      }
      if (G.state === 'pick') {
        const on = G.hover === i;
        const rw = on ? 30 + Math.sin(G.t * 9) * 3 : 25;
        for (let a = 0; a < 34; a++) {
          const an = (a / 34) * Math.PI * 2;
          const col = on ? rainbow(a * 0.03 + G.t * 0.6, 1) : mix(C.CREAM, C.PINK, 0.5);
          if (!on && a % 3) continue;
          pix.px(b.x + Math.cos(an) * rw, b.y + Math.sin(an) * rw * 0.34, col);
        }
        // label by SLOT, so the left cup is always 1 no matter how they shuffled
        pix.textCenter(String(c.slot + 1), b.x, b.y + 6, {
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
        if (age < 0.18) continue;
        const sc = b.text.length > 5 ? 1 : 2;
        const tw = pix.textW(b.text, sc);
        const w = tw + 10, hh = 7 * sc + 8;
        const wob = Math.sin(G.t * 18 + i) * 2;
        const bx = clamp(Math.round(face.x + b.sx + 46 + (i % 2 ? 12 : -10) + wob), w / 2 + 2, pix.w - w / 2 - 2);
        const by = Math.max(32, Math.round(face.y - 28 - i * 20 - age * 12));
        pix.panel(bx - w / 2, by, w, hh, C.CREAM, C.DARK);
        pix.rect(bx - 3, by + hh - 1, 6, 3, C.CREAM);
        pix.rect(bx - 2, by + hh + 2, 3, 2, C.CREAM);
        pix.textCenter(b.text, bx, by + (hh - 7 * sc) / 2, { scale: sc, color: C.HOTPINK });
      }
    }

    for (const p of G.confetti) {
      if (p.sp) pix.star(p.x, p.y, 2, p.c);
      else pix.rect(p.x, p.y, p.s, p.s, p.c);
    }

    if (G.state === 'title') return;

    // top bar
    const BH = 24;
    pix.rect(0, 0, pix.w, BH, mix(C.DARK, rgb(90, 20, 110), 0.45));
    for (let x = 0; x < pix.w; x++) pix.rect(x, BH, 1, 2, rainbow(x * 0.008 + G.t * 0.25));

    pix.text('ROUND ' + Math.min(G.round, ROUNDS) + '/' + ROUNDS, 4, 3, { scale: 1, color: C.CYAN });
    for (let i = 0; i < ROUNDS; i++) {
      const done = i < G.round - 1 || (i === G.round - 1 && G.state === 'gameover');
      const col = i < G.won ? rgb(120, 255, 170) : done ? C.HOTPINK : mix(C.DARK, C.CREAM, 0.25);
      pix.rect(4 + i * 9, 13, 7, 7, col);
      pix.frame(4 + i * 9, 13, 7, 7, mix(C.DARK, C.CREAM, 0.4));
    }
    pix.textCenter(String(G.score), pix.w / 2 + 14, 4, { scale: 2, color: C.CREAM, outline: C.DARK, outlineW: 1 });
    const nt = 'NOS ' + HSN.VOICE.count;
    pix.text(nt, pix.w - pix.textW(nt, 1) - 4, 3, { scale: 1, color: C.LEMON });
    const mw = 54;
    pix.rect(pix.w - mw - 4, 13, mw, 5, mix(C.DARK, C.CREAM, 0.22));
    for (let x = 0; x < (mw * G.noMeter) / 100; x++) pix.rect(pix.w - mw - 4 + x, 13, 1, 5, rainbow(x * 0.02 + G.t));

    if (G.state === 'pick') {
      // speed bonus draining away. It never runs out on you -- take your time.
      const left = clamp(1 - (G.t - G.pickAt) / G.pickWindow, 0, 1);
      const bw = pix.w - 60;
      const bx = Math.round(pix.w / 2 - bw / 2);
      pix.textCenter('TAP THE BALL CUP', pix.w / 2, pix.h - 26, {
        scale: 1, color: C.CREAM, outline: C.DARK, outlineW: 1,
      });
      pix.panel(bx - 2, pix.h - 14, bw + 4, 10, C.DARK, C.CREAM);
      for (let x = 0; x < bw * left; x++) {
        pix.rect(bx + x, pix.h - 12, 1, 6, rainbow(x * 0.014 + G.t * 0.5));
      }
    }

    if (G.bannerT > 0 && G.banner) {
      const a = Math.min(1, G.bannerT * 3);
      const sc = pix.textW(G.banner.text, 2) + 16 <= pix.w - 8 ? 2 : 1;
      const tw = pix.textW(G.banner.text, sc);
      const w = Math.min(pix.w - 6, tw + 14);
      const y = 32;
      pix.panel(pix.w / 2 - w / 2, y, w, 7 * sc + 10, mix(C.DARK, C.HOTPINK, 0.35), C.CREAM);
      pix.textCenter(G.banner.text, pix.w / 2, y + 5 + Math.sin(G.t * 10) * (a > 0.9 ? 1 : 0), {
        scale: sc, color: G.banner.col || C.CREAM,
      });
    }
  }

  function drawTitle(pix, C) {
    // wash: heavy behind the wordmark, a light veil lower down
    // Scanline wash: only every other row is darkened, which halves the work
    // and looks like a CRT, which is the correct kind of wrong.
    const fade = Math.round(pix.h * 0.55);
    const buf = pix.u32;
    for (let y = 0; y < pix.h; y += 2) {
      const a = y < fade ? 0.68 - (y / fade) * 0.34 : 0.28;
      const row = y * pix.w;
      for (let x = 0; x < pix.w; x++) buf[row + x] = mix(buf[row + x], C.DARK, a);
    }
    HSN.LOGO.draw(pix, pix.w / 2, 14, G.t, { big: 5 });

    const prompt = 'TAP TO PLAY';
    const pw = pix.textW(prompt, 2) + 16, py = pix.h - 52;
    if (Math.sin(G.t * 4) > -0.3) {
      pix.panel(Math.round(pix.w / 2 - pw / 2), py, pw, 22, mix(C.DARK, C.HOTPINK, 0.4), C.CREAM);
      pix.textCenter(prompt, pix.w / 2, py + 8, { scale: 2, color: C.LEMON });
    }
    pix.textCenter('FIND THE BALL. 3 ROUNDS.', pix.w / 2, pix.h - 24, {
      scale: 1, color: C.CREAM, outline: C.DARK, outlineW: 1,
    });
    pix.textCenter('THE HORSE WILL SAY NO.', pix.w / 2, pix.h - 13, {
      scale: 1, color: C.LEMON, outline: C.DARK, outlineW: 1,
    });
    if (G.best) {
      pix.text('BEST ' + G.best, 4, 4, { scale: 1, color: C.LEMON, outline: C.DARK, outlineW: 1 });
    }
  }

  function drawGameOver(pix, C) {
    const buf = pix.u32;
    for (let y = 0; y < pix.h; y += 2) {
      const row = y * pix.w;
      for (let x = 0; x < pix.w; x++) buf[row + x] = mix(buf[row + x], C.DARK, 0.9);
    }
    for (let y = 1; y < pix.h; y += 2) {
      const row = y * pix.w;
      for (let x = 0; x < pix.w; x++) buf[row + x] = mix(buf[row + x], C.DARK, 0.5);
    }
    const s = stats();
    const w = pix.w - 20, h = 176;
    const x = 10, y = Math.round((pix.h - h) / 2) - 10;
    pix.panel(x, y, w, h, mix(C.DARK, rgb(80, 10, 90), 0.4), C.CREAM);
    for (let i = 0; i < w - 4; i++) pix.rect(x + 2 + i, y + 2, 1, 3, rainbow(i * 0.012 + G.t * 0.4));

    pix.textCenter(s.perfect ? 'THE HORSE IS BEATEN' : 'THE HORSE SAID NO', pix.w / 2, y + 12, {
      scale: 1, color: s.perfect ? C.LEMON : C.HOTPINK, outline: C.DARK, outlineW: 1,
    });
    pix.textCenter(String(s.score), pix.w / 2, y + 24, { scale: 4, sp: 2, rainbow: true, t: G.t, outline: C.DARK, outlineW: 2 });
    const rw = Math.min(w - 8, pix.textW(s.rank, 1) + 12);
    pix.panel(Math.round(pix.w / 2 - rw / 2), y + 58, rw, 15, C.HOTPINK, C.CREAM);
    pix.textCenter(s.rank, pix.w / 2, y + 62, { scale: 1, color: C.CREAM });

    const rows = [
      ['CUPS FOUND', s.won + '/' + s.total],
      ['NOS ENDURED', s.nos],
      ['BEST STREAK', s.streak],
      ['CUPS REFUSED', s.refusals],
    ];
    rows.forEach((r, i) => {
      const yy = y + 82 + i * 12;
      pix.text(r[0], x + 12, yy, { scale: 1, color: C.CREAM });
      const v = String(r[1]);
      pix.text(v, x + w - 12 - pix.textW(v, 1), yy, { scale: 1, color: C.CYAN });
    });
    if (s.best) pix.textCenter('BEST EVER ' + s.best, pix.w / 2, y + h - 26, { scale: 1, color: C.LEMON });
    pix.textCenter('TAP TO PLAY AGAIN', pix.w / 2, y + h - 13, { scale: 1, color: C.CREAM });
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

  HSN.GAME = { G, update, draw, press, key, newGame, setState, stats, rankFor, cupInSlot, RANKS, ROUNDS };
})();
