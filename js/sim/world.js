// Dünya motoru: oyuncunun dışındaki ülkeler. Her ülkenin rejimi, istikrarı, ordusu, ittifakı ve
// komşularıyla gerginliği vardır. Dünya haftalık işler: krizler tırmanır, savaşlar çıkar ve biter,
// darbeler, seçimler, afetler, zirveler, yaptırımlar ve petrol fiyatı. Toprak değişiklikleri haritaya yansır.
// Yapay zekâ açıksa kilit ülkelerin hamlelerini yapay zekâ hükümetleri önerir; motor gerçekçilik
// kontrolünden geçirip uygular (her istenen savaş çıkmaz, her barış imzalanmaz).
import { ek, clamp, round, gauss, pick, sum, fmtDate, tIndex } from '../util.js';
import { LEADERS, BLOCS as GEO_BLOCS, defaultRelation } from '../data/world.js';
import { HOOKS, D, spawnThread } from './realism.js';
import { addNews, isGovHead } from './engine.js';

// ───────────────────────── Sabit veriler ─────────────────────────
// Yaklaşık göreli askerî güç (0–100). Listede olmayanlar GSYH'den türetilir.
export const MIL = {
  USA: 100, CHN: 86, RUS: 78, IND: 62, FRA: 48, GBR: 46, KOR: 45, TUR: 45, JPN: 42, ISR: 42, PAK: 40, DEU: 38, ITA: 36, IRN: 32, EGY: 32, UKR: 38, BRA: 32,
  IDN: 30, SAU: 30, POL: 34, AUS: 30, PRK: 30, ESP: 28, VNM: 26, TWN: 28, CAN: 24, GRC: 22, THA: 22, DZA: 22, MEX: 20, SWE: 22, NLD: 20, ARE: 20, SYR: 8,
  IRQ: 14, AZE: 16, ARM: 10, GEO: 7, BGR: 10, ROU: 16, HUN: 11, SRB: 11, MAR: 16, NGA: 15, ETH: 14, COL: 16, ARG: 14, CHL: 14, PER: 12, VEN: 11, PHL: 14,
  MMR: 14, BGD: 14, KAZ: 12, BLR: 11, FIN: 18, NOR: 18, DNK: 14, BEL: 13, AUT: 11, CHE: 15, PRT: 13, CZE: 14, CUB: 8, AFG: 8, LBY: 7, YEM: 6, JOR: 9, LBN: 5,
  ERI: 6, RWA: 7, SDN: 8, KEN: 8, UGA: 7, AGO: 9, ZAF: 14, SGP: 16, MYS: 14, NZL: 8, IRL: 6, QAT: 10, KWT: 9, OMN: 9, TUN: 7, UZB: 10, TKM: 6, TJK: 5, KGZ: 4,
};
// İttifak blokları: üyelerden birine saldırı, blok büyüklerini harekete geçirir
export const BLOCS = {
  NATO: GEO_BLOCS.NATO,
  CSTO: ['RUS', 'BLR', 'ARM', 'KAZ', 'KGZ', 'TJK'],
};
export const blocOf = (c) => Object.keys(BLOCS).find(b => BLOCS[b].includes(c)) || null;
export const NUKES = ['USA', 'RUS', 'CHN', 'FRA', 'GBR', 'IND', 'PAK', 'ISR', 'PRK'];
const OIL = ['SAU', 'RUS', 'IRN', 'IRQ', 'ARE', 'KWT', 'QAT', 'VEN', 'LBY', 'NGA', 'KAZ', 'AZE', 'DZA', 'AGO', 'OMN', 'NOR', 'CAN'];
// Rejim türü: dem (demokrasi) | hyb (melez) | aut (otoriter) | mon (monarşi) | jun (askerî yönetim) | fail (çökmüş devlet)
const REGIME = {
  CHN: 'aut', RUS: 'aut', PRK: 'aut', IRN: 'aut', BLR: 'aut', CUB: 'aut', VEN: 'hyb', NIC: 'aut', ERI: 'aut', TKM: 'aut', TJK: 'aut', AZE: 'aut', SYR: 'hyb',
  SAU: 'mon', ARE: 'mon', QAT: 'mon', KWT: 'mon', BHR: 'mon', OMN: 'mon', JOR: 'mon', MAR: 'mon', BRN: 'mon', SWZ: 'mon', EGY: 'aut', DZA: 'aut', VNM: 'aut', LAO: 'aut',
  KHM: 'aut', MMR: 'jun', AFG: 'aut', SDN: 'jun', TCD: 'aut', MLI: 'jun', BFA: 'jun', NER: 'jun', GIN: 'jun', GAB: 'jun', GNB: 'jun', MDG: 'jun', RWA: 'aut', UGA: 'hyb',
  ETH: 'hyb', CMR: 'aut', COG: 'aut', GNQ: 'aut', TGO: 'aut', DJI: 'aut', BDI: 'aut', SDS: 'fail', ZWE: 'hyb', TUN: 'hyb', LBY: 'fail', IRQ: 'hyb', LBN: 'hyb', PAK: 'hyb',
  KAZ: 'aut', UZB: 'aut', KGZ: 'hyb', TUR: 'hyb', SRB: 'hyb', GEO: 'hyb', THA: 'hyb', SGP: 'hyb', HTI: 'fail', SOM: 'fail', YEM: 'fail', CAF: 'hyb', MOZ: 'hyb', TZA: 'hyb',
  BGD: 'hyb', NPL: 'dem', DOM: 'dem', SLV: 'hyb', PSX: 'hyb', MRT: 'hyb', SOL: 'hyb',
};
export const regimeOf = (s, c) => s.W?.c[c]?.regime || REGIME[c] || 'dem';
export const REGIME_NAME = { dem: 'Demokrasi', hyb: 'Melez rejim', aut: 'Otoriter rejim', mon: 'Monarşi', jun: 'Askerî yönetim', fail: 'Kırılgan devlet' };
const WEST = new Set([...GEO_BLOCS.NATO, ...GEO_BLOCS.EU, ...GEO_BLOCS.WEST]);
const EAST = new Set(['RUS', 'CHN', 'IRN', 'PRK', 'BLR', 'CUB', 'NIC', 'MMR', 'MLI', 'BFA', 'NER', 'ERI']);
['UKR', 'MDA', 'JPN', 'KOR', 'AUS', 'NZL', 'TWN', 'ISR', 'PHL', 'CHE', 'AUT', 'IRL'].forEach(c => WEST.add(c));
const alignInit = (c) => WEST.has(c) ? 'west' : EAST.has(c) ? 'east' : 'none';
export const ALIGN_NAME = { west: 'Batı bloku', east: 'Rusya-Çin ekseni', none: 'Bağlantısız' };
// Kişilik: saldırganlık eğilimi
const AGGR = { RUS: 0.85, PRK: 0.7, IRN: 0.6, ISR: 0.65, CHN: 0.55, USA: 0.5, AZE: 0.55, RWA: 0.6, ETH: 0.5, ERI: 0.5, PAK: 0.45, IND: 0.4, SAU: 0.4, ARE: 0.35, TUR: 0.45, VEN: 0.35, MAR: 0.3, DZA: 0.3, EGY: 0.3, SDN: 0.4, THA: 0.3, KHM: 0.3, SRB: 0.3, ARM: 0.2 };
const aggrOf = (s, c) => AGGR[c] ?? ({ dem: 0.12, hyb: 0.25, aut: 0.35, mon: 0.25, jun: 0.45, fail: 0.2 })[regimeOf(s, c)];
// Bilinen yaklaşan seçimler (aday, olasılık). Bilinmeyenlerde görevdeki yönetim ya da muhalefet kazanır.
const ELECTIONS = {
  FRA: { t: tIndex(2027, 4), kind: 'Cumhurbaşkanlığı seçimi', cands: [['Jordan Bardella', 0.4], ['Édouard Philippe', 0.3], ['Jean-Luc Mélenchon', 0.1], ['Raphaël Glucksmann', 0.1], ['Gabriel Attal', 0.1]] },
  ITA: { t: tIndex(2027, 9), kind: 'Genel seçim', cands: [['Giorgia Meloni', 0.6], ['Elly Schlein', 0.4]] },
  ESP: { t: tIndex(2027, 6), kind: 'Genel seçim', cands: [['Alberto Núñez Feijóo', 0.55], ['Pedro Sánchez', 0.45]] },
  ARG: { t: tIndex(2027, 10), kind: 'Devlet başkanlığı seçimi', cands: [['Javier Milei', 0.55], ['Axel Kicillof', 0.45]] },
  NGA: { t: tIndex(2027, 2), kind: 'Devlet başkanlığı seçimi', cands: [['Bola Tinubu', 0.6], ['Atiku Abubakar', 0.2], ['Peter Obi', 0.2]] },
  KEN: { t: tIndex(2027, 8), kind: 'Devlet başkanlığı seçimi', cands: [['William Ruto', 0.55], ['Rigathi Gachagua', 0.25], ['Kalonzo Musyoka', 0.2]] },
  POL: { t: tIndex(2027, 10), kind: 'Parlamento seçimi', cands: [['Donald Tusk', 0.5], ['Przemysław Czarnek', 0.5]] },
  GRC: { t: tIndex(2027, 6), kind: 'Genel seçim', cands: [['Kiryakos Miçotakis', 0.6], ['Aleksis Çipras', 0.4]] },
  USA: { t: tIndex(2028, 11), kind: 'Başkanlık seçimi', cands: [['JD Vance', 0.48], ['Gavin Newsom', 0.27], ['Josh Shapiro', 0.15], ['Alexandria Ocasio-Cortez', 0.1]] },
  KOR: { t: tIndex(2030, 3), kind: 'Devlet başkanlığı seçimi', cands: [['Lee Jae-myung', 0.5], ['Han Dong-hoon', 0.5]] },
  TUR: { t: tIndex(2028, 5), kind: 'Cumhurbaşkanlığı seçimi', cands: [['Recep Tayyip Erdoğan', 0.45], ['Ekrem İmamoğlu', 0.3], ['Mansur Yavaş', 0.25]] },
  DEU: { t: tIndex(2029, 9), kind: 'Federal seçim', cands: [['Friedrich Merz', 0.4], ['Alice Weidel', 0.3], ['Lars Klingbeil', 0.3]] },
  GBR: { t: tIndex(2029, 5), kind: 'Genel seçim', cands: [['Andy Burnham', 0.35], ['Nigel Farage', 0.45], ['Kemi Badenoch', 0.2]] },
  IND: { t: tIndex(2029, 5), kind: 'Genel seçim', cands: [['Narendra Modi', 0.6], ['Rahul Gandhi', 0.4]] },
  BRA: { t: tIndex(2030, 10), kind: 'Devlet başkanlığı seçimi', cands: [['Fernando Haddad', 0.5], ['Tarcísio de Freitas', 0.5]] },
  JPN: { t: tIndex(2029, 10), kind: 'Genel seçim', cands: [['Sanae Takaichi', 0.65], ['Yoshihiko Noda', 0.35]] },
};
// Doğal afet riskleri
const QUAKE = ['TUR', 'JPN', 'IRN', 'IDN', 'CHL', 'PER', 'MEX', 'NPL', 'PAK', 'AFG', 'ITA', 'GRC', 'PHL', 'NZL', 'ECU', 'GTM', 'MMR', 'CHN', 'TWN'];
const STORM = ['USA', 'MEX', 'CUB', 'HTI', 'DOM', 'PHL', 'JPN', 'CHN', 'BGD', 'IND', 'VNM', 'MOZ', 'MDG', 'JAM'];
const FLOOD = ['PAK', 'BGD', 'IND', 'CHN', 'NGA', 'DEU', 'BRA', 'IDN', 'ESP', 'ITA', 'SDN', 'NPL'];
const FIRE = ['AUS', 'USA', 'CAN', 'GRC', 'TUR', 'PRT', 'ESP', 'CHL', 'RUS'];
// Takvim: zirveler (ay → [isim, üyeler])
const SUMMITS = {
  1: [['Davos Dünya Ekonomik Forumu', null]], 2: [['Münih Güvenlik Konferansı', 'NATO']], 6: [['G7 Zirvesi', ['USA', 'JPN', 'DEU', 'GBR', 'FRA', 'ITA', 'CAN']]],
  7: [['NATO Zirvesi', 'NATO']], 9: [['BM Genel Kurulu', null]], 10: [['BRICS Zirvesi', ['BRA', 'RUS', 'IND', 'CHN', 'ZAF', 'EGY', 'ETH', 'IRN', 'ARE', 'IDN']]],
  11: [['G20 Liderler Zirvesi', ['USA', 'CHN', 'IND', 'JPN', 'DEU', 'GBR', 'FRA', 'ITA', 'CAN', 'BRA', 'MEX', 'ARG', 'ZAF', 'SAU', 'TUR', 'RUS', 'KOR', 'IDN', 'AUS']], ['BM İklim Konferansı (COP)', null]],
};
const MEDIATORS = ['TUR', 'QAT', 'CHE', 'NOR', 'SAU', 'EGY', 'USA', 'CHN', 'ARE', 'VAT'];

