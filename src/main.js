/* HORSE SAYS NO -- boot, loop, and the three buttons at the end. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const W = 240;                 // fixed width; the height follows the phone
  const H_MIN = 336, H_MAX = 528;
  let H = 384;

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  let pix = new HSN.Pix(W, H);
  const G = HSN.GAME.G;
  G.pix = pix;

  /* Fit the screen by hand: dvh/aspect-ratio in CSS misbehaves next to mobile
     browser chrome, and getting this wrong crops the game. The buffer height
     matches the viewport's aspect so there is no letterboxing worth speaking of;
     the scene is anchored to the bottom edge, so extra height becomes sky. */
  function fit() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const want = Math.max(H_MIN, Math.min(H_MAX, Math.round((W * vh) / vw / 2) * 2));
    if (want !== H) {
      H = want;
      canvas.height = H;
      pix = new HSN.Pix(W, H);
      G.pix = pix;
    }
    const s = Math.min(vw / W, vh / H);
    canvas.style.width = Math.round(W * s) + 'px';
    canvas.style.height = Math.round(H * s) + 'px';
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 120));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  fit();

  /* ------------------------------------------------------------- input ---- */
  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
    return { x: (cx / r.width) * W, y: (cy / r.height) * H };
  }
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;   // no sparkle cursor on a finger
    const p = toLocal(e);
    G.ptr.x = p.x; G.ptr.y = p.y; G.ptr.on = true;
  });
  canvas.addEventListener('pointerleave', () => { G.ptr.on = false; G.trail.length = 0; });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = toLocal(e);
    if (e.pointerType !== 'touch') { G.ptr.x = p.x; G.ptr.y = p.y; G.ptr.on = true; }
    HSN.GAME.press(p.x, p.y);
  });
  window.addEventListener('keydown', (e) => {
    if (['1', '2', '3', ' ', 'Enter'].indexOf(e.key) >= 0) e.preventDefault();
    HSN.GAME.key(e.key);
    // Undocumented panic switch for anyone playing at their desk.
    if (e.key === 'm' || e.key === 'M') {
      HSN.AUDIO.setMuted(!HSN.AUDIO.muted);
      HSN.VOICE.setOn(!HSN.AUDIO.muted);
    }
  });

  /* ------------------------------------------------------- share / over ---- */
  const bar = document.getElementById('overbar');
  const preview = document.getElementById('preview');
  const shareBtn = document.getElementById('share');
  const saveBtn = document.getElementById('save');
  const againBtn = document.getElementById('again');
  let card = null;

  HSN.onGameOver = (s) => {
    card = HSN.SHARE.toCanvas(s);
    preview.src = card.toDataURL('image/png');
    preview.alt = 'Your HORSE SAYS NO scorecard: ' + s.score + ' points, rank ' + s.rank;
    bar.classList.add('show');
  };
  HSN.onGameStart = () => bar.classList.remove('show');

  shareBtn.addEventListener('click', async () => {
    if (!card) return;
    shareBtn.disabled = true;
    const how = await HSN.SHARE.share(HSN.GAME.stats(), card);
    shareBtn.disabled = false;
    shareBtn.textContent =
      how === 'copied' ? 'Copied + Saved!' : how === 'saved' ? 'Saved PNG!' : 'Share My Shame';
    setTimeout(() => (shareBtn.textContent = 'Share My Shame'), 2600);
  });
  saveBtn.addEventListener('click', () => card && HSN.SHARE.save(card));
  againBtn.addEventListener('click', () => { HSN.AUDIO.resume(); HSN.GAME.newGame(); });

  /* -------------------------------------------------------------- loop ---- */
  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    HSN.GAME.update(dt);
    HSN.GAME.draw(pix);
    pix.toCanvas(ctx);
    requestAnimationFrame(frame);
  }

  // Debug/screenshot hooks: ?state=gameover&score=900 jumps straight to a state,
  // ?sim=1 plays the game by itself (used for smoke tests).
  const q = new URLSearchParams(location.search);
  if (q.get('sim')) {
    HSN.VOICE.setOn(false);
    const how = q.get('sim');
    setInterval(() => {
      if (G.state === 'pick') {
        // "ball" aims at the cup actually holding the ball, to prove scoring works
        if (how === 'ball') HSN.GAME.key(String(G.cups[G.ball].slot + 1));
        else HSN.GAME.key(String(1 + ((Math.random() * 3) | 0)));
      } else if (G.state === 'title' || G.state === 'gameover') HSN.GAME.key(' ');
    }, 140);
  }
  if (q.get('state')) {
    const st = q.get('state');
    if (st !== 'title') {
      HSN.GAME.newGame();
      G.score = parseInt(q.get('score') || '860', 10);
      G.round = parseInt(q.get('round') || '3', 10);
      G.won = parseInt(q.get('won') || '2', 10);
      G.bestStreak = 2; G.refusals = 1;
      HSN.VOICE.count = parseInt(q.get('nos') || '29', 10);
      HSN.VOICE.setOn(false);
      HSN.GAME.setState(st);
    }
  }
  HSN.GAME.draw(pix);
  pix.toCanvas(ctx);
  requestAnimationFrame(frame);

  // The horse would like to be heard the moment you touch anything.
  const kick = () => { HSN.AUDIO.resume(); HSN.VOICE.warm(); window.removeEventListener('pointerdown', kick); };
  window.addEventListener('pointerdown', kick);
})();
