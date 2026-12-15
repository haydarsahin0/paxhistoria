// Küçük SVG grafik bileşenleri
import { esc, fmt, clamp, sum } from '../util.js';

// Meclis yarım dairesi. groups: [{id, color, seats, label}]
export function hemicycle(groups, total, { width = 360, majority = null } = {}) {
  total = total || sum(groups.map(g => g.seats));
  if (!total) return '<div class="muted">Sandalye yok</div>';
  const R = width / 2 - 6, r0 = R * 0.38;
  let rows = 1;
  while (true) {
    let cap = 0;
    for (let i = 0; i < rows; i++) { const rr = r0 + (R - r0) * (i + 0.5) / rows; cap += Math.floor(Math.PI * rr / ((R - r0) / rows * 1.05)); }
    if (cap >= total || rows > 40) break; rows++;
  }
  const rowR = [], rowCap = [];
  let cap = 0;
  for (let i = 0; i < rows; i++) { const rr = r0 + (R - r0) * (i + 0.5) / rows; rowR.push(rr); const c = Math.floor(Math.PI * rr / ((R - r0) / rows * 1.05)); rowCap.push(c); cap += c; }
  const counts = rowCap.map(c => Math.round(c / cap * total));
  let diff = total - sum(counts); let i = rows - 1;
  while (diff !== 0) { counts[i] += Math.sign(diff); diff -= Math.sign(diff); i = (i - 1 + rows) % rows; }
  const seats = [];
  rowR.forEach((rr, ri) => { const n = counts[ri]; for (let k = 0; k < n; k++) { const a = Math.PI - (n === 1 ? Math.PI / 2 : Math.PI * k / (n - 1)); seats.push({ a, x: width / 2 + rr * Math.cos(a), y: R + 4 - rr * Math.sin(a) }); } });
  seats.sort((p, q) => q.a - p.a);
  const dot = (R - r0) / rows * 0.36;
  let idx = 0, html = '';
  for (const g of groups) for (let k = 0; k < g.seats && idx < seats.length; k++, idx++) html += `<circle cx="${seats[idx].x.toFixed(1)}" cy="${seats[idx].y.toFixed(1)}" r="${dot.toFixed(2)}" fill="${g.color}"><title>${esc(g.label)}: ${g.seats}</title></circle>`;
  for (; idx < seats.length; idx++) html += `<circle cx="${seats[idx].x.toFixed(1)}" cy="${seats[idx].y.toFixed(1)}" r="${dot.toFixed(2)}" fill="#cdbf9f"/>`;
  const maj = majority ? `<text x="${width / 2}" y="${R - 4}" text-anchor="middle" class="hemi-total">${total}</text><text x="${width / 2}" y="${R + 2}" dy="8" text-anchor="middle" class="hemi-maj">çoğunluk ${majority}</text>` : '';
  return `<svg class="hemicycle" viewBox="0 0 ${width} ${R + 12}">${html}${maj}</svg>`;
}

export function donut(items, { size = 120, hole = 0.6 } = {}) {
  const tot = sum(items.map(i => i.value)) || 1;
  let a0 = -Math.PI / 2, html = '';
  const R = size / 2, r = R * hole;
  for (const it of items) {
    const a1 = a0 + it.value / tot * Math.PI * 2;
    if (it.value / tot > 0.999) { html += `<circle cx="${R}" cy="${R}" r="${(R + r) / 2}" fill="none" stroke="${it.color}" stroke-width="${R - r}"/>`; break; }
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a, rad) => `${(R + rad * Math.cos(a)).toFixed(2)},${(R + rad * Math.sin(a)).toFixed(2)}`;
    html += `<path d="M${p(a0, R)}A${R},${R} 0 ${large} 1 ${p(a1, R)}L${p(a1, r)}A${r},${r} 0 ${large} 0 ${p(a0, r)}Z" fill="${it.color}"><title>${esc(it.label)}: %${fmt(it.value / tot * 100)}</title></path>`;
    a0 = a1;
  }
  return `<svg class="donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${html}</svg>`;
}

export function legend(items, total = null) {
  const tot = total ?? (sum(items.map(i => i.value)) || 1);
  return `<div class="legend">${items.map(i => `<div class="lg"><i style="background:${i.color}"></i><span>${esc(i.label)}</span><b>%${fmt(i.value / tot * 100)}</b></div>`).join('')}</div>`;
}

export function bars(items, { max = null, unit = '%', digits = 1, colorFn = null } = {}) {
  const m = max ?? Math.max(...items.map(i => i.value), 1);
  return `<div class="bars">${items.map(i => `<div class="bar-row"><span class="bl">${i.icon ? i.icon + ' ' : ''}${esc(i.label)}</span><span class="bt"><span class="bf" style="width:${clamp(i.value / m * 100, 0, 100)}%;background:${colorFn ? colorFn(i) : (i.color || 'var(--accent)')}"></span></span><span class="bv">${unit === '%' ? '%' : ''}${fmt(i.value, digits)}${unit !== '%' ? unit : ''}</span>${i.extra ? `<span class="bx">${i.extra}</span>` : ''}</div>`).join('')}</div>`;
}

export function satColor(v) {
  return v >= 60 ? '#2e6b45' : v >= 48 ? '#5f8a33' : v >= 38 ? '#a7780f' : v >= 28 ? '#c0581c' : '#a3271e';
}