// ───────────────────────── Yardımcılar ─────────────────────────
const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
export const cname = (s, c) => s.countryInfo[c]?.name || c;
const me = (s) => s.sc.id;
const live = (s, c) => s.W.c[c] && !s.W.c[c].gone;
const wk = (s) => s.W.wk;
export const weekLabel = (wkAbs) => `${fmtDate(Math.floor(wkAbs / 4))} · ${(wkAbs % 4) + 1}. hafta`;

export function relOf(s, a, b) {
  if (a === me(s)) return s.relations[b] ?? 0;
  if (b === me(s)) return s.relations[a] ?? 0;
  const W = s.W, k = key(a, b);
  const base = defaultRelation(a, b, s.countryInfo[b]?.cont, s.countryInfo[a]?.cont);
  const al = (W.c[a]?.align || 'none') + (W.c[b]?.align || 'none');
  const ab = al === 'westeast' || al === 'eastwest' ? -10 : 0;
  return clamp(base + ab + (W.rel[k] || 0), -100, 100);
}
export function addRel(s, a, b, d) {
  if (a === me(s)) { s.relations[b] = clamp((s.relations[b] ?? 0) + d, -100, 100); return; }
  if (b === me(s)) { s.relations[a] = clamp((s.relations[a] ?? 0) + d, -100, 100); return; }
  const k = key(a, b); s.W.rel[k] = clamp((s.W.rel[k] || 0) + d, -150, 150);
}
export const tensionOf = (s, a, b) => s.W.ten[key(a, b)] || 0;
function addTen(s, a, b, d) { const k = key(a, b); s.W.ten[k] = clamp((s.W.ten[k] || 0) + d, 0, 100); if (s.W.ten[k] < 1) delete s.W.ten[k]; }

// Askerî güç: sabit taban × hazırlık × savaş yıpranması × başka cephelere bağlanmış kuvvet
export function basePower(s, c) {
  let base = MIL[c];
  if (base == null) { const g = s.countryInfo[c]?.gdp || 1000; base = clamp(4 + 8 * Math.log10(Math.max(1, g / 1000)), 3, 34); }
  const f = s.W?.c[c];
  if (!f) return base;
  let m = (0.55 + (f.ready ?? 70) / 160) * (1 - (f.attr || 0));
  if (s.W.wars.some(w => w.kind === 'inter' && (w.a === c || w.b === c))) m *= 0.75;
  return base * m;
}
// Bir savaşta tarafın etkin gücü (müttefikler ve dış destek dahil)
function sidePower(s, w, side) {
  const lead = side === 'a' ? w.a : w.b;
  const p = lead === me(s) ? (HOOKS.ourPower ? HOOKS.ourPower(s) : basePower(s, lead)) : basePower(s, lead);
  const allies = (side === 'a' ? w.aAllies : w.bAllies) || [];
  const support = (side === 'a' ? w.aSup : w.bSup) || 0;
  return p + sum(allies.map(x => basePower(s, x) * 0.35)) + support;
}

// ───────────────────────── Kurulum ─────────────────────────
export function ensureWorld(s) {
  if (s.W && s.W.v === 1) return s.W;
  const W = s.W = { v: 1, c: {}, rel: {}, ten: {}, wars: [], frozen: [], owner: {}, sanc: [], gaz: [], pending: [], crises: [], oil: 104, fed: 3.75, wk: s.t * 4, auto: true };
  for (const [id, ci] of Object.entries(s.countryInfo)) {
    if (id === me(s) || (ci.pop || 0) < 150000) continue;
    const reg = REGIME[id] || 'dem';
    const stab = clamp(({ dem: 66, hyb: 55, aut: 62, mon: 70, jun: 42, fail: 22 })[reg] + (Math.log10(Math.max(1, ci.gdp || 1)) - 5) * 4 + (Math.random() - 0.5) * 10, 10, 92);
    W.c[id] = { regime: reg, stab: round(stab), growth: round(2 + (Math.random() - 0.5) * 3, 1), ready: 70, attr: 0, align: alignInit(id), leader: null };
    const el = ELECTIONS[id];
    if (reg === 'dem' || reg === 'hyb') W.c[id].elec = el ? el.t : s.t + 6 + Math.floor(Math.random() * 48);
  }
  // Aralık 2026 itibarıyla süren çatışmalar ve gerginlikler
  const t0 = s.t;
  const inter = (a, b, o) => { if (W.c[a] && W.c[b]) W.wars.push({ id: 'w' + a + b, kind: 'inter', a, b, t0: o.t0 ?? t0, front: o.front || 0, occ: o.occ || 0, wa: o.wa || 20, wb: o.wb || 20, cas: 0, intensity: o.int ?? 1, goal: o.goal || 'partial', aAllies: o.aAllies || [], bAllies: o.bAllies || [], aSup: o.aSup || 0, bSup: o.bSup || 0, why: o.why || '' }); };
  const civil = (c, rebels, o) => { if (W.c[c]) W.wars.push({ id: 'cw' + c, kind: 'civil', a: null, b: c, rebels, t0: o.t0 ?? t0, front: o.front || 0, occ: o.occ || 0, wa: 20, wb: o.wb || 30, cas: 0, intensity: o.int ?? 0.5, backers: o.backers || [], aSup: o.aSup || 0, bSup: 0 }); };
  inter('RUS', 'UKR', { t0: tIndex(2022, 2), front: 6, occ: 19, wa: 50, wb: 58, aAllies: ['PRK'], bSup: 22, int: 1.2, why: 'Rusya\'nın Şubat 2022\'de başlattığı işgal' });
  civil('SDN', 'Hızlı Destek Kuvvetleri', { t0: tIndex(2023, 4), occ: 40, int: 0.9, wb: 60 });
  civil('MMR', 'direniş güçleri', { t0: tIndex(2021, 2), occ: 42, int: 0.6, front: 3 });
  civil('MLI', 'cihatçı gruplar', { occ: 30, int: 0.35 });
  civil('BFA', 'cihatçı gruplar', { occ: 38, int: 0.4 });
  civil('NER', 'cihatçı gruplar', { occ: 14, int: 0.3 });
  civil('COD', 'M23 isyancıları', { occ: 12, int: 0.5, backers: ['RWA'], aSup: 3 });
  civil('SOM', 'eş-Şebab', { occ: 25, int: 0.35 });
  civil('YEM', 'Husiler', { occ: 60, int: 0.25 });
  civil('HTI', 'silahlı çeteler', { occ: 35, int: 0.2 });
  W.frozen.push({ by: 'RUS', of: 'GEO', occ: 20, t: tIndex(2008, 8) }, { by: 'RUS', of: 'MDA', occ: 12, t: tIndex(1992, 7) });
  const T = { 'CHN|TWN': 68, 'CHN|USA': 50, 'CHN|JPN': 48, 'CHN|PHL': 55, 'CHN|IND': 35, 'KOR|PRK': 55, 'PRK|USA': 50, 'IRN|ISR': 78, 'IRN|USA': 70, 'ISR|LBN': 55, 'ISR|PSX': 70, 'ISR|SYR': 35, 'IND|PAK': 58, 'AFG|PAK': 60, 'POL|RUS': 48, 'EST|RUS': 45, 'LVA|RUS': 45, 'LTU|RUS': 50, 'FIN|RUS': 40, 'GBR|RUS': 45, 'RUS|USA': 42, 'KOS|SRB': 45, 'ERI|ETH': 62, 'DZA|MAR': 42, 'KHM|THA': 45, 'GUY|VEN': 40, 'COD|RWA': 58, 'EGY|ETH': 42, 'GRC|TUR': 22, 'ARM|AZE': 22, 'IRN|SAU': 28, 'CUB|USA': 38, 'CHN|VNM': 28, 'JPN|RUS': 30, 'SDN|SDS': 30, 'SOM|SOL': 35 };
  W.ten0 = {};
  for (const [k, v] of Object.entries(T)) {
    const [a, b] = k.split('|');
    if (a === me(s) || b === me(s)) { s.relations[a === me(s) ? b : a] = Math.min(s.relations[a === me(s) ? b : a] ?? 0, -v * 0.7); continue; }
    W.ten[key(a, b)] = v; W.ten0[key(a, b)] = v; W.rel[key(a, b)] = -v * 0.9;
  }
  W.sanc.push(...['USA', 'GBR', 'DEU', 'FRA', 'ITA', 'JPN', 'CAN', 'AUS', 'POL', 'NLD'].map(by => ({ by, on: 'RUS', t: tIndex(2022, 3) })), ...['USA', 'GBR'].map(by => ({ by, on: 'IRN', t: tIndex(2018, 5) })), { by: 'USA', on: 'PRK', t: tIndex(2006, 10) }, { by: 'USA', on: 'CUB', t: tIndex(1962, 2) });
  return W;
}

