import * as THREE from 'three';
import { QUALITY } from './quality.js';

/** Shared wind uniforms: world.js advances the time and sets the strength from the weather. */
export const WIND = { time: { value: 0 }, k: { value: 1 } };

// Stylised low-poly world around the route (replaces the LiDAR / photo terrain).
// - Ground: 500 m chunks, flat-shaded triangles with painted colours (meadow patchwork, upland grass,
//   moorland, rock on steep slopes), shaped by a coarse elevation model and flattened along the road.
// - Props: instanced low-poly trees, bushes, rocks, sheep and dry-stone walls, placed by noise.
// - Far: one coarse mountain mesh to the horizon, pushed down where the detailed chunks are.
// Everything is built a little each frame within a time budget, so the ride never stutters.

const R_EARTH = 6371008.8, toRad = (d) => (d * Math.PI) / 180;
const CH = 500;            // chunk size (m)
const SEG = 36;            // cells per chunk side (~14 m triangles)
const RADIUS = 3000;       // ground chunks within this distance of the rider
const PROP_R = () => QUALITY.propR || 1200; // props on chunks within this distance
const DEM_Z = 12;          // ~25 m elevation model
const FAR = { size: 34000, seg: 110, z: 9, snap: 6000 };
const BUDGET_MS = 5;       // building work per frame

// ---------- small noise helpers (deterministic) ----------
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => vnoise(x, y) * 0.6 + vnoise(x * 2.1 + 7.3, y * 2.1 - 3.1) * 0.28 + vnoise(x * 4.3 - 1.7, y * 4.3 + 9.2) * 0.12;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));

// ---------- palette (sRGB, converted to linear for vertex colours) ----------
const PAL = {
  meadow: [[0.49, 0.71, 0.29], [0.6, 0.76, 0.33], [0.39, 0.62, 0.25], [0.74, 0.74, 0.4], [0.52, 0.68, 0.24], [0.45, 0.67, 0.33], [0.8, 0.77, 0.47]],
  upland: [0.6, 0.67, 0.33], moor: [0.6, 0.53, 0.35], heather: [0.55, 0.45, 0.42],
  rock: [0.6, 0.59, 0.56], rockDark: [0.48, 0.47, 0.46], verge: [0.4, 0.6, 0.25], sand: [0.84, 0.78, 0.58],
};

export class StylizedWorld {
  constructor(scene, track, nearest, opts = {}) {
    this.scene = scene; this.track = track; this.nearest = nearest;
    const o = track.r.origin;
    this.lat0 = o.lat; this.lon0 = o.lon;
    this.kx = toRad(1) * R_EARTH * Math.cos(toRad(o.lat)); this.ky = toRad(1) * R_EARTH;
    this.base = track.baseEle;
    this.demSrc = opts.lidar ? 'lidar' : 'elev';
    this.dem = new Map(); // "z/x/y" -> Float32Array | null | Promise
    this.chunks = new Map(); // "i,j" -> chunk
    this.queue = [];
    this.online = true;
    this.pending = 0; this.loaded = 0;
    this.group = new THREE.Group(); scene.add(this.group);
    this.groundMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.props = makePropKit();
    this.off = new Float32Array(track.n); // GPS road height minus DEM, per route point
    this.ready = this._init();
    this.clouds = makeClouds(scene);
    this.pos = { x: 0, z: 0 };
  }

