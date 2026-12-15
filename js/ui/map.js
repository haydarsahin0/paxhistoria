// Dünya haritası: ülkeler → il/eyalet → ilçe. Sürükle/yakınlaştır (fare, tekerlek, dokunmatik sıkıştırma).
import { clamp, hashColor, mix, scaleColor, esc } from '../util.js';
import { regionalShares, districtShares, regionApproval, partyById } from '../sim/engine.js';
import { OCC } from '../data/common.js';
import { gbDistrictOf } from '../data/gb.js';
import { flagSrc } from './icons.js';

// Atlas paleti
export const RAMP = ['#f2e8cf', '#e6cf95', '#d4a35a', '#b06a33', '#7a3320', '#4a1c14'];
export const APPROVAL_RAMP = ['#8e2a22', '#c7643a', '#e9d6a2', '#8fae6c', '#2f6a4a'];
const PAPER = '#efe5cb';
const ATLAS = ['#dcc9a0', '#cfd2a8', '#e0bfa4', '#c3cdb4', '#e3d19a', '#d3bfae', '#c9bf9a', '#d8c4b8', '#bfcaa9', '#e6cdb0'];
const atlasColor = (id) => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return ATLAS[h % ATLAS.length]; };
const lead = (color, margin) => mix(PAPER, color, clamp(0.3 + margin / 28, 0.3, 1));

const NS = 'http://www.w3.org/2000/svg';
const W = 2000;
const mercY = (lat) => (1 - Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI / 180) / 2)) / Math.PI) / 2 * W;
const Y0 = mercY(84);
export const project = (lon, lat) => [(lon + 180) / 360 * W, mercY(lat) - Y0];

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function parseRings(d) {
  return d.split('M').filter(Boolean).map(s => s.replace('Z', '').split('L').map(p => p.split(',').map(Number)));
}
function bboxOfD(d) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)) { const x = +m[1], y = +m[2]; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function pointInRings(x, y, rings) {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function areaOfRings(rings) {
  let a = 0;
  for (const r of rings) { let s = 0; for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; s += x1 * y2 - x2 * y1; } a += Math.abs(s) / 2; }
  return a;
}

// Yatay/dikey kirişler: (x,y) noktasından halkanın kenarlarına uzaklık
function chord(ring, x, y, vertical) {
  let lo = -Infinity, hi = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    let [ax, ay] = ring[j], [bx, by] = ring[i];
    if (vertical) { [ax, ay] = [ay, ax]; [bx, by] = [by, bx]; }
    const px = vertical ? y : x, py = vertical ? x : y;
    if ((ay > py) === (by > py)) continue;
    const ix = ax + (py - ay) / (by - ay) * (bx - ax);
    if (ix < px) { if (ix > lo) lo = ix; } else if (ix < hi) hi = ix;
  }
  const c = vertical ? y : x;
  return Math.min(c - lo, hi - c);
}
// Ülke adı için sınırlar içindeki en geniş yatay alan
function labelSpot(d, lx, ly) {
  const rings = parseRings(d);
  let main = rings[0], best = -1;
  for (const r of rings) { const a = areaOfRings([r]); if (a > best) { best = a; main = r; } }
  if (!main || main.length < 3) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of main) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const cands = [[lx, ly]];
  const N = 9;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) cands.push([x0 + (x1 - x0) * i / N, y0 + (y1 - y0) * j / N]);
  let top = null;
  for (const [x, y] of cands) {
    if (!pointInRings(x, y, [main])) continue;
    const hw = chord(main, x, y, false), vh = chord(main, x, y, true);
    if (!isFinite(hw) || !isFinite(vh)) continue;
    // geniş ve yeterince yüksek yer; yazının ortası bu nokta
    const score = Math.min(hw, vh * 4) + (x === lx && y === ly ? 0.05 * hw : 0);
    if (!top || score > top.score) top = { x, y, hw, vh, score };
  }
  return top;
}