// ───────────────────────── Haftalık adım ─────────────────────────
let ITEMS = null; // bu haftanın haberleri
function item(s, imp, h, b = '', c = null, tag = 'dünya', c2 = null) {
  const myN = s.countryInfo[me(s)]?.nb || [];
  const near = [c, c2].some(x => x && (x === me(s) || myN.includes(x)));
  const big = [c, c2].some(x => x && (MIL[x] || 0) >= 40);
  ITEMS?.push({ h, b, c, c2, tag, imp: imp + (near ? 3 : 0) + (big ? 1 : 0) });
}

export function runMonth(s, rng, rep) {
  const W = ensureWorld(s);
  let pending = W.pending || [];
  W.pending = [];
  const aiRun = pending.some(m => m.ai);
  if (!aiRun) pending = offlineMoves(s, rng); // yapay zekâ yoksa basit çıkar hesabıyla hamle yapan hükümetler
  const column = W.column; W.column = null;
  for (let w = 0; w < 4; w++) {
    W.wk = s.t * 4 + w;
    ITEMS = [];
    for (const m of pending.filter(m => (m.week || 1) - 1 === w)) applyMove(s, m, rng);
    stepWars(s, rng, w);
    stepCrises(s, rng);
    if (w === 0 || w === 2) stepDomestic(s, rng, w);
    stepElections(s, rng, w);
    if (w === 1) stepCalendar(s, rng);
    stepEconomy(s, rng, w);
    if (ITEMS.length < 5) fillers(s, rng, 5 - ITEMS.length);
    const items = storyLink(W, ITEMS).sort((a, b) => b.imp - a.imp).slice(0, 9);
    storyUpdate(W, items);
    W.gaz.unshift({ wk: W.wk, items, ai: aiRun, col: w === 0 ? column : null, oil: round(W.oil, 1), fed: W.fed, wars: W.wars.filter(x => x.kind === 'inter' || x.intensity >= 0.5).map(x => ({ a: x.a, b: x.b, rebels: x.rebels, front: Math.round(x.front), occ: Math.round(x.occ), kind: x.kind })) });
    ITEMS = null;
  }
  W.gaz = W.gaz.slice(0, 26);
  monthEffectsOnPlayer(s, rng, rep);
}
// Haber sürekliliği: aynı ülke(ler) ve konudaki haberler bir "dosya" oluşturur; gazete önceki gelişmeyi hatırlatır,
// birebir tekrar eden başlıkların önemi düşürülür.
const storyKey = (it) => it.c ? it.tag + ':' + [it.c, it.c2].filter(Boolean).sort().join('-') : null;
function storyLink(W, arr) {
  W.stories = W.stories || {};
  for (const it of arr) {
    const k = storyKey(it); if (!k) continue;
    const st = W.stories[k];
    if (st && st.wk < W.wk && W.wk - st.wk <= 8) {
      it.prev = st.h !== it.h ? st.h : null; it.prevWk = st.wk; it.n = st.n + 1;
      if (st.h === it.h) it.imp -= 3;
      else if (st.n >= 2) it.imp += 1; // gelişen hikâye
    }
  }
  return arr;
}
function storyUpdate(W, items) {
  for (const it of items) {
    const k = storyKey(it); if (!k) continue;
    const st = W.stories[k];
    const live = st && W.wk - st.wk <= 8;
    W.stories[k] = { h: it.h, wk: W.wk, n: live ? st.n + (st.wk < W.wk ? 1 : 0) : 1, first: live ? st.first : W.wk };
  }
  for (const k in W.stories) if (W.wk - W.stories[k].wk > 12) delete W.stories[k];
}
HOOKS.worldMonth = runMonth;
HOOKS.ensureWorld = ensureWorld;

// ─── savaşlar ───
function stepWars(s, rng, w) {
  const W = s.W;
  for (const war of [...W.wars]) {
    if (war.kind === 'civil') { stepCivil(s, war, rng); continue; }
    if (war.a === me(s) || war.b === me(s)) continue; // oyuncunun savaşları war.js'de
    if (!live(s, war.a) || !live(s, war.b)) { W.wars = W.wars.filter(x => x !== war); continue; }
    if (war.truceUntil && W.wk < war.truceUntil) continue;
    const pa = sidePower(s, war, 'a'), pb = sidePower(s, war, 'b') * 1.25; // savunan avantajı
    const r = pa / Math.max(1, pb);
    const d = (Math.log(r) * 9 + gauss(rng) * 4) * 0.45 * war.intensity;
    war.front = clamp(war.front * 0.97 + d, -100, 100);
    // yıpratma savaşlarında hat yavaş ilerler; ezici üstünlükte hızlanır
    // sınırı olmayan ülkeler arasında savaş çoğunlukla hava ve füze saldırılarıdır: toprak kontrolü sınırlı kalır
    if (war.remote && war.occ >= 8 && d > 0) { /* hava savaşı */ } else war.occ = clamp(war.occ + (war.remote ? 0.25 : 1) * (war.front > 0 ? (Math.max(0, d) * 0.08 + war.front / 1000) * Math.max(1, r - 1) : war.front / 1500 * Math.max(1, war.occ / 10)) * (war.occ > 60 ? 0.6 : 1), 0, 100);
    const cas = Math.round((pa + pb) * 18 * war.intensity * (0.6 + rng() * 0.8) / 10) * 10;
    war.cas += cas; war.lastCas = cas;
    const tolA = ['aut', 'jun', 'mon'].includes(regimeOf(s, war.a)) ? 0.5 : 1, tolB = ['aut', 'jun', 'mon'].includes(regimeOf(s, war.b)) ? 0.6 : 1;
    war.wa = clamp(war.wa + (0.35 + cas / 9000 + (war.front < 0 ? 0.4 : 0)) * tolA, 0, 100);
    war.wb = clamp(war.wb + (0.3 + cas / 9000 + war.occ / 200) * tolB, 0, 100);
    for (const [c, k] of [[war.a, 'a'], [war.b, 'b']]) { const f = W.c[c]; f.attr = clamp((f.attr || 0) + 0.002 * war.intensity, 0, 0.5); f.growth -= 0.04 * war.intensity; f.stab = clamp(f.stab - (k === 'b' ? 0.15 : 0.1) - (war.front < -20 && k === 'a' ? 0.3 : 0), 0, 100); }
    if (Math.abs(d) > 4 || (w === 1 && rng() < 0.6)) {
      const adv = d > 0 ? war.a : war.b;
      if (war.remote) item(s, 4 + Math.abs(d) / 3, `${cname(s, adv)}, ${ek(cname(s, adv === war.a ? war.b : war.a), 'e')} yeni hava ve füze saldırıları düzenledi`, `Hedefler arasında askerî üsler ve enerji tesisleri var. Bu hafta tahmini kayıp: ${cas.toLocaleString('tr-TR')}.`, war.a, 'savaş', war.b);
      else item(s, 4 + Math.abs(d) / 3, Math.abs(d) > 4 ? `${cname(s, adv)} cephede ilerledi` : `${cname(s, war.a)}–${cname(s, war.b)} cephesinde ağır çatışmalar`,
        `${cname(s, war.b)} topraklarının %${round(war.occ, 0)}'i ${cname(s, war.a)} kontrolünde. Bu hafta tahmini kayıp: ${cas.toLocaleString('tr-TR')}.`, war.a, 'savaş', war.b);
    }
    // barış arayışı
    const tired = Math.max(war.wa, war.wb);
    if ((tired > 70 || war.front > 75 || war.front < -55) && rng() < 0.035 + (tired - 70) / 500) {
      const med = pick(rng, MEDIATORS.filter(m => m !== war.a && m !== war.b && W.c[m]));
      if (rng() < 0.45) endInterWar(s, war, rng, med);
      else item(s, 4, `${cname(s, med) || 'Arabulucular'} ${cname(s, war.a)} ile ${cname(s, war.b)} arasında barış görüşmesi düzenledi`, 'Taraflar bir araya geldi ancak anlaşma çıkmadı.', war.a, 'diplomasi', war.b);
    }
  }
}

