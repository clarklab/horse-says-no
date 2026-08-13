/* HORSE SAYS NO -- a custom graphic, made for yer score, pardner. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const { mix, rainbow } = HSN;

  const CW = 400, CH = 210, SCALE = 3; // -> 1200x630, the classic share size

  let pix = null;

  function drawCard(s, t) {
    const M = HSN.MODELS, R = HSN.R3D, C = M.COL;
    if (!pix) pix = new HSN.Pix(CW, CH);

    R.begin(pix);
    M.drawSky(pix, t);
    R.setCam({ x: 26, y: 104, z: -232, yaw: 0.06, pitch: -0.1, f: 320, cy: CH * 0.42 });
    M.drawFloor(R, t);
    M.drawStage(R, t);
    // one cup up, ball revealed, because the horse is showing off
    M.drawBall(R, -74, 13, 20, t, { r: 12 });
    M.drawCup(R, -74, 62, 20, 0, { tilt: 0.22 });
    M.drawCup(R, 0, 0, 20, 0, {});
    M.drawCup(R, 74, 0, 20, 0, {});
    M.drawHorse(R, { x: 0, z: 210, scale: 1.05, mood: s.perfect ? 'love' : 'smug', headYaw: 0.02, headNod: 0.04 }, t);

    // legibility wash: hard on the text half, a whisper on the scene half
    for (let y = 0; y < CH; y++) {
      const scan = y & 1 ? 1 : 0.86;
      for (let x = 0; x < CW; x++) {
        const edge = Math.min(1, Math.max(0, (x - CW * 0.4) / 26));
        const a = (0.12 + 0.68 * edge) * scan;
        pix.px(x, y, mix(pix.get(x, y), C.DARK, a));
      }
    }

    // ---- wordmark, top left ----
    HSN.LOGO.badge(pix, 10, 12, 3);
    pix.text('HORSE', 52, 14, { scale: 2, color: C.CREAM, outline: C.DARK, outlineW: 2 });
    pix.text('SAYS', 52, 30, { scale: 2, color: C.LEMON, outline: C.DARK, outlineW: 2 });
    HSN.LOGO.bigNO(pix, 142, 16, 4, t);

    // ---- the numbers ----
    const px = Math.round(CW * 0.46), pw = CW - px - 12;
    const cx = px + pw / 2;
    pix.textCenter('FINAL SCORE', cx, 52, { scale: 1.6, color: C.CYAN, outline: C.DARK, outlineW: 1 });
    pix.textCenter(String(s.score), cx, 62, {
      scale: 6, sp: 2, rainbow: true, t: t * 0.5, outline: C.DARK, outlineW: 2,
    });
    const rw = Math.min(pw, pix.textW(s.rank, 2) + 14);
    pix.panel(Math.round(cx - rw / 2), 110, rw, 20, C.HOTPINK, C.CREAM);
    pix.textCenter(s.rank, cx, 116, { scale: 2, color: C.CREAM, outline: C.DARK, outlineW: 1 });

    const rows = [
      ['CUPS FOUND', s.won + ' OF ' + s.total],
      ['NOS ENDURED', s.nos],
      ['BEST STREAK', s.streak],
      ['CUPS REFUSED', s.refusals],
    ];
    rows.forEach((r, i) => {
      const y = 140 + i * 12;
      pix.text(r[0], px + 6, y, { scale: 1.2, color: C.CREAM });
      const v = String(r[1]);
      pix.text(v, px + pw - 6 - pix.textW(v, 1.2), y, { scale: 1.2, color: C.LEMON });
      for (let d = px + 8 + pix.textW(r[0], 1.2); d < px + pw - 10 - pix.textW(v, 1.2); d += 4) {
        pix.rect(d, y + 6, 2, 1, mix(C.CREAM, C.DARK, 0.5));
      }
    });

    // ---- footer ----
    for (let x = 0; x < CW; x++) pix.rect(x, CH - 14, 1, 14, mix(C.DARK, rainbow(x * 0.008 + t * 0.2), 0.45));
    for (let x = 0; x < CW; x++) pix.rect(x, CH - 14, 1, 2, rainbow(x * 0.008 + t * 0.2));
    pix.text('THE HORSE SAYS NO', 8, CH - 10, { scale: 1.2, color: C.CREAM });
    const tag = 'PLAY IT YOURSELF. GET TOLD NO.';
    pix.text(tag, CW - 8 - pix.textW(tag, 1.2), CH - 10, { scale: 1.2, color: C.LEMON });

    // corner sparkles
    for (let i = 0; i < 22; i++) {
      const sx = (HSN.hash2(i, 5) * CW) | 0, sy = (HSN.hash2(i, 11) * CH) | 0;
      if (HSN.hash2(i, 17) > 0.55) pix.star(sx, sy, 2 + ((HSN.hash2(i, 23) * 2) | 0), i % 2 ? C.CREAM : C.LEMON);
    }
    return pix;
  }

  function toCanvas(s) {
    const t = 1.7; // a flattering moment in the animation
    const p = drawCard(s, t);
    const small = document.createElement('canvas');
    small.width = CW; small.height = CH;
    p.toCanvas(small.getContext('2d'));

    const big = document.createElement('canvas');
    big.width = CW * SCALE; big.height = CH * SCALE;
    const ctx = big.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, big.width, big.height);
    return big;
  }

  function text(s) {
    return (
      'I found ' + s.won + ' of ' + s.total + ' cups, endured ' + s.nos +
      ' NOs, and scored ' + s.score + ' in HORSE SAYS NO. ' +
      'Rank: ' + s.rank + '. The horse says no. \u{1F434}\u{1F6AB}\u{1F308}'
    );
  }

  function blob(canvas) {
    return new Promise((res) => canvas.toBlob((b) => res(b), 'image/png'));
  }

  async function share(s, canvas) {
    const msg = text(s);
    const url = location.href.split('#')[0];
    try {
      const b = await blob(canvas);
      const file = new File([b], 'horse-says-no.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], text: msg, title: 'HORSE SAYS NO' });
        return 'shared';
      }
      if (navigator.share) {
        await navigator.share({ text: msg, url, title: 'HORSE SAYS NO' });
        return 'shared';
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
    try {
      await navigator.clipboard.writeText(msg + ' ' + url);
      save(canvas);
      return 'copied';
    } catch (e) {
      save(canvas);
      return 'saved';
    }
  }

  function save(canvas) {
    const a = document.createElement('a');
    a.download = 'horse-says-no.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  HSN.SHARE = { drawCard, toCanvas, share, save, text, CW, CH, SCALE };
})();