export class GameMap {
  constructor(container, { onSelect, onHover } = {}) {
    this.c = container; this.onSelect = onSelect; this.onHover = onHover;
    this.mode = 'party'; this.sub = 'retired'; this.worldMode = 'political';
    // GPU katmanı: hareket sırasında yalnızca bu katman dönüştürülür, SVG yeniden çizilmez
    this.layer = document.createElement('div'); this.layer.className = 'map-layer'; container.appendChild(this.layer);
    this.svg = el('svg', { class: 'map-svg', preserveAspectRatio: 'xMidYMid meet' }, this.layer);
    const defs = el('defs', {}, this.svg);
    defs.innerHTML = `
      <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#e3d6b6"/><line x1="0" y1="0" x2="0" y2="4" stroke="#9c8b68" stroke-width="1"/></pattern>
      <pattern id="warhatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="6" height="6" fill="#d9a48c"/><line x1="0" y1="0" x2="0" y2="6" stroke="#8e2a22" stroke-width="2.2"/></pattern>
      <pattern id="annexhatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="${PAPER}"/><line x1="0" y1="0" x2="0" y2="5" stroke="#b9a57a" stroke-width="1.2"/></pattern>`;
    this.H = 1336.2;
    el('rect', { x: -2000, y: -2000, width: 6000, height: 6000, fill: 'transparent' }, this.svg);
    this.gGrat = el('g', { class: 'graticule' }, this.svg);
    this.gCoast = el('g', { class: 'coast' }, this.svg);
    this.gCountries = el('g', { class: 'countries' }, this.svg);
    this.gOcc = el('g', { class: 'occ' }, this.svg);
    this.gAdm1 = el('g', { class: 'adm1' }, this.svg);
    this.gAdm2 = el('g', { class: 'adm2' }, this.svg);
    this.gAdm1Lines = el('g', { class: 'adm1-lines' }, this.svg);
    this.gBorder = el('g', { class: 'border' }, this.svg);
    this.gWarM = el('g', { class: 'war-marks' }, this.svg);
    this.gSel = el('g', { class: 'selection' }, this.svg);
    this.gLabels = el('g', { class: 'labels' }, this.svg);
    this.gLabC = el('g', { class: 'lab-c' }, this.gLabels);
    this.gLab1 = el('g', { class: 'lab-1' }, this.gLabels);
    this.gLab2 = el('g', { class: 'lab-2' }, this.gLabels);
    this.vb = { x: 0, y: 0, w: W, h: this.H };
    this.drawGraticule();
    this.bindEvents();
    new ResizeObserver(() => this.applyVB()).observe(container);
  }

  drawGraticule() {
    let d = '';
    for (let lon = -180; lon <= 180; lon += 15) { const [x] = project(lon, 0); d += `M${x},0L${x},${this.H}`; }
    for (let lat = -60; lat <= 80; lat += 15) { const [, y] = project(0, lat); d += `M0,${y}L${W},${y}`; }
    el('path', { d }, this.gGrat);
  }