function endInterWar(s, war, rng, mediator) {
  const W = s.W, a = war.a, b = war.b;
  W.wars = W.wars.filter(x => x !== war);
  const pa = sidePower(s, war, 'a'), pb = sidePower(s, war, 'b');
  let how;
  if (war.occ >= 85 && pa > pb * 2.2 && (war.goal === 'annex' || rng() < 0.4)) {
    how = 'annex';
    W.owner[b] = W.owner[a] || a; W.c[b].gone = true;
    W.frozen = W.frozen.filter(f => f.of !== b);
    for (const x of Object.keys(W.c)) if (W.c[x].align === 'west' && W.c[a].align !== 'west' && rng() < 0.6 && !W.sanc.some(z => z.by === x && z.on === a)) W.sanc.push({ by: x, on: a, t: s.t });
    item(s, 12, `${cname(s, b)} ${cname(s, a)} tarafından ilhak edildi`, 'Uluslararası toplumun büyük kısmı ilhakı tanımıyor. Dünya haritası değişti.', a, 'savaş', b);
    if (live(s, b) === false && s.relations[b] != null) delete s.relations[b];
  } else if (war.occ >= 60 && pa > pb * 1.6 && war.goal === 'regime') {
    how = 'puppet';
    Object.assign(W.c[b], { puppetOf: a, align: W.c[a].align, leader: `${cname(s, a)} yanlısı geçici yönetim`, regime: 'aut', stab: 30 });
    item(s, 10, `${ek(cname(s, b), 'de')} ${cname(s, a)} yanlısı yönetim kuruldu`, 'Savaş sona erdi; yeni hükümet Batı başkentlerinde tanınmıyor.', a, 'savaş', b);
  } else if (war.occ >= 5 && war.front > -10) {
    how = 'frozen';
    const ex = W.frozen.find(f => f.by === a && f.of === b);
    if (ex) ex.occ = round(war.occ); else W.frozen.push({ by: a, of: b, occ: round(war.occ), t: s.t });
    item(s, 10, `${cname(s, a)} ile ${cname(s, b)} arasında ateşkes`, `${mediator ? cname(s, mediator) + ' arabuluculuğuyla imzalanan' : 'İmzalanan'} ateşkes cephe hattını donduruyor. ${cname(s, b)} topraklarının %${round(war.occ, 0)}'i ${cname(s, a)} kontrolünde kalıyor.`, a, 'diplomasi', b);
  } else {
    how = 'white';
    if (war.front < -25) { W.c[a].stab = clamp(W.c[a].stab - 12, 0, 100); }
    item(s, 9, `${cname(s, a)} ile ${cname(s, b)} barış imzaladı`, `${mediator ? cname(s, mediator) + ' arabuluculuğunda ' : ''}savaş öncesi sınırlara dönülüyor.${war.front < -25 ? ` Savaşı kaybeden ${ek(cname(s, a), 'de')} hükümete tepki büyüyor.` : ''}`, a, 'diplomasi', b);
  }
  addTen(s, a, b, -30); addRel(s, a, b, 15);
  if (mediator === me(s)) { s.cred = clamp((s.cred || 50) + 4, 0, 100); }
  war.end = { t: s.t, how };
  (W.archive = W.archive || []).unshift(war); W.archive = W.archive.slice(0, 20);
}

function stepCivil(s, war, rng) {
  const W = s.W, c = war.b, f = W.c[c];
  if (!f || f.gone) { W.wars = W.wars.filter(x => x !== war); return; }
  const gov = basePower(s, c) * (0.6 + f.stab / 200) + (war.bSup || 0);
  const reb = 4 + war.occ / 20 + (war.aSup || 0) + sum((war.backers || []).map(x => basePower(s, x) * 0.08));
  war.occ0 = war.occ0 ?? war.occ;
  // iç savaşlar genelde uzun süren çıkmazlardır: hat başlangıç düzeyine çekilir, büyük taarruzlar seyrektir
  let d = (Math.log(reb / Math.max(1, gov)) * 1.2 + gauss(rng) * 2.2) * 0.3 * war.intensity - (war.occ - war.occ0) * 0.006;
  if (rng() < 0.006) { const by = rng() < clamp(reb / (reb + gov), 0.2, 0.8) ? 1 : -1; d += by * (6 + rng() * 10); item(s, 6, `${cname(s, c)}: ${by > 0 ? war.rebels + ' büyük taarruz başlattı' : 'hükümet güçleri karşı taarruzda ilerledi'}`, by > 0 ? 'Önemli bir şehir el değiştirdi; on binlerce kişi göç yollarında.' : 'Ordu stratejik bölgeleri geri aldı.', c, 'savaş'); war.occ0 += by * 5; }
  war.front = clamp(war.front + d, -100, 100);
  war.occ = clamp(war.occ + d * 0.5, 0, 100);
  const cas = Math.round((60 + 400 * war.intensity) * (0.5 + rng()) / 10) * 10; war.cas += cas; war.lastCas = cas;
  f.stab = clamp(f.stab - 0.1 * war.intensity, 0, 100); f.growth -= 0.01 * war.intensity;
  if (war.intensity >= 0.5 && rng() < 0.2) item(s, 2 + war.intensity * 2, `${cname(s, c)}: ${war.rebels} ile çatışmalar sürüyor`, `İsyancıların kontrolündeki bölge %${round(war.occ, 0)}. Bu hafta yüzlerce kişi hayatını kaybetti; insani kriz derinleşiyor.`, c, 'savaş');
  if (war.occ >= 85) {
    W.wars = W.wars.filter(x => x !== war);
    Object.assign(f, { leader: `${war.rebels} lideri (geçiş yönetimi)`, regime: 'jun', stab: 30 });
    if (war.backers?.length) f.align = W.c[war.backers[0]]?.align || f.align;
    item(s, 11, `${ek(cname(s, c), 'de')} yönetim düştü: ${war.rebels} başkenti ele geçirdi`, 'Eski hükümetin liderleri ülkeden kaçtı. Komşu ülkeler sınırlarını kapattı.', c, 'savaş');
  } else if (war.occ <= 2) {
    W.wars = W.wars.filter(x => x !== war);
    f.stab = clamp(f.stab + 10, 0, 100);
    item(s, 7, `${cname(s, c)} hükümeti ${war.rebels} karşısında zafer ilan etti`, 'Silahlı direniş büyük ölçüde sona erdi.', c, 'savaş');
  }
}

// ─── gerginlikler ve krizler: tırmanma merdiveni ───
// aşama 1: sınıra yığınak, 2: ültimatom, 3: savaş (ya da geri adım)
function stepCrises(s, rng) {
  const W = s.W;
  for (const k of Object.keys(W.rel)) { const r0 = -(W.ten0?.[k] || 0) * 0.9; W.rel[k] += (r0 - W.rel[k]) * 0.01; }
  for (const [k, v] of Object.entries(W.ten)) {
    const [a, b] = k.split('|');
    if (!live(s, a) || !live(s, b)) { delete W.ten[k]; continue; }
    // gerginlik yavaşça söner; ilişki kötüyse kalıcıdır
    // gerginlik yapısal düzeyine (eski husumet ya da kötü ilişki) doğru yavaşça döner
    const rel = relOf(s, a, b), floor = Math.max((W.ten0?.[k] || 0) * 0.8, -rel * 0.6);
    W.ten[k] = clamp(v + (floor - v) * 0.03 + gauss(rng) * 0.7, 0, 100);
    if (W.ten[k] < 1) { delete W.ten[k]; continue; }
    if (W.wars.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a)) || W.crises.some(c => key(c.a, c.b) === k)) continue;
    // olay: sınır olayı, hava sahası ihlali vb.
    if (W.ten[k] > 45 && rng() < (W.ten[k] - 40) / 900) {
      addTen(s, a, b, 2 + rng() * 4); addRel(s, a, b, -2);
      item(s, 3 + W.ten[k] / 25, pick(rng, [`${cname(s, a)}–${cname(s, b)} hattında sınır çatışması`, `${cname(s, a)} ile ${cname(s, b)} arasında hava sahası krizi`, `${cname(s, a)} ve ${cname(s, b)} karşılıklı büyükelçi çağırdı`, `${cname(s, b)}, ${ek(cname(s, a), 'i')} provokasyonla suçladı`]), `İki ülke arasındaki gerginlik ${round(W.ten[k], 0)}/100 düzeyinde.`, a, 'diplomasi', b);
    }
    // kriz başlangıcı
    if (W.ten[k] > 58) {
      const [agg, def] = aggrOf(s, a) * basePower(s, a) >= aggrOf(s, b) * basePower(s, b) ? [a, b] : [b, a];
      const r = basePower(s, agg) / Math.max(1, basePower(s, def));
      let p = 0.004 * (W.ten[k] - 58) / 42 * aggrOf(s, agg) * clamp(r - 0.7, 0, 2.5) * D(s).shock;
      if (NUKES.includes(a) && NUKES.includes(b)) p *= 0.15;
      if (BLOCS.NATO.includes(def) && !BLOCS.NATO.includes(agg)) p *= 0.12;
      if (blocOf(a) && blocOf(a) === blocOf(b)) p *= 0.2;
      if (rng() < p) startCrisis(s, agg, def, rng);
    }
  }
  for (const cr of [...W.crises]) {
    if (!live(s, cr.a) || !live(s, cr.b)) { W.crises = W.crises.filter(x => x !== cr); continue; }
    if (W.wk - cr.wk < 2) continue;
    const r = basePower(s, cr.a) / Math.max(1, basePower(s, cr.b));
    const deter = (BLOCS.NATO.includes(cr.b) && !BLOCS.NATO.includes(cr.a) ? 0.35 : 1) * (NUKES.includes(cr.b) ? 0.5 : 1);
    const go = clamp((0.2 + (r - 1) * 0.2) * aggrOf(s, cr.a) * 1.4 * deter, 0.03, 0.6);
    const back = 0.25;
    const roll = rng();
    if (cr.stage === 1) {
      if (roll < go) { cr.stage = 2; cr.wk = W.wk; item(s, 7, `${ek(cname(s, cr.a), 'den')} ${ek(cname(s, cr.b), 'e')} ültimatom`, `${cname(s, cr.a)} taleplerinin 72 saat içinde karşılanmasını istedi. Dünya başkentleri itidal çağrısı yapıyor.`, cr.a, 'diplomasi', cr.b); addTen(s, cr.a, cr.b, 8); }
      else if (roll < go + back) { W.crises = W.crises.filter(x => x !== cr); addTen(s, cr.a, cr.b, -12); item(s, 4, `${cname(s, cr.a)} sınırdaki birliklerini geri çekiyor`, 'Diplomatik temaslar sonuç verdi; kriz şimdilik yatıştı.', cr.a, 'diplomasi', cr.b); }
    } else if (cr.stage === 2) {
      W.crises = W.crises.filter(x => x !== cr);
      if (roll < go * 1.2) startInterWar(s, cr.a, cr.b, rng, cr.why);
      else { addTen(s, cr.a, cr.b, -15); item(s, 6, `${cname(s, cr.a)}–${cname(s, cr.b)} krizi son anda aşıldı`, `${cname(s, pick(rng, MEDIATORS.filter(m => W.c[m] && m !== cr.a && m !== cr.b)))} arabuluculuğunda taraflar müzakere masasına döndü.`, cr.a, 'diplomasi', cr.b); }
    }
  }
}
function startCrisis(s, a, b, rng, why = '') {
  const W = s.W;
  if (W.crises.some(c => key(c.a, c.b) === key(a, b))) return;
  W.crises.push({ a, b, stage: 1, wk: W.wk, why });
  W.stats = W.stats || {}; W.stats.crises = (W.stats.crises || 0) + 1;
  addTen(s, a, b, 6);
  item(s, 6, `${cname(s, a)}, ${cname(s, b)} sınırına asker yığıyor`, `Uydu görüntüleri zırhlı birliklerin sınıra kaydırıldığını gösteriyor.${why ? ' ' + why : ''}`, a, 'savaş', b);
}
export function startInterWar(s, a, b, rng, why = '') {
  const W = s.W;
  if (a === me(s) || b === me(s)) return; // oyuncu savaşları war.js'de
  const goal = basePower(s, a) > basePower(s, b) * 3 && rng() < 0.35 ? 'annex' : basePower(s, a) > basePower(s, b) * 2 && rng() < 0.3 ? 'regime' : 'partial';
  const remote = !(s.countryInfo[a]?.nb || []).includes(b) && !(s.countryInfo[b]?.nb || []).includes(a);
  const war = { id: 'w' + a + b + W.wk, kind: 'inter', a, b, t0: s.t, remote, front: 0, occ: 0, wa: 5, wb: 5, cas: 0, intensity: 1, goal, aAllies: [], bAllies: [], aSup: 0, bSup: 0, why };
  // ittifaklar: NATO üyesine saldırı → NATO büyükleri savunmaya katılır
  const bb = blocOf(b), ab = blocOf(a);
  if (bb && bb !== ab) war.bAllies = BLOCS[bb].filter(x => x !== b && live(s, x) && x !== me(s)).sort((x, y) => basePower(s, y) - basePower(s, x)).slice(0, 3);
  // aynı bloktan destek (dış yardım)
  const sup = (side, c) => Object.keys(W.c).filter(x => x !== a && x !== b && live(s, x) && relOf(s, x, c) > 45 && (MIL[x] || 0) >= 30).slice(0, 4);
  war.bSup = sum(sup('b', b).map(x => basePower(s, x) * 0.12)); war.aSup = sum(sup('a', a).map(x => basePower(s, x) * 0.08));
  W.wars.push(war);
  W.stats = W.stats || {}; W.stats.wars = (W.stats.wars || 0) + 1;
  addRel(s, a, b, -60); addTen(s, a, b, 30);
  W.c[a].stab = clamp(W.c[a].stab + 4, 0, 100); // bayrak etrafında kenetlenme
  for (const x of Object.keys(W.c)) {
    if (x === a || x === b || !live(s, x)) continue;
    if (W.c[x].align !== W.c[a].align && W.c[x].align !== 'none' && (MIL[x] || 0) >= 20 && rng() < 0.7 && !W.sanc.some(z => z.by === x && z.on === a)) W.sanc.push({ by: x, on: a, t: s.t });
  }
  item(s, 14, `${cname(s, a)} ${ek(cname(s, b), 'e')} saldırdı`, `${why ? why + ' ' : ''}${cname(s, a)} kara, hava ve deniz harekâtı başlattı.${war.bAllies.length ? ` ${war.bAllies.map(x => cname(s, x)).join(', ')} kolektif savunma kapsamında savaşa katıldı.` : ''} Petrol fiyatları yükseldi.`, a, 'savaş', b);
  if (OIL.includes(a) || OIL.includes(b)) W.oil += 12; else W.oil += 4;
  return war;
}

