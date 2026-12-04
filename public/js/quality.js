// Graphics quality presets (saved per browser). Lower settings for laptops / integrated graphics.
export const PRESETS = {
  low: { label: 'Niska', pixelRatio: 1, shadows: 0, propR: 900 },
  medium: { label: 'Średnia', pixelRatio: 1.25, shadows: 1024, propR: 1200 },
  high: { label: 'Wysoka', pixelRatio: 2, shadows: 2048, propR: 1500 },
};
let level = 'medium';
try { const v = localStorage.getItem('gpxride.quality'); if (PRESETS[v]) level = v; } catch { /* default */ }
export const QUALITY = { ...PRESETS[level], level };
export function setQuality(l) {
  if (!PRESETS[l]) return;
  Object.assign(QUALITY, PRESETS[l], { level: l });
  try { localStorage.setItem('gpxride.quality', l); } catch { /* ignore */ }
}
