/* HORSE SAYS NO -- boot, loop, and the buttons around the edges. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const W = 384, H = 240;

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const pix = new HSN.Pix(W, H);
  const G = HSN.GAME.G;
  G.pix = pix;

  /* ------------------------------------------------------------- input ---- */
  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top;
    return { x: (cx / r.width) * W, y: (cy / r.height) * H };
  }
  canvas.addEventListener('pointermove', (e) => {
    const p = toLocal(e);
    G.ptr.x = p.x; G.ptr.y = p.y; G.ptr.on = true;
  });
  canvas.addEventListener('pointerleave', () => { G.ptr.on = false; G.trail.length = 0; });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const p = toLocal(e);
    G.ptr.x = p.x; G.ptr.y = p.y; G.ptr.on = true;
    HSN.GAME.press(p.x, p.y);
  });
  window.addEventListener('keydown', (e) => {
    if (['1', '2', '3', ' ', 'Enter'].indexOf(e.key) >= 0) e.preventDefault();
    HSN.GAME.key(e.key);
    if (e.key === 'm' || e.key === 'M') toggleMute();
  });

  /* ------------------------------------------------------- share / over ---- */
  const bar = document.getElementById('overbar');
  const preview = document.getElementById('preview');
  const shareBtn = document.getElementById('share');
  const saveBtn = document.getElementById('save');
  const againBtn = document.getElementById('again');
  const muteBtn = document.getElementById('mute');
  const voiceBtn = document.getElementById('voicebtn');
  let card = null;

  HSN.onGameOver = (s) => {
    card = HSN.SHARE.toCanvas(s);
    preview.src = card.toDataURL('image/png');
    preview.alt = 'Your HORSE SAYS NO scorecard: ' + s.score + ' points, rank ' + s.rank;
    bar.classList.add('show');
  };

  function hideBar() { bar.classList.remove('show'); }
  HSN.onGameStart = hideBar;

  shareBtn.addEventListener('click', async () => {
    if (!card) return;
    shareBtn.disabled = true;
    const how = await HSN.SHARE.share(HSN.GAME.stats(), card);
    shareBtn.disabled = false;
    shareBtn.textContent =
      how === 'copied' ? 'COPIED + SAVED!' : how === 'saved' ? 'SAVED PNG!' : 'SHARE MY SHAME';
    setTimeout(() => (shareBtn.textContent = 'SHARE MY SHAME'), 2600);
  });
  saveBtn.addEventListener('click', () => card && HSN.SHARE.save(card));
  againBtn.addEventListener('click', () => { hideBar(); HSN.AUDIO.resume(); HSN.GAME.newGame(); });

  function toggleMute() {
    const m = !HSN.AUDIO.muted;
    HSN.AUDIO.setMuted(m);
    muteBtn.textContent = m ? '\u{1F507} MUSIC OFF' : '\u{1F50A} MUSIC ON';
    muteBtn.setAttribute('aria-pressed', String(m));
  }
  muteBtn.addEventListener('click', toggleMute);
  voiceBtn.addEventListener('click', () => {
    const on = !HSN.VOICE.on;
    HSN.VOICE.setOn(on);
    voiceBtn.textContent = on ? '\u{1F434} NOS ON' : '\u{1F434} NOS OFF';
    voiceBtn.setAttribute('aria-pressed', String(!on));
  });

  /* -------------------------------------------------------------- loop ---- */
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.1) dt = 0.1;
    HSN.GAME.update(dt);
    HSN.GAME.draw(pix);
    pix.toCanvas(ctx);
    acc += dt;
    requestAnimationFrame(frame);
  }

  // Debug/screenshot hooks: ?state=gameover&score=4200 jumps straight to a state,
  // ?sim=1 plays the game by itself (used for smoke tests).
  const q = new URLSearchParams(location.search);
  if (q.get('sim')) {
    HSN.VOICE.setOn(false);
    setInterval(() => {
      if (G.state === 'pick') HSN.GAME.key(String(1 + ((Math.random() * 3) | 0)));
      else if (G.state === 'title' || G.state === 'gameover') HSN.GAME.key(' ');
    }, 140);
  }
  if (q.get('state')) {
    const st = q.get('state');
    if (st !== 'title') {
      HSN.GAME.newGame();
      G.score = parseInt(q.get('score') || '1234', 10);
      G.round = parseInt(q.get('round') || '5', 10);
      G.rounds = G.round; G.bestStreak = 3; G.refusals = 2;
      HSN.VOICE.count = parseInt(q.get('nos') || '37', 10);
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