// ─── iç siyaset: protesto, darbe, kriz, afet ───
function stepDomestic(s, rng, w) {
  const W = s.W;
  const ids = Object.keys(W.c).filter(c => live(s, c));
  for (const c of ids) {
    const f = W.c[c];
    f.stab = clamp(f.stab + (({ dem: 62, hyb: 55, aut: 60, mon: 66, jun: 40, fail: 25 })[f.regime] - f.stab) * 0.02 + (f.growth - 2) * 0.08 - (W.sanc.filter(z => z.on === c).length > 3 ? 0.4 : 0) + gauss(rng) * 0.9, 0, 100);
    f.growth = clamp(f.growth + (2.5 - f.growth) * 0.04 - (W.sanc.some(z => z.on === c) ? 0.03 : 0) + gauss(rng) * 0.15, -15, 12);
    f.ready = clamp((f.ready ?? 70) + (70 - (f.ready ?? 70)) * 0.03, 20, 100);
    f.attr = clamp((f.attr || 0) * 0.995, 0, 0.6);
    const pop = s.countryInfo[c]?.pop || 1e6, big = Math.log10(pop) - 5.5;
    // protesto dalgası
    if (f.stab < 48 && rng() < (48 - f.stab) / 1500 * (f.regime === 'dem' ? 1.3 : 0.8)) {
      f.stab -= 3 + rng() * 4;
      if (['aut', 'jun', 'mon'].includes(f.regime) && rng() < 0.6) { f.stab += 2; item(s, 3 + big, `${ek(cname(s, c), 'de')} protestolar şiddetle bastırıldı`, 'Güvenlik güçleri göstericilere müdahale etti; yüzlerce kişi gözaltına alındı.', c, 'siyaset'); }
      else item(s, 3 + big, `${ek(cname(s, c), 'de')} büyük hükümet karşıtı gösteriler`, 'Ekonomik sıkıntı ve yolsuzluk iddiaları on binlerce kişiyi sokağa döktü.', c, 'siyaset');
    }
    // darbe girişimi
    if (f.stab < 35 && f.regime !== 'dem' && rng() < (35 - f.stab) / 4000 * (['jun', 'fail'].includes(f.regime) ? 2.2 : 1) * D(s).shock) {
      if (rng() < 0.45) {
        const old = leaderOf(s, c);
        Object.assign(f, { regime: 'jun', leader: 'Askerî cunta', stab: 38 });
        if (['MLI', 'BFA', 'NER', 'TCD', 'GIN', 'CAF', 'SDN'].some(x => x === c) || rng() < 0.3) f.align = 'east';
        for (const x of ['USA', 'FRA', 'GBR', 'DEU']) addRel(s, x, c, -20);
        item(s, 9 + big, `${ek(cname(s, c), 'de')} askerî darbe`, `Ordu yönetime el koydu; ${old || 'devlet başkanı'} gözaltında. Anayasa askıya alındı, sınırlar kapatıldı.`, c, 'siyaset');
      } else { f.stab -= 4; item(s, 6 + big, `${ek(cname(s, c), 'de')} darbe girişimi bastırıldı`, 'Hükümete sadık birlikler kontrolü yeniden sağladı; ordu içinde geniş çaplı tasfiye başladı.', c, 'siyaset'); }
    }
    // demokrasilerde hükümet krizi
    if (f.regime === 'dem' && f.stab < 42 && rng() < 0.004 && f.elec > s.t + 6) {
      f.elec = s.t + 2; f.stab -= 3;
      item(s, 4 + big, `${ek(cname(s, c), 'de')} hükümet düştü`, 'Güven oylamasını kaybeden hükümet istifa etti; ülke erken seçime gidiyor.', c, 'siyaset');
    }
    // ekonomik kriz
    if (f.growth < -1.5 && rng() < 0.01) { f.stab -= 5; item(s, 4 + big, `${cname(s, c)} ekonomik krizle boğuşuyor`, 'Para birimi rekor düşük seviyede; IMF ile görüşmeler başladı.', c, 'ekonomi'); }
  }
  // doğal afetler (haftada en fazla bir büyük afet)
  const roll = rng();
  const dis = roll < 0.05 ? ['deprem', QUAKE] : roll < 0.1 ? ['kasırga', STORM] : roll < 0.15 ? ['sel', FLOOD] : roll < 0.19 ? ['orman yangını', FIRE] : null;
  if (dis) {
    const c = pick(rng, dis[1].filter(x => x !== me(s) && live(s, x)));
    if (c) {
      const sev = rng(); const dead = Math.round((dis[0] === 'deprem' ? 40 + sev ** 3 * 9000 : 10 + sev ** 2 * 600) / 10) * 10;
      W.c[c].stab -= sev * 4; W.c[c].growth -= sev * 0.4;
      item(s, 3 + sev * 7, `${ek(cname(s, c), 'de')} ${dis[0]}: ${dead.toLocaleString('tr-TR')} kişi hayatını kaybetti`, sev > 0.7 ? 'Uluslararası yardım çağrısı yapıldı; arama kurtarma ekipleri bölgeye ulaştı.' : 'Bölgede olağanüstü hal ilan edildi.', c, 'afet');
      W.lastDisaster = { c, wk: W.wk, kind: dis[0], dead };
    }
  }
}
export const leaderOf = (s, c) => s.W?.c[c]?.leader || LEADERS[c] || null;

// ─── seçimler ───
function stepElections(s, rng, w) {
  const W = s.W;
  for (const c of Object.keys(W.c)) {
    const f = W.c[c];
    if (!live(s, c) || f.elec == null || f.elec !== s.t || w !== 2) continue;
    const el = ELECTIONS[c];
    const old = leaderOf(s, c);
    let winner;
    if (el && el.t === s.t) {
      // aday olasılıklarını istikrar ve ekonomiyle kaydır
      const inc = el.cands.find(x => x[0] === old);
      const ws = el.cands.map(([n, p]) => [n, p * (n === old ? clamp(0.6 + f.stab / 120 + f.growth / 15, 0.4, 1.6) : 1)]);
      let r = rng() * sum(ws.map(x => x[1]));
      winner = ws.find(x => (r -= x[1]) < 0)?.[0] || ws[0][0];
      void inc;
    } else {
      const keep = clamp(0.35 + (f.stab - 50) / 100 + f.growth / 20 + (f.regime === 'hyb' ? 0.3 : 0), 0.1, 0.92);
      winner = rng() < keep ? old : null;
    }
    const changed = winner !== old;
    f.leader = winner || (changed ? 'Yeni hükümet başkanı (muhalefetten)' : f.leader);
    f.elec = s.t + (f.regime === 'dem' ? 48 : 60) + Math.floor(rng() * 6);
    f.stab = clamp(f.stab + (changed ? 4 : 2), 0, 100);
    if (changed && c === 'USA') for (const x of Object.keys(W.c)) if (W.c[x].align === 'west') addRel(s, c, x, 5);
    item(s, changed ? 6 + (MIL[c] || 5) / 12 : 3 + (MIL[c] || 5) / 20, changed ? `${ek(cname(s, c), 'de')} seçimi ${winner || 'muhalefet'} kazandı` : `${ek(cname(s, c), 'de')} ${old || 'iktidar'} yeniden kazandı`,
      `${el?.kind || 'Genel seçim'} sonuçlandı.${changed ? ' Yeni yönetimin dış politikada yön değiştirmesi bekleniyor.' : ''}`, c, 'siyaset');
  }
}