  // ---------- coordinates & elevation model ----------
  latLon(x, z) { return [this.lat0 - z / this.ky, this.lon0 + x / this.kx]; }
  tileXY(lat, lon, z) { const n = 2 ** z; return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(toRad(lat)) + 1 / Math.cos(toRad(lat))) / Math.PI) / 2) * n]; }
  _tile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    let t = this.dem.get(key);
    if (t === undefined) {
      this.pending++;
      t = fetch(`/tiles/${this.demSrc}/${key}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then((b) => createImageBitmap(b)).then((bmp) => {
          const c = document.createElement('canvas'); c.width = c.height = 256;
          const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
          const d = g.getImageData(0, 0, 256, 256).data, h = new Float32Array(65536);
          for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
          this.dem.set(key, h); return h;
        }).catch(() => { this.fails = (this.fails || 0) + 1; if (this.fails > 8 && this.fails >= this.loaded) this.online = false; this.dem.set(key, null); return null; })
        .finally(() => { this.pending--; this.loaded++; });
      this.dem.set(key, t);
    }
    return t;
  }
  /** Make sure the DEM tiles covering a box are loaded (returns a promise, or true when ready). */
  _need(x0, z0, x1, z1, z = DEM_Z) {
    const [la0, lo0] = this.latLon(x0, z1), [la1, lo1] = this.latLon(x1, z0);
    const [tx0, ty0] = this.tileXY(la1, lo0, z), [tx1, ty1] = this.tileXY(la0, lo1, z);
    const jobs = [];
    for (let ty = Math.floor(ty0); ty <= Math.floor(ty1); ty++) for (let tx = Math.floor(tx0); tx <= Math.floor(tx1); tx++) {
      const t = this.dem.get(`${z}/${tx}/${ty}`);
      if (t === undefined || t instanceof Promise) jobs.push(this._tile(z, tx, ty));
    }
    // the coarse tile too: it fills in wherever a detailed one is missing
    if (z > FAR.z) { const p = this._need(x0, z0, x1, z1, FAR.z); if (p !== true) jobs.push(p); }
    return jobs.length ? Promise.all(jobs) : true;
  }
  /** DEM height (m above sea level) or NaN. */
  demAt(x, zz, z = DEM_Z) {
    const v = this._demAt(x, zz, z);
    return Number.isFinite(v) || z <= FAR.z ? v : this._demAt(x, zz, FAR.z);
  }
  _demAt(x, zz, z) {
    const [lat, lon] = this.latLon(x, zz);
    const [tx, ty] = this.tileXY(lat, lon, z);
    const gx = tx * 256 - 0.5, gy = ty * 256 - 0.5;
    const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const px = (X, Y) => {
      const t = this.dem.get(`${z}/${Math.floor(X / 256)}/${Math.floor(Y / 256)}`);
      const v = t && !(t instanceof Promise) ? t[(Y & 255) * 256 + (X & 255)] : NaN;
      return v > -500 ? v : NaN; // no-data
    };
    const a = px(ix, iy), b = px(ix + 1, iy), c = px(ix, iy + 1), d = px(ix + 1, iy + 1);
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  }

  async _init() {
    // load the elevation model along the whole route once (a few dozen small tiles), then work out how
    // far the GPS road height is from it, so the ground meets the road everywhere
    const r = this.track.r, n = this.track.n;
    const jobs = [];
    for (let i = 0; i < n; i += Math.max(1, Math.round(400 / this.track.step))) { const x = r.x[i], z = -r.y[i]; const p = this._need(x - 50, z - 50, x + 50, z + 50); if (p !== true) jobs.push(p); }
    await Promise.all(jobs);
    const raw = new Float32Array(n);
    let any = false;
    for (let i = 0; i < n; i++) { const d = this.demAt(r.x[i], -r.y[i]); raw[i] = Number.isFinite(d) ? this.track.vis[i] - (d - this.base) : NaN; any = any || Number.isFinite(d); }
    if (any) {
      const w = Math.max(1, Math.round(300 / this.track.step));
      let s = 0, c = 0;
      const ok = (i) => Number.isFinite(raw[i]);
      for (let i = 0; i < Math.min(n, w); i++) if (ok(i)) { s += raw[i]; c++; }
      for (let i = 0; i < n; i++) {
        const a = i + w, b = i - w - 1;
        if (a < n && ok(a)) { s += raw[a]; c++; }
        if (b >= 0 && ok(b)) { s -= raw[b]; c--; }
        this.off[i] = c ? s / c : 0;
      }
    }
    this.demOk = any;
    this._buildOffGrid();
  }

  /** Grid (250 m) of the road-vs-DEM height correction, fading out 200..1200 m from the route,
   *  so near chunks and the far mountains both meet the road at the same height. */
  _buildOffGrid() {
    const r = this.track.r, G = 250, REACH = 1200;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < this.track.n; i++) { x0 = Math.min(x0, r.x[i]); x1 = Math.max(x1, r.x[i]); z0 = Math.min(z0, -r.y[i]); z1 = Math.max(z1, -r.y[i]); }
    x0 -= REACH + G; z0 -= REACH + G; x1 += REACH + G; z1 += REACH + G;
    const nx = Math.ceil((x1 - x0) / G) + 1, nz = Math.ceil((z1 - z0) / G) + 1;
    const val = new Float32Array(nx * nz), best = new Float32Array(nx * nz).fill(Infinity);
    const k = Math.ceil(REACH / G) + 1, ev = Math.max(1, Math.round(60 / this.track.step));
    for (let i = 0; i < this.track.n; i += ev) {
      const px = r.x[i], pz = -r.y[i], ci = Math.round((px - x0) / G), cj = Math.round((pz - z0) / G);
      for (let a = ci - k; a <= ci + k; a++) for (let b = cj - k; b <= cj + k; b++) {
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const d = Math.hypot(x0 + a * G - px, z0 + b * G - pz), q = b * nx + a;
        if (d < best[q]) { best[q] = d; val[q] = this.off[i]; }
      }
    }
    for (let q = 0; q < val.length; q++) val[q] = Number.isFinite(best[q]) ? val[q] * (1 - smooth(200, REACH, best[q])) : 0;
    this.offGrid = { x0, z0, G, nx, nz, val };
  }
  offAt(x, z) {
    const o = this.offGrid; if (!o) return 0;
    const gx = (x - o.x0) / o.G, gz = (z - o.z0) / o.G, a = Math.floor(gx), b = Math.floor(gz);
    if (a < 0 || b < 0 || a >= o.nx - 1 || b >= o.nz - 1) return 0;
    const fx = gx - a, fz = gz - b, v = o.val, n = o.nx;
    return v[b * n + a] * (1 - fx) * (1 - fz) + v[b * n + a + 1] * fx * (1 - fz) + v[(b + 1) * n + a] * (1 - fx) * fz + v[(b + 1) * n + a + 1] * fx * fz;
  }

  /** Ground height (world Y) at (x, z). */
  heightAt(x, z) {
    const [d, roadY, i] = this.nearest(x, z, false);
    const hw = i >= 0 ? this.track.hw[i] : 3;
    let macro;
    const dem = this.demOk ? this.demAt(x, z) : NaN;
    if (Number.isFinite(dem)) macro = dem - this.base + this.offAt(x, z);
    else macro = (Number.isFinite(roadY) ? roadY : 0) + smooth(30, 600, d) * 60 * fbm(x / 900, z / 900);
    // gentle bumps away from the road make the low-poly facets read nicely
    macro += (fbm(x / 160, z / 160) - 0.5) * 6 * smooth(hw + 15, hw + 80, d);
    if (!Number.isFinite(roadY)) return macro;
    const k = smooth(hw + 3, hw + 40, d);
    return (roadY - 0.3) * (1 - k) + macro * k;
  }

  // ---------- colours ----------
  /** Field id at (x, z): lowland is a patchwork of ~90 m fields with slightly wobbly borders. */
  _field(x, z) { return [Math.floor((x + vnoise(x / 60, z / 60) * 40) / 90), Math.floor((z + vnoise(z / 60, x / 60) * 40) / 90)]; }
  _faceColor(x, z, y, ny, d) {
    const a = y + this.base; // altitude
    const steep = 1 - ny;
    const [fi, fj] = this._field(x, z);
    let c = PAL.meadow[Math.floor(hash2(fi, fj) * PAL.meadow.length)];
    c = mix3(c, PAL.upland, smooth(180, 420, a + (fbm(x / 300, z / 300) - 0.5) * 120));
    c = mix3(c, fbm(x / 250, z / 250) > 0.55 ? PAL.heather : PAL.moor, smooth(420, 750, a + (fbm(x / 200, z / 200) - 0.5) * 160));
    c = mix3(c, hash2(Math.floor(x / 7), Math.floor(z / 7)) > 0.5 ? PAL.rock : PAL.rockDark, smooth(0.32, 0.52, steep));
    if (a < 4) c = mix3(c, PAL.sand, smooth(4, 1, a));
    c = mix3(PAL.verge, c, smooth(1, 12, d));
    const j = 0.94 + hash2(Math.floor(x * 3.1), Math.floor(z * 2.7)) * 0.1;
    return lin([c[0] * j, c[1] * j, c[2] * j]);
  }

  // ---------- chunks ----------
  _wanted(x, z) {
    const out = [];
    const ci = Math.floor(x / CH), cj = Math.floor(z / CH), n = Math.ceil(RADIUS / CH) + 1;
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const cx = (i + 0.5) * CH, cz = (j + 0.5) * CH, dd = Math.hypot(cx - x, cz - z);
      if (dd < RADIUS) out.push([i, j, dd]);
    }
    return out.sort((a, b) => a[2] - b[2]);
  }

  update(x, z) {
    this.pos = { x, z };
    if (!this.demOk && this.ready && !this._readyDone) { /* still loading the DEM: keep going with fallback heights */ }
    const want = this._wanted(x, z);
    const keep = new Set(want.map(([i, j]) => i + ',' + j));
    for (const [k, c] of this.chunks) {
      const cx = (c.i + 0.5) * CH, cz = (c.j + 0.5) * CH;
      if (!keep.has(k) && Math.hypot(cx - x, cz - z) > RADIUS + 700) { this._dropChunk(c); this.chunks.delete(k); }
    }
    for (const [i, j] of want) {
      const k = i + ',' + j;
      if (!this.chunks.has(k)) this.chunks.set(k, { i, j, ground: null, props: null, need: true });
    }
    // props in / out with distance
    for (const c of this.chunks.values()) {
      const dd = Math.hypot((c.i + 0.5) * CH - x, (c.j + 0.5) * CH - z);
      if (c.props && (dd > PROP_R() + 600 || c.propsQ !== QUALITY.level)) { this._dropProps(c); }
    }
    this.clouds.update(x, z, this.base);
    this._work(x, z);
    this._far(x, z);
  }

  _work(x, z) {
    const t0 = performance.now();
    const list = [...this.chunks.values()].map((c) => [c, Math.hypot((c.i + 0.5) * CH - x, (c.j + 0.5) * CH - z)]).sort((a, b) => a[1] - b[1]);
    // the far mountains are sunk only as far as the detailed ground is complete, so there are never holes
    let gap = RADIUS + CH;
    for (const [c, dd] of list) if (!c.ground) { gap = Math.max(0, dd - CH * 0.71); break; }
    if (this.farU) this.farU.sinkR.value = gap;
    // something close is missing (start, jump, teleport): build faster; the loading screen hides the cost
    const budget = gap < 1600 ? 24 : BUDGET_MS;
    for (const [c, dd] of list) {
      if (performance.now() - t0 > budget) return;
      if (!c.ground) {
        const x0 = c.i * CH, z0 = c.j * CH;
        const ok = this.online ? this._need(x0 - 30, z0 - 30, x0 + CH + 30, z0 + CH + 30) : true;
        if (ok !== true) continue; // tiles on their way
        this._buildGround(c);
      } else if (!c.props && dd < PROP_R()) {
        this._buildProps(c);
      }
    }
  }

  _buildGround(c) {
    const x0 = c.i * CH, z0 = c.j * CH, N = SEG + 1, cell = CH / SEG;
    const H = new Float32Array(N * N), D = new Float32Array(N * N);
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const x = x0 + a * cell, z = z0 + b * cell;
      H[b * N + a] = this.heightAt(x, z);
      D[b * N + a] = this.nearest(x, z, true)[0];
    }
    const tris = SEG * SEG * 2 + SEG * 4 * 2;
    const pos = new Float32Array(tris * 9), col = new Float32Array(tris * 9);
    let p = 0;
    const v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, dist, color) => {
      e1.set(bx - ax, by - ay, bz - az); e2.set(cx - ax, cy - ay, cz - az); v.crossVectors(e1, e2).normalize();
      const rgb = color || this._faceColor((ax + bx + cx) / 3, (az + bz + cz) / 3, (ay + by + cy) / 3, Math.abs(v.y), dist);
      pos.set([ax, ay, az, bx, by, bz, cx, cy, cz], p);
      col.set([rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]], p);
      p += 9;
      return rgb;
    };
    for (let b = 0; b < SEG; b++) for (let a = 0; a < SEG; a++) {
      const i00 = b * N + a, i10 = i00 + 1, i01 = i00 + N, i11 = i01 + 1;
      const xa = x0 + a * cell, xb = xa + cell, za = z0 + b * cell, zb = za + cell;
      const dd = Math.min(D[i00], D[i11]);
      // alternate the diagonal for a less regular look
      if ((a + b) & 1) {
        tri(xa, H[i00], za, xa, H[i01], zb, xb, H[i10], za, dd);
        tri(xb, H[i10], za, xa, H[i01], zb, xb, H[i11], zb, dd);
      } else {
        tri(xa, H[i00], za, xa, H[i01], zb, xb, H[i11], zb, dd);
        tri(xa, H[i00], za, xb, H[i11], zb, xb, H[i10], za, dd);
      }
    }
    // skirts hide cracks between chunks and the far mesh
    const skirt = (ia, ib, xa, za, xb, zb) => {
      const c0 = this._faceColor(xa, za, H[ia], 0.3, 50);
      tri(xa, H[ia], za, xa, H[ia] - 30, za, xb, H[ib], zb, 50, c0);
      tri(xb, H[ib], zb, xa, H[ia] - 30, za, xb, H[ib] - 30, zb, 50, c0);
    };
    for (let s = 0; s < SEG; s++) {
      skirt(s, s + 1, x0 + s * cell, z0, x0 + (s + 1) * cell, z0);
      skirt(SEG * N + s + 1, SEG * N + s, x0 + (s + 1) * cell, z0 + CH, x0 + s * cell, z0 + CH);
      skirt((s + 1) * N, s * N, x0, z0 + (s + 1) * cell, x0, z0 + s * cell);
      skirt(s * N + SEG, (s + 1) * N + SEG, x0 + CH, z0 + s * cell, x0 + CH, z0 + (s + 1) * cell);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, p), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, p), 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, this.groundMat);
    m.receiveShadow = true;
    this.group.add(m);
    c.ground = m; c.H = H; c.D = D;
  }

  /** Height from a chunk's own grid (cheap, matches the drawn triangles closely). */
  _gridH(c, x, z) {
    const N = SEG + 1, cell = CH / SEG;
    const gx = Math.max(0, Math.min(SEG - 1e-6, (x - c.i * CH) / cell)), gz = Math.max(0, Math.min(SEG - 1e-6, (z - c.j * CH) / cell));
    const a = Math.floor(gx), b = Math.floor(gz), fx = gx - a, fz = gz - b, H = c.H;
    return H[b * N + a] * (1 - fx) * (1 - fz) + H[b * N + a + 1] * fx * (1 - fz) + H[(b + 1) * N + a] * (1 - fx) * fz + H[(b + 1) * N + a + 1] * fx * fz;
  }

  _buildProps(c) {
    const x0 = c.i * CH, z0 = c.j * CH, K = this.props;
    const dens = QUALITY.level === 'low' ? 0.45 : QUALITY.level === 'medium' ? 0.75 : 1;
    const lists = {}; for (const t of Object.keys(K.types)) lists[t] = [];
    const STEP = 8;
    for (let gz = 0; gz < CH; gz += STEP) for (let gx = 0; gx < CH; gx += STEP) {
      const wx = x0 + gx, wz = z0 + gz;
      const r1 = hash2(Math.floor(wx), Math.floor(wz) + 17), r2 = hash2(Math.floor(wz) - 5, Math.floor(wx) + 3), r3 = hash2(Math.floor(wx * 1.7), Math.floor(wz * 1.3));
      const x = wx + (r1 - 0.5) * STEP, z = wz + (r2 - 0.5) * STEP;
      const N = SEG + 1, cell = CH / SEG;
      const di = c.D[Math.min(SEG, Math.round((z - z0) / cell)) * N + Math.min(SEG, Math.round((x - x0) / cell))];
      const y = this._gridH(c, x, z);
      const a = y + this.base;
      const forest = fbm(x / 420, z / 420) + (fbm(x / 90, z / 90) - 0.5) * 0.25;
      const slope = Math.abs(this._gridH(c, x + 4, z) - this._gridH(c, x - 4, z)) / 8 + Math.abs(this._gridH(c, x, z + 4) - this._gridH(c, x, z - 4)) / 8;
      if (di < 7) continue;
      const rnd = r3 / dens;
      if (forest > 0.56 && slope < 0.9 && a < 650) {
        if (rnd < 0.6) lists[(a > 300 || forest > 0.72) && r1 < 0.8 ? 'pine' : (r1 < 0.5 ? 'tree' : 'tree2')].push([x, y, z, 0.75 + r2 * 0.6, r1 * 6.28]);
        else if (rnd < 0.62) lists.bush.push([x, y, z, 0.6 + r2 * 0.7, r1 * 6.28]);
      } else if (slope > 0.45 || a > 500) {
        if (rnd < 0.06 + smooth(0.45, 1, slope) * 0.1) lists.rock.push([x, y - 0.3, z, 0.6 + r2 * 2.2, r1 * 6.28]);
        else if (a < 600 && rnd < 0.08) lists.pine.push([x, y, z, 0.6 + r2 * 0.5, r1 * 6.28]);
      } else {
        if (rnd < 0.012 + smooth(0.45, 0.6, forest) * 0.08) lists[r1 < 0.5 ? 'tree' : 'tree2'].push([x, y, z, 0.8 + r2 * 0.6, r1 * 6.28]);
        else if (rnd < 0.03) lists.bush.push([x, y, z, 0.5 + r2 * 0.6, r1 * 6.28]);
        else if (a < 450 && slope < 0.25 && vnoise(x / 150, z / 150) > 0.68 && rnd < 0.09 && di > 14) lists.sheep.push([x, y, z, 0.95 + r2 * 0.15, r1 * 6.28]);
        else if (rnd < 0.05 && di > 9) lists.flowers.push([x, y + 0.02, z, 0.8 + r2, r1 * 6.28]);
      }
    }
    // hedgerows along the field borders in the lowland
    const HS = 6;
    for (let gz = 0; gz < CH; gz += HS) for (let gx = 0; gx < CH; gx += HS) {
      const x = x0 + gx, z = z0 + gz;
      const N = SEG + 1, cell = CH / SEG;
      const di = c.D[Math.min(SEG, Math.round(gz / cell)) * N + Math.min(SEG, Math.round(gx / cell))];
      if (di < 9) continue;
      const y = this._gridH(c, x, z);
      if (y + this.base > 330) continue;
      const f = this._field(x, z), fr = this._field(x + HS, z), fd = this._field(x, z + HS);
      let keep = hash2(f[0] * 3 + 1, f[1] * 5 + 2) < 0.8 * dens + 0.15;
      if (keep && di < 24) { const [rd, , ri] = this.nearest(x, z, true); if (rd < this.track.hw[ri] + 5) keep = false; } // never on or right at the road
      if (keep && (f[0] !== fr[0] || f[1] !== fr[1])) lists.hedge.push([x + HS / 2, this._gridH(c, x + HS / 2, z), z, 1, Math.PI / 2 + (hash2(gx, gz) - 0.5) * 0.3]);
      if (keep && (f[0] !== fd[0] || f[1] !== fd[1])) lists.hedge.push([x, this._gridH(c, x, z + HS / 2), z + HS / 2, 1, (hash2(gz, gx) - 0.5) * 0.3]);
      if (keep && (f[0] !== fr[0] || f[1] !== fd[1]) && hash2(gx * 7, gz * 3) < 0.035) lists[hash2(gx, gz * 9) < 0.5 ? 'tree' : 'tree2'].push([x, y, z, 0.9 + hash2(gz, gx * 3) * 0.5, hash2(gx, gz) * 6.28]);
    }
    // dry-stone walls along the road, with gaps
    const r = this.track.r, hw = this.track.hw;
    for (let i = 1; i < this.track.n - 1; i++) {
      const x = r.x[i], z = -r.y[i];
      if (x < x0 || x >= x0 + CH || z < z0 || z >= z0 + CH) continue;
      const tx = r.x[i + 1] - x, tz = -r.y[i + 1] - z, L = Math.hypot(tx, tz) || 1;
      for (const side of [-1, 1]) {
        if (vnoise(r.dist[i] / 140, side * 50) < 0.5) continue;
        const o = hw[i] + 2.2, nx = (-tz / L) * side, nz = (tx / L) * side;
        const px = x + tx / 2 + nx * o, pz = z + tz / 2 + nz * o;
        if (this.nearest(px, pz, true)[0] < hw[i] + 1.5) continue; // don't cross other roads
        const py = this._gridH(c, px, pz);
        // lowland lanes have hedgerows, the uplands dry-stone walls
        if (py + this.base < 220 + vnoise(r.dist[i] / 400, 7) * 80) lists.hedge.push([px, py, pz, 0.85, Math.atan2(tx, tz)]);
        else lists.wall.push([px, py, pz, L + 0.15, Math.atan2(tx, tz)]);
      }
    }
    const g = new THREE.Group();
    for (const [type, arr] of Object.entries(lists)) if (arr.length) g.add(K.instance(type, arr));
    this.group.add(g);
    c.props = g; c.propsQ = QUALITY.level;
  }

  _dropProps(c) { if (c.props) { this.group.remove(c.props); c.props.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); c.props = null; } }
  _dropChunk(c) {
    this._dropProps(c);
    if (c.ground) { this.group.remove(c.ground); c.ground.geometry.dispose(); c.ground = null; }
  }

  // ---------- far mountains ----------
  _far(x, z) {
    const fx = Math.round(x / FAR.snap) * FAR.snap, fz = Math.round(z / FAR.snap) * FAR.snap;
    if (this.farBusy || (this.farC && this.farC.x === fx && this.farC.z === fz)) { if (this.farU) this.farU.center.value.set(x, z); return; }
    this.farBusy = true;
    const h = FAR.size / 2;
    Promise.resolve(this.online ? this._need(fx - h, fz - h, fx + h, fz + h, FAR.z) : true).then(async () => {
      const geo = new THREE.PlaneGeometry(FAR.size, FAR.size, FAR.seg, FAR.seg).toNonIndexed();
      geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position, col = new Float32Array(p.count * 3);
      const hcache = new Map();
      const hAt = (X, Z) => {
        const k = Math.round(X) + ',' + Math.round(Z);
        let v = hcache.get(k);
        if (v === undefined) {
          const d = this.demAt(X, Z, FAR.z);
          v = Number.isFinite(d) ? d - this.base + this.offAt(X, Z) : this.heightAt(X, Z);
          hcache.set(k, v);
        }
        return v;
      };
      let t0 = performance.now();
      for (let i = 0; i < p.count; i++) {
        if ((i & 511) === 0 && performance.now() - t0 > 4) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
        p.setY(i, hAt(p.getX(i) + fx, p.getZ(i) + fz));
      }
      geo.translate(fx, 0, fz);
      geo.computeVertexNormals();
      const nrm = geo.attributes.normal;
      for (let i = 0; i < p.count; i += 3) {
        if ((i & 1023) === 0 && performance.now() - t0 > 4) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
        const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
        const rgb = this._faceColor(cx, cz, cy, Math.abs(nrm.getY(i)), 100);
        for (let k = 0; k < 3; k++) col.set(rgb, (i + k) * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeBoundingSphere();
      if (!this.farMat) {
        this.farU = { center: { value: new THREE.Vector2(x, z) }, sinkR: { value: 0 } };
        this.farMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
        this.farMat.onBeforeCompile = (sh) => {
          sh.uniforms.farC = this.farU.center; sh.uniforms.sinkR = this.farU.sinkR;
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 farC; uniform float sinkR;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              // sink under the detailed chunks around the rider
              float fd = distance((modelMatrix * vec4(position, 1.0)).xz, farC);
              transformed.y -= 160.0 * (1.0 - smoothstep(sinkR - 250.0, sinkR + 450.0, fd));`);
        };
      }
      const mesh = new THREE.Mesh(geo, this.farMat);
      if (this.far) { this.scene.remove(this.far); this.far.geometry.dispose(); }
      this.far = mesh; this.scene.add(mesh);
      this.farC = { x: fx, z: fz };
    }).finally(() => { this.farBusy = false; });
  }

  /** Loading progress at (x, z): ground under and around the rider, and the props right there. */
  status(x, z) {
    const ci = Math.floor(x / CH), cj = Math.floor(z / CH);
    let objects = true, need = 0, have = 0;
    for (const [i, j, dd] of this._wanted(x, z)) {
      const c = this.chunks.get(i + ',' + j);
      if (dd < 2000) { need++; if (c && c.ground) have++; }
      if (dd < 800 && (!c || !c.props)) objects = false;
    }
    if (!this.chunks.has(ci + ',' + cj)) objects = false;
    return { ground: have === need, frac: need ? have / need : 1, objects, pending: this.pending, loaded: this.loaded, online: this.online };
  }

  set forceRebuild(v) { if (v) for (const c of this.chunks.values()) this._dropProps(c); }
}