  setWorld(world) {
    this.world = world; this.H = world.H;
    this.countryEls = {};
    const frag = document.createDocumentFragment();
    for (const c of world.countries) {
      const p = el('path', { d: c.d, class: 'country', 'data-c': c.id });
      this.countryEls[c.id] = p; frag.appendChild(p);
    }
    this.gCountries.appendChild(frag);
    const all = world.countries.map(c => c.d).join('');
    for (const k of ['c3', 'c2', 'c1']) el('path', { d: all, class: k }, this.gCoast);
    const lf = document.createDocumentFragment();
    this.cLabs = [];
    for (const c of world.countries.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0))) {
      const sp = labelSpot(c.d, c.lx, c.ly);
      if (!sp) continue;
      const t = el('text', { x: sp.x, y: sp.y, dy: '0.35em', class: 'lab country-lab' });
      t.textContent = c.name; lf.appendChild(t);
      // büyük harf + harf aralığı ≈ 0.8em/karakter
      this.cLabs.push({ t, id: c.id, w: sp.hw * 2, h: sp.vh * 2, n: [...c.name].length * 0.8 + 0.4, cap: (c.pop || 0) > 25e6 ? 13 : (c.pop || 0) > 4e6 ? 11.5 : 10, shown: null, fs: 0 });
    }
    this.gLabC.appendChild(lf);
  }

  async loadCountry(sc, a3, { localAdm2 = true } = {}) {
    this.sc = sc; this.a3 = a3;
    for (const g of [this.gAdm1, this.gAdm2, this.gAdm1Lines, this.gBorder, this.gLab1, this.gLab2, this.gSel]) g.innerHTML = '';
    this.adm1 = []; this.adm2 = []; this.adm1Els = {}; this.adm2Els = {};
    const res = await fetch(`assets/admin1/${a3}.json`).then(r => r.ok ? r.json() : { regions: [] }).catch(() => ({ regions: [] }));
    this.adm1 = res.regions;
    const frag = document.createDocumentFragment(), lines = document.createDocumentFragment(), labs = document.createDocumentFragment();
    for (const f of this.adm1) {
      f.district = this.districtOf(f);
      const p = el('path', { d: f.d, class: 'a1', 'data-a1': f.id });
      this.adm1Els[f.id] = p; frag.appendChild(p);
      lines.appendChild(el('path', { d: f.d }));
      const t = el('text', { x: f.lx, y: f.ly, class: 'lab a1-lab' });
      t.textContent = sc.regions[f.district]?.name && sc.districtOf !== 'gb' ? sc.regions[f.district].name : (f.tr || f.name);
      t._rw = bboxOfD(f.d).w; t._need = t.textContent.length * 7.4 + 6;
      labs.appendChild(t);
    }
    this.gAdm1.appendChild(frag); this.gAdm1Lines.appendChild(lines); this.gLab1.appendChild(labs); this._lk = 0;
    const cd = this.countryEls[a3]?.getAttribute('d');
    if (cd) { el('path', { d: cd, class: 'player-border outer' }, this.gBorder); el('path', { d: cd, class: 'player-border' }, this.gBorder); this.bbox = bboxOfD(cd); }
    else if (this.adm1.length) this.bbox = bboxOfD(this.adm1.map(f => f.d).join(''));
    this.countryEls[a3]?.classList.add('is-player');
    this.loadAdm2(a3, localAdm2);
  }

  districtOf(f) {
    if (this.sc.districtOf === 'gb') return gbDistrictOf(f);
    return f.id;
  }

  async loadAdm2(a3, local) {
    let regions = null;
    try {
      if (local) { const r = await fetch(`assets/adm2/${a3}.json`); if (r.ok) regions = (await r.json()).regions; }
      if (!regions) regions = await this.fetchGeoBoundaries(a3);
    } catch (e) { console.warn('İlçe sınırları yüklenemedi', e); regions = []; }
    if (this.a3 !== a3 || !regions?.length) return;
    // il başına kentleşme tahmini (küçük alan = kentsel)
    const byParent = {};
    for (const d of regions) (byParent[d.p] = byParent[d.p] || []).push(d);
    for (const list of Object.values(byParent)) {
      const logs = list.map(d => Math.log(Math.max(1e-6, d.a)));
      const m = logs.reduce((a, b) => a + b, 0) / logs.length;
      const sd = Math.sqrt(logs.reduce((a, b) => a + (b - m) ** 2, 0) / logs.length) || 1;
      list.forEach((d, i) => { d.ud = clamp(-(logs[i] - m) / sd * 0.16, -0.45, 0.35); });
      const w = list.map(d => Math.exp(d.ud * 3) * Math.pow(Math.max(1e-6, d.a), 0.35));
      const ws = w.reduce((a, b) => a + b, 0);
      list.forEach((d, i) => { d.popShare = w[i] / ws; });
    }
    this.adm2 = regions;
    const frag = document.createDocumentFragment(), labs = document.createDocumentFragment();
    const a1ById = Object.fromEntries(this.adm1.map(f => [f.id, f]));
    for (const d of regions) {
      d.district = a1ById[d.p] ? a1ById[d.p].district : d.p;
      const p = el('path', { d: d.d, class: 'a2', 'data-a2': d.id });
      this.adm2Els[d.id] = p; frag.appendChild(p);
      const t = el('text', { x: d.lx, y: d.ly, class: 'lab a2-lab' });
      t.textContent = d.name; t._rw = bboxOfD(d.d).w; t._need = d.name.length * 5.4 + 4; labs.appendChild(t);
    }
    this.gAdm2.appendChild(frag); this.gLab2.appendChild(labs); this._lk = 0; this.applyVB();
    if (this.state) this.update(this.state);
    this.applyVB();
  }

  async fetchGeoBoundaries(a3) {
    const url = `https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/${a3}/ADM2/geoBoundaries-${a3}-ADM2_simplified.geojson`;
    const j = await fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    const a1Rings = this.adm1.map(f => ({ id: f.id, rings: parseRings(f.d), lx: f.lx, ly: f.ly }));
    const out = [];
    let i = 0;
    for (const f of j.features || []) {
      const g = f.geometry; if (!g) continue;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      const rings = [];
      for (const poly of polys) for (const ring of poly) {
        const step = ring.length > 400 ? Math.ceil(ring.length / 400) : 1;
        const r = [];
        for (let k = 0; k < ring.length; k += step) { const [x, y] = project(ring[k][0], ring[k][1]); r.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]); }
        if (r.length >= 3) rings.push(r);
      }
      if (!rings.length) continue;
      let sx = 0, sy = 0, n = 0;
      for (const r of rings) for (const [x, y] of r) { sx += x; sy += y; n++; }
      const cx = sx / n, cy = sy / n;
      let parent = a1Rings.find(a => pointInRings(cx, cy, a.rings));
      if (!parent) parent = a1Rings.reduce((best, a) => !best || (a.lx - cx) ** 2 + (a.ly - cy) ** 2 < (best.lx - cx) ** 2 + (best.ly - cy) ** 2 ? a : best, null);
      out.push({ id: 'g' + (i++), name: f.properties?.shapeName || '?', p: parent?.id, lx: cx, ly: cy, a: areaOfRings(rings), d: rings.map(r => 'M' + r.map(p => p.join(',')).join('L') + 'Z').join('') });
    }
    return out;
  }

  // ───────── renklendirme ─────────
  setMode(mode, sub) { this.mode = mode; if (sub) this.sub = sub; if (this.state) this.update(this.state); }
  setWorldMode(m) { this.worldMode = m; if (this.state) this.update(this.state); }

  regionValue(state, rid, r, shares) {
    const m = this.mode;
    if (m === 'party' || m === 'election') {
      const sh = m === 'election' && state.elections[0] ? (state.elections[0].president?.regional?.[rid] || state.elections[0].regional[rid]) : shares[rid];
      if (!sh) return { color: '#cfc2a3' };
      const sorted = Object.entries(sh).filter(([k]) => k !== '_others').sort((a, b) => b[1] - a[1]);
      if (!sorted.length) return { color: '#cfc2a3' };
      const [win, v] = sorted[0], margin = v - (sorted[1]?.[1] || 0);
      const p = partyById(state, win);
      return { color: lead(p?.color || '#888', margin), sh };
    }
    if (m === 'religion' || m === 'ethnic') {
      const key = m === 'religion' ? 'rel' : 'eth';
      const list = m === 'religion' ? state.sc.religions : state.sc.ethnics;
      const sorted = Object.entries(r[key]).sort((a, b) => b[1] - a[1]);
      const g = list.find(x => x.id === sorted[0][0]);
      return { color: mix(PAPER, g?.color || '#888', clamp((sorted[0][1] - 30) / 60, 0.25, 1)) };
    }
    if (m === 'occupation') return { color: scaleColor((r.occ[this.sub] || 0) / (Math.max(...Object.values(state.sc.regions).map(x => x.occ[this.sub] || 0)) || 1)) };
    if (m === 'approval') return { color: scaleColor(clamp((regionApproval(state, r) - 25) / 40, 0, 1), APPROVAL_RAMP) };
    if (m === 'org') return { color: scaleColor(clamp((state.org?.[rid] ?? 0) / 80, 0, 1), ['#efe5cb', '#d8c99c', '#a9a46a', '#6e8a4f', '#3c6440', '#1f3d2b']) };
    if (m === 'income') return { color: scaleColor(clamp((r.income - 0.5) / 1.1, 0, 1)) };
    if (m === 'urban') return { color: scaleColor(clamp(r.urban ?? .5, 0, 1)) };
    if (m === 'education') return { color: scaleColor(clamp((r.edu?.uni || 0) / 50, 0, 1)) };
    if (m === 'age') return { color: scaleColor(clamp(((r.age?.a65 || 10) - 5) / 20, 0, 1)) };
    if (m === 'population') {
      const f = this.adm1.filter(a => a.district === rid);
      const area = f.reduce((s, a) => s + areaOfRings(parseRings(a.d)), 0) || 1;
      return { color: scaleColor(clamp(Math.log10(r.pop / area * 1000 + 1) / 3.2, 0, 1)) };
    }
    return { color: '#cfc2a3' };
  }

  update(state) {
    this.state = state;
    if (!this.world) return;
    const me = state.sc.id;
    const W = state.W;
    let maxTen = null;
    if (this.worldMode === 'conflict' && W) { maxTen = {}; for (const [k, v] of Object.entries(W.ten)) for (const c of k.split('|')) maxTen[c] = Math.max(maxTen[c] || 0, v); }
    for (const [id, p] of Object.entries(this.countryEls)) {
      if (id === me) { p.style.fill = PAPER; continue; }
      const own = W?.owner[id];
      if (own) { p.style.fill = own === me ? 'url(#annexhatch)' : atlasColor(own); p.classList.add('absorbed'); continue; }
      p.classList.remove('absorbed');
      if (maxTen) {
        const war = W.wars.some(w => w.kind === 'inter' && (w.a === id || w.b === id)) || state.wars?.some(w => w.c === id);
        const civ = W.wars.some(w => w.kind === 'civil' && w.b === id);
        p.style.fill = war ? '#a3342a' : civ ? '#c8743a' : W.crises.some(c => c.a === id || c.b === id) ? '#d89a45' : mix('#e2d8bf', '#c9a44c', clamp(((maxTen[id] || 0) - 15) / 70, 0, 1));
        continue;
      }
      if (state.annexed?.some(x => x.c === id)) { p.style.fill = 'url(#annexhatch)'; continue; }
      if (state.wars?.some(w => w.c === id)) { p.style.fill = 'url(#warhatch)'; continue; }
      if (state.puppets?.some(x => x.c === id)) { p.style.fill = mix(PAPER, '#c79c3e', 0.55); continue; }
      if (this.worldMode === 'diplomacy') {
        const r = state.relations[id] ?? 0;
        p.style.fill = r >= 0 ? mix('#d9cdb0', '#3f7a4f', r / 100) : mix('#d9cdb0', '#9e2b25', -r / 100);
      } else p.style.fill = W?.c[id]?.puppetOf ? mix(atlasColor(id), atlasColor(W.c[id].puppetOf), 0.55) : atlasColor(id);
    }
    this.drawConflicts(state);
    if (!this.adm1?.length) return;
    const shares = (this.mode === 'party') ? regionalShares(state) : null;
    this._shares = shares;
    const cacheVals = {};
    for (const f of this.adm1) {
      const rid = f.district, r = state.sc.regions[rid];
      if (!r) { this.adm1Els[f.id].style.fill = 'url(#hatch)'; continue; }
      cacheVals[rid] = cacheVals[rid] || this.regionValue(state, rid, r, shares);
      this.adm1Els[f.id].style.fill = cacheVals[rid].color;
    }
    for (const d of this.adm2) {
      const rid = d.district, r = state.sc.regions[rid];
      const pEl = this.adm2Els[d.id];
      if (!r || !pEl) continue;
      const base = cacheVals[rid] || this.regionValue(state, rid, r, shares);
      if ((this.mode === 'party' || this.mode === 'election') && base.sh) {
        const sh = districtShares(state, base.sh, rid, d.ud || 0);
        const sorted = Object.entries(sh).filter(([k]) => k !== '_others').sort((a, b) => b[1] - a[1]);
        const p = partyById(state, sorted[0][0]);
        pEl.style.fill = lead(p?.color || '#888', sorted[0][1] - (sorted[1]?.[1] || 0));
      } else if (this.mode === 'urban') pEl.style.fill = scaleColor(clamp((r.urban ?? .5) + (d.ud || 0), 0, 1));
      else pEl.style.fill = base.color;
    }
  }

  // Bir ilçenin tahmini verileri
  districtInfo(state, d) {
    const r = state.sc.regions[d.district];
    if (!r) return null;
    const shares = this._shares || regionalShares(state);
    return { region: r, pop: r.pop * (d.popShare || 0.1), urban: clamp((r.urban ?? .6) + (d.ud || 0), 0.02, 1), shares: districtShares(state, shares[d.district], d.district, d.ud || 0) };
  }

  select(kind, id) {
    this.gSel.innerHTML = '';
    let d = null;
    if (kind === 'a1') d = this.adm1Els[id]?.getAttribute('d');
    if (kind === 'a2') d = this.adm2Els[id]?.getAttribute('d');
    if (kind === 'country') d = this.countryEls[id]?.getAttribute('d');
    if (d) { el('path', { d, class: 'sel-outline' }, this.gSel); el('path', { d, class: 'sel-outline inner' }, this.gSel); }
  }

  // ───────── görünüm ─────────
  // Hareket sırasında: yalnızca CSS dönüşümü (GPU), bırakınca gerçek çizim
  rect() { const r = this.c.getBoundingClientRect(); return r.width ? r : { left: 0, top: 0, width: 1, height: 1 }; }
  kOf(vb, rect) { return Math.min(rect.width / vb.w, rect.height / vb.h) || 1; }
  preview(commitIn = 160) {
    const c = this._cvb; if (!c) return this.applyVB();
    const rect = this.rect();
    const k0 = this.kOf(c, rect), k1 = this.kOf(this.vb, rect);
    const off0x = (rect.width - c.w * k0) / 2, off0y = (rect.height - c.h * k0) / 2;
    const off1x = (rect.width - this.vb.w * k1) / 2, off1y = (rect.height - this.vb.h * k1) / 2;
    const sc = k1 / k0;
    const tx = off1x - sc * off0x + (c.x - this.vb.x) * k1, ty = off1y - sc * off0y + (c.y - this.vb.y) * k1;
    this.layer.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${sc})`;
    this.svg.classList.add('moving');
    clearTimeout(this._ct);
    if (commitIn != null) this._ct = setTimeout(() => this.applyVB(), commitIn);
  }
  // İşgal bantları (işgalcinin rengiyle, işgalci tarafa bakan kısımda) ve cephe işaretleri
  bboxOf(id) { this._bb = this._bb || {}; if (!this._bb[id]) { try { const b = this.countryEls[id]?.getBBox(); if (b && b.width) this._bb[id] = b; } catch { } } return this._bb[id]; }
  occPattern(by) {
    const id = 'occ-' + by;
    if (!this.svg.querySelector('#' + id)) {
      const defs = this.svg.querySelector('defs');
      const col = by === '_reb' ? '#8a8174' : by === this.a3 ? '#c9b98f' : atlasColor(by);
      defs.insertAdjacentHTML('beforeend', `<pattern id="${id}" class="occpat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35) scale(${this._ps || 1})"><rect width="6" height="6" fill="${mix(col, '#5a3a22', 0.22)}"/><line x1="0" y1="0" x2="0" y2="6" stroke="${by === '_reb' ? '#4a1f1a' : '#6b1f17'}" stroke-opacity=".8" stroke-width="2.2"/></pattern>`);
    }
    return `url(#${id})`;
  }
  drawConflicts(state) {
    const W = state.W, me = state.sc.id;
    if (!W) return;
    const occs = [];
    const nm = (c) => state.countryInfo[c]?.name || c;
    for (const f of W.frozen) if (!W.owner[f.of]) occs.push({ by: f.by, of: f.of, occ: f.occ, tip: `${nm(f.by)} kontrolündeki ${nm(f.of)} toprakları (%${Math.round(f.occ)}, donmuş çatışma)` });
    for (const w of W.wars) {
      if (w.kind === 'civil') occs.push({ by: '_reb', of: w.b, occ: w.occ, war: w.intensity >= 0.35, tip: `${nm(w.b)}: ${w.rebels} kontrolü %${Math.round(w.occ)}` });
      else occs.push({ by: w.a, of: w.b, occ: w.occ, war: true, tip: `${nm(w.a)}–${nm(w.b)} savaşı · işgal %${Math.round(w.occ)}${w.remote ? ' · hava saldırıları' : ''}` });
    }
    for (const w of state.wars || []) occs.push({ by: me, of: w.c, occ: w.occ || 0, war: true, tip: `${nm(me)}–${nm(w.c)} savaşı · işgal %${Math.round(w.occ || 0)}` });
    const sig = occs.map(o => `${o.by}${o.of}${Math.round(o.occ)}${o.war ? 1 : 0}`).join();
    if (sig === this._occSig) return;
    this._occSig = sig;
    this.gOcc.innerHTML = ''; this.gWarM.innerHTML = '';
    const ctr = (b) => [b.x + b.width / 2, b.y + b.height / 2];
    for (const o of occs) {
      const b = this.bboxOf(o.of); if (!b) continue;
      const c0 = ctr(b);
      let ux, uy;
      this._pt = this._pt || Object.fromEntries(this.world.countries.map(c => [c.id, [c.lx, c.ly]]));
      const p0 = this._pt[o.of] || c0, p1 = o.by !== '_reb' && o.by !== o.of && this._pt[o.by];
      if (p1) { ux = p1[0] - p0[0]; uy = p1[1] - p0[1]; }
      else { let h = 0; for (const ch of o.of) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const a = (h % 360) * Math.PI / 180; ux = Math.cos(a); uy = Math.sin(a); }
      const L = Math.hypot(ux, uy) || 1; ux /= L; uy /= L;
      const vx = -uy, vy = ux;
      // ülkenin içindeki noktaları örnekleyip işgal oranına karşılık gelen kesme çizgisini bul (alan oranı)
      const pe = this.countryEls[o.of], pr = [];
      for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) {
        const x = b.x + (i + 0.5) / 24 * b.width, y = b.y + (j + 0.5) / 24 * b.height;
        let inside = true; try { inside = pe.isPointInFill(new DOMPoint(x, y)); } catch { }
        if (inside) pr.push(x * ux + y * uy);
      }
      if (!pr.length) pr.push(c0[0] * ux + c0[1] * uy);
      pr.sort((a, b2) => a - b2);
      const q = (f) => pr[clamp(Math.floor((1 - f) * pr.length), 0, pr.length - 1)];
      const mx = pr[pr.length - 1] + 1, big = (b.width + b.height) * 2;
      const f = clamp(o.occ / 100, 0, 1);
      if (f > 0.005) {
        const t = q(f);
        const cv = c0[0] * vx + c0[1] * vy;
        const P = (a, v) => `${a * ux + v * vx},${a * uy + v * vy}`;
        const cid = 'cp-' + o.of;
        if (!this.svg.querySelector('#' + cid)) this.svg.querySelector('defs').insertAdjacentHTML('beforeend', `<clipPath id="${cid}"><path d="${this.countryEls[o.of].getAttribute('d')}"/></clipPath>`);
        const poly = el('polygon', { points: [P(t, cv - big), P(mx + big, cv - big), P(mx + big, cv + big), P(t, cv + big)].join(' '), 'clip-path': `url(#${cid})`, fill: this.occPattern(o.by) }, this.gOcc);
        el('title', {}, poly).textContent = o.tip;
      }
      if (o.war) {
        const t = q(Math.max(f, 0.03));
        const cu = c0[0] * ux + c0[1] * uy, d = t - cu;
        const m = el('text', { x: c0[0] + ux * d, y: c0[1] + uy * d, class: 'war-mark' + (o.by === '_reb' ? ' civ' : '') }, this.gWarM);
        m.textContent = '⚔'; el('title', {}, m).textContent = o.tip;
      }
    }
  }

  applyVB() {
    clearTimeout(this._ct);
    if (!(this.vb.w > 0 && this.vb.h > 0)) this.vb = this._cvb ? { ...this._cvb } : { x: 0, y: 0, w: W, h: this.H }; // güvenlik
    const { x, y, w, h } = this.vb;
    this._cvb = { ...this.vb };
    this.svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    this.layer.style.transform = '';
    this.svg.classList.remove('moving');
    this.svg.style.setProperty('--u', (1 / (Math.min(this.rect().width / w, this.rect().height / h) || 1)).toFixed(5));
    const rect = this.rect();
    const k = Math.min(rect.width / w, rect.height / h) || 1;
    this.k = k;
    const fs = (px) => `${px / k}px`;
    this.fitCountryLabels(k);
    // tarama desenleri ekranda sabit kalınlıkta görünsün
    const ps = Math.max(0.02, 1.6 / k);
    for (const [id, r] of [['warhatch', -45], ['annexhatch', 45]]) this.svg.querySelector('#' + id)?.setAttribute('patternTransform', `rotate(${r}) scale(${ps})`);
    this._ps = ps;
    for (const pt of this.svg.querySelectorAll('.occpat')) pt.setAttribute('patternTransform', `rotate(-35) scale(${ps})`);
    this.gWarM.style.fontSize = fs(this.k < 1 ? 13 : 16);
    this.gLab1.style.fontSize = fs(11);
    this.gLab2.style.fontSize = fs(9.5);
    const bw = this.bbox?.w || 100;
    const vis = (g, on) => g.classList.toggle('hidden', !on);
    const zoomCountry = w / bw;
    vis(this.gAdm2, zoomCountry < 0.75 && this.adm2.length > 0);
    vis(this.gLab2, zoomCountry < 0.6);
    vis(this.gLab1, zoomCountry < 5 && zoomCountry >= 0.3);
    this.svg.classList.toggle('z-far', w > 900);
    this.svg.classList.toggle('z-mid', w <= 900 && w > 250);
    this.svg.classList.toggle('z-near', w <= 250);
    vis(this.gLabC, true);
    // ekranda sığmayan etiketleri gizle (yalnızca yakınlaştırma değişince)
    if (!this._lk || Math.abs(k - this._lk) / this._lk > 0.04) {
      this._lk = k;
      for (const g of [this.gLab1, this.gLab2]) for (const t of g.children) if (t._rw !== undefined) t.style.display = t._rw * k >= t._need ? '' : 'none';
    }
  }

  // Ülke adları: yalnızca sınırlarının içine sığıyorsa, küçük puntoyla
  fitCountryLabels(k) {
    if (!this.cLabs) return;
    const hideOwn = this.adm1?.length && this.bbox && this.vb.w / this.bbox.w < 5;
    for (const L of this.cLabs) {
      let px = Math.min(L.cap, (L.w * k * 0.9) / L.n);
      let ok = px >= 8 && L.h * k >= px * 1.5;
      if (hideOwn && L.id === this.a3) ok = false;
      if (this.state?.W?.owner[L.id] || this.state?.annexed?.some(a => a.c === L.id)) ok = false;
      if (!ok) { if (L.shown !== false) { L.t.style.display = 'none'; L.shown = false; } continue; }
      if (L.shown !== true) { L.t.style.display = ''; L.shown = true; }
      px = Math.round(px * 2) / 2;
      if (px !== L.fs || L.k !== k) { L.fs = px; L.k = k; L.t.style.fontSize = `${px / k}px`; }
    }
  }

  focusCountry(pad = 0.06) {
    if (!this.bbox) return;
    const b = this.bbox, rect = this.c.getBoundingClientRect();
    const ins = this.insets ? this.insets() : { l: 0, r: 0, t: 0, b: 0 };
    const vw = Math.max(120, rect.width - ins.l - ins.r), vh = Math.max(120, rect.height - ins.t - ins.b);
    const bw = b.w * (1 + pad * 2), bh = b.h * (1 + pad * 2);
    const s = Math.min(vw / bw, vh / bh);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    this.animateTo({ x: cx - (ins.l + vw / 2) / s, y: cy - (ins.t + vh / 2) / s, w: rect.width / s, h: rect.height / s });
  }
  focusWorld() {
    const rect = this.c.getBoundingClientRect(); const ar = rect.width / Math.max(1, rect.height);
    let w = W, h = W / ar; if (h < this.H) { h = this.H; w = h * ar; }
    this.animateTo({ x: W / 2 - w / 2, y: this.H / 2 - h / 2, w, h });
  }
  animateTo(target, ms = 600) {
    const from = { ...this.vb }, t0 = performance.now();
    const step = (now) => {
      const t = clamp((now - t0) / ms, 0, 1), e = 1 - Math.pow(1 - t, 3); // rAF zamanı t0'dan önce olabilir
      for (const k of ['x', 'y', 'w', 'h']) this.vb[k] = from[k] + (target[k] - from[k]) * e;
      if (t < 1) { this.preview(null); requestAnimationFrame(step); } else this.applyVB();
    };
    requestAnimationFrame(step);
  }
  zoomAt(factor, cx, cy, commitIn = 280) {
    const rect = this.rect();
    const { x, y, w, h } = this.vb;
    const k = Math.min(rect.width / w, rect.height / h);
    const offX = (rect.width - w * k) / 2, offY = (rect.height - h * k) / 2;
    const px = x + (cx - rect.left - offX) / k, py = y + (cy - rect.top - offY) / k;
    const nw = clamp(w / factor, 3, W * 1.6), nh = nw * h / w;
    this.vb = { x: px - (px - x) * nw / w, y: py - (py - y) * nh / h, w: nw, h: nh };
    this.preview(commitIn);
  }

  bindEvents() {
    const s = this.svg;
    const pts = new Map();
    let last = null, moved = 0, pinch = null, raf = 0;
    const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; this.preview(null); }); };
    s.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      this.zoomAt(Math.exp(-clamp(dy, -240, 240) * 0.0015), e.clientX, e.clientY);
    }, { passive: false });
    s.addEventListener('pointerdown', (e) => {
      s.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) { last = { x: e.clientX, y: e.clientY }; moved = 0; this._downTarget = e.target; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; }
    });
    s.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse' && !this.svg.classList.contains('moving')) this.hover(e); return; }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoomAt(d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2, null); pinch.d = d; moved += 10; return;
      }
      if (pts.size === 1 && last) {
        const k = this.kOf(this.vb, this.rect());
        if (moved > 4) this.onHover?.(null);
        const dx = e.clientX - last.x, dy = e.clientY - last.y; moved += Math.abs(dx) + Math.abs(dy);
        this.vb.x -= dx / k; this.vb.y -= dy / k; last = { x: e.clientX, y: e.clientY }; schedule();
      }
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) {
        if (moved < 6 && this._downTarget) this.click(this._downTarget);
        else if (raf) { cancelAnimationFrame(raf); raf = 0; }
        if (moved >= 6) this.applyVB();
        last = null;
      } else { const p = [...pts.values()][0]; last = { x: p.x, y: p.y }; }
    };
    s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    s.addEventListener('dblclick', (e) => this.zoomAt(2, e.clientX, e.clientY));
    s.addEventListener('pointerleave', () => this.onHover?.(null));
  }
  click(t) {
    if (t.dataset.a2) { const d = this.adm2.find(x => x.id === t.dataset.a2); this.select('a2', d.id); this.onSelect?.({ kind: 'district', d }); return; }
    if (t.dataset.a1) { const f = this.adm1.find(x => x.id === t.dataset.a1); this.select('a1', f.id); this.onSelect?.({ kind: 'region', f, rid: f.district }); return; }
    if (t.dataset.c) { this.select('country', t.dataset.c); this.onSelect?.({ kind: 'country', id: t.dataset.c }); return; }
    this.gSel.innerHTML = ''; this.onSelect?.(null);
  }
  hover(e) {
    const t = e.target;
    let label = null, flag = null;
    if (t.dataset?.a2) { const d = this.adm2.find(x => x.id === t.dataset.a2); label = d && `${d.name} · ${this.state?.sc.regions[d.district]?.name || ''}`; }
    else if (t.dataset?.a1) { const f = this.adm1.find(x => x.id === t.dataset.a1); label = f && (this.state?.sc.regions[f.district]?.name || f.name) + (this.sc?.districtOf === 'gb' ? ` · ${f.name}` : ''); }
    else if (t.dataset?.c) { const c = this.world.countries.find(c => c.id === t.dataset.c); if (c) label = c.name, flag = c.iso2; }
    let extra = '';
    if (t.dataset?.c && this.state?.W) {
      const id = t.dataset.c, S = this.state, W = S.W, nm = (x) => S.countryInfo[x]?.name || x;
      const own = W.owner[id];
      const lines = [];
      if (own) lines.push(`${nm(own)} tarafından ilhak edildi`);
      for (const w of W.wars) if (w.b === id || w.a === id) lines.push(w.kind === 'civil' ? `İç savaş: ${w.rebels} (%${Math.round(w.occ)})` : `${nm(w.a)}–${nm(w.b)} savaşı · işgal %${Math.round(w.occ)}`);
      for (const f of W.frozen) if (f.of === id && !own) lines.push(`%${Math.round(f.occ)} ${nm(f.by)} kontrolünde`);
      if (W.c[id]?.puppetOf) lines.push(`${nm(W.c[id].puppetOf)} güdümünde`);
      if (lines.length) extra = `<div class="tt-sub">${lines.map(esc).join('<br>')}</div>`;
    }
    this.onHover?.(label ? { label: (flagSrc(flag) ? `<img class="tt-flag" src="${flagSrc(flag)}" alt="">` : '') + esc(label) + extra, x: e.clientX, y: e.clientY } : null);
  }
}

export { OCC };
