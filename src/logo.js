/* HORSE SAYS NO -- the wordmark. Chunky, extruded, unreasonably pink. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const { rgb, mix, rainbow } = HSN;
  const C = () => HSN.MODELS.COL;

  /* Soft spinning sunburst. Blended, not painted -- it sits behind the letters. */
  function rays(pix, cx, cy, t, n, len, col) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a) * 0.6;
      for (let r = 18; r < len; r += 1) {
        const th = 1 + r * 0.016;
        const fade = 0.42 * (1 - r / len);
        for (let d = -th; d <= th; d++) {
          pix.blend(cx + ca * r - sa * d * 0.4, cy + sa * r + ca * d * 0.4, col, fade);
        }
      }
    }
  }

  /* Small voxel-ish horse head badge, drawn flat. Used on the share card. */
  const HEAD = [
    '.kk......kk.',
    '.kmk....kmk.',
    'kkmmkkkkmmkk',
    'kmmmmmmmmmmk',
    'kmwppmmppwmk',
    'kmppmmmmppmk',
    'kmmmmmmmmmmk',
    'kmmkwwwwkmmk',
    'kmmkwkkwkmmk',
    '.kkkwwwwkkk.',
    '...kkkkkk...',
  ];

  function badge(pix, x, y, s) {
    const c = C();
    pix.sprite(HEAD, x, y, {
      scale: s,
      pal: { k: c.DARK, m: c.CREAM, w: c.PINK, p: c.DARK },
    });
  }

  /* The word NO, in heavy display glyphs. The body font's one-cell counters get
     eaten alive by a sticker outline at this size, so these have fat strokes. */
  const BIG = {
    N: [
      '##...##', '##...##', '###..##', '####.##',
      '##.####', '##..###', '##...##', '##...##', '##...##',
    ],
    O: [
      '.#####.', '##...##', '##...##', '##...##', '##...##',
      '##...##', '##...##', '##...##', '.#####.',
    ],
  };

  function stamp(pix, word, x, y, s, colFn) {
    let cx = x;
    for (const ch of word) {
      const m = BIG[ch];
      for (let r = 0; r < m.length; r++) {
        for (let c = 0; c < m[r].length; c++) {
          if (m[r][c] !== '#') continue;
          const px = cx + c * s, py = y + r * s;
          pix.rect(px, py, s, s, colFn(px, py));
        }
      }
      cx += (m[0].length + 1) * s;
    }
  }
  const bigW = (word, s) => word.length * 8 * s - s;

  /* Extruded, haloed, rainbow-filled NO. Returns its height. */
  function bigNO(pix, cx, y, s, t) {
    const c = C();
    const x = Math.round(cx - bigW('NO', s) / 2);
    const flat = (col) => () => col;
    const ext = Math.max(2, Math.round(s * 0.8));
    for (let i = ext; i >= 1; i--) {
      stamp(pix, 'NO', x + i, y + i, s, flat(mix(HSN.hsv(0.92, 0.95, 0.6), c.DARK, i / ext)));
    }
    const halo = Math.max(1, Math.round(s * 0.7));
    const key = Math.max(1, Math.round(s * 0.34));
    for (const [w, col] of [[halo, c.CREAM], [key, c.DARK]]) {
      for (let dx = -w; dx <= w; dx += w) {
        for (let dy = -w; dy <= w; dy += w) {
          if (!dx && !dy) continue;
          stamp(pix, 'NO', x + dx, y + dy, s, flat(col));
        }
      }
    }
    stamp(pix, 'NO', x, y, s, (px, py) => rainbow((px + py * 0.4 + t * 30) * 0.005, 1));
    return 9 * s;
  }

  /* The full lockup, centred on cx. Returns total height drawn. */
  function draw(pix, cx, y, t, o) {
    o = o || {};
    const c = C();
    const big = o.big === undefined ? 8 : o.big;
    const small = Math.max(2, Math.round(big * 0.38));
    const mid = Math.max(2, Math.round(big * 0.26));

    if (o.rays !== false) rays(pix, cx, y + big * 5, t, 14, 150 + Math.sin(t * 2) * 10, mix(c.LEMON, c.CREAM, 0.35));

    // HORSE
    pix.textCenter('HORSE', cx, y, {
      scale: small, color: c.CREAM, outline: c.DARK, outlineW: small,
      shadow: c.HOTPINK, shadowD: small * 2,
    });

    // SAYS, on a candy banner
    const by = y + small * 7 + small * 3;
    const bw = pix.textW('SAYS', mid) + mid * 8;
    const bh = mid * 7 + mid * 4;
    pix.panel(Math.round(cx - bw / 2), by, bw, bh, c.HOTPINK, c.CREAM);
    for (let i = 0; i < bw - 4; i++) {
      pix.rect(cx - bw / 2 + 2 + i, by + 2, 1, 2, rainbow(i * 0.02 + t * 0.3));
    }
    pix.textCenter('SAYS', cx, by + mid * 3, { scale: mid, color: c.CREAM, outline: c.DARK, outlineW: mid });

    const ny = by + bh + Math.round(big * 0.5);
    bigNO(pix, cx, ny, big, t);

    // sparkles
    for (let i = 0; i < 9; i++) {
      const a = t * 0.8 + i * 0.7;
      const sx = cx + Math.cos(a * 1.3 + i) * (big * 13);
      const sy = ny + big * 3 + Math.sin(a + i) * (big * 4);
      const b = 0.5 + 0.5 * Math.sin(t * 5 + i * 2);
      if (b > 0.45) pix.star(sx, sy, 2 + ((b * 3) | 0), i % 2 ? c.LEMON : c.CREAM);
    }
    return ny + big * 9 - y;
  }

  HSN.LOGO = { draw, badge, rays, bigNO, HEAD };
})();
