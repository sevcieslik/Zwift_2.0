// Timed segments found automatically on a route: climbs (premia górska, KOM) and flat sprints
// (lotna premia). The server times every rider (bots too) between the start and end marks.

function smoothEle(route, win = 60) {
  const n = route.ele.length, w = Math.max(1, Math.round(win / route.step)), out = new Float64Array(n);
  let s = 0, c = 0;
  for (let i = 0; i < Math.min(n, w); i++) { s += route.ele[i]; c++; }
  for (let i = 0; i < n; i++) {
    if (i + w < n) { s += route.ele[i + w]; c++; }
    if (i - w - 1 >= 0) { s -= route.ele[i - w - 1]; c--; }
    out[i] = s / c;
  }
  return out;
}

function findClimbs(route, e) {
  const n = e.length, step = route.step, out = [];
  let lo = 0, hi = 0;
  const close = () => {
    // trim the flat run-in and the flat top
    // start: the point that makes the hardest climb to the top (gain × gradient²), so a long flat-ish
    // run-in isn't counted, but a short dip in the middle doesn't cut the climb in two
    let a = lo, best = -1;
    for (let j = lo; j < hi; j++) { const gn = e[hi] - e[j], ln = (hi - j) * step; if (ln >= 600 && gn > 0 && gn * (gn / ln) ** 2 > best) { best = gn * (gn / ln) ** 2; a = j; } }
    let b = hi;
    const g = (i, j) => (e[j] - e[i]) / Math.max(1, (j - i) * step);
    const k = Math.max(1, Math.round(150 / step));
    while (a + k < b && g(a, a + k) < 0.02) a++;
    while (b - k > a && g(b - k, b) < 0.02) b--;
    const len = (b - a) * step, gain = e[b] - e[a];
    if (len >= 900 && gain >= 45 && gain / len >= 0.03) out.push({ a, b, len, gain, avg: gain / len });
  };
  for (let i = 1; i < n; i++) {
    if (e[i] > e[hi]) hi = i;
    if (e[i] < e[lo] && hi <= lo) { lo = i; hi = i; continue; }
    if (e[hi] - e[i] > 25 || i === n - 1) { // the climb is over
      if (hi > lo) close();
      lo = i; hi = i;
    }
  }
  return out;
}

function findSprints(route, e, avoid, want) {
  const n = e.length, step = route.step, L = Math.round(350 / step), out = [];
  const cand = [];
  for (let i = Math.round(1500 / step); i + L < n - Math.round(500 / step); i += Math.round(50 / step)) {
    let maxG = 0;
    for (let j = i; j < i + L; j += 2) maxG = Math.max(maxG, Math.abs((e[Math.min(n - 1, j + 4)] - e[j]) / (4 * step)));
    const avg = (e[i + L] - e[i]) / (L * step);
    if (maxG < 0.035 && Math.abs(avg) < 0.015) cand.push({ a: i, b: i + L, score: maxG + Math.abs(avg) });
  }
  cand.sort((x, y) => x.score - y.score);
  const gap = Math.max(4000, route.total / (want + 1) * 0.6);
  for (const c of cand) {
    if (out.length >= want) break;
    const d0 = c.a * step, d1 = c.b * step;
    if (avoid.some(([s, t]) => d1 > s - 800 && d0 < t + 800)) continue;
    if (out.some((o) => Math.abs(o.a * step - d0) < gap)) continue;
    out.push(c);
  }
  return out;
}

function findSegments(route) {
  const e = smoothEle(route), step = route.step;
  let climbs = findClimbs(route, e).sort((x, y) => y.gain * y.avg - x.gain * x.avg).slice(0, Math.max(1, Math.min(5, Math.round(route.total / 20000))));
  climbs = climbs.filter((c) => c.a * step > 100).sort((x, y) => x.a - y.a);
  const sprints = findSprints(route, e, climbs.map((c) => [c.a * step, c.b * step]), Math.max(1, Math.min(3, Math.round(route.total / 35000))));
  const segs = [];
  climbs.forEach((c, k) => segs.push({ id: 'kom' + (k + 1), type: 'kom', name: `Premia górska ${k + 1}`, start: Math.round(c.a * step), end: Math.round(c.b * step),
    len: Math.round(c.len), gain: Math.round(c.gain), avg: Math.round(c.avg * 1000) / 10 }));
  sprints.sort((x, y) => x.a - y.a).forEach((c, k) => segs.push({ id: 'spr' + (k + 1), type: 'sprint', name: `Lotna premia ${k + 1}`,
    start: Math.round(c.a * step), end: Math.round(c.b * step), len: Math.round((c.b - c.a) * step), gain: 0, avg: 0 }));
  return segs.sort((x, y) => x.start - y.start);
}

// ---- timing (server side) ----
const fmt = (ms) => { const s = ms / 1000; return s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : s.toFixed(1) + ' s'; };

/** Advance segment timing for one rider; returns a finished result or null. */
function track(room, route, p, now) {
  const segs = route.segments || [];
  const abs = p.lap * route.total + p.dist;
  const prev = p.segPrev;
  p.segPrev = abs;
  if (prev === undefined) return null;
  const moved = abs - prev;
  // teleport / jump / reset: forget any segment in progress
  if (moved < -1 || moved > Math.max(60, (p.speed || 0) * 2 + 40)) { p.seg = null; return null; }
  if (moved <= 0) return null;
  const at = (mark) => now - ((abs - mark) / Math.max(0.5, p.speed || moved * 4)) * 1000;
  let done = null;
  for (const lap of new Set([Math.floor(prev / route.total), p.lap])) {
    for (const s of segs) {
      const a = lap * route.total + s.start, b = lap * route.total + s.end;
      if (prev < a && abs >= a && !p.test) p.seg = { id: s.id, t0: at(a), lap };
      if (p.seg && p.seg.id === s.id && p.seg.lap === lap && prev < b && abs >= b) {
        done = { seg: s, time: Math.max(1000, at(b) - p.seg.t0) };
        p.seg = null;
      }
    }
  }
  if (!done) return null;
  room.results ||= {};
  const tab = (room.results[done.seg.id] ||= []);
  const old = tab.find((r) => r.id === p.id);
  const pb = !old || done.time < old.time;
  if (pb) {
    if (old) old.time = done.time; else tab.push({ id: p.id, name: p.name, color: p.color, bot: !!p.bot, time: done.time });
    tab.sort((x, y) => x.time - y.time);
  }
  const rank = tab.findIndex((r) => r.id === p.id) + 1;
  return { segId: done.seg.id, name: done.seg.name, type: done.seg.type, riderId: p.id, rider: p.name, time: done.time, timeTxt: fmt(done.time), rank, pb, board: tab.slice(0, 10) };
}

module.exports = { findSegments, track, fmt };