// ---------- low-poly props ----------
function geoWithColor(geo, rgb) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new Float32Array(g.attributes.position.count * 3);
  const l = lin(rgb);
  for (let i = 0; i < c.length; i += 3) c.set(l, i);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
function merge(parts) {
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) { pos.set(p.attributes.position.array, o * 3); col.set(p.attributes.color.array, o * 3); o += p.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const T = (g, x, y, z) => { g.translate(x, y, z); return g; };
const S = (g, x, y, z) => { g.scale(x, y, z); return g; };
function jitter(g, amt, seed = 1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = hash2(Math.round(p.getX(i) * 100) + seed, Math.round(p.getY(i) * 100) + Math.round(p.getZ(i) * 100) * 7);
    p.setXYZ(i, p.getX(i) * (1 + (k - 0.5) * amt), p.getY(i) * (1 + (hash2(i, seed) - 0.5) * amt * 0.5), p.getZ(i) * (1 + (k - 0.5) * amt));
  }
  return g;
}

function makePropKit() {
  const trunk = [0.45, 0.32, 0.22];
  const types = {
    pine: merge([
      geoWithColor(T(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 5), 0, 1.1, 0), trunk),
      geoWithColor(T(new THREE.ConeGeometry(2.4, 3.6, 7), 0, 3.4, 0), [0.13, 0.33, 0.2]),
      geoWithColor(T(new THREE.ConeGeometry(1.9, 3.1, 7), 0, 5.2, 0), [0.16, 0.38, 0.22]),
      geoWithColor(T(new THREE.ConeGeometry(1.3, 2.6, 7), 0, 6.9, 0), [0.2, 0.43, 0.25]),
    ]),
    tree: merge([
      geoWithColor(T(new THREE.CylinderGeometry(0.2, 0.3, 2.6, 5), 0, 1.3, 0), trunk),
      geoWithColor(jitter(T(S(new THREE.IcosahedronGeometry(2.4, 1), 1, 0.9, 1), 0, 4.3, 0), 0.25, 3), [0.3, 0.52, 0.2]),
      geoWithColor(jitter(T(new THREE.IcosahedronGeometry(1.4, 0), 1.3, 5.2, 0.6), 0.2, 5), [0.38, 0.6, 0.24]),
    ]),
    tree2: merge([
      geoWithColor(T(new THREE.CylinderGeometry(0.18, 0.26, 3.2, 5), 0, 1.6, 0), [0.55, 0.5, 0.45]),
      geoWithColor(jitter(T(S(new THREE.IcosahedronGeometry(1.9, 1), 0.9, 1.35, 0.9), 0, 5.2, 0), 0.3, 9), [0.62, 0.68, 0.24]),
    ]),
    bush: merge([geoWithColor(jitter(T(S(new THREE.IcosahedronGeometry(1, 0), 1.2, 0.75, 1), 0, 0.55, 0), 0.3, 11), [0.3, 0.5, 0.2])]),
    hedge: merge([
      geoWithColor(jitter(T(S(new THREE.IcosahedronGeometry(1, 1), 0.7, 0.8, 3.2), 0, 0.6, 0), 0.1, 23), [0.33, 0.53, 0.22]),
      geoWithColor(jitter(T(S(new THREE.IcosahedronGeometry(0.6, 0), 0.9, 0.8, 1.3), 0.08, 1.15, 1.1), 0.3, 29), [0.38, 0.58, 0.25]),
    ]),
    rock: merge([geoWithColor(jitter(T(S(new THREE.DodecahedronGeometry(1, 0), 1.2, 0.7, 1), 0, 0.35, 0), 0.35, 13), [0.62, 0.61, 0.58])]),
    sheep: merge([
      geoWithColor(T(S(new THREE.IcosahedronGeometry(0.55, 1), 1.25, 0.85, 0.85), 0, 0.75, 0), [0.95, 0.94, 0.9]),
      geoWithColor(T(new THREE.BoxGeometry(0.28, 0.3, 0.38), 0, 0.95, 0.72), [0.15, 0.14, 0.14]),
      ...[[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.3], [0.3, 0.3]].map(([a, b]) => geoWithColor(T(new THREE.BoxGeometry(0.11, 0.45, 0.11), a * 0.7, 0.23, b), [0.15, 0.14, 0.14])),
    ]),
    flowers: merge([
      ...[[0, 0, [0.95, 0.85, 0.3]], [0.5, 0.3, [0.95, 0.95, 0.95]], [-0.4, 0.4, [0.85, 0.45, 0.7]], [0.2, -0.5, [0.95, 0.85, 0.3]], [-0.5, -0.3, [0.95, 0.95, 0.95]]].map(([a, b, c]) => geoWithColor(T(new THREE.OctahedronGeometry(0.09, 0), a, 0.12, b), c)),
    ]),
    wall: merge([geoWithColor(jitter(T(new THREE.BoxGeometry(0.55, 1.4, 1, 1, 2, 3), 0, 0.2, 0), 0.07, 21), [0.5, 0.48, 0.43])]),
  };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // trees and hedges sway in the wind (tops move, roots stay)
  const sway = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  sway.onBeforeCompile = (sh) => {
    sh.uniforms.uWT = WIND.time; sh.uniforms.uWK = WIND.k;
    sh.vertexShader = 'uniform float uWT; uniform float uWK;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float h = max(position.y - 1.0, 0.0) * 0.06;
      float ph = ip.x * 0.11 + ip.z * 0.07;
      transformed.x += h * uWK * (sin(uWT * 1.7 + ph) * 0.6 + sin(uWT * 3.1 + ph * 1.7) * 0.25);
      transformed.z += h * uWK * sin(uWT * 1.3 + ph * 0.8) * 0.4;`);
  };
  sway.customProgramCacheKey = () => 'sway';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  return {
    types,
    instance(type, arr) {
      const im = new THREE.InstancedMesh(types[type], /^(tree|tree2|pine)$/.test(type) ? sway : mat, arr.length);
      arr.forEach(([x, y, z, sc, rot], k) => {
        q.setFromAxisAngle(up, rot);
        if (type === 'wall') s.set(1, 0.85 + hash2(Math.round(x), Math.round(z)) * 0.3, sc); else s.set(sc, sc * (0.9 + hash2(k, 3) * 0.25), sc);
        m4.compose(v.set(x, y, z), q, s);
        im.setMatrixAt(k, m4);
        const t = 0.9 + hash2(Math.round(x * 3), Math.round(z * 3)) * 0.2;
        im.setColorAt(k, col.setRGB(t, t, t));
      });
      im.castShadow = type !== 'flowers'; im.receiveShadow = type === 'wall' || type === 'rock';
      im.computeBoundingSphere();
      return im;
    },
  };
}

// ---------- drifting low-poly clouds ----------
function makeClouds(scene) {
  const parts = [];
  for (let k = 0; k < 6; k++) parts.push(geoWithColor(T(S(new THREE.IcosahedronGeometry(1, 1), 1 + (k % 3) * 0.3, 0.7, 1), (k - 2.5) * 1.1, (k % 2) * 0.3, ((k * 7) % 3 - 1) * 0.6), [1, 1, 1]));
  const geo = merge(parts);
  const N = 40;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x9aa4b0, emissiveIntensity: 0.35, fog: false, transparent: true, opacity: 0.95 });
  const im = new THREE.InstancedMesh(geo, mat, N);
  im.frustumCulled = false;
  scene.add(im);
  const cl = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  let t = 0;
  return {
    mesh: im,
    update(x, z, base) {
      t += 1 / 60;
      for (let k = 0; k < N; k++) {
        let c = cl[k];
        if (!c || Math.hypot(c.x - x, c.z - z) > 9000) {
          const a = hash2(k, Math.floor(t)) * 6.283, r = c ? 8500 : 1500 + hash2(k, 7) * 7000;
          c = cl[k] = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: 900 + hash2(k, 11) * 700, s: 60 + hash2(k, 13) * 90, r: hash2(k, 17) * 6 };
        }
        c.x += 0.35; // gentle drift
        m4.compose(v.set(c.x, c.y + base * 0, c.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.r), s.set(c.s, c.s * 0.5, c.s * 0.8));
        im.setMatrixAt(k, m4);
      }
      im.instanceMatrix.needsUpdate = true;
    },
  };
}