// ─── takvim: zirveler ───
function stepCalendar(s, rng) {
  const m = (s.t % 12) + 1;
  for (const [nm, members] of SUMMITS[m] || []) {
    const mem = members === 'NATO' ? BLOCS.NATO : members;
    const youIn = !mem || mem.includes(me(s));
    const hot = Object.entries(s.W.ten).sort((a, b) => b[1] - a[1])[0];
    const topic = s.W.wars.find(w => w.kind === 'inter') ? `${cname(s, s.W.wars.find(w => w.kind === 'inter').a)}–${cname(s, s.W.wars.find(w => w.kind === 'inter').b)} savaşı` : hot ? `${hot[0].split('|').map(x => cname(s, x)).join('–')} gerginliği` : 'küresel ekonomi';
    item(s, 4 + (youIn ? 2 : 0), `${nm} toplandı`, `Gündemin başında ${topic} vardı.${youIn ? ` ${s.sc.name} heyeti de zirvede yer aldı.` : ''}`, mem ? mem[0] : null, 'diplomasi');
    if (mem) for (const a of mem) for (const b of mem) if (a < b && s.W.c[a] && s.W.c[b]) addRel(s, a, b, 0.5);
  }
}

// ─── ekonomi: petrol, faiz ───
function stepEconomy(s, rng, w) {
  const W = s.W;
  const warOil = W.wars.filter(x => x.kind === 'inter' && (OIL.includes(x.a) || OIL.includes(x.b))).length;
  const tenOil = Math.max(0, (tensionOf(s, 'IRN', 'USA') - 50) / 10) + Math.max(0, (tensionOf(s, 'IRN', 'ISR') - 60) / 10);
  const target = 88 + warOil * 9 + tenOil * 2 + W.sanc.filter(z => z.on === 'RUS' || z.on === 'IRN').length * 0.3;
  const o0 = W.oil;
  W.oil = clamp(W.oil + (target - W.oil) * 0.08 + gauss(rng) * 1.6, 45, 220);
  if (Math.abs(W.oil - o0) > 4) item(s, 3 + Math.abs(W.oil - o0) / 2, `Petrol fiyatları ${W.oil > o0 ? 'sert yükseldi' : 'sert düştü'}`, `Brent petrol endeksi ${round(W.oil, 0)} (haftalık ${W.oil > o0 ? '+' : ''}${round((W.oil / o0 - 1) * 100, 1)}%).`, null, 'ekonomi');
  if (w === 2 && [1, 3, 5, 6, 7, 9, 10, 12].includes((s.t % 12) + 1) && rng() < 0.9) {
    const infl = (W.oil - 90) / 60;
    const move = infl > 0.25 && W.fed < 6 && rng() < 0.4 ? 0.25 : (infl < 0.05 || (W.fed > 4.25 && infl < 0.2)) && W.fed > 1 && rng() < 0.5 ? -0.25 : 0;
    W.fed = clamp(round(W.fed + move, 2), 0.25, 8);
    item(s, move ? 5 : 2, move ? `Fed faizi ${move > 0 ? 'artırdı' : 'indirdi'}: %${W.fed}` : `Fed faizi %${W.fed}'te sabit tuttu`, move > 0 ? 'Gelişmekte olan piyasalardan sermaye çıkışı hızlandı.' : move < 0 ? 'Gelişmekte olan piyasalarda rahatlama.' : '', 'USA', 'ekonomi');
    W.fedMove = (W.fedMove || 0) + move;
  }
}

// ─── çevrimdışı hükümetler: her ülke basit çıkar hesabıyla hamle yapar ───
function offlineMoves(s, rng) {
  const W = s.W, out = [], my = me(s);
  const wk = () => 1 + Math.floor(rng() * 4);
  // gergin çiftler: tatbikat, kınama, yığınak
  for (const [k, v] of Object.entries(W.ten)) {
    if (v < 50 || rng() > (v - 40) / 160) continue;
    const [a, b] = k.split('|'); const [x, y] = rng() < aggrOf(s, a) / (aggrOf(s, a) + aggrOf(s, b)) ? [a, b] : [b, a];
    const kind = v > 70 && rng() < 0.3 ? 'mobilize' : rng() < 0.5 ? 'exercise' : 'condemn';
    out.push({ week: wk(), country: x, target: y, kind, headline: kind === 'mobilize' ? `${cname(s, x)} ${ek(cname(s, y), 'in')} sınırına ek birlik kaydırdı` : kind === 'exercise' ? `${cname(s, x)} ${cname(s, y)} yakınında tatbikat düzenledi` : `${cname(s, x)}, ${ek(cname(s, y), 'i')} sert dille kınadı`, body: '' });
  }
  // savaşlarda müttefik yardımı ve barış girişimi
  for (const w of W.wars.filter(w => w.kind === 'inter' && w.a !== my && w.b !== my)) {
    const helpers = Object.keys(W.c).filter(x => x !== w.a && x !== w.b && live(s, x) && (MIL[x] || 0) >= 30);
    const hb = helpers.filter(x => relOf(s, x, w.b) > 40 && relOf(s, x, w.a) < 0), ha = helpers.filter(x => relOf(s, x, w.a) > 40 && relOf(s, x, w.b) < 0);
    if (hb.length && rng() < 0.5) { const x = pick(rng, hb); out.push({ week: wk(), country: x, target: w.b, kind: 'military_aid', headline: `${cname(s, x)} ${ek(cname(s, w.b), 'e')} yeni askerî yardım paketi açıkladı`, body: 'Paket hava savunma sistemleri ve topçu mühimmatı içeriyor.' }); }
    if (ha.length && rng() < 0.3) { const x = pick(rng, ha); out.push({ week: wk(), country: x, target: w.a, kind: 'arms_deal', headline: `${cname(s, x)} ile ${cname(s, w.a)} arasında silah anlaşması`, body: '' }); }
    if (Math.max(w.wa, w.wb) > 60 && rng() < 0.25) { const m = pick(rng, MEDIATORS.filter(x => W.c[x] && x !== w.a && x !== w.b)); if (m) out.push({ week: wk(), country: m, target: w.a, kind: 'mediate', headline: `${cname(s, m)} ${cname(s, w.a)}–${cname(s, w.b)} arasında arabuluculuk teklif etti`, body: '' }); }
  }
  // oyuncuya karşı tavır: ilişkisi çok iyi/kötü olan bir iki ülke
  const rels = Object.entries(s.relations).filter(([c]) => live(s, c));
  const foe = rels.filter(([, v]) => v < -45).sort((a, b) => a[1] - b[1])[0], friend = pick(rng, rels.filter(([, v]) => v > 50));
  if (foe && rng() < 0.35) out.push({ week: wk(), country: foe[0], target: my, kind: rng() < 0.6 ? 'condemn' : 'exercise', headline: '', body: '' });
  if (friend && rng() < 0.3) out.push({ week: wk(), country: friend[0], target: my, kind: 'summit', headline: `${cname(s, friend[0])} ile ${s.sc.name} arasında üst düzey görüşme`, body: 'Taraflar ticaret ve güvenlik işbirliğini derinleştirme kararı aldı.' });
  return out.slice(0, 10);
}

// ─── sakin haftalar: küçük ama gerçekçi gelişmeler ───
function fillers(s, rng, n) {
  const W = s.W, ids = Object.keys(W.c).filter(c => live(s, c));
  const big = ids.filter(c => (MIL[c] || 0) >= 14 || (s.countryInfo[c]?.gdp || 0) > 4e5);
  const N = (c) => cname(s, c);
  const T = [
    () => { const a = pick(rng, big), b = pick(rng, ids.filter(x => x !== a && relOf(s, a, x) > 20)); if (!b) return; addRel(s, a, b, 2);
      item(s, 2, `${N(a)} lideri ${ek(N(b), 'e')} resmi ziyaret gerçekleştirdi`, `${leaderOf(s, a) || 'Liderler'} ve ${leaderOf(s, b) || 'mevkidaşı'} enerji, ticaret ve güvenlik alanlarında işbirliği anlaşmaları imzaladı.`, a, 'diplomasi', b); },
    () => { const a = pick(rng, big), b = pick(rng, ids.filter(x => x !== a && relOf(s, a, x) > 10 && (s.countryInfo[x]?.gdp || 0) > 1e5)); if (!b) return; addRel(s, a, b, 3); W.c[a].growth += 0.05; W.c[b].growth += 0.05;
      item(s, 2, `${N(a)} ile ${N(b)} arasında ticaret anlaşması`, 'Gümrük vergilerinin kademeli olarak kaldırılması öngörülüyor.', a, 'ekonomi', b); },
    () => { const a = pick(rng, big); const g = W.c[a].growth;
      item(s, 1.5, `IMF, ${N(a)} için büyüme tahminini ${g > 2.5 ? 'yükseltti' : 'düşürdü'}`, `Fon, ${ek(N(a), 'in')} bu yıl %${String(round(g, 1)).replace('.', ',')} büyümesini bekliyor.`, a, 'ekonomi'); },
    () => { const a = pick(rng, big.filter(c => ['dem', 'hyb'].includes(W.c[c].regime))); if (!a) return; W.c[a].stab -= 1.5;
      item(s, 2, `${ek(N(a), 'de')} yolsuzluk skandalı`, 'Muhalefet, iki bakanın istifasını istedi; hükümet iddiaları reddetti.', a, 'siyaset'); },
    () => { const a = pick(rng, big.filter(c => W.c[c].regime === 'dem')); if (!a) return;
      item(s, 1.5, `${ek(N(a), 'de')} bütçe tartışması`, 'Savunma ve sosyal harcamalar arasındaki denge meclisi ikiye böldü.', a, 'siyaset'); },
    () => { const up = W.oil < 95 && W.fed < 4.5;
      item(s, 1.5, `Küresel borsalarda ${up ? 'yükseliş' : 'dalgalı seyir'}`, up ? 'Yatırımcılar düşük enerji fiyatları ve faiz indirimi beklentisiyle risk iştahını artırdı.' : 'Jeopolitik riskler ve faiz belirsizliği piyasaları baskılıyor.', null, 'ekonomi'); },
    () => { const a = pick(rng, ids.filter(c => W.c[c].align === 'east')), b = pick(rng, ids.filter(c => W.c[c].align === 'west' && (MIL[c] || 0) >= 30)); if (!a || !b) return; addRel(s, a, b, -2);
      item(s, 2, `${N(b)}, ${ek(N(a), 'i')} insan hakları ihlalleriyle suçladı`, `${N(a)} açıklamayı "iç işlerine müdahale" olarak niteledi.`, b, 'diplomasi', a); },
    () => { const a = pick(rng, ['CHN', 'USA', 'IND', 'JPN', 'KOR', 'FRA', 'RUS'].filter(c => live(s, c)));
      if (a) item(s, 1.5, `${N(a)} yeni uzay görevini başarıyla fırlattı`, 'Görev, yörüngede kalıcı istasyon hedefinin bir parçası.', a, 'dünya'); },
  ];
  const used = new Set();
  for (let i = 0; i < n * 3 && ITEMS.length < 5; i++) {
    const j = Math.floor(rng() * T.length);
    if (used.has(j) || (j === T.length - 1 && rng() < 0.8)) continue; // uzay haberi seyrek
    used.add(j); T[j]();
  }
}

