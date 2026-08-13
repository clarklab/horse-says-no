/* HORSE SAYS NO -- a tiny software 3D rasterizer, because real pixels have depth.
   Z-buffered flat-shaded polys, near-plane clipping, perspective-correct UVs,
   fog, and a stipple mode for "transparency" the honest 8-bit way. */
(function () {
  const HSN = (window.HSN = window.HSN || {});
  const { rgb, mul, mix, bayer, hash2 } = HSN;

  const NEAR = 6;
  const LIGHT = (() => {
    const v = [-0.42, 0.86, -0.30];
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  })();

  const R3D = {
    pix: null,
    cam: { x: 0, y: 74, z: -215, yaw: 0, pitch: 0.14, f: 300, cy: undefined },
    fog: { color: rgb(206, 168, 240), near: 330, far: 720, amount: 0.78 },
    frame: 0,
    _vb: [],

    begin(pix) {
      this.pix = pix;
      this.frame++;
      pix.clearZ();
    },
    setCam(o) { Object.assign(this.cam, o); },

    view(p) {
      const c = this.cam;
      const dx = p[0] - c.x, dy = p[1] - c.y, dz = p[2] - c.z;
      const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw);
      const x1 = dx * cy - dz * sy;
      const z1 = dx * sy + dz * cy;
      const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      const y2 = dy * cp - z1 * sp;
      const z2 = dy * sp + z1 * cp;
      return [x1, y2, z2];
    },
    projView(v) {
      const c = this.cam, p = this.pix;
      const iz = 1 / v[2];
      // cy lets the game park the horizon at a fixed distance from the bottom
      // edge, so a taller screen grows the sky instead of the foreground.
      return {
        x: p.w * 0.5 + c.f * v[0] * iz,
        y: (c.cy === undefined ? p.h * 0.5 : c.cy) - c.f * v[1] * iz,
        z: v[2], iz,
      };
    },
    // World point -> screen. null when behind the camera.
    project(p) {
      const v = this.view(p);
      if (v[2] <= NEAR) return null;
      return this.projView(v);
    },

    /* poly(worldPts, opts)
       opts: color, uv:[[u,v]..], shader(u,v,z)->color, light:false, shade:mult,
             cull:'back'|'front'|false, stipple:0..1, glitter, noFog, emissive */
    poly(pts, opts) {
      opts = opts || {};
      const n = pts.length;
      if (n < 3) return;

      let shade = opts.shade === undefined ? 1 : opts.shade;
      if (opts.light !== false) {
        const a = pts[0], b = pts[1], c = pts[2];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        const d = Math.abs(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        shade *= 0.55 + 0.55 * d;
      }

      // to view space, carrying uv
      const vs = [];
      for (let i = 0; i < n; i++) {
        const v = this.view(pts[i]);
        const uv = opts.uv ? opts.uv[i] : null;
        vs.push({ x: v[0], y: v[1], z: v[2], u: uv ? uv[0] : 0, v: uv ? uv[1] : 0 });
      }
      // near clip (Sutherland-Hodgman on z >= NEAR)
      const cl = [];
      for (let i = 0; i < vs.length; i++) {
        const a = vs[i], b = vs[(i + 1) % vs.length];
        const ain = a.z >= NEAR, bin = b.z >= NEAR;
        if (ain) cl.push(a);
        if (ain !== bin) {
          const t = (NEAR - a.z) / (b.z - a.z);
          cl.push({
            x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR,
            u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t,
          });
        }
      }
      if (cl.length < 3) return;

      const sp = cl.map((v) => {
        const p = this.projView([v.x, v.y, v.z]);
        p.u = v.u; p.v = v.v;
        return p;
      });

      const cull = opts.cull === undefined ? 'back' : opts.cull;
      if (cull) {
        const area =
          (sp[1].x - sp[0].x) * (sp[2].y - sp[0].y) - (sp[2].x - sp[0].x) * (sp[1].y - sp[0].y);
        if (cull === 'back' ? area >= 0 : area <= 0) return;
      }

      for (let i = 1; i < sp.length - 1; i++) this._tri(sp[0], sp[i], sp[i + 1], opts, shade);
    },

    /* Scanline fill with incrementally-stepped barycentrics. Everything the
       inner loop needs (coverage, 1/z, u/z, v/z) is linear in screen space, so
       it is all plain adds -- no per-pixel edge equations. */
    _tri(a, b, c, opts, shade) {
      const pix = this.pix, W = pix.w, H = pix.h;
      const minx = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
      const maxx = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
      const miny = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      const maxy = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
      if (minx > maxx || miny > maxy) return;

      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(area) < 1e-7) return;
      const inv = 1 / area;

      // w0 weights c, w1 weights b, w2 = 1-w0-w1 weights a
      const dw0dx = -(b.y - a.y) * inv, dw0dy = (b.x - a.x) * inv;
      const dw1dx = (c.y - a.y) * inv, dw1dy = -(c.x - a.x) * inv;
      const px0 = minx + 0.5, py0 = miny + 0.5;
      let w0r = ((b.x - a.x) * (py0 - a.y) - (px0 - a.x) * (b.y - a.y)) * inv;
      let w1r = ((px0 - a.x) * (c.y - a.y) - (c.x - a.x) * (py0 - a.y)) * inv;

      const izA = a.iz, dizB = b.iz - izA, dizC = c.iz - izA;
      const shader = opts.shader;
      const flat = !shader;
      const base = flat ? mul(opts.color === undefined ? rgb(255, 0, 255) : opts.color, shade) : 0;
      let uA = 0, duB = 0, duC = 0, vA = 0, dvB = 0, dvC = 0;
      if (shader) {
        uA = a.u * a.iz; duB = b.u * b.iz - uA; duC = c.u * c.iz - uA;
        vA = a.v * a.iz; dvB = b.v * b.iz - vA; dvC = c.v * c.iz - vA;
      }
      const fog = this.fog;
      const useFog = !opts.noFog && fog.amount > 0;
      const fogNear = fog.near, fogK = fog.amount / (fog.far - fog.near), fogC = fog.color;
      const stip = opts.stipple === undefined ? 1 : opts.stipple;
      const stipT = stip * 16;
      const glit = opts.glitter || 0;
      const fr = (this.frame / 4) | 0;
      const zb = pix.zb, buf = pix.u32;

      for (let y = miny; y <= maxy; y++) {
        let w0 = w0r, w1 = w1r;
        const row = y * W;
        for (let x = minx; x <= maxx; x++, w0 += dw0dx, w1 += dw1dx) {
          if (w0 < 0 || w1 < 0 || w0 + w1 > 1) continue;
          const iz = izA + w1 * dizB + w0 * dizC;
          const i = row + x;
          if (iz <= zb[i]) continue;
          if (stip < 1 && bayer(x, y) >= stipT) continue;

          let col;
          if (flat) col = base;
          else {
            const z = 1 / iz;
            col = mul(shader((uA + w1 * duB + w0 * duC) * z, (vA + w1 * dvB + w0 * dvC) * z, z, x, y), shade);
          }
          if (useFog) {
            const f = (1 / iz - fogNear) * fogK;
            if (f > 0) col = mix(col, fogC, f > fog.amount ? fog.amount : f);
          }
          if (glit && hash2(x * 7 + fr, y * 13) < glit) col = mix(col, 0xffffffff, 0.75);

          zb[i] = iz;
          buf[i] = col;
        }
        w0r += dw0dy; w1r += dw1dy;
      }
    },

    /* Axis-aligned-ish box, optionally warped by a transform fn. */
    box(cx, cy, cz, sx, sy, sz, color, opts) {
      opts = opts || {};
      const xf = opts.xf;
      const hx = sx / 2, hy = sy / 2, hz = sz / 2;
      const P = [];
      for (let i = 0; i < 8; i++) {
        let p = [cx + (i & 1 ? hx : -hx), cy + (i & 2 ? hy : -hy), cz + (i & 4 ? hz : -hz)];
        if (xf) p = xf(p);
        P.push(p);
      }
      // faces: [verts..., shade]; opts.faces is a bitmask to skip hidden ones
      const want = opts.faces === undefined ? 63 : opts.faces;
      const F = [
        [0, 2, 3, 1, 0.9],  // -z (front, toward the camera)
        [5, 7, 6, 4, 0.66], // +z
        [4, 6, 2, 0, 0.76], // -x
        [1, 3, 7, 5, 0.97], // +x
        [2, 6, 7, 3, 1.06], // +y top
        [4, 0, 1, 5, 0.52], // -y bottom
      ];
      const o = Object.assign({}, opts);
      o.light = false;
      o.xf = undefined;
      for (let fi = 0; fi < F.length; fi++) {
        if (!(want & (1 << fi))) continue;
        const f = F[fi];
        o.color = color;
        o.shade = (opts.shade || 1) * f[4];
        o.cull = opts.cull === undefined ? false : opts.cull;
        this.poly([P[f[0]], P[f[1]], P[f[2]], P[f[3]]], o);
      }
    },

    /* Tapered n-gon prism: cups, hooves, hats. */
    prism(cx, cy, cz, rBot, rTop, h, colFn, opts) {
      opts = opts || {};
      const seg = opts.seg || 8;
      const xf = opts.xf;
      const pt = (r, y, i) => {
        const a = (i / seg) * Math.PI * 2 + (opts.rot || 0);
        let p = [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r];
        return xf ? xf(p) : p;
      };
      for (let i = 0; i < seg; i++) {
        const a0 = pt(rBot, 0, i), a1 = pt(rBot, 0, i + 1);
        const b0 = pt(rTop, h, i), b1 = pt(rTop, h, i + 1);
        const c = typeof colFn === 'function' ? colFn(i / seg) : colFn;
        this.poly([a0, a1, b1, b0], Object.assign({ color: c, cull: false, light: true }, opts.side || {}));
      }
      if (opts.cap !== false) {
        const top = [];
        for (let i = 0; i < seg; i++) top.push(pt(rTop, h, i));
        this.poly(top, Object.assign({ color: typeof colFn === 'function' ? colFn(0.5) : colFn, cull: false, shade: 1.05 }, opts.capOpts || {}));
      }
    },

    /* Chunky low-poly ball. */
    ball(cx, cy, cz, r, colFn, opts) {
      opts = opts || {};
      const seg = opts.seg || 8, rings = opts.rings || 5;
      const xf = opts.xf;
      const pt = (ri, si) => {
        const phi = (ri / rings) * Math.PI;
        const th = (si / seg) * Math.PI * 2 + (opts.spin || 0);
        let p = [cx + Math.sin(phi) * Math.cos(th) * r, cy + Math.cos(phi) * r, cz + Math.sin(phi) * Math.sin(th) * r];
        return xf ? xf(p) : p;
      };
      for (let ri = 0; ri < rings; ri++) {
        for (let si = 0; si < seg; si++) {
          const q = [pt(ri, si), pt(ri, si + 1), pt(ri + 1, si + 1), pt(ri + 1, si)];
          const c = typeof colFn === 'function' ? colFn(ri / rings, si / seg) : colFn;
          this.poly(q, { color: c, cull: false });
        }
      }
    },
  };

  HSN.R3D = R3D;
})();
