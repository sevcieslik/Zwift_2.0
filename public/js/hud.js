// 2D overlays: elevation profile and mini map.

function setup(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

export class Profile {
  constructor(canvas, route) { this.c = canvas; this.r = route; }
  draw(riders) {
    const { g, w, h } = setup(this.c);
    const r = this.r, n = r.x.length;
    const pad = 4, top = 14;
    const span = Math.max(30, r.maxEle - r.minEle);
    const X = (d) => pad + (d / r.total) * (w - pad * 2);
    const Y = (e) => h - pad - ((e - r.minEle) / span) * (h - pad - top);
    g.clearRect(0, 0, w, h);
    const stride = Math.max(1, Math.floor(n / w));
    // fill coloured by gradient
    for (let i = 0; i < n - stride; i += stride) {
      const win = Math.max(stride, Math.round(150 / r.step));
      const a = Math.max(0, i - win), b = Math.min(n - 1, i + win);
      const gr = (r.ele[b] - r.ele[a]) / Math.max(1, r.dist[b] - r.dist[a]);
      g.fillStyle = gr > 0.08 ? '#d9433b' : gr > 0.04 ? '#f2a33a' : gr > 0.01 ? '#e7d85a' : gr < -0.02 ? '#5aa1e7' : '#9ccf6b';
      const x0 = X(r.dist[i]), x1 = X(r.dist[Math.min(n - 1, i + stride)]);
      g.fillRect(x0, Y(r.ele[i]), x1 - x0 + 0.6, h - pad - Y(r.ele[i]));
    }
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.2; g.beginPath();
    for (let i = 0; i < n; i += stride) { const x = X(r.dist[i]), y = Y(r.ele[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    // timed segments: a marker bar above the profile
    for (const sg of r.segments || []) {
      const x0 = X(sg.start), x1 = Math.max(x0 + 3, X(sg.end));
      g.fillStyle = sg.type === 'kom' ? '#e53935' : '#43a047';
      g.fillRect(x0, 2, x1 - x0, 5);
      g.font = 'bold 10px system-ui'; g.fillText(sg.type === 'kom' ? '⛰' : '⚡', x0, 13);
    }
    // riders
    const sorted = [...riders].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0));
    for (const rd of sorted) {
      const i = Math.min(n - 1, Math.round(rd.dist / r.step));
      const x = X(rd.dist), y = Y(r.ele[i]);
      g.fillStyle = rd.color; g.strokeStyle = rd.me ? '#fff' : '#000'; g.lineWidth = rd.me ? 2.5 : 1;
      g.beginPath(); g.arc(x, y - 4, rd.me ? 6 : 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      if (rd.me) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.moveTo(x, top); g.lineTo(x, h - pad); g.stroke(); }
    }
  }
}

export class MiniMap {
  constructor(canvas, route) {
    this.c = canvas; this.r = route;
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i = 0; i < route.x.length; i++) {
      a = Math.min(a, route.x[i]); b = Math.max(b, route.x[i]);
      c = Math.min(c, route.y[i]); d = Math.max(d, route.y[i]);
    }
    this.bb = { minX: a, maxX: b, minY: c, maxY: d };
  }
  draw(riders) {
    const { g, w, h } = setup(this.c);
    const { minX, maxX, minY, maxY } = this.bb, r = this.r, n = r.x.length;
    const pad = 10;
    const s = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxY - minY || 1));
    const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2;
    const P = (i) => [ox + (r.x[i] - minX) * s, h - (oy + (r.y[i] - minY) * s)];
    g.clearRect(0, 0, w, h);
    g.lineJoin = 'round';
    const stride = Math.max(1, Math.floor(n / 1500));
    for (const [col, lw] of [['rgba(0,0,0,.6)', 5], ['#f4f4f4', 2.5]]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      for (let i = 0; i < n; i += stride) { const [x, y] = P(i); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    const [sx, sy] = P(0);
    g.fillStyle = '#111'; g.fillRect(sx - 4, sy - 4, 8, 8);
    const sorted = [...riders].sort((a, b) => (a.me ? 1 : 0) - (b.me ? 1 : 0));
    for (const rd of sorted) {
      const [x, y] = P(Math.min(n - 1, Math.round(rd.dist / r.step)));
      g.fillStyle = rd.color; g.strokeStyle = rd.me ? '#fff' : '#000'; g.lineWidth = rd.me ? 2.5 : 1;
      g.beginPath(); g.arc(x, y, rd.me ? 6 : 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }
}

const gradeColor = (gr) => gr > 0.08 ? '#d9433b' : gr > 0.04 ? '#f2a33a' : gr > 0.01 ? '#e7d85a' : gr < -0.02 ? '#5aa1e7' : '#9ccf6b';

/** The next ~2 km of road, enlarged: what's coming up. */
export class Ahead {
  constructor(canvas, route) { this.c = canvas; this.r = route; }
  draw(dist) {
    const { g, w, h } = setup(this.c);
    const r = this.r, n = r.x.length, L = 2000;
    const at = (d) => {
      if (r.loop) d = ((d % r.total) + r.total) % r.total; else d = Math.max(0, Math.min(r.total - 0.01, d));
      const f = d / r.step, i = Math.min(n - 2, Math.floor(f)), t = f - i;
      return r.ele[i] + (r.ele[i + 1] - r.ele[i]) * t;
    };
    const pts = [];
    for (let k = 0; k <= 80; k++) pts.push(at(dist + (k / 80) * L));
    let lo = Math.min(...pts), hi = Math.max(...pts);
    const span = Math.max(25, hi - lo); lo = (lo + hi) / 2 - span / 2;
    const top = 18, pad = 3;
    const X = (k) => pad + (k / 80) * (w - pad * 2), Y = (e) => h - pad - ((e - lo) / span) * (h - top - pad);
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 80; k++) {
      const gr = (pts[k + 1] - pts[k]) / (L / 80);
      g.fillStyle = gradeColor(gr);
      g.beginPath(); g.moveTo(X(k), h - pad); g.lineTo(X(k), Y(pts[k])); g.lineTo(X(k + 1), Y(pts[k + 1])); g.lineTo(X(k + 1), h - pad); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.2; g.beginPath();
    pts.forEach((e, k) => (k ? g.lineTo(X(k), Y(e)) : g.moveTo(X(k), Y(e)))); g.stroke();
    // segment marks inside the window
    for (const sg of r.segments || []) for (const [m, lab] of [[sg.start, '▶'], [sg.end, '🏁']]) {
      let dd = m - (r.loop ? ((dist % r.total) + r.total) % r.total : dist);
      if (r.loop && dd < 0) dd += r.total;
      if (dd < 0 || dd > L) continue;
      const x = pad + (dd / L) * (w - pad * 2);
      g.strokeStyle = sg.type === 'kom' ? '#ff5a52' : '#5fd068'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, top - 2); g.lineTo(x, h - pad); g.stroke();
    }
    // text: next 500 m average and the steepest bit
    const g500 = (at(dist + 500) - at(dist)) / 500;
    let steep = 0, steepAt = 0;
    for (let k = 0; k < 80; k += 2) { const gr = (pts[Math.min(80, k + 4)] - pts[k]) / (L / 20); if (gr > steep) { steep = gr; steepAt = k; } }
    g.fillStyle = '#fff'; g.font = '600 11px system-ui'; g.textBaseline = 'top';
    g.fillText(`500 m: ${(g500 * 100).toFixed(1)}%`, 6, 3);
    if (steep > 0.04) { g.textAlign = 'right'; g.fillText(`max ${(steep * 100).toFixed(0)}% za ${Math.round((steepAt / 80) * L / 50) * 50} m`, w - 6, 3); g.textAlign = 'left'; }
  }
}