// Anket geçmişi çizgi grafiği. series: [{id,color,label}], history: [{t, polls}]
export function lineChart(history, series, { width = 340, height = 150, key = 'polls', yMax = null } = {}) {
  if (history.length < 2) return '<div class="muted small">Grafik için en az 2 ay gerekiyor.</div>';
  const vals = history.flatMap(h => series.map(s => (h[key]?.[s.id]) ?? 0));
  const ymax = yMax ?? Math.max(5, Math.ceil(Math.max(...vals) / 5) * 5);
  const pad = 22, w = width - pad - 6, hh = height - 18;
  const X = (i) => pad + i / (history.length - 1) * w, Y = (v) => 4 + (1 - v / ymax) * (hh - 4);
  let grid = '';
  for (let v = 0; v <= ymax; v += ymax > 30 ? 10 : 5) grid += `<line x1="${pad}" x2="${width - 6}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pad - 4}" y="${Y(v) + 3}" text-anchor="end" class="ax">${v}</text>`;
  const lines = series.map(s => `<polyline fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round" points="${history.map((h, i) => `${X(i).toFixed(1)},${Y(h[key]?.[s.id] ?? 0).toFixed(1)}`).join(' ')}"><title>${esc(s.label)}</title></polyline>`).join('');
  return `<svg class="linechart" viewBox="0 0 ${width} ${height}">${grid}${lines}</svg>`;
}

export function compass(parties, playerId, size = 220) {
  const P = (v) => size / 2 + v * (size / 2 - 16);
  const placed = [];
  const pts = parties.map(p => ({ p, x: P(p.econ), y: P(-p.social) }));
  for (const q of pts) placed.push({ x: q.x - 6, y: q.y - 6, w: 12, h: 12 });
  const hit = (b) => b.x < 2 || b.x + b.w > size - 2 || b.y < 2 || b.y + b.h > size - 2 || placed.some(o => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  const labels = pts.sort((a, b) => (b.p.id === playerId) - (a.p.id === playerId)).map(q => {
    const w = q.p.short.length * 5.2 + 2, h = 9;
    const cands = [[0, -9], [0, 15], [w / 2 + 8, 3], [-w / 2 - 8, 3], [0, -18], [0, 24], [w / 2 + 8, -8], [-w / 2 - 8, -8], [w / 2 + 8, 13], [-w / 2 - 8, 13]];
    let pos = cands[0];
    for (const c of cands) { const b = { x: q.x + c[0] - w / 2, y: q.y + c[1] - h + 2, w, h }; if (!hit(b)) { pos = c; break; } }
    placed.push({ x: q.x + pos[0] - w / 2, y: q.y + pos[1] - h + 2, w, h });
    return `<text x="${(q.x + pos[0]).toFixed(1)}" y="${(q.y + pos[1]).toFixed(1)}" text-anchor="middle" class="cp-lab">${esc(q.p.short)}</text>`;
  }).join('');
  const dots = pts.map(({ p, x, y }) => `<circle cx="${x}" cy="${y}" r="${p.id === playerId ? 7 : 5}" fill="${p.color}" stroke="#1b1711" stroke-width="${p.id === playerId ? 2.2 : .8}"><title>${esc(p.name || p.short)}</title></circle>${p.id === playerId ? `<circle cx="${x}" cy="${y}" r="11" fill="none" stroke="#a3271e" stroke-dasharray="2 2"/>` : ''}`).join('');
  let grid = ''; for (let k = 1; k < 8; k++) { const g = size * k / 8; grid += `<line x1="${g}" y1="0" x2="${g}" y2="${size}" class="cp-grid"/><line x1="0" y1="${g}" x2="${size}" y2="${g}" class="cp-grid"/>`; }
  return `<svg class="compass" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" class="cp-bg"/>${grid}<line x1="${size / 2}" y1="0" x2="${size / 2}" y2="${size}" class="cp-ax"/><line x1="0" y1="${size / 2}" x2="${size}" y2="${size / 2}" class="cp-ax"/>
  <text x="6" y="${size / 2 + 11}" class="cp-t">Sol</text><text x="${size - 6}" y="${size / 2 + 11}" text-anchor="end" class="cp-t">Sağ</text><text x="${size / 2}" y="10" text-anchor="middle" class="cp-t">Muhafazakâr</text><text x="${size / 2}" y="${size - 4}" text-anchor="middle" class="cp-t">Özgürlükçü</text>${dots}${labels}</svg>`;
}

export function gauge(value, label, { color = null } = {}) {
  const v = clamp(value, 0, 100), a = Math.PI * (1 - v / 100);
  const x = 60 + 46 * Math.cos(a), y = 58 - 46 * Math.sin(a);
  const c = color || satColor(v);
  let ticks = ''; for (let k = 0; k <= 10; k++) { const t = Math.PI * (1 - k / 10); ticks += `<line x1="${(60 + 52 * Math.cos(t)).toFixed(1)}" y1="${(58 - 52 * Math.sin(t)).toFixed(1)}" x2="${(60 + (k % 5 ? 55 : 57) * Math.cos(t)).toFixed(1)}" y2="${(58 - (k % 5 ? 55 : 57) * Math.sin(t)).toFixed(1)}" class="g-tick"/>`; }
  return `<svg class="gauge" viewBox="0 0 120 70">${ticks}<path d="M14,58A46,46 0 0 1 106,58" class="g-bg"/><path d="M14,58A46,46 0 0 1 ${x.toFixed(1)},${y.toFixed(1)}" stroke="${c}" class="g-fg"/><text x="60" y="54" text-anchor="middle" class="g-v">%${fmt(v, 0)}</text><text x="60" y="68" text-anchor="middle" class="g-l">${esc(label)}</text></svg>`;
}