// ─── oyuncuya yansıyan etkiler (aylık) ───
const EXPORTERS = ['RUS', 'SAU', 'NOR', 'IRN', 'IRQ', 'ARE', 'KWT', 'QAT', 'CAN', 'NGA', 'VEN', 'KAZ', 'AZE', 'DZA', 'LBY', 'AGO', 'OMN'];
function monthEffectsOnPlayer(s, rng, rep) {
  const W = s.W, my = me(s), nb = s.countryInfo[my]?.nb || [];
  const oilD = (W.oil - 95) / 100;
  if (EXPORTERS.includes(my)) { s.econ.growth += oilD * 0.5; s.deficitShock = (s.deficitShock || 0) + oilD * 0.3; }
  else { s.econ.inflation += oilD * 0.9 * Math.max(0.4, s.sc.economy?.vol ?? 0.4); s.econ.growth -= Math.max(0, oilD) * 0.25; }
  if (Math.abs(oilD) > 0.15) rep?.notes.push(`Petrol fiyatları (${round(W.oil, 0)}) ${EXPORTERS.includes(my) ? 'ihracat gelirlerini' : 'enflasyonu'} etkiledi.`);
  if (W.fedMove) { const em = !['USA', 'DEU', 'JPN', 'GBR', 'FRA', 'CHE', 'NLD'].includes(my); if (em) s.market = clamp((s.market ?? 50) - W.fedMove * 8, 0, 100); W.fedMove = 0; }
  // komşudaki savaş: göç baskısı ve piyasa
  for (const w of W.wars) {
    const inv = [w.a, w.b].filter(Boolean);
    if (inv.some(x => nb.includes(x)) && (w.kind === 'inter' || w.intensity >= 0.5)) {
      s.market = clamp((s.market ?? 50) - 0.6, 0, 100);
      if (rng() < 0.15) spawnThread(s, { kind: 'goc', heat: 35, cause: { type: 'event', label: `${inv.map(x => cname(s, x)).join('–')} çatışmaları` } }, rep);
    }
  }
  // dünya ilişkileri: oyuncunun ilişkisi blok hizasına göre kayar (müttefiklerin düşmanı)
  for (const w of W.wars.filter(x => x.kind === 'inter' && x.t0 === s.t)) {
    if ((s.relations[w.a] ?? 0) > 50) s.relations[w.b] = clamp((s.relations[w.b] ?? 0) - 4, -100, 100);
    if ((s.relations[w.b] ?? 0) > 50) s.relations[w.a] = clamp((s.relations[w.a] ?? 0) - 4, -100, 100);
  }
}

// ───────────────────────── Yapay zekâ hükümetlerinin hamleleri ─────────────────────────
export const MOVE_KINDS = ['mobilize', 'ultimatum', 'declare_war', 'offer_peace', 'ceasefire', 'sanction', 'lift_sanction', 'military_aid', 'arms_deal', 'alliance', 'summit', 'condemn', 'normalize', 'mediate', 'exercise', 'crackdown', 'reform', 'election_call', 'stimulus', 'border_incident', 'statement'];
// Yapay zekânın önerdiği bir hamleyi gerçekçilik kontrolünden geçirip uygula
export function applyMove(s, m, rng) {
  const W = s.W, a = m.country, b = m.target;
  if (!a || !live(s, a)) return;
  const h = (m.headline || '').slice(0, 140), body = (m.body || '').slice(0, 400);
  const A = cname(s, a), B = b ? cname(s, b) : '';
  const DEF = {
    mobilize: [`${A} ${ek(B, 'in')} sınırına asker yığıyor`, 'Bölgedeki zırhlı birlik hareketliliği uydu görüntülerine yansıdı.'],
    exercise: [`${A}${B ? ' ' + B + ' yakınında' : ''} büyük tatbikat başlattı`, 'Tatbikata kara, hava ve deniz unsurları katılıyor.'],
    ultimatum: [`${ek(A, 'den')} ${ek(B, 'e')} ültimatom`, ''], sanction: [`${A}, ${ek(B, 'e')} yaptırım uyguladı`, 'Yaptırımlar finans ve enerji sektörlerini hedefliyor.'],
    lift_sanction: [`${A}, ${ek(B, 'e')} yönelik yaptırımları kaldırdı`, ''], military_aid: [`${A} ${ek(B, 'e')} askerî yardım gönderiyor`, ''],
    arms_deal: [`${A} ile ${B} arasında silah anlaşması`, ''], alliance: [`${A} ile ${B} ittifak anlaşması imzaladı`, ''],
    normalize: [`${A} ile ${B} ilişkileri normalleştiriyor`, 'Büyükelçiler göreve iade edilecek.'], summit: [`${A} ile ${B} arasında zirve`, ''],
    condemn: [`${A}, ${ek(B, 'i')} sert dille kınadı`, ''], border_incident: [`${A}–${B} sınırında çatışma`, ''],
    mediate: [`${A} arabuluculuk teklif etti`, ''], crackdown: [`${A} muhalefete yönelik baskıyı artırdı`, 'Çok sayıda gazeteci ve aktivist gözaltına alındı.'],
    reform: [`${A} reform paketini açıkladı`, ''], stimulus: [`${A} ekonomik teşvik paketi açıkladı`, ''], election_call: [`${A} erken seçime gidiyor`, ''],
    offer_peace: [`${A} barış görüşmesi teklif etti`, ''], ceasefire: [`${A} ateşkes ilan etti`, ''], statement: [`${A} hükümetinden açıklama`, ''], declare_war: [`${A} ${ek(B, 'e')} savaş tehdidi`, ''],
  }[m.kind] || [`${A} hükümetinden açıklama`, ''];
  const say = (imp, tag = 'diplomasi', head = h, bod = body) => item(s, imp, head || DEF[0], bod || DEF[1], a, tag, b && b !== a ? b : null);
  const vsPlayer = b === me(s);
  switch (m.kind) {
    case 'mobilize': case 'exercise':
      if (b && live(s, b)) { addTen(s, a, b, m.kind === 'mobilize' ? 8 : 4); if (m.kind === 'mobilize' && !vsPlayer && tensionOf(s, a, b) > 62 && rng() < (m.ai ? 0.6 : 0.3)) startCrisis(s, a, b, rng, ''); }
      if (vsPlayer) spawnThread(s, { kind: (s.countryInfo[me(s)]?.nb || []).includes(a) ? 'sinir' : 'diplo', country: a, heat: m.kind === 'mobilize' ? 45 : 30, cause: { type: 'event', label: h || `${cname(s, a)} tatbikatı` } });
      W.c[a].ready = clamp((W.c[a].ready || 70) + 4, 0, 100);
      return say(5, 'savaş');
    case 'ultimatum':
      if (!b) return;
      if (vsPlayer) { spawnThread(s, { kind: 'diplo', country: a, heat: 60, cause: { type: 'event', label: h || 'Ültimatom' } }); s.relations[a] = clamp((s.relations[a] ?? 0) - 10, -100, 100); return say(7); }
      if (!live(s, b)) return;
      addTen(s, a, b, 10);
      if (!W.crises.some(c => key(c.a, c.b) === key(a, b))) startCrisis(s, a, b, rng);
      { const cr = W.crises.find(c => key(c.a, c.b) === key(a, b)); if (cr) { cr.stage = 2; cr.wk = W.wk - 2; } }
      return say(7);
    case 'declare_war': {
      if (!b || b === a) return;
      if (vsPlayer) {
        // oyuncuya savaş: ancak gerçekten düşmanca bir ilişki ve uygun güç dengesi varsa
        if ((s.relations[a] ?? 0) < -55 && s.threads.some(t => t.country === a && ['sinir', 'diplo'].includes(t.kind) && t.heat > 50)) HOOKS.enemyWar?.(s, a);
        else { spawnThread(s, { kind: 'sinir', country: a, heat: 50, cause: { type: 'event', label: `${cname(s, a)} savaş tehdidi` } }); item(s, 7, `${cname(s, a)} ${ek(s.sc.name, 'i')} savaşla tehdit etti`, body, a, 'savaş', b); }
        return;
      }
      if (!live(s, b) || W.wars.some(w => w.kind === 'inter' && key(w.a, w.b) === key(a, b))) return;
      const ten = tensionOf(s, a, b), r = basePower(s, a) / Math.max(1, basePower(s, b));
      const nuke = NUKES.includes(a) && NUKES.includes(b), nato = BLOCS.NATO.includes(b) && !BLOCS.NATO.includes(a);
      const p = ten < 45 ? 0 : clamp(0.2 + (ten - 45) / 80 + (r - 1) * 0.2, 0, 0.85) * (nuke ? 0.1 : 1) * (nato ? 0.2 : 1);
      if (rng() < p) startInterWar(s, a, b, rng, body.slice(0, 160));
      else { addTen(s, a, b, 10); startCrisis(s, a, b, rng); item(s, 6, `${cname(s, a)} ile ${cname(s, b)} savaşın eşiğinde`, `${cname(s, a)} sert açıklamalar yaptı ancak${nuke ? ' nükleer caydırıcılık nedeniyle' : nato ? ' NATO\'nun kolektif savunma maddesi nedeniyle' : ''} henüz harekâta girişmedi.`, a, 'savaş', b); }
      return;
    }
    case 'offer_peace': case 'ceasefire': {
      const war = W.wars.find(w => w.kind === 'inter' && (key(w.a, w.b) === key(a, b || '')));
      if (!war) return say(3);
      const tired = Math.max(war.wa, war.wb);
      if (m.kind === 'ceasefire' && rng() < 0.6) { war.truceUntil = W.wk + 1 + Math.floor(rng() * 3); return say(6, 'diplomasi', h || 'Geçici ateşkes ilan edildi'); }
      if (rng() < clamp((tired - 35) / 70 + (war.t0 < s.t - 24 ? 0.1 : 0), 0.05, 0.85)) endInterWar(s, war, rng, m.mediator && W.c[m.mediator] ? m.mediator : null);
      else item(s, 5, h || 'Barış teklifi reddedildi', `${body} Taraflar şartlarda uzlaşamadı.`, a, 'diplomasi', b);
      return;
    }
    case 'sanction':
      if (!b) return;
      if (vsPlayer) { if (!s.treaties.some(t => t.c === a && t.type === 'sanction')) { s.treaties.push({ c: a, type: 'sanction', t: s.t, by: 'them' }); addNews(s, { title: h || `${cname(s, a)} yaptırım uyguladı`, body, tag: 'dünya', country: a }); } s.relations[a] = clamp((s.relations[a] ?? 0) - 10, -100, 100); return say(6, 'ekonomi'); }
      if (!W.sanc.some(z => z.by === a && z.on === b)) W.sanc.push({ by: a, on: b, t: s.t });
      addRel(s, a, b, -12); return say(5, 'ekonomi');
    case 'lift_sanction':
      if (vsPlayer) { s.treaties = s.treaties.filter(t => !(t.c === a && t.type === 'sanction')); s.relations[a] = clamp((s.relations[a] ?? 0) + 8, -100, 100); return say(5, 'ekonomi'); }
      W.sanc = W.sanc.filter(z => !(z.by === a && z.on === b)); addRel(s, a, b, 8); return say(4, 'ekonomi');
    case 'military_aid': case 'arms_deal': {
      if (!b) return;
      const war = W.wars.find(w => w.a === b || w.b === b);
      if (war && war.kind === 'inter') { if (war.b === b) war.bSup = (war.bSup || 0) + basePower(s, a) * 0.05; else war.aSup = (war.aSup || 0) + basePower(s, a) * 0.05; }
      else if (war && war.kind === 'civil') war.bSup = (war.bSup || 0) + 1;
      if (live(s, b)) W.c[b].ready = clamp((W.c[b].ready || 70) + 3, 0, 100);
      addRel(s, a, b, 6); return say(4, 'savaş');
    }
    case 'alliance': case 'normalize': case 'summit':
      if (b) addRel(s, a, b, m.kind === 'alliance' ? 15 : 8), addTen(s, a, b, -10);
      return say(m.kind === 'alliance' ? 6 : 4);
    case 'condemn': case 'border_incident':
      if (b) { addRel(s, a, b, m.kind === 'condemn' ? -4 : -8); addTen(s, a, b, m.kind === 'condemn' ? 2 : 7); }
      if (vsPlayer && m.kind === 'border_incident') spawnThread(s, { kind: 'sinir', country: a, heat: 35, cause: { type: 'event', label: h || 'Sınır olayı' } });
      return say(m.kind === 'condemn' ? 3 : 5, m.kind === 'condemn' ? 'diplomasi' : 'savaş');
    case 'mediate': {
      const war = W.wars.find(w => w.kind === 'inter');
      if (war && rng() < 0.15) endInterWar(s, war, rng, a); else say(3);
      return;
    }
    case 'crackdown': W.c[a].stab = clamp(W.c[a].stab + 3, 0, 100); for (const x of ['USA', 'GBR', 'FRA', 'DEU']) addRel(s, x, a, -3); return say(4, 'siyaset');
    case 'reform': case 'stimulus': W.c[a].growth += m.kind === 'stimulus' ? 0.3 : 0.1; W.c[a].stab = clamp(W.c[a].stab + 2, 0, 100); return say(3, m.kind === 'stimulus' ? 'ekonomi' : 'siyaset');
    case 'election_call': if (W.c[a].elec != null) W.c[a].elec = s.t + 2; return say(4, 'siyaset');
    default: return say(2);
  }
}

