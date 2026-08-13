/* HORSE SAYS NO -- everything in the world: sky, floor, cups, ball, and one
   extremely opinionated voxel horse. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const { rgb, mul, mix, hsv, rainbow, hash2, bayer } = HSN;

  const PINK = rgb(255, 92, 190);
  const HOTPINK = rgb(255, 46, 150);
  const CYAN = rgb(120, 246, 255);
  const LEMON = rgb(255, 246, 140);
  const LAV = rgb(196, 150, 255);
  const CREAM = rgb(255, 244, 250);
  const DARK = rgb(46, 18, 62);
  const MINT = rgb(150, 255, 214);

  const CUP_SKINS = [
    { body: PINK, rim: LEMON, knob: CYAN },
    { body: CYAN, rim: HOTPINK, knob: LEMON },
    { body: LAV, rim: MINT, knob: HOTPINK },
  ];

  /* ---------------------------------------------------------------- sky ---- */
  // Sin lookup: the sky touches every pixel, so it cannot afford Math.sin.
  const SIN = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) SIN[i] = Math.sin((i / 1024) * Math.PI * 2);
  const sinL = (x) => SIN[((x * 162.9746) | 0) & 1023];

  /* horizonY: rows below it get a flat fill, since the 3D floor covers them. */
  function drawSky(pix, t, horizonY) {
    const W = pix.w, H = pix.h, u32 = pix.u32;
    const lim = Math.min(H, Math.max(0, Math.round(horizonY === undefined ? H : horizonY) + 3));
    // One big rainbow arch, sized off the horizon so it always spans the sky,
    // and drawn only across the rows it actually crosses.
    const acx = W * 0.32, acy = lim + Math.round(lim * 0.1) + 8;
    const BW = Math.max(6, Math.round(lim * 0.045));
    const R1 = Math.max(BW * 7 + 10, Math.round(acy * 0.93)), R0 = R1 - BW * 7;
    const band = [];
    for (let i = 0; i < 7; i++) band[i] = hsv(0.92 - i * 0.115, 0.62, 1);
    const roll = t * 9;

    for (let y = 0; y < H; y++) {
      const vy = y / H;
      const top = mix(rgb(255, 120, 220), rgb(255, 74, 170), Math.min(1, vy * 2));
      const bot = mix(rgb(180, 120, 255), rgb(120, 232, 255), Math.min(1, vy * 1.4));
      const base = mix(top, bot, vy);
      const row = y * W;
      if (y > lim) { u32.fill(base, row, row + W); continue; }

      // candy stripes: sin(x*0.055 + y*0.02 + t*0.7) > 0.72, via the LUT
      const ph = y * 0.02 + t * 0.7;
      for (let x = 0; x < W; x++) {
        u32[row + x] = sinL(x * 0.055 + ph) > 0.72 ? mix(base, CREAM, 0.13) : base;
      }
      // arch: solve which x are inside [R0,R1] for this row instead of testing all
      const dy = y - acy, dy2 = dy * dy;
      if (dy2 >= R1 * R1) continue;
      const xhi = Math.sqrt(R1 * R1 - dy2);
      const xlo = dy2 < R0 * R0 ? Math.sqrt(R0 * R0 - dy2) : 0;
      for (let side = -1; side <= 1; side += 2) {
        const from = side < 0 ? -xhi : xlo, to = side < 0 ? -xlo : xhi;
        const x0 = Math.max(0, Math.ceil(acx + from)), x1 = Math.min(W - 1, Math.floor(acx + to));
        for (let x = x0; x <= x1; x++) {
          const dx = x - acx;
          const r = Math.sqrt(dx * dx + dy2);
          if (r < R0 || r > R1) continue;
          const bi = ((Math.floor((r - roll) / BW) % 7) + 7) % 7;
          u32[row + x] = mix(u32[row + x], band[bi], 0.5);
        }
      }
    }
    // stars + sparkles
    const tw = (t * 3) | 0;
    for (let i = 0; i < 150; i++) {
      const x = ((hash2(i, 3) * W) | 0), y = ((hash2(i, 9) * H * 0.72) | 0);
      const ph = hash2(i, 21);
      const b = 0.5 + 0.5 * Math.sin(t * 2.2 + ph * 9);
      if (b > 0.72) pix.star(x, y, ((hash2(i, 44) * 2) | 0) + 1, CREAM);
      else pix.px(x, y, mix(pix.get(x, y), CREAM, b));
      if (((i + tw) % 37) === 0) pix.star(x, y, 3, LEMON);
    }
    // smiley sun
    const sx = W - 62, sy = 34 + Math.sin(t * 1.3) * 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.5;
      const r0 = 22, r1 = 30 + Math.sin(t * 4 + i) * 3;
      for (let r = r0; r < r1; r++) pix.px(sx + Math.cos(a) * r, sy + Math.sin(a) * r, LEMON);
    }
    pix.disc(sx, sy, 18, rgb(255, 232, 120));
    pix.disc(sx, sy, 15, rgb(255, 248, 200));
    pix.sprite(['.kk..kk.', 'kkkkkkkk', '.kk..kk.'], sx - 12, sy - 6, { scale: 2, pal: { k: HOTPINK } });
    pix.sprite(['k......k', '.kkkkkk.', '..kkkk..'], sx - 8, sy + 2, { scale: 1.5, pal: { k: HOTPINK } });
    pix.rect(sx - 16, sy + 2, 4, 3, mix(HOTPINK, CREAM, 0.4));
    pix.rect(sx + 12, sy + 2, 4, 3, mix(HOTPINK, CREAM, 0.4));

    // drifting clouds with faces
    for (let i = 0; i < 3; i++) {
      const cw = 34 + i * 8;
      const cx = ((t * (7 + i * 4) + i * 190) % (W + 120)) - 60;
      const cy = 26 + i * 26 + Math.sin(t + i) * 4;
      const col = i === 1 ? mix(CREAM, CYAN, 0.3) : mix(CREAM, PINK, 0.22);
      pix.disc(cx, cy, cw * 0.28, col);
      pix.disc(cx + cw * 0.3, cy + 2, cw * 0.22, col);
      pix.disc(cx - cw * 0.3, cy + 3, cw * 0.18, col);
      pix.rect(cx - cw * 0.34, cy, cw * 0.7, cw * 0.24, col);
      pix.rect(cx - 5, cy - 1, 2, 3, DARK);
      pix.rect(cx + 4, cy - 1, 2, 3, DARK);
      pix.rect(cx - 1, cy + 4, 3, 1, DARK);
    }
  }

  /* -------------------------------------------------------------- floor ---- */
  const FLOOR_Y = -54;
  // Palette ramps, baked once. The ground shaders run per pixel across most of
  // the screen, so they get to do lookups and nothing else.
  const RAMP = 64;
  const F_LIT = new Uint32Array(RAMP), F_DRK = new Uint32Array(RAMP);
  const S_LIT = new Uint32Array(RAMP), S_DRK = new Uint32Array(RAMP);
  for (let i = 0; i < RAMP; i++) {
    const h = i / RAMP;
    F_LIT[i] = hsv(h, 0.38, 1);
    F_DRK[i] = hsv(h + 0.05, 0.7, 0.8);
    S_LIT[i] = mix(CREAM, hsv(h, 0.3, 1), 0.35);
    S_DRK[i] = mix(hsv(h, 0.62, 1), CREAM, 0.1);
  }

  function drawFloor(R, t) {
    // Keep the near edge well in front of the camera: a quad clipped at the near
    // plane interpolates its UVs into moire soup.
    const S = 1800, N = R.cam.z + 90;
    R.poly(
      [[-S, FLOOR_Y, N], [S, FLOOR_Y, N], [S, FLOOR_Y, S], [-S, FLOOR_Y, S]],
      {
        uv: [[-S, N], [S, N], [S, S], [-S, S]],
        cull: false,
        light: false,
        shader: (() => {
          const ics = 1 / 84, drift = t * 26, ph = (t * 0.05 + 0.9) * RAMP;
          return (u, v) => {
            const cx = Math.floor(u * ics), cy = Math.floor((v - drift) * ics);
            const i = ((cx * 1.92 + cy * 2.56 + ph) | 0) & (RAMP - 1);
            return ((cx + cy) & 1) === 0 ? F_LIT[i] : F_DRK[i];
          };
        })(),
      }
    );
  }

  /* -------------------------------------------------------------- stage ---- */
  function drawStage(R, t) {
    // rainbow layer cake the cups sit on (kept a hair below the glossy top so
    // the two coplanar surfaces don't z-fight into stripes)
    const SIDES = 1 | 4 | 8; // front + left + right; the rest is never seen
    R.box(0, -16, 20, 320, 30, 190, HOTPINK, { shade: 1, faces: SIDES });
    R.box(0, -32, 20, 300, 12, 175, LEMON, { faces: SIDES });
    R.box(0, -42, 20, 280, 10, 160, CYAN, { faces: SIDES });
    // glossy top with a heart-checker
    R.poly([[-160, 0, -75], [160, 0, -75], [160, 0, 115], [-160, 0, 115]], {
      uv: [[-160, -75], [160, -75], [160, 115], [-160, 115]],
      cull: false, light: false,
      shader: (() => {
        const ics = 1 / 40, ph = (t * 0.06 + 0.92) * RAMP;
        return (u, v) => {
          const i = ((u * 0.0768 + v * 0.1152 + ph) | 0) & (RAMP - 1);
          return ((Math.floor(u * ics) + Math.floor(v * ics)) & 1) === 0 ? S_LIT[i] : S_DRK[i];
        };
      })(),
    });
    // candy-block fence along the back, so the horse has something to loom over
    for (let i = 0; i < 14; i++) {
      const x = -143 + i * 22;
      const bob = Math.sin(t * 2 + i * 0.6) * 2;
      R.box(x, 8 + bob, 110, 16, 18, 14, rainbow(i * 0.14 + t * 0.2), { glitter: 0.12, faces: 1 | 8 | 16 });
    }
  }

  /* Dithered contact shadow on the tabletop -- screen-space, drawn between the
     stage and whatever is casting it, so 3D still paints over it. */
  function shadowAt(R, x, z, r, a) {
    const p = R.project([x, 0.7, z]);
    if (!p) return;
    const pix = R.pix;
    const rw = Math.max(2, (r * R.cam.f) / p.z);
    const rh = Math.max(1, rw * 0.34);
    for (let dy = -rh; dy <= rh; dy++) {
      const w = rw * Math.sqrt(Math.max(0, 1 - (dy / rh) * (dy / rh)));
      for (let dx = -w; dx <= w; dx++) {
        const px = Math.round(p.x + dx), py = Math.round(p.y + dy);
        const fall = 1 - Math.hypot(dx / rw, dy / rh);
        if (bayer(px, py) > 13 * fall + 1) continue;
        pix.blend(px, py, DARK, a * (0.45 + fall * 0.55));
      }
    }
  }

  /* ---------------------------------------------------------------- cup ---- */
  function drawCup(R, x, y, z, skin, o) {
    o = o || {};
    const sk = CUP_SKINS[skin % CUP_SKINS.length];
    const tilt = o.tilt || 0;
    const spin = o.spin || 0;
    const xf = (p) => {
      let px = p[0] - x, py = p[1] - y, pz = p[2] - z;
      if (spin) {
        const c = Math.cos(spin), s = Math.sin(spin);
        const nx = px * c - pz * s, nz = px * s + pz * c;
        px = nx; pz = nz;
      }
      if (tilt) {
        const c = Math.cos(tilt), s = Math.sin(tilt);
        const ny = py * c - pz * s, nz2 = py * s + pz * c;
        py = ny; pz = nz2;
      }
      return [px + x, py + y, pz + z];
    };
    const glow = o.glow || 0;
    const body = glow ? mix(sk.body, CREAM, glow) : sk.body;
    R.prism(x, y, z, 24, 16, 46, (f) => mul(body, 0.72 + 0.5 * Math.abs(Math.cos(f * Math.PI * 2))), {
      seg: 10, xf, cap: true, rot: 0.3,
      side: { glitter: glow ? 0.25 : 0.04 },
    });
    // candy rim + top knob
    R.prism(x, y + 4, z, 26, 25, 5, sk.rim, { seg: 10, xf, rot: 0.3, cap: false });
    R.prism(x, y + 40, z, 17, 11, 6, sk.rim, { seg: 10, xf, rot: 0.3 });
    R.box(x, y + 50, z, 9, 9, 9, sk.knob, { xf, glitter: 0.12 });
  }

  /* --------------------------------------------------------------- ball ---- */
  function drawBall(R, x, y, z, t, o) {
    o = o || {};
    const r = o.r || 12;
    R.ball(x, y, z, r, (ri, si) => rainbow(ri * 0.8 + si * 0.35 + t * 0.4, 1), {
      seg: 9, rings: 6, spin: t * 1.6, glitter: 0.12,
    });
    return R.project([x, y + r * 0.15, z - r]);
  }

  /* -------------------------------------------------------------- horse ---- */
  const FACE = {
    eye: [
      '.kkkk.',
      'kkkkkk',
      'kwwkkk',
      'kwwkkk',
      'kkkkmm',
      '.kkkk.',
      '..kk..',
    ],
    eyeX: [
      'k....k',
      '.k..k.',
      '..kk..',
      '..kk..',
      '.k..k.',
      'k....k',
    ],
    eyeWink: [
      '......',
      'k....k',
      '.kkkk.',
      '..kk..',
      '......',
      '......',
    ],
    eyeHeart: [
      '.m..m.',
      'mmmmmm',
      'mmwmmm',
      '.mmmm.',
      '..mm..',
      '......',
    ],
    smile: ['k....k', '.kkkk.', '..kk..'],
    shout: [
      '.kkkkkk.',
      'kmmmmmmk',
      'kmwwwwmk',
      'kmmmmmmk',
      'kmmmmmmk',
      '.kmmmmk.',
      '..kkkk..',
    ],
    flat: ['kkkkkk'],
  };

  function drawHorse(R, h, t) {
    const bx = h.x || 0, bz = h.z === undefined ? 150 : h.z;
    const by = FLOOR_Y;
    const bob = Math.sin(t * 2.1) * 2.5 + (h.bob || 0);
    const S = h.scale || 1;

    const COAT = h.coat || CREAM;
    const yaw = h.headYaw || 0, nod = h.headNod || 0;
    const pv = [0, 130, -30];              // neck pivot, for the head-shake

    /* Build a transform pair for one pass. `exp` puffs the model up about its
       middle and `zp` shoves it away from the camera -- run once fat + dark and
       once normal, and the fat one peeks out as an outline. */
    function pass(exp, zp) {
      const base = (p) => [
        bx + p[0] * S * exp,
        by + (100 + (p[1] + bob - 100) * exp) * S,
        bz + p[2] * S * exp + zp,
      ];
      const head = (p) => {
        const px = p[0] - pv[0], py = p[1] - pv[1], pz = p[2] - pv[2];
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        let nx = px * cy - pz * sy, nz = px * sy + pz * cy;
        const cn = Math.cos(nod), sn = Math.sin(nod);
        const ny = py * cn - nz * sn; nz = py * sn + nz * cn;
        return base([nx + pv[0], ny + pv[1], nz + pv[2]]);
      };
      return { base, head };
    }

    function body(exp, zp, flat) {
      const outline = !!flat;   // the fat dark pass
      const { base, head } = pass(exp, zp);
      const col = (c) => flat || c;
      const B = (x, y, z, w, hh, d, c, o) => R.box(0, 0, 0, 1, 1, 1, col(c), Object.assign({}, o, {
        glitter: flat ? 0 : (o && o.glitter),
        xf: (p) => (o && o.xf === 'head' ? head : base)([x + p[0] * w, y + p[1] * hh, z + p[2] * d]),
      }));

      // Below the neck the horse is hidden behind the fence and cups, so the
      // silhouette pass skips it entirely.
      if (!outline) {
      // legs (they knock about when the horse is agitated)
      for (let i = 0; i < 4; i++) {
        const lx = i % 2 ? 24 : -24, lz = i < 2 ? -28 : 40;
        const kick = h.agitate ? Math.sin(t * 14 + i * 2) * 4 * h.agitate : 0;
        B(lx, 26, lz + kick, 15, 52, 15, mul(COAT, 0.94));
        B(lx, 4, lz + kick, 18, 10, 18, LAV); // hooves
      }
      // barrel (small, because the head gets the budget)
      B(0, 74, 4, 66, 48, 96, COAT, { glitter: 0.03 });
      // saddle blanket across the chest, in the band visible above the cups
      for (let i = 0; i < 4; i++) {
        B(0, 62 + i * 10, -46, 46 - i * 6, 10, 8, rainbow(0.08 + i * 0.14), { glitter: 0.05 });
      }
      }
      // rainbow scarf, wrapped high on the neck where you can see it
      B(0, 102, -34, 42, 11, 42, rainbow(0.12), { glitter: 0.06 });
      B(0, 92, -34, 36, 10, 38, rainbow(0.3), { glitter: 0.06 });
      B(-6, 82, -52, 14, 16, 8, rainbow(0.5), { glitter: 0.06 }); // dangling end
      // side patches
      for (let i = 0; i < 4; i++) {
        B(i % 2 ? 33 : -33, 70 + (i % 2) * 14, -18 + (i >> 1) * 40, 4, 20, 26, rainbow(i * 0.22 + 0.5));
      }
      // tail: a rainbow waterfall
      for (let i = 0; i < 6; i++) {
        const sw = Math.sin(t * 3 + i * 0.6) * 6;
        B(sw, 96 - i * 11, 54 + i * 3, 16 - i, 12, 14, rainbow(i * 0.14 + t * 0.3), { glitter: 0.06 });
      }
      // neck + mane
      B(0, 108, -30, 40, 56, 38, COAT, { xf: 'head' });
      for (let i = 0; i < 6; i++) {
        B(0, 116 + i * 9, -8 - i * 3, 38, 10, 20, rainbow(i * 0.13 + 0.35), { xf: 'head', glitter: 0.08 });
      }
      // head + snout + ears
      B(0, 150, -46, 68, 52, 50, COAT, { xf: 'head' });
      B(0, 132, -80, 38, 26, 28, PINK, { xf: 'head' });
      for (const ex of [-26, 26]) {
        B(ex, 180, -44, 13, 26, 13, COAT, { xf: 'head' });
        B(ex, 186, -45, 7, 13, 9, PINK, { xf: 'head' });
      }
      // party hat, because the horse is celebrating saying no
      R.prism(0, 0, 0, 18 * exp, 1, 30, flat || ((f) => rainbow(f * 2 + t * 0.5)), {
        seg: 8, cap: false,
        xf: (p) => head([p[0], p[1] + 180, p[2] - 46]),
      });
      B(0, 214, -46, 10, 10, 10, LEMON, { xf: 'head', glitter: 0.3 });
    }

    if (h.outline !== false) body(1.045, 11, DARK);
    body(1, 0, null);

    // ---- face, drawn in screen space, pinned to the head's front plate ----
    const headXf = pass(1, 0).head;
    const zf = -73;                       // head front plate is at z=-72
    const eL = R.project(headXf([-17, 160, zf]));
    const eR = R.project(headXf([17, 160, zf]));
    if (!eL || !eR) return null;
    const dpx = eR.x - eL.x;
    if (dpx < 7) return null;             // head turned away -- no face for you
    const s = Math.max(1, Math.round(dpx / 14));
    const pix = R.pix;
    const pal = { k: DARK, w: CREAM, m: HOTPINK };
    const mood = h.mood || 'idle';

    let left = FACE.eye, right = FACE.eye;
    if (mood === 'no') { left = right = FACE.eyeX; }
    else if (mood === 'love') { left = right = FACE.eyeHeart; }
    // (no wink: at this pixel size an asymmetric eye reads as a bug, not a joke)

    const put = (map, p, dy) => {
      if (!p) return;
      pix.sprite(map, Math.round(p.x - (map[0].length * s) / 2), Math.round(p.y - (map.length * s) / 2 + (dy || 0)), { pal, scale: s });
    };
    put(left, eL);
    put(right, eR);

    // blush patches on the cheeks
    for (const side of [-1, 1]) {
      const b = R.project(headXf([side * 28, 151, zf]));
      if (!b) continue;
      for (let i = 0; i < 4; i++) {
        pix.rect(Math.round(b.x - 2 * s + (i % 2) * 2 * s), Math.round(b.y + ((i >> 1) - 1) * s), s, s, mix(HOTPINK, CREAM, 0.15));
      }
    }
    // mouth + nostrils, on the front of the snout
    const mo = R.project(headXf([0, 124, -95]));
    const mouth = mood === 'no' ? FACE.shout : mood === 'flat' ? FACE.flat : FACE.smile;
    put(mouth, mo, s);
    for (const side of [-1, 1]) {
      const nn = R.project(headXf([side * 9, 138, -95]));
      if (nn) pix.rect(Math.round(nn.x - s / 2), Math.round(nn.y), s, Math.max(1, s * 1.5), mul(DARK, 1.4));
    }
    // yelling sparkles
    if (mood === 'no') {
      const cx = (eL.x + eR.x) / 2, cy = eL.y;
      for (let i = 0; i < 5; i++) {
        const a = t * 6 + i * 1.25;
        pix.star(Math.round(cx + Math.cos(a) * (dpx * 1.5 + 6)), Math.round(cy + Math.sin(a) * (dpx * 0.9)), 2, LEMON);
      }
    }
    return { x: (eL.x + eR.x) / 2, y: eL.y, s, w: dpx };
  }

  HSN.MODELS = {
    drawSky, drawFloor, drawStage, drawCup, drawBall, drawHorse, shadowAt,
    FLOOR_Y, CUP_SKINS, FACE,
    COL: { PINK, HOTPINK, CYAN, LEMON, LAV, CREAM, DARK, MINT },
  };
})();
