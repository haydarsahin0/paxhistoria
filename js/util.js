// Küçük yardımcılar
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sum = (arr) => arr.reduce((s, x) => s + x, 0);
export const round = (v, d = 1) => { const k = 10 ** d; return Math.round(v * k) / k; };
export const fmt = (v, d = 1) => (v == null || isNaN(v)) ? '—' : round(v, d).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtInt = (v) => Math.round(v).toLocaleString('tr-TR');
export const pct = (v, d = 1) => `%${fmt(v, d)}`;
export const signed = (v, d = 1) => (v > 0 ? '+' : '') + fmt(v, d);

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const tIndex = (y, m) => y * 12 + (m - 1);
export const tYear = (t) => Math.floor(t / 12);
export const tMonth = (t) => (t % 12) + 1;
export const fmtDate = (t) => `${MONTHS[t % 12]} ${Math.floor(t / 12)}`;

// Deterministik rastgele (kayıtlı oyunlarda tekrar üretilebilir)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

export function normalize(obj, total = 1) {
  const s = sum(Object.values(obj));
  const out = {};
  for (const k in obj) out[k] = s > 0 ? obj[k] / s * total : 0;
  return out;
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const initials = (s) => (s || '?').replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0]).join('').toUpperCase();

// Renk yardımcıları
export function hexToRgb(hex) {
  const m = hex.replace('#', '');
  const n = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)]);
}
export function scaleColor(t, stops = ['#f2e8cf', '#e6cf95', '#d4a35a', '#b06a33', '#7a3320', '#4a1c14']) {
  t = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(Math.floor(t), stops.length - 2);
  return mix(stops[i], stops[i + 1], t - i);
}
export function hashColor(str) {
  const h0 = hashStr(str);
  const hue = h0 % 360, sat = 28 + (h0 >> 9) % 18, lig = 42 + (h0 >> 17) % 14;
  return `hsl(${hue} ${sat}% ${lig}%)`;
}

// Basit JSON çıkarıcı (yapay zekâ yanıtları için)
export function extractJSON(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch { /* devam */ }
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch { /* devam */ } }
  const s = text.indexOf('{'), e = text.lastIndexOf('}');
  if (s >= 0 && e > s) { try { return JSON.parse(text.slice(s, e + 1)); } catch { /* yok */ } }
  return null;
}

export function debounce(fn, ms) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// Türkçe ek: özel isimlere kesme işaretiyle hâl eki ekler. k: 'de' (bulunma), 'den' (ayrılma), 'e' (yönelme), 'i' (belirtme), 'in' (tamlayan)
const VOW = 'aıoueiöüAIOUEİÖÜ', HARD = 'fstkçşhpFSTKÇŞHP';
export function ek(name, k) {
  if (!name) return '';
  const w = String(name).trim(), last = w.split(/\s+/).pop().replace(/[^A-Za-zÇĞİÖŞÜçğıöşüâîûÂÎÛ]/g, '');
  const lc = last.toLocaleLowerCase('tr');
  let v = 'e'; for (let i = lc.length - 1; i >= 0; i--) if ('aıouâûeiöüî'.includes(lc[i])) { v = lc[i]; break; }
  const back = 'aıouâû'.includes(v), round_ = 'ouöü'.includes(v);
  const endV = VOW.includes(lc.slice(-1)), hard = HARD.includes(lc.slice(-1));
  const a2 = back ? 'a' : 'e', i4 = back ? (round_ ? 'u' : 'ı') : (round_ ? 'ü' : 'i');
  // tamlama ile biten adlar (Amerika Birleşik Devletleri, Dominik Cumhuriyeti…) zamir n'si alır
  if (w.includes(' ') && /(cumhuriyeti|devletleri|adaları|adası|emirlikleri|krallığı|sahili|toprakları|federasyonu|birliği)$/.test(lc)) {
    const v2 = back ? 'a' : 'e';
    return `${w}'${{ de: 'nd' + v2, den: 'nd' + v2 + 'n', e: 'n' + v2, i: 'n' + i4, in: 'n' + i4 + 'n' }[k] || ''}`;
  }
  const suf = { de: (hard ? 't' : 'd') + a2, den: (hard ? 't' : 'd') + a2 + 'n', e: (endV ? 'y' : '') + a2, i: (endV ? 'y' : '') + i4, in: (endV ? 'n' : '') + i4 + 'n' }[k] || '';
  return `${w}'${suf}`;
}