// ───────────────────────── Oyuncunun dünya savaşlarına müdahalesi ─────────────────────────
export function npcWarOf(s, c) { return s.W?.wars.find(w => w.kind === 'inter' && (w.a === c || w.b === c) && w.a !== me(s) && w.b !== me(s)); }
export function civilWarOf(s, c) { return s.W?.wars.find(w => w.kind === 'civil' && w.b === c); }
export function aidSide(s, c) {
  const war = npcWarOf(s, c); if (!war) return { ok: false, msg: 'Bu ülke savaşta değil.' };
  if (!isGovHead(s)) return { ok: false, msg: 'Askerî yardım kararını hükümet verir.' };
  if (s.pc < 10) return { ok: false, msg: 'Yetersiz siyasi sermaye (10).' };
  s.pc -= 10;
  const other = war.a === c ? war.b : war.a;
  const amt = (HOOKS.ourPower ? HOOKS.ourPower(s) : 20) * 0.1;
  if (war.a === c) war.aSup += amt; else war.bSup += amt;
  s.relations[c] = clamp((s.relations[c] ?? 0) + 15, -100, 100);
  s.relations[other] = clamp((s.relations[other] ?? 0) - 25, -100, 100);
  s.deficitShock = (s.deficitShock || 0) - 0.15;
  if (s.military) s.military.ready = clamp((s.military.ready ?? 70) - 2, 0, 100);
  addNews(s, { title: `${ek(cname(s, c), 'e')} askerî yardım paketi`, body: `Hükümet, ${cname(s, other)} ile savaşan ${ek(cname(s, c), 'e')} silah ve mühimmat gönderiyor. ${cname(s, other)} sert tepki gösterdi.`, tag: 'dünya', country: c });
  if ((s.relations[other] ?? 0) < -60 && Math.random() < 0.25) spawnThread(s, { kind: 'diplo', country: other, heat: 55, cause: { type: 'action', label: 'Karşı tarafa askerî yardım' } });
  return { ok: true, msg: `${ek(cname(s, c), 'e')} askerî yardım gönderildi.` };
}
export function mediate(s, c, rng = Math.random) {
  const war = npcWarOf(s, c); if (!war) return { ok: false, msg: 'Bu ülke savaşta değil.' };
  if (!isGovHead(s)) return { ok: false, msg: 'Arabuluculuğu hükümet yürütür.' };
  if (s.pc < 8) return { ok: false, msg: 'Yetersiz siyasi sermaye (8).' };
  s.pc -= 8;
  const rA = s.relations[war.a] ?? 0, rB = s.relations[war.b] ?? 0;
  const p = clamp(0.06 + Math.max(war.wa, war.wb) / 250 + Math.min(rA, rB) / 300, 0.02, 0.6);
  if (rng() < p) {
    ITEMS = []; endInterWar(s, war, rng, me(s));
    const it = ITEMS[0]; ITEMS = null;
    s.relations[war.a] = clamp(rA + 8, -100, 100); s.relations[war.b] = clamp(rB + 8, -100, 100);
    s.approvalMod = clamp((s.approvalMod || 0) + 2, -10, 10);
    addNews(s, { title: `Arabuluculuğumuzla ${cname(s, war.a)}–${cname(s, war.b)} savaşı sona erdi`, body: it?.b || '', tag: 'dünya', country: c });
    return { ok: true, msg: 'Arabuluculuk başarılı: taraflar anlaştı.' };
  }
  s.relations[war.a] = clamp(rA + 2, -100, 100); s.relations[war.b] = clamp(rB + 2, -100, 100);
  addNews(s, { title: `${cname(s, war.a)}–${cname(s, war.b)} görüşmeleri sonuçsuz`, body: 'Ev sahipliğimizde yapılan görüşmelerde taraflar uzlaşamadı.', tag: 'dünya', country: c });
  return { ok: false, msg: 'Görüşmeler sonuçsuz kaldı (olasılık ~%' + Math.round(p * 100) + ').' };
}

// ───────────────────────── Yapay zekâ için özet ─────────────────────────
export function keyActors(s, n = 26) {
  const W = s.W, my = me(s), nb = s.countryInfo[my]?.nb || [];
  const score = (c) => (MIL[c] || 0) + (nb.includes(c) ? 40 : 0) + (W.wars.some(w => w.a === c || w.b === c) ? 30 : 0) + Math.max(0, ...Object.entries(W.ten).filter(([k]) => k.split('|').includes(c)).map(([, v]) => v)) * 0.5 + Math.abs(s.relations[c] ?? 0) * 0.15;
  return Object.keys(W.c).filter(c => live(s, c)).sort((a, b) => score(b) - score(a)).slice(0, n);
}
export function worldSummary(s) {
  const W = ensureWorld(s);
  const actors = keyActors(s);
  const line = (c) => {
    const f = W.c[c];
    const tens = Object.entries(W.ten).filter(([k]) => k.split('|').includes(c)).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k.split('|').find(x => x !== c)} ${round(v, 0)}`).join(', ');
    return `- ${c} ${cname(s, c)} | lider: ${leaderOf(s, c) || '?'} | ${REGIME_NAME[f.regime]} | ${ALIGN_NAME[f.align]} | istikrar ${round(f.stab, 0)} | büyüme %${round(f.growth, 1)} | askerî güç ${round(basePower(s, c), 0)}${NUKES.includes(c) ? ' (nükleer)' : ''}${blocOf(c) ? ' | ' + blocOf(c) : ''} | ${s.sc.name} ile ilişki ${round(s.relations[c] ?? 0, 0)}${tens ? ' | gerginlik: ' + tens : ''}${W.sanc.filter(z => z.on === c).length ? ` | yaptırım altında (${W.sanc.filter(z => z.on === c).length})` : ''}`;
  };
  const wars = W.wars.map(w => w.kind === 'civil' ? `- İç savaş ${w.b} ${cname(s, w.b)}: hükümet vs ${w.rebels}, isyancı kontrolü %${round(w.occ, 0)}` : `- Savaş ${w.a}→${w.b} ${cname(s, w.a)}–${cname(s, w.b)}: başlangıç ${fmtDate(w.t0)}, cephe ${round(w.front, 0)} (+ saldıran lehine), işgal %${round(w.occ, 0)}, yorgunluk ${round(w.wa, 0)}/${round(w.wb, 0)}`).join('\n');
  const recent = W.gaz.slice(0, 4).flatMap(g => g.items.slice(0, 3).map(i => `• ${weekLabel(g.wk)}: ${i.h}`)).join('\n');
  return { actors, text: `Kilit ülkeler:\n${actors.map(line).join('\n')}\nSüren savaşlar:\n${wars || 'yok'}\nKrizler: ${W.crises.map(c => `${c.a}→${c.b} aşama ${c.stage}`).join(', ') || 'yok'}\nDonmuş çatışmalar: ${W.frozen.map(f => `${f.by} ${f.of} topraklarının %${f.occ}'ini tutuyor`).join('; ') || 'yok'}\nPetrol endeksi ${round(W.oil, 0)}, Fed faizi %${W.fed}\nSon gelişmeler:\n${recent || 'yok'}` };
}
