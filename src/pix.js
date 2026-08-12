/* HORSE SAYS NO -- the pixel buffer. Everything you see is poked into here. */
(function () {
  const HSN = (window.HSN = window.HSN || {});

  const rgb = (r, g, b) =>
    (((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0);

  const cr = (c) => c & 255;
  const cg = (c) => (c >>> 8) & 255;
  const cb = (c) => (c >>> 16) & 255;

  function mul(c, m) {
    return rgb(Math.min(255, cr(c) * m), Math.min(255, cg(c) * m), Math.min(255, cb(c) * m));
  }
  function mix(a, b, t) {
    const u = 1 - t;
    return rgb(cr(a) * u + cr(b) * t, cg(a) * u + cg(b) * t, cb(a) * u + cb(b) * t);
  }
  function hsv(h, s, v) {
    h = ((h % 1) + 1) % 1;
    const i = Math.floor(h * 6), f = h * 6 - i;
    const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    let r, g, b;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break;
      case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break;
      default: r = v; g = p; b = q;
    }
    return rgb(r * 255, g * 255, b * 255);
  }
  // Lisa-Frank-grade rainbow: hot pinks and cyans, nothing muddy.
  function rainbow(x, v) {
    return hsv(x * 0.86 + 0.88, 0.72, v === undefined ? 1 : v);
  }

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bayer = (x, y) => BAYER[(((y & 3) << 2) | (x & 3))];

  function hash2(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  class Pix {
    constructor(w, h) {
      this.w = w; this.h = h;
      this.data = new Uint8ClampedArray(w * h * 4);
      this.u32 = new Uint32Array(this.data.buffer);
      this.zb = new Float32Array(w * h);
      this.img = new ImageData(this.data, w, h);
    }
    clearZ() { this.zb.fill(0); }
    fill(c) { this.u32.fill(c); }
    px(x, y, c) {
      x = x | 0; y = y | 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      this.u32[y * this.w + x] = c;
    }
    get(x, y) {
      x = x | 0; y = y | 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
      return this.u32[y * this.w + x];
    }
    blend(x, y, c, a) {
      x = x | 0; y = y | 0;
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
      const i = y * this.w + x;
      this.u32[i] = mix(this.u32[i], c, a);
    }
    rect(x, y, w, h, c) {
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      const x0 = Math.max(0, x), y0 = Math.max(0, y);
      const x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h);
      for (let yy = y0; yy < y1; yy++) {
        const row = yy * this.w;
        for (let xx = x0; xx < x1; xx++) this.u32[row + xx] = c;
      }
    }
    frame(x, y, w, h, c, t) {
      t = t || 1;
      this.rect(x, y, w, t, c);
      this.rect(x, y + h - t, w, t, c);
      this.rect(x, y, t, h, c);
      this.rect(x + w - t, y, t, h, c);
    }
    // Chunky box with 1px notched corners -- reads as "rounded" at this scale.
    panel(x, y, w, h, fillC, edgeC) {
      this.rect(x + 1, y, w - 2, h, fillC);
      this.rect(x, y + 1, w, h - 2, fillC);
      if (edgeC === undefined) return;
      this.rect(x + 1, y, w - 2, 1, edgeC);
      this.rect(x + 1, y + h - 1, w - 2, 1, edgeC);
      this.rect(x, y + 1, 1, h - 2, edgeC);
      this.rect(x + w - 1, y + 1, 1, h - 2, edgeC);
      this.px(x, y, edgeC); this.px(x + w - 1, y, edgeC);
      this.px(x, y + h - 1, edgeC); this.px(x + w - 1, y + h - 1, edgeC);
    }
    disc(cx, cy, r, c) {
      const r2 = r * r;
      for (let y = -r; y <= r; y++) {
        const xs = Math.floor(Math.sqrt(Math.max(0, r2 - y * y)));
        this.rect(cx - xs, cy + y, xs * 2 + 1, 1, c);
      }
    }
    star(cx, cy, r, c) {
      for (let i = -r; i <= r; i++) {
        const t = 1 - Math.abs(i) / (r + 1);
        this.rect(cx - i, cy, 1, 1, c);
        this.rect(cx, cy + i, 1, 1, c);
        if (t > 0.55) { this.px(cx + i, cy + i, c); this.px(cx + i, cy - i, c); }
      }
    }
    sprite(map, x, y, o) {
      o = o || {};
      const s = o.scale || 1, pal = o.pal || {}, flip = o.flipX;
      const cols = map[0].length;
      for (let r = 0; r < map.length; r++) {
        const row = map[r];
        for (let c = 0; c < row.length; c++) {
          const ch = row[c];
          if (ch === '.' || ch === ' ') continue;
          const col = pal[ch];
          if (col === undefined || col === null) continue;
          const cc = flip ? cols - 1 - c : c;
          this.rect(x + cc * s, y + r * s, s, s, col);
        }
      }
    }
    textW(str, s, sp) {
      s = s || 1; sp = sp === undefined ? 1 : sp;
      return str.length * (5 + sp) * s - sp * s;
    }
    text(str, x, y, o) {
      o = o || {};
      const s = o.scale || 1;
      const sp = o.sp === undefined ? 1 : o.sp;
      const step = (5 + sp) * s;
      const F = HSN.FONT;
      str = String(str).toUpperCase();

      if (o.outline !== undefined && o.outline !== null) {
        const oc = o.outline, ow = o.outlineW || s;
        for (let dx = -ow; dx <= ow; dx += ow) {
          for (let dy = -ow; dy <= ow; dy += ow) {
            if (!dx && !dy) continue;
            this.text(str, x + dx, y + dy, Object.assign({}, o, { outline: null, color: oc, rainbow: false, shadow: null }));
          }
        }
      }
      if (o.shadow !== undefined && o.shadow !== null) {
        const d = o.shadowD || s * 2;
        this.text(str, x + d, y + d, Object.assign({}, o, { outline: null, shadow: null, color: o.shadow, rainbow: false }));
      }

      for (let i = 0; i < str.length; i++) {
        const dots = F.dots[str[i]] || F.dots['?'];
        const gx = x + i * step;
        for (let d = 0; d < dots.length; d += 2) {
          const px = gx + dots[d] * s, py = y + dots[d + 1] * s;
          let col = o.color;
          if (o.rainbow) col = rainbow((px + (o.t || 0) * 60) * 0.006, 1);
          this.rect(px, py, s, s, col);
        }
      }
      return str.length * step - sp * s;
    }
    textCenter(str, cx, y, o) {
      o = o || {};
      const w = this.textW(String(str), o.scale || 1, o.sp === undefined ? 1 : o.sp);
      return this.text(str, Math.round(cx - w / 2), y, o);
    }
    toCanvas(ctx) { ctx.putImageData(this.img, 0, 0); }
  }

  Object.assign(HSN, { Pix, rgb, mul, mix, hsv, rainbow, bayer, hash2, cr, cg, cb });
})();
