// Simülasyon motoru: demografi (Victoria tarzı nüfus grupları), ekonomi, anketler, seçimler, koalisyon, meclis, diplomasi.
import { OCCUPATIONS, OCC, POLICIES, POLICY, OFFLINE_EVENTS, OFFLINE_DILEMMAS, DIPLO_ACTIONS, BILL_TEMPLATES } from '../data/common.js';
import { LEADERS, POWER_NOTES, defaultRelation } from '../data/world.js';
import { clamp, sum, normalize, mulberry32, gauss, pick, round, fmtDate, tIndex, hashStr } from '../util.js';

export const SAVE_VERSION = 4;

// ───────────────────────── Demografi ─────────────────────────
export function buildDemography(sc) {
  const occIds = OCCUPATIONS.map(o => o.id);
  for (const [id, r] of Object.entries(sc.regions)) {
    const u = r.urban ?? 0.6;
    const occ = {};
    for (const o of occIds) {
      let v = (sc.occBase[o] || 1) * ((r.occMod && r.occMod[o]) || 1);
      if (o === 'farmer') v *= Math.max(0.03, (1.55 - u) / 0.85);
      if (o === 'whitecollar' || o === 'capitalist') v *= 0.6 + u * 0.6;
      occ[o] = v;
    }
    r.occ = normalize(occ, 100);
    const f = r.fert || 1;
    const age = { ...sc.ageBase };
    age.a0 *= f; age.a15 *= (0.6 + 0.4 * f); age.a65 /= f;
    r.age = normalize(age, 100);
    const uniPct = (r.uni ?? 0.25) * 100;
    const low = Math.max(5, sc.eduBase.low * (1.5 - u * 0.7) * (0.6 + 0.4 * f));
    r.edu = { low, mid: Math.max(10, 100 - low - uniPct), uni: uniPct };
    r.edu = normalize(r.edu, 100);
    r.youth = (r.age.a15 + r.age.a25 * 0.5) / 100;
    r.income = r.income || 1;
    r.attr = r.attr || {};
  }
  sc.totalPop = sum(Object.values(sc.regions).map(r => r.pop));
  // ulusal ağırlıklar
  const nat = { occ: {}, rel: {}, eth: {}, age: {}, edu: {} };
  for (const r of Object.values(sc.regions)) {
    const w = r.pop / sc.totalPop;
    for (const k of ['occ', 'rel', 'eth', 'age', 'edu']) for (const [g, v] of Object.entries(r[k] || {})) nat[k][g] = (nat[k][g] || 0) + v * w;
  }
  sc.national = nat;
  if (!sc.system.seats) sc.system.seats = 300;
  const sys = sc.system;
  // seçim bölgesi sandalyeleri yoksa nüfusa göre dağıt
  const regs = Object.values(sc.regions);
  const given = sum(regs.map(r => r.seats || 0));
  if (sys.allocation === 'district' && given > 0 && given !== sys.seats && !regs.some(r => r.seats == null)) {
    apportion(regs, sys.seats, r => r.seats).forEach((s, i) => { regs[i].seats = s; });
  }
  if (sys.allocation === 'district' && regs.some(r => r.seats == null)) {
    apportion(regs, sc.system.seats, r => r.pop).forEach((s, i) => { regs[i].seats = s; });
  }
}

// En büyük kalan yöntemiyle paylaştırma
export function apportion(items, total, weightFn) {
  const w = items.map(weightFn), W = sum(w) || 1;
  const exact = w.map(x => x / W * total);
  const base = exact.map(Math.floor);
  let rem = total - sum(base);
  exact.map((x, i) => [x - base[i], i]).sort((a, b) => b[0] - a[0]).slice(0, rem).forEach(([, i]) => base[i]++);
  return base;
}

function affinity(p, r, sc) {
  const a = p.aff || {};
  let A = 0;
  if (a.occ) for (const [g, v] of Object.entries(a.occ)) A += (r.occ[g] || 0) / 100 * v;
  if (a.rel) for (const [g, v] of Object.entries(a.rel)) A += (r.rel[g] || 0) / 100 * v;
  if (a.eth) for (const [g, v] of Object.entries(a.eth)) A += (r.eth[g] || 0) / 100 * v;
  if (a.urban) A += a.urban * (r.urban ?? 0.6);
  if (a.uni) A += a.uni * (r.edu ? r.edu.uni / 100 : 0.25);
  if (a.young) A += a.young * (r.youth || 0.25) * 2;
  if (a.attr) for (const [k, v] of Object.entries(a.attr)) A += v * (r.attr[k] || 0);
  if (a.grp && r.grp) A += a.grp[r.grp] || 0;
  return A;
}

// Parti başına bölge afinitesi tablosu (önbellekli)
export function affinityTable(state) {
  const sc = state.sc;
  const orgKey = state.org ? Object.values(state.org).map(v => Math.round(v)).join(',') : '';
  const key = state.parties.map(p => p.id + ':' + JSON.stringify(p.aff) + JSON.stringify(state.regionBoost?.[p.id] || {})).join('|') + orgKey;
  if (state._affKey === key && state._aff) return state._aff;
  const tab = {};
  for (const p of state.parties) {
    tab[p.id] = {};
    const boost = state.regionBoost?.[p.id] || {};
    let sw = 0, sa = 0;
    for (const [rid, r] of Object.entries(sc.regions)) {
      if (!allowed(p, rid, r)) continue;
      const A = affinity(p, r, sc) + (boost[rid] || 0) + (p.id === state.playerId && state.org?.[rid] != null ? (state.org[rid] - (state.orgBase?.[rid] ?? state.org[rid])) / 120 : 0);
      tab[p.id][rid] = A; sw += r.pop; sa += A * r.pop;
    }
    const mean = sw ? sa / sw : 0;
    for (const rid in tab[p.id]) tab[p.id][rid] -= mean;
    tab[p.id]._share = sw / sc.totalPop;
  }
  Object.defineProperty(state, '_aff', { value: tab, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(state, '_affKey', { value: key, writable: true, enumerable: false, configurable: true });
  return tab;
}
function allowed(p, rid, r) {
  if (p.only && !p.only.includes(rid) && !p.only.includes(r.grp)) return false;
  if (p.exclude && (p.exclude.includes(rid) || p.exclude.includes(r.grp))) return false;
  return true;
}

// Ulusal anketten bölge oy oranları (yüzde). Kalibrasyonla ulusal ortalama ankete eşitlenir.
export function regionalShares(state, polls = null) {
  const sc = state.sc;
  const P = polls || Object.fromEntries(state.parties.map(p => [p.id, p.poll]));
  const othersPoll = polls?._others ?? state.others.poll;
  const aff = affinityTable(state);
  const regs = Object.entries(sc.regions);
  const c = {};
  for (const p of state.parties) c[p.id] = 1;
  let out = {};
  for (let iter = 0; iter < 5; iter++) {
    out = {};
    const agg = {};
    for (const [rid, r] of regs) {
      const raw = {};
      for (const p of state.parties) {
        const A = aff[p.id][rid];
        if (A === undefined) { raw[p.id] = 0; continue; }
        raw[p.id] = Math.max(0, P[p.id]) / Math.max(0.01, aff[p.id]._share) * Math.exp(clamp(A, -6, 6)) * c[p.id];
      }
      raw._others = othersPoll;
      const n = normalize(raw, 100);
      out[rid] = n;
      for (const p of state.parties) agg[p.id] = (agg[p.id] || 0) + n[p.id] * r.pop / sc.totalPop;
    }
    for (const p of state.parties) if (agg[p.id] > 0.001) c[p.id] *= Math.pow(Math.max(0.01, P[p.id]) / agg[p.id], 0.9);
  }
  return out;
}

export function nationalFromRegional(state, reg) {
  const sc = state.sc, out = {};
  for (const [rid, r] of Object.entries(sc.regions)) for (const [k, v] of Object.entries(reg[rid])) out[k] = (out[k] || 0) + v * r.pop / sc.totalPop;
  return out;
}

// İlçe tahmini: ilin değerleri + kentleşme farkı
export function districtShares(state, provShares, regionId, urbanDelta) {
  const out = {};
  for (const p of state.parties) {
    const a = p.aff || {};
    out[p.id] = (provShares[p.id] || 0) * Math.exp(clamp(((a.urban || 0) * 2.2 + (a.uni || 0) * 0.6 + (a.occ?.farmer || 0) * -0.8) * urbanDelta, -2.5, 2.5));
  }
  out._others = provShares._others || 0;
  return normalize(out, 100);
}

// ───────────────────────── Oyun kurulumu ─────────────────────────
export function newGame(sc, opts, worldCountries) {
  buildDemography(sc);
  const seed = (Date.now() ^ hashStr(sc.id)) >>> 0;
  const parties = sc.parties.map(p => ({ ...p, aff: JSON.parse(JSON.stringify(p.aff || {})), base: p.poll, poll: p.poll, seats: p.seats || 0, senate: p.senate || 0 }));
  if (opts.customParty) {
    const cp = opts.customParty;
    const start = cp.poll ?? 1.5;
    const tot = sum(parties.map(p => p.poll));
    parties.forEach(p => { p.poll *= (tot - start) / tot; p.base = p.poll; });
    parties.push({
      id: 'player', name: cp.name, short: cp.short, leader: cp.leader, color: cp.color, econ: cp.econ, social: cp.social, poll: start, base: start, seats: 0, senate: 0, custom: true,
      aff: buildCustomAffinity(cp, sc), wiki: null, leaderWiki: null,
    });
  }
  const playerId = opts.customParty ? 'player' : opts.partyId;
  const t0 = tIndex(sc.start?.y || 2027, sc.start?.m || 1);
  const state = {
    v: SAVE_VERSION, seed, t: t0, t0, sc, playerId,
    parties, others: { poll: sc.othersPoll || 0, seats: sc.othersSeats || 0 },
    econ: { ...sc.economy }, econ0: { ...sc.economy },
    policy: { ...sc.policy }, policy0: { ...sc.policy },
    sat: { occ: { ...sc.sat }, rel: {}, eth: {} }, satEvent: { occ: {}, rel: {}, eth: {} },
    approval: 40, stability: sc.stability ?? 62, pc: 40, funds: 60,
    gov: { ...sc.government, parties: [...sc.government.parties] },
    alliances: JSON.parse(JSON.stringify(sc.alliances || [])),
    threshold: sc.system.threshold,
    relations: {}, relations0: {}, treaties: [],
    partyRel: {}, pendingActions: [], news: [], chats: [], bills: [], history: [], elections: [], actionLog: [],
    regionBoost: {}, dilemma: null, nextElection: tIndex(sc.nextElection.y, sc.nextElection.m), cbIndependent: false,
    pendingGov: null, campaignNotified: false, flags: {},
  };
  for (const r of sc.religions) state.sat.rel[r.id] = 50;
  for (const e of sc.ethnics) state.sat.eth[e.id] = 50;
  recomputeTagSat(state, true);
  // party relations
  for (const p of parties) if (p.id !== playerId) state.partyRel[p.id] = partyRelInit(parties.find(x => x.id === playerId), p, state);
  // world relations
  for (const c of worldCountries) {
    if (c.id === sc.id) continue;
    const r = sc.relations?.[c.id] ?? defaultRelation(sc.id, c.id, c.cont, worldCountries.find(x => x.id === sc.id)?.cont);
    state.relations[c.id] = r; state.relations0[c.id] = r;
  }
  state.worldGdp = sum(worldCountries.map(c => c.gdp || 0));
  state.countryInfo = Object.fromEntries(worldCountries.map(c => [c.id, { gdp: c.gdp, pop: c.pop, name: c.name, nb: c.nb || [], cont: c.cont, lx: c.lx, ly: c.ly }]));
  state.approval = computeApproval(state);
  state.score0 = Object.fromEntries(parties.map(p => [p.id, partyScore(state, p)]));
  pushHistory(state);
  addNews(state, { title: `${sc.name}: Yeni dönem başladı`, body: `Oyuncu partisi: ${playerParty(state).name}. Bir sonraki seçim: ${fmtDate(state.nextElection)}.`, tag: 'siyaset' });
  return state;
}

function partyRelInit(me, p, state) {
  if (!me) return 0;
  let r = 30 - 40 * ideoDist(me, p);
  if ((me.refuses || []).includes(p.id) || (p.refuses || []).includes(me.id)) r -= 40;
  if (state.gov.parties.includes(me.id) && state.gov.parties.includes(p.id)) r += 30;
  if (state.alliances.some(a => a.members.includes(me.id) && a.members.includes(p.id))) r += 25;
  return clamp(Math.round(r), -90, 90);
}

export function ideoDist(a, b) { return Math.hypot((a.econ || 0) - (b.econ || 0), (a.social || 0) - (b.social || 0)) / 2.83 * 2; }

function buildCustomAffinity(cp, sc) {
  const e = cp.econ, s = cp.social;
  const aff = {
    occ: { worker: -e * .5, service: -e * .3, unemployed: -e * .4, capitalist: e * .8, artisan: e * .3, farmer: s * .4, student: -s * .5 + .2, whitecollar: -s * .3 + e * .2, retired: s * .2 },
    rel: {}, eth: {}, urban: -s * .4, uni: -s * .6, young: (-s * .4) + .3,
  };
  for (const r of sc.religions) aff.rel[r.id] = (r.tags.religious || 0) * s * .8 + (r.tags.secular || 0) * -s * .9;
  for (const et of sc.ethnics) aff.eth[et.id] = (et.tags.minority || 0) * (cp.minorityFocus ? 1.5 : -s * .9) + (et.tags.nationalist || 0) * s * .5;
  if (cp.homeRegion) { aff.grp = { [sc.regions[cp.homeRegion]?.grp || '']: .4 }; }
  return aff;
}

export const playerParty = (s) => s.parties.find(p => p.id === s.playerId);
export const partyById = (s, id) => s.parties.find(p => p.id === id);
export const isGovHead = (s) => s.gov.head === s.playerId;
export const inGov = (s, id = s.playerId) => s.gov.parties.includes(id);
export const govHeadName = (s) => { const p = partyById(s, s.gov.head); return s.gov.headName || p?.leader?.split(' & ')[0] || '—'; };

export function addNews(state, n) {
  state.news.unshift({ t: state.t, id: Math.random().toString(36).slice(2, 9), ...n });
  if (state.news.length > 250) state.news.length = 250;
}

// ───────────────────────── Memnuniyet & onay ─────────────────────────
function dPol(state, k) { return ((state.policy[k] ?? 50) - (state.policy0[k] ?? 50)) / 50; }

function recomputeTagSat(state, init = false) {
  const sc = state.sc;
  const tagEffect = (tags) => {
    let v = 0;
    for (const P of POLICIES) {
      if (!P.tags) continue;
      const d = ((state.policy[P.key] ?? 50) - 50) / 50;
      for (const [tag, eff] of Object.entries(P.tags)) v += d * eff * (tags[tag] || 0);
    }
    return v;
  };
  for (const r of sc.religions) {
    const target = clamp(50 + tagEffect(r.tags) + (state.satEvent.rel[r.id] || 0), 2, 98);
    state.sat.rel[r.id] = init ? target : state.sat.rel[r.id] + (target - state.sat.rel[r.id]) * 0.25;
  }
  for (const e of sc.ethnics) {
    const target = clamp(50 + tagEffect(e.tags) + (state.satEvent.eth[e.id] || 0), 2, 98);
    state.sat.eth[e.id] = init ? target : state.sat.eth[e.id] + (target - state.sat.eth[e.id]) * 0.25;
  }
}

function updateOccSat(state) {
  const { econ, econ0, sc } = state;
  const ki = 12 / (sc.economy.inflTolerance || 5);
  for (const o of OCCUPATIONS) {
    let target = sc.sat[o.id] ?? 45;
    for (const P of POLICIES) if (P.occ?.[o.id]) target += dPol(state, P.key) * P.occ[o.id];
    target -= o.infl * (econ.inflation - econ0.inflation) * ki;
    target -= o.unemp * (econ.unemployment - econ0.unemployment) * 3;
    target += o.growth * (econ.growth - econ0.growth) * 2;
    target += (state.satEvent.occ[o.id] || 0);
    target = clamp(target, 2, 98);
    state.sat.occ[o.id] += (target - state.sat.occ[o.id]) * 0.25;
  }
  for (const dim of ['occ', 'rel', 'eth']) for (const k in state.satEvent[dim]) { state.satEvent[dim][k] *= 0.85; if (Math.abs(state.satEvent[dim][k]) < 0.1) delete state.satEvent[dim][k]; }
}

export function computeApproval(state) {
  const nat = state.sc.national;
  let a = 0, wsum = 0;
  for (const [g, w] of Object.entries(nat.occ)) { a += (state.sat.occ[g] ?? 50) * w; wsum += w; }
  const occAvg = a / wsum;
  const relAvg = sum(Object.entries(nat.rel).map(([g, w]) => (state.sat.rel[g] ?? 50) * w)) / 100;
  const ethAvg = sum(Object.entries(nat.eth).map(([g, w]) => (state.sat.eth[g] ?? 50) * w)) / 100;
  return clamp(occAvg * 0.7 + relAvg * 0.15 + ethAvg * 0.15 + (state.stability - 60) * 0.1 + (state.approvalMod || 0), 3, 97);
}

// Bölge bazlı hükümet memnuniyeti
export function regionApproval(state, r) {
  let a = 0;
  for (const [g, w] of Object.entries(r.occ)) a += (state.sat.occ[g] ?? 50) * w / 100;
  let rel = 0; for (const [g, w] of Object.entries(r.rel)) rel += (state.sat.rel[g] ?? 50) * w / 100;
  let eth = 0; for (const [g, w] of Object.entries(r.eth)) eth += (state.sat.eth[g] ?? 50) * w / 100;
  return a * 0.7 + rel * 0.15 + eth * 0.15;
}

function partyScore(state, p) {
  const nat = state.sc.national, a = p.aff || {};
  const dimScore = (dim, satDim) => {
    const comp = {};
    for (const [g, w] of Object.entries(nat[dim])) comp[g] = w * Math.exp(clamp((a[dim]?.[g] || 0), -4, 4));
    const n = normalize(comp, 1);
    return sum(Object.entries(n).map(([g, w]) => w * ((satDim[g] ?? 50) - 50) / 50));
  };
  return dimScore('occ', state.sat.occ) * 0.6 + dimScore('rel', state.sat.rel) * 0.2 + dimScore('eth', state.sat.eth) * 0.2;
}

// ───────────────────────── Aylık tur ─────────────────────────
export function rngFor(state, salt = 0) { return mulberry32((state.seed + state.t * 7919 + salt) >>> 0); }

export function stepEconomy(state, rng) {
  const { econ, econ0, sc } = state;
  const vol = sc.economy.vol ?? 0.3;
  let F = 0;
  for (const P of POLICIES) if (P.spend) F += dPol(state, P.key) * P.spend;
  const taxD = dPol(state, 'tax');
  const control = sc.economy.monetaryControl && !state.cbIndependent;
  const mon = control ? dPol(state, 'monetary') : 0;
  // enflasyon
  let inflT = sc.economy.inflAnchor + vol * (F * 2.5 - taxD * 1.0 + dPol(state, 'minWage') * 3 + dPol(state, 'civilPay') * 1.2 - mon * 8);
  if (state.cbIndependent) inflT = sc.economy.inflAnchor * 0.75 + vol * (F * 1.5);
  econ.inflation += (inflT - econ.inflation) * 0.06 + gauss(rng) * 0.12 * Math.max(0.3, vol * 2);
  econ.inflation = clamp(econ.inflation, -2, 200);
  // büyüme
  let growthEff = 0;
  for (const P of POLICIES) { if (P.growth) growthEff += dPol(state, P.key) * P.growth; if (P.growthLong) growthEff += dPol(state, P.key) * P.growthLong * Math.min(1, (state.t - state.t0) / 48); }
  const trade = tradeBonus(state);
  const growthT = sc.economy.potential + F * 0.8 - taxD * 0.6 + growthEff - mon * 1.5 + trade + (state.stability - 60) / 40 * 0.5 - Math.max(0, econ.inflation - sc.economy.inflAnchor * 1.5) * 0.02;
  econ.growth += (growthT - econ.growth) * 0.15 + gauss(rng) * 0.12;
  econ.growth = clamp(econ.growth, -15, 15);
  // işsizlik
  const uT = sc.economy.natU - (econ.growth - sc.economy.potential) * 0.5 + dPol(state, 'minWage') * 0.4 + dPol(state, 'labor') * 0.3;
  econ.unemployment = clamp(econ.unemployment + (uT - econ.unemployment) * 0.08 + gauss(rng) * 0.04, 0.8, 40);
  // bütçe ve borç
  const defT = econ0.deficit + taxD * 2.5 - F * 2.0 + (econ.growth - sc.economy.potential) * 0.3 + (state.deficitShock || 0);
  econ.deficit += (defT - econ.deficit) * 0.2;
  state.deficitShock = (state.deficitShock || 0) * 0.8;
  econ.debt = clamp(econ.debt - econ.deficit / 12 - econ.debt * (econ.growth + 0.3 * Math.min(econ.inflation, 40)) / 100 / 12, 0, 400);
  // faiz
  if (control) econ.interest += ((econ.inflation + 5 + mon * 10) - econ.interest) * 0.3;
  else econ.interest += ((sc.economy.inflAnchor + (econ.inflation - sc.economy.inflAnchor) * 1.3 + 0.2) - econ.interest) * 0.05;
  econ.interest = clamp(econ.interest, 0, 120);
  econ.gdp = (econ.gdp || 1000) * (1 + econ.growth / 100 / 12);
}

function tradeWeight(state, c) {
  return state.sc.trade?.[c] ?? clamp((state.countryInfo?.[c]?.gdp || 0) / (state.worldGdp || 1e8) * 0.4, 0.0005, 0.04);
}
export function tradeBonus(state) {
  let b = 0;
  for (const [c, rel] of Object.entries(state.relations)) {
    const w = tradeWeight(state, c);
    b += w * (rel - (state.relations0[c] ?? rel)) / 100 * 1.5;
  }
  for (const tr of state.treaties) {
    const w = tradeWeight(state, tr.c);
    if (tr.type === 'trade') b += w * 3;
    if (tr.type === 'sanction') b -= w * 4;
  }
  return clamp(b, -3, 3);
}

function stepPolls(state, rng) {
  const head = state.gov.head;
  const targets = {};
  for (const p of state.parties) {
    const sc = partyScore(state, p) - (state.score0[p.id] ?? 0);
    let g;
    if (p.id === head) g = 1.1; else if (state.gov.parties.includes(p.id)) g = 0.7; else g = -0.55;
    targets[p.id] = Math.max(0.05, p.base) * Math.exp(clamp(g * sc * 1.6, -1.5, 1.5));
  }
  const tot = sum(Object.values(targets)), avail = 100 - state.others.poll;
  for (const p of state.parties) {
    const tgt = targets[p.id] / tot * avail;
    p.poll += (tgt - p.poll) * 0.18 + gauss(rng) * 0.12 * Math.sqrt(Math.max(1, p.poll) / 10);
    p.poll = Math.max(0.05, p.poll);
    p.base += (p.poll - p.base) * 0.03;
  }
  normalizePolls(state);
}

export function normalizePolls(state) {
  const avail = 100 - state.others.poll;
  const s = sum(state.parties.map(p => p.poll));
  state.parties.forEach(p => { p.poll = p.poll / s * avail; });
  const sb = sum(state.parties.map(p => p.base));
  state.parties.forEach(p => { p.base = p.base / sb * avail; });
}

export function applyPollDelta(state, partyId, delta, persist = 0.7) {
  const p = partyById(state, partyId);
  if (!p) return;
  p.poll = Math.max(0.05, p.poll + delta);
  p.base = Math.max(0.05, p.base + delta * persist);
}

function stepWorld(state) {
  for (const c in state.relations) {
    const r0 = state.relations0[c] ?? 0;
    state.relations[c] += (r0 - state.relations[c]) * 0.01;
  }
  // bölgesel kampanya etkileri zamanla söner
  for (const pid in state.regionBoost) for (const rid in state.regionBoost[pid]) {
    state.regionBoost[pid][rid] *= 0.97;
    if (Math.abs(state.regionBoost[pid][rid]) < 0.01) delete state.regionBoost[pid][rid];
  }
}

function npcGovernment(state, rng) {
  if (isGovHead(state)) return;
  const head = partyById(state, state.gov.head);
  if (!head) return;
  const pref = preferredPolicy(head);
  for (const [k, v] of Object.entries(pref)) {
    if (POLICY[k]?.law) continue;
    const cur = state.policy[k];
    if (Math.abs(v - cur) > 2) state.policy[k] = cur + Math.sign(v - cur) * Math.min(1.2, Math.abs(v - cur));
  }
  // ara sıra hükümet kanun teklifi
  if (rng() < 0.16) {
    const cands = BILL_TEMPLATES.filter(b => !b.special && Math.hypot((b.econ - head.econ), (b.social - head.social)) < 0.9 && (!b.needsControl || state.sc.economy.monetaryControl));
    if (cands.length) {
      const tpl = pick(rng, cands);
      const bill = { ...tpl, id: tpl.id + '-' + state.t, sponsor: head.id, t: state.t, status: 'pending' };
      const res = voteBill(state, bill);
      bill.status = res.passed ? 'passed' : 'failed'; bill.votes = res;
      state.bills.unshift(bill);
      if (res.passed) applyBill(state, bill);
      addNews(state, { title: `${head.short} teklifi: "${bill.title}" ${res.passed ? 'kabul edildi' : 'reddedildi'}`, body: `${state.sc.system.legislature} oylaması: ${res.yes} evet, ${res.no} hayır, ${res.abst} çekimser.`, tag: 'siyaset', party: head.id });
    }
  }
}

export function preferredPolicy(p) {
  const e = p.econ || 0, s = p.social || 0;
  return {
    tax: 50 - e * 22, minWage: 50 - e * 20, social: 50 - e * 22, health: 52 - e * 14, education: 52 - e * 8 - s * 4, defense: 50 + s * 20,
    infrastructure: 55, agriculture: 48 + s * 10, civilPay: 50 - e * 10,
  };
}

// Oyuncu eylemlerini çevrimdışı yorumlama
const OCC_WORDS = { retired: /emekli/i, farmer: /çiftçi|köylü|tarım/i, worker: /işçi|fabrika|sendika/i, student: /öğrenci|genç|üniversite/i, civil: /memur|kamu/i, artisan: /esnaf|zanaat|küçük işletme/i, unemployed: /işsiz/i, homemaker: /kadın|ev hanımı|anne/i, capitalist: /iş insan|işveren|sermaye|yatırımcı/i, whitecollar: /beyaz yaka|mühendis|doktor|avukat/i, service: /hizmet|garson|kurye/i };

export function offlineResolveActions(state, actions, rng) {
  const me = playerParty(state);
  const results = [];
  const camp = monthsToElection(state) <= 3 ? 1.5 : 1;
  for (const raw of actions) {
    const a = raw.toLowerCase();
    let delta = 0, funds = 0, pc = 0, note = [];
    const regionHit = Object.entries(state.sc.regions).find(([, r]) => a.includes(r.name.toLowerCase()));
    if (/miting|kampanya|gezi|turne|ziyaret|kapı kapı|saha/.test(a)) { delta += 0.25 + rng() * 0.45; funds -= 12; note.push('saha çalışması'); }
    if (/reklam|medya|televizyon|tv|sosyal medya|billboard|video|röportaj/.test(a)) { delta += 0.2 + rng() * 0.35; funds -= 22; note.push('medya kampanyası'); }
    if (/bağış|fon|para topla|gala/.test(a)) { funds += 20 + Math.round(rng() * 25); delta -= 0.05; note.push('bağış toplama'); }
    if (/protesto|yürüyüş|boykot|direniş/.test(a)) { delta += (rng() - 0.35) * 0.8; state.stability -= 1.5; note.push('sokak eylemi'); }
    if (/kongre|kurultay|teşkilat|örgüt|kadro/.test(a)) { pc += 5; me.base += 0.15; note.push('teşkilat güçlendirme'); }
    if (/program|vaat|manifesto|açıkla|paket|politika/.test(a)) { delta += 0.15 + rng() * 0.25; note.push('politika açıklaması'); }
    if (/skandal|iftira|karalama/.test(a)) { delta += (rng() - 0.6) * 0.8; note.push('riskli siyaset'); }
    for (const [occ, re] of Object.entries(OCC_WORDS)) if (re.test(a)) {
      me.aff.occ = me.aff.occ || {}; me.aff.occ[occ] = (me.aff.occ[occ] || 0) + 0.06; delta += 0.1; note.push(`${OCC[occ].name} odaklı`);
    }
    if (regionHit) {
      state.regionBoost[me.id] = state.regionBoost[me.id] || {};
      state.regionBoost[me.id][regionHit[0]] = (state.regionBoost[me.id][regionHit[0]] || 0) + 0.18;
      note.push(`${regionHit[1].name} odaklı`);
    }
    if (!note.length) { delta += (rng() - 0.3) * 0.35; note.push('genel siyasi faaliyet'); }
    if (state.funds + funds < 0) { delta *= 0.3; note.push('yetersiz fon'); funds = -state.funds; }
    delta *= camp;
    applyPollDelta(state, me.id, delta);
    state.funds += funds; state.pc = clamp(state.pc + pc, 0, 100);
    results.push({ action: raw, delta: round(delta, 2), funds, note: note.join(', ') });
  }
  return results;
}

// Yapay zekâ veya çevrimdışı tur etkilerini uygula (sınırlandırılmış)
export function applyTurnEffects(state, fx) {
  if (!fx) return;
  for (const n of fx.news || []) addNews(state, { title: n.title, body: n.body, tag: n.tag || 'siyaset', party: n.party || undefined, country: n.country || undefined });
  for (const pc of fx.pollChanges || []) if (partyById(state, pc.party)) applyPollDelta(state, pc.party, clamp(+pc.delta || 0, -3, 3));
  const e = fx.economy || {};
  state.econ.growth += clamp(+e.growth || 0, -2, 2);
  state.econ.inflation += clamp(+e.inflation || 0, -3, 5) * Math.max(0.3, state.sc.economy.vol);
  state.econ.unemployment = clamp(state.econ.unemployment + clamp(+e.unemployment || 0, -1, 1.5), 0.8, 40);
  state.approvalMod = clamp((state.approvalMod || 0) * 0.8 + clamp(+fx.approvalDelta || 0, -5, 5), -10, 10);
  state.stability = clamp(state.stability + clamp(+fx.stabilityDelta || 0, -8, 8), 0, 100);
  state.funds = Math.max(0, state.funds + clamp(+fx.fundsDelta || 0, -80, 80));
  for (const rc of fx.relationChanges || []) if (state.partyRel[rc.party] !== undefined) state.partyRel[rc.party] = clamp(state.partyRel[rc.party] + clamp(+rc.delta || 0, -30, 30), -100, 100);
  for (const cc of fx.countryRelations || []) if (state.relations[cc.country] !== undefined) state.relations[cc.country] = clamp(state.relations[cc.country] + clamp(+cc.delta || 0, -30, 30), -100, 100);
  for (const g of fx.groupMood || []) {
    const dim = state.sat.occ[g.group] !== undefined ? 'occ' : state.sat.rel[g.group] !== undefined ? 'rel' : state.sat.eth[g.group] !== undefined ? 'eth' : null;
    if (dim) state.satEvent[dim][g.group] = (state.satEvent[dim][g.group] || 0) + clamp(+g.delta || 0, -12, 12);
  }
  if (fx.dilemma && fx.dilemma.present && fx.dilemma.options?.length) state.dilemma = { title: fx.dilemma.title, description: fx.dilemma.description, options: fx.dilemma.options.slice(0, 4) };
}

export function applyDilemmaOption(state, opt) {
  const ef = opt.effects || opt;
  if (ef.occ) for (const [g, v] of Object.entries(ef.occ)) state.satEvent.occ[g] = (state.satEvent.occ[g] || 0) + v;
  if (ef.tags) for (const [tag, v] of Object.entries(ef.tags)) {
    for (const r of state.sc.religions) if (r.tags[tag]) state.satEvent.rel[r.id] = (state.satEvent.rel[r.id] || 0) + v * r.tags[tag];
    for (const e of state.sc.ethnics) if (e.tags[tag]) state.satEvent.eth[e.id] = (state.satEvent.eth[e.id] || 0) + v * e.tags[tag];
  }
  const num = (k) => +(ef[k] ?? 0) || 0;
  state.econ.inflation += clamp(num('inflation') || num('inflationDelta'), -3, 5);
  state.econ.growth += clamp(num('growth') || num('growthDelta'), -2, 2);
  state.econ.unemployment += clamp(num('unemployment'), -1, 2);
  state.deficitShock = (state.deficitShock || 0) + clamp(num('deficit'), -2, 2);
  state.stability = clamp(state.stability + clamp(num('stability') || num('stabilityDelta'), -10, 10), 0, 100);
  state.approvalMod = clamp((state.approvalMod || 0) + clamp(num('approval') || num('approvalDelta'), -6, 6), -10, 10);
  state.pc = clamp(state.pc + clamp(num('pc'), -20, 20), 0, 100);
  state.funds = Math.max(0, state.funds + clamp(num('funds') || num('fundsDelta'), -60, 60));
  if (num('pollDelta')) applyPollDelta(state, state.playerId, clamp(num('pollDelta'), -2, 2));
  if (num('rel')) { const c = state.dilemma?.country || pick(Math.random, Object.keys(state.relations)); if (state.relations[c] !== undefined) state.relations[c] = clamp(state.relations[c] + num('rel'), -100, 100); }
  if (num('relC') && state.dilemma?.country && state.relations[state.dilemma.country] !== undefined) state.relations[state.dilemma.country] = clamp(state.relations[state.dilemma.country] + num('relC'), -100, 100);
  if (num('market') && state.market != null) state.market = clamp(state.market + clamp(num('market'), -15, 15), 0, 100);
  if (num('heat') && state.dilemma?.threadId) {
    const th = (state.threads || []).find(t => t.id === state.dilemma.threadId);
    if (th) { th.heat = clamp(th.heat + clamp(num('heat'), -60, 40), 0, 100); (th.log = th.log || []).push({ t: state.t, text: `Hükümet kararı: "${opt.label}"` }); }
  }
  addNews(state, { title: `Karar: ${state.dilemma?.title || ''}`, body: `${govHeadName(state)} yönetimi "${opt.label}" seçeneğini tercih etti.`, tag: 'siyaset' });
  state.dilemma = null;
}

export function offlineWorldEvents(state, rng) {
  const fx = { news: [], pollChanges: [] };
  const n = rng() < 0.55 ? 1 : 0; // parti olayları artık politics.js'te durumdan türetiliyor
  const myNb = state.countryInfo[state.sc.id]?.nb || [];
  const countries = Object.keys(state.relations).filter(c => (state.countryInfo[c]?.gdp || 0) > 250000 || state.sc.trade?.[c] || myNb.includes(c));
  state.recentEvents = state.recentEvents || [];
  for (let i = 0; i < n; i++) {
    const base = OFFLINE_EVENTS.filter(e => !e.party && !/\{X\}/.test(e.title));
    const pool = base.filter(e => !state.recentEvents.includes(e.title));
    const ev = pick(rng, pool.length ? pool : base);
    if (ev.rare && rng() > 0.25) continue;
    state.recentEvents.push(ev.title);
    if (state.recentEvents.length > Math.max(2, base.length - 2)) state.recentEvents.shift();
    const party = pick(rng, state.parties.filter(p => p.id !== state.playerId));
    const c = pick(rng, countries.length ? countries : Object.keys(state.relations));
    const cname = state.countryInfo[c]?.name || c;
    const fill = (s) => s.replaceAll('{X}', cname).replaceAll('{P}', party.short).replaceAll('{L}', party.leader.split(' & ')[0]);
    fx.news.push({ title: fill(ev.title), body: fill(ev.body), tag: ev.tag, party: ev.party ? party.id : undefined, country: ev.rel ? c : undefined });
    if (ev.econ) { state.econ.inflation += (ev.econ.inflation || 0) * Math.max(.3, state.sc.economy.vol); state.econ.growth += ev.econ.growth || 0; }
    if (ev.occ) for (const [g, v] of Object.entries(ev.occ)) state.satEvent.occ[g] = (state.satEvent.occ[g] || 0) + v;
    if (ev.stability) state.stability = clamp(state.stability + ev.stability, 0, 100);
    if (ev.approval) state.approvalMod = clamp((state.approvalMod || 0) + ev.approval, -10, 10);
    if (ev.rel) state.relations[c] = clamp(state.relations[c] + ev.rel, -100, 100);
    if (ev.party && ev.poll) fx.pollChanges.push({ party: party.id, delta: ev.poll });
    if (ev.thread) (fx.newThreads = fx.newThreads || []).push({ ...ev.thread, country: ev.thread.kind === 'diplo' || ev.thread.kind === 'sinir' ? c : '', cause: fill(ev.title) });
  }
  if (isGovHead(state) && !state.dilemma && rng() < 0.05) {
    const d = pick(rng, OFFLINE_DILEMMAS);
    state.dilemma = JSON.parse(JSON.stringify(d));
  }
  return fx;
}

export function monthsToElection(state) { return state.nextElection - state.t; }

// Ayı ilerlet. turnFx: yapay zekânın/çevrimdışı motorun ürettiği etkiler.
export function advanceMonth(state, turnFx, onClose) {
  const rng = rngFor(state);
  applyTurnEffects(state, turnFx);
  npcGovernment(state, rng);
  stepEconomy(state, rng);
  updateOccSat(state);
  recomputeTagSat(state);
  stepWorld(state);
  stepPolls(state, rng);
  state.approval = computeApproval(state);
  state.stability = clamp(state.stability + ((50 + (state.approval - 40) * 0.5 + ((state.policy.freedom ?? 50) - 50) * 0.05 + 10) - state.stability) * 0.05, 0, 100);
  // kaynaklar
  const me = playerParty(state);
  state.funds = Math.round(state.funds + 3 + me.poll * 0.6);
  state.pc = clamp(state.pc + 3 + (isGovHead(state) ? state.approval / 18 : me.poll / 14), 0, 100);
  onClose?.(rng);
  coalitionHealth(state, rng);
  state.t += 1;
  state.pendingActions = [];
  pushHistory(state);
  const mte = monthsToElection(state);
  if (mte === 3 && !state.campaignNotified) { state.campaignNotified = true; addNews(state, { title: 'Seçim kampanyası resmen başladı', body: `Sandık ${fmtDate(state.nextElection)} tarihinde kurulacak. Kampanya eylemlerinin etkisi artıyor.`, tag: 'kampanya' }); }
  return { electionDue: mte <= 0 };
}

function pushHistory(state) {
  state.history.push({ t: state.t, polls: Object.fromEntries(state.parties.map(p => [p.id, round(p.poll, 2)])), approval: round(state.approval, 1), infl: round(state.econ.inflation, 2), unemp: round(state.econ.unemployment, 2), growth: round(state.econ.growth, 2) });
  if (state.history.length > 240) state.history.shift();
}

function coalitionHealth(state, rng) {
  if (!isGovHead(state) || state.sc.system.type !== 'parliamentary') return;
  for (const pid of [...state.gov.parties]) {
    if (pid === state.playerId) continue;
    if ((state.partyRel[pid] ?? 0) < -45 && rng() < 0.35) {
      state.gov.parties = state.gov.parties.filter(x => x !== pid);
      const p = partyById(state, pid);
      addNews(state, { title: `${p.short} koalisyondan çekildi`, body: `${p.leader.split(' & ')[0]}: "Bu hükümetle yola devam edemeyiz."`, tag: 'siyaset', party: pid });
    }
  }
  const seats = sum(state.gov.parties.map(id => partyById(state, id)?.seats || 0));
  if (seats < state.sc.system.seatsMajority && monthsToElection(state) > 4 && rng() < 0.12) {
    state.nextElection = state.t + 3;
    state.campaignNotified = false;
    addNews(state, { title: 'Güvensizlik oylaması: hükümet düştü', body: `Azınlık hükümeti meclis desteğini kaybetti. Erken seçim ${fmtDate(state.nextElection)} tarihinde.`, tag: 'siyaset' });
  }
}

// ───────────────────────── Seçimler ─────────────────────────
function dhondt(votes, seats, divisor = (k) => k + 1) {
  const res = {}; Object.keys(votes).forEach(k => res[k] = 0);
  const ids = Object.keys(votes).filter(k => votes[k] > 0);
  if (!ids.length) return res;
  for (let s = 0; s < seats; s++) {
    let best = null, bv = -1;
    for (const k of ids) { const q = votes[k] / divisor(res[k]); if (q > bv) { bv = q; best = k; } }
    res[best]++;
  }
  return res;
}

export function runElection(state, kind = null) {
  const rng = rngFor(state, 99);
  const sc = state.sc, sys = sc.system;
  // seçim günü sürprizi
  const polls = {};
  for (const p of state.parties) polls[p.id] = Math.max(0.05, p.poll * (1 + gauss(rng) * 0.05) + gauss(rng) * 0.35 * Math.sqrt(Math.min(1, p.poll / 10)));
  polls._others = state.others.poll;
  const reg = regionalShares(state, polls);
  for (const rid in reg) {
    for (const k in reg[rid]) reg[rid][k] = Math.max(0, reg[rid][k] * (1 + gauss(rng) * 0.04));
    reg[rid] = normalize(reg[rid], 100);
  }
  const nat = nationalFromRegional(state, reg);
  const turnout = clamp(sc.turnout ?? (sys.type === 'presidential' ? 84 : sys.type === 'us' ? 64 : 70) + gauss(rng) * 2, 40, 95);
  const result = { t: state.t, kind: kind || sys.type, national: nat, regional: reg, turnout, seats: {}, others: 0 };
  const isUSMid = sys.type === 'us' && (Math.floor(state.t / 12) % 4 !== 0);

  // Meclis sandalyeleri
  const thr = state.threshold ?? sys.threshold ?? 0;
  const eligible = new Set(state.parties.filter(p => {
    if (nat[p.id] >= thr) return true;
    if (sys.allianceThreshold) { const al = state.alliances.find(a => a.members.includes(p.id)); if (al && sum(al.members.map(m => nat[m] || 0)) >= thr) return true; }
    return false;
  }).map(p => p.id));
  const seats = {}; state.parties.forEach(p => seats[p.id] = 0);
  let othersSeats = 0;
  if (sys.method === 'fptp') {
    const k = sys.fptpK || 2.8;
    for (const [rid, r] of Object.entries(sc.regions)) {
      if (!r.seats) continue;
      const w = {};
      for (const [pid, v] of Object.entries(reg[rid])) w[pid] = Math.pow(v / 100, k) * (pid === '_others' ? 0.35 : 1);
      const items = Object.keys(w);
      const alloc = apportion(items, r.seats, (id) => w[id]);
      items.forEach((id, i) => { if (id === '_others') othersSeats += alloc[i]; else seats[id] += alloc[i]; });
    }
  } else if (sys.allocation === 'national') {
    const v = {}; for (const id of eligible) v[id] = nat[id];
    const div = sys.method === 'saintelague' ? (k) => 2 * k + 1 : (k) => k + 1;
    const res = dhondt(v, sys.seats, div);
    for (const id in res) seats[id] = res[id];
  } else {
    for (const [rid, r] of Object.entries(sc.regions)) {
      const v = {}; for (const id of eligible) v[id] = reg[rid][id];
      const res = dhondt(v, r.seats || 0);
      for (const id in res) seats[id] += res[id];
    }
  }
  result.seats = seats; result.othersSeats = othersSeats;
  for (const p of state.parties) p.seats = seats[p.id];
  state.others.seats = othersSeats;

  // Senato (ABD)
  if (sys.type === 'us') {
    const cls = Math.floor(state.t / 24) % 3;
    const ids = Object.keys(sc.regions).filter(id => id !== 'US-DC').sort();
    const won = {};
    ids.forEach((rid, i) => {
      if (i % 3 !== cls && (i + 1) % 3 !== cls) return;
      const w = Object.entries(reg[rid]).filter(([k]) => k !== '_others').sort((a, b) => b[1] - a[1])[0][0];
      won[rid] = w;
    });
    state.senateSeats = state.senateSeats || Object.fromEntries(state.parties.map(p => [p.id, p.senate || 0]));
    // önceki sahiplikler bilinmediği için: bu sınıftaki sandalyeleri eski oranla düş, yenilerini ekle
    const up = Object.keys(won).length;
    const tot = sum(Object.values(state.senateSeats)) || 100;
    for (const pid in state.senateSeats) state.senateSeats[pid] -= Math.round(state.senateSeats[pid] / tot * up);
    for (const w of Object.values(won)) state.senateSeats[w] = (state.senateSeats[w] || 0) + 1;
    const s2 = sum(Object.values(state.senateSeats));
    if (s2 !== 100) { const big = Object.entries(state.senateSeats).sort((a, b) => b[1] - a[1])[0][0]; state.senateSeats[big] += 100 - s2; }
    state.parties.forEach(p => p.senate = state.senateSeats[p.id] || 0);
    result.senate = { ...state.senateSeats };
  }

  // Cumhurbaşkanlığı / başkanlık
  if (sys.type === 'presidential' || (sys.type === 'us' && !isUSMid)) {
    result.president = presidentialRace(state, nat, reg, rng);
  }
  state.elections.unshift(result);
  if (state.elections.length > 12) state.elections.length = 12;

  // Sonraki seçim
  const term = sys.type === 'us' ? 24 : sys.termMonths;
  state.nextElection = state.t + term;
  state.campaignNotified = false;
  state.lastElection = state.t;
  return result;
}

function presidentialRace(state, nat, reg, rng) {
  const sys = state.sc.system;
  const cand = [];
  const used = new Set();
  for (const al of state.alliances) {
    const members = al.members.filter(m => partyById(state, m));
    if (!members.length) continue;
    const lead = members.slice().sort((a, b) => (nat[b] || 0) - (nat[a] || 0))[0];
    cand.push({ party: lead, members, name: partyById(state, lead).leader.split(' & ')[0], alliance: al.name });
    members.forEach(m => used.add(m));
  }
  for (const p of state.parties) {
    if (used.has(p.id)) continue;
    if ((nat[p.id] || 0) >= (sys.type === 'us' ? 1 : 4) || p.id === state.playerId) { cand.push({ party: p.id, members: [p.id], name: p.leader.split(' & ')[0] }); used.add(p.id); }
  }
  const transfer = (shares, set) => {
    const out = Object.fromEntries(set.map(c => [c.party, 0]));
    for (const [pid, v] of Object.entries(shares)) {
      const c = set.find(c => c.members.includes(pid));
      if (c) { out[c.party] += v; continue; }
      const p = partyById(state, pid);
      if (!p) { set.forEach(c => out[c.party] += v / set.length * 0.5); continue; }
      const ws = set.map(c => Math.exp(-ideoDist(p, partyById(state, c.party)) * 2.5));
      const W = sum(ws);
      set.forEach((c, i) => out[c.party] += v * 0.85 * ws[i] / W);
    }
    return normalize(out, 100);
  };
  const r1 = transfer(nat, cand);
  for (const k in r1) r1[k] = Math.max(0, r1[k] + gauss(rng) * 0.8);
  const round1 = normalize(r1, 100);
  const sorted = Object.entries(round1).sort((a, b) => b[1] - a[1]);
  const res = { candidates: cand, round1, winner: sorted[0][0] };
  const regional = {};
  if (sys.type === 'us') {
    const ev = {}; cand.forEach(c => ev[c.party] = 0);
    for (const [rid, r] of Object.entries(state.sc.regions)) {
      const sh = transfer(reg[rid], cand);
      regional[rid] = sh;
      const w = Object.entries(sh).sort((a, b) => b[1] - a[1])[0][0];
      ev[w] += r.ev || 0;
    }
    res.ev = ev;
    res.winner = Object.entries(ev).sort((a, b) => b[1] - a[1])[0][0];
  } else if (sys.presidentTwoRound && sorted[0][1] < 50 && sorted.length > 1) {
    const two = cand.filter(c => c.party === sorted[0][0] || c.party === sorted[1][0]);
    const r2 = transfer(round1, two);
    for (const k in r2) r2[k] = Math.max(0, r2[k] + gauss(rng) * 0.6);
    res.round2 = normalize(r2, 100);
    res.winner = Object.entries(res.round2).sort((a, b) => b[1] - a[1])[0][0];
    for (const [rid] of Object.entries(state.sc.regions)) regional[rid] = transfer(transfer(reg[rid], cand), two);
  } else {
    for (const [rid] of Object.entries(state.sc.regions)) regional[rid] = transfer(reg[rid], cand);
  }
  res.regional = regional;
  res.winnerName = cand.find(c => c.party === res.winner)?.name;
  return res;
}

// Seçim sonrası hükümet
export function postElectionGovernment(state, result) {
  const sys = state.sc.system;
  if (result.president) {
    const w = result.president.winner;
    const c = result.president.candidates.find(c => c.party === w);
    state.gov = { head: w, parties: c ? [...c.members] : [w], president: w, headName: c?.name };
    addNews(state, { title: `${sys.headTitle} seçildi: ${c?.name}`, body: `${partyById(state, w)?.short} adayı seçimi kazandı.`, tag: 'siyaset', party: w });
    return { done: true };
  }
  if (sys.type === 'us') return { done: true }; // ara seçim: başkan değişmez
  // parlamenter
  const maj = sys.seatsMajority;
  const largest = state.parties.slice().sort((a, b) => b.seats - a.seats)[0];
  if (largest.seats >= maj) {
    state.gov = { head: largest.id, parties: [largest.id] };
    addNews(state, { title: `${largest.short} tek başına iktidar`, body: `${largest.leader.split(' & ')[0]} ${sys.headTitle} oldu.`, tag: 'siyaset', party: largest.id });
    return { done: true };
  }
  return { done: false, needsCoalition: true };
}

export function coalitionAcceptance(state, leaderId, partnerId) {
  const L = partyById(state, leaderId), P = partyById(state, partnerId);
  if ((L.refuses || []).includes(P.id) || (P.refuses || []).includes(L.id)) return 0;
  const rel = leaderId === state.playerId ? (state.partyRel[partnerId] ?? 0) : partnerId === state.playerId ? (state.partyRel[leaderId] ?? 0) : 0;
  const x = 2.2 - ideoDist(L, P) * 3.2 + rel / 35 + (state.flags['pledge_' + partnerId] ? 1.2 : 0);
  return 1 / (1 + Math.exp(-x));
}

export function bestCoalitions(state, leaderId, exclude = []) {
  const maj = state.sc.system.seatsMajority;
  const L = partyById(state, leaderId);
  const others = state.parties.filter(p => p.id !== leaderId && p.seats > 0 && p.seats <= L.seats && !exclude.includes(p.id));
  const out = [];
  const n = others.length;
  for (let mask = 1; mask < (1 << n); mask++) {
    const ps = others.filter((_, i) => mask & (1 << i));
    if (ps.length > 3) continue;
    const seats = L.seats + sum(ps.map(p => p.seats));
    if (seats < maj) continue;
    if (ps.some(p => coalitionAcceptance(state, leaderId, p.id) === 0)) continue;
    if (ps.some((p, i) => ps.some((q, j) => i !== j && ((p.refuses || []).includes(q.id))))) continue;
    const score = -sum(ps.map(p => ideoDist(L, p))) - (seats - maj) * 0.004 - ps.length * 0.25;
    out.push({ leader: leaderId, partners: ps.map(p => p.id), seats, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

export function aiFormGovernment(state, excludePlayer = false) {
  const order = state.parties.slice().sort((a, b) => b.seats - a.seats);
  for (const L of order.slice(0, 3)) {
    if (excludePlayer && L.id === state.playerId) continue;
    const opts = bestCoalitions(state, L.id, excludePlayer ? [state.playerId] : []);
    if (opts.length) return opts[0];
  }
  return { leader: order[0].id, partners: [], seats: order[0].seats, minority: true };
}

export function installGovernment(state, coal) {
  state.gov = { head: coal.leader, parties: [coal.leader, ...coal.partners] };
  const L = partyById(state, coal.leader);
  const names = coal.partners.map(id => partyById(state, id).short).join(', ');
  addNews(state, {
    title: coal.minority ? `${L.short} azınlık hükümeti kurdu` : `Yeni koalisyon: ${L.short}${names ? ' + ' + names : ''}`,
    body: `${L.leader.split(' & ')[0]} ${state.sc.system.headTitle} olarak göreve başladı.`, tag: 'siyaset', party: L.id,
  });
  for (const pid of coal.partners) if (state.partyRel[pid] !== undefined && (coal.leader === state.playerId || pid === state.playerId)) state.partyRel[pid] = clamp(state.partyRel[pid] + 20, -100, 100);
  state.score0 = Object.fromEntries(state.parties.map(p => [p.id, partyScore(state, p)]));
}

// ───────────────────────── Meclis ─────────────────────────
export function partyStance(state, p, bill) {
  if (bill.stances) { const s = bill.stances.find(s => s.party === p.id); if (s) return s.vote; }
  if (p.id === bill.sponsor) return 'yes';
  let score = 0.6 + (bill.popularity || 0) * 0.06;
  score -= Math.abs((p.econ || 0) - (bill.econ || 0)) * 1.1 * (Math.abs(bill.econ || 0) > 0.15 ? 1 : 0.3);
  score -= Math.abs((p.social || 0) - (bill.social || 0)) * 1.1 * (Math.abs(bill.social || 0) > 0.15 ? 1 : 0.3);
  const sponsorGov = state.gov.parties.includes(bill.sponsor);
  if (sponsorGov && state.gov.parties.includes(p.id)) score += 0.9;
  if (sponsorGov && !state.gov.parties.includes(p.id)) score -= 0.45;
  if (bill.sponsor === state.playerId) score += (state.partyRel[p.id] ?? 0) / 120;
  if (state.flags['support_' + p.id + '_' + bill.id]) score += 2;
  if (bill.special === 'earlyElection') score += (p.poll > p.seats / state.sc.system.seats * 100) ? 0.8 : -0.8;
  if (bill.special === 'lowerThreshold') score += p.poll < (state.threshold || 0) + 3 ? 1.5 : -0.4;
  return score > 0.2 ? 'yes' : score < -0.2 ? 'no' : 'abst';
}

export function voteBill(state, bill) {
  const sys = state.sc.system;
  if (state.gov.junta) return { yes: 0, no: 0, abst: 0, passed: false, detail: [], senate: null, need: 0, suspended: true };
  let yes = 0, no = 0, abst = 0;
  const detail = [];
  for (const p of state.parties) {
    if (!p.seats) continue;
    const v = partyStance(state, p, bill);
    detail.push({ party: p.id, vote: v, seats: p.seats });
    if (v === 'yes') yes += p.seats; else if (v === 'no') no += p.seats; else abst += p.seats;
  }
  abst += state.others.seats || 0;
  const need = bill.supermajority ? Math.ceil(sys.seats * bill.supermajority) : 0;
  let passed = yes > no && yes >= sys.seats * 0.25 && yes >= need;
  let senate = null;
  if (sys.type === 'us') {
    let sy = 0, sn = 0;
    for (const p of state.parties) { const v = partyStance(state, p, bill); if (v === 'yes') sy += p.senate || 0; else if (v === 'no') sn += p.senate || 0; }
    senate = { yes: sy, no: sn };
    passed = passed && sy > sn;
  }
  return { yes, no, abst, passed, detail, senate, need };
}

export function applyBill(state, bill) {
  for (const [k, d] of Object.entries(bill.policy || {})) if (state.policy[k] !== undefined) state.policy[k] = clamp(state.policy[k] + d, 0, 100);
  if (bill.occ) for (const [g, v] of Object.entries(bill.occ)) state.satEvent.occ[g] = (state.satEvent.occ[g] || 0) + v;
  if (bill.effects) applyDilemmaOption(state, { label: bill.title, effects: bill.effects });
  if (bill.special === 'cbIndependence') state.cbIndependent = true;
  if (bill.special === 'lowerThreshold') state.threshold = Math.min(state.threshold ?? 0, 3);
  if (bill.special === 'earlyElection') { state.nextElection = state.t + 3; state.campaignNotified = false; }
  state.dilemma = state.dilemma && state.dilemma.title === bill.title ? null : state.dilemma;
}

export function setPolicy(state, key, value) {
  const P = POLICY[key];
  if (!isGovHead(state)) return { ok: false, msg: 'Yalnızca hükümet başkanı karar alabilir.' };
  if (P.law) return { ok: false, msg: 'Bu alan kanun gerektirir; Meclis\'e teklif sunun.' };
  if (P.needsControl && (!state.sc.economy.monetaryControl || state.cbIndependent)) return { ok: false, msg: 'Para politikası bağımsız merkez bankasının yetkisinde.' };
  const delta = value - state.policy[key];
  const cost = Math.ceil(Math.abs(delta) * 0.35);
  if (cost > state.pc) return { ok: false, msg: `Yetersiz siyasi sermaye (${cost} gerekli).` };
  state.pc -= cost;
  state.policy[key] = clamp(value, 0, 100);
  for (const pid of state.gov.parties) {
    if (pid === state.playerId) continue;
    const pref = preferredPolicy(partyById(state, pid))[key];
    if (pref !== undefined) state.partyRel[pid] = clamp(state.partyRel[pid] - Math.sign(Math.abs(value - pref) - Math.abs(value - delta - pref)) * Math.abs(delta) * 0.25, -100, 100);
  }
  return { ok: true, cost };
}

// ───────────────────────── Diplomasi ─────────────────────────
export function diploAction(state, countryId, actionId, rng = Math.random) {
  const A = DIPLO_ACTIONS.find(a => a.id === actionId);
  const name = state.countryInfo[countryId]?.name || countryId;
  if (!A) return { ok: false, msg: 'Geçersiz eylem' };
  if (!isGovHead(state) && !A.oppositionOk) return { ok: false, msg: 'Dış politika hükümetin yetkisinde. Muhalefette yalnızca resmi ziyaret yapabilirsiniz.' };
  if (state.pc < A.pc) return { ok: false, msg: `Yetersiz siyasi sermaye (${A.pc} gerekli).` };
  const rel = state.relations[countryId] ?? 0;
  if (A.minRel !== undefined && rel < A.minRel) return { ok: false, msg: `İlişkiler bu adım için çok zayıf (en az ${A.minRel}).` };
  state.pc -= A.pc;
  let accepted = true;
  if (['trade', 'visa', 'defense'].includes(A.id)) accepted = rng() < 1 / (1 + Math.exp(-(rel - 15) / 14));
  if (!accepted) {
    state.relations[countryId] = clamp(rel - 3, -100, 100);
    addNews(state, { title: `${name} teklifimizi reddetti`, body: `${A.name} girişimi sonuçsuz kaldı.`, tag: 'dünya', country: countryId });
    return { ok: true, accepted: false, msg: `${name} teklifi reddetti.` };
  }
  const factor = isGovHead(state) ? 1 : 0.4;
  state.relations[countryId] = clamp(rel + A.rel * factor, -100, 100);
  if (['trade', 'visa', 'defense', 'sanction'].includes(A.id)) {
    state.treaties = state.treaties.filter(t => !(t.c === countryId && (t.type === A.id || (A.id === 'trade' && t.type === 'sanction') || (A.id === 'sanction' && t.type === 'trade'))));
    state.treaties.push({ c: countryId, type: A.id, t: state.t });
  }
  if (A.id === 'visa') { state.satEvent.occ.student = (state.satEvent.occ.student || 0) + 3; state.satEvent.occ.whitecollar = (state.satEvent.occ.whitecollar || 0) + 2; }
  if (A.id === 'sanction') for (const e of state.sc.ethnics) if (e.tags.nationalist) state.satEvent.eth[e.id] = (state.satEvent.eth[e.id] || 0) + 3;
  if (A.id === 'aid') state.deficitShock = (state.deficitShock || 0) - 0.05;
  const who = isGovHead(state) ? govHeadName(state) : playerParty(state).leader.split(' & ')[0];
  addNews(state, { title: `${name}: ${A.name}`, body: `${who} ${name} ile ilgili "${A.name}" adımını attı.`, tag: 'dünya', country: countryId });
  return { ok: true, accepted: true, msg: `${A.name}: başarılı.` };
}

export function foreignLeader(state, countryId) { return state.W?.c[countryId]?.leader || LEADERS[countryId] || null; }
export function foreignNote(countryId) { return POWER_NOTES[countryId] || ''; }

// ───────────────────────── İstatistik yardımcıları ─────────────────────────
export function nationalStats(state) {
  const sc = state.sc, n = sc.national;
  const income = sum(Object.values(sc.regions).map(r => r.income * r.pop)) / sc.totalPop;
  return {
    pop: sc.totalPop, occ: n.occ, rel: n.rel, eth: n.eth, age: n.age, edu: n.edu,
    urban: sum(Object.values(sc.regions).map(r => (r.urban ?? .6) * r.pop)) / sc.totalPop * 100,
    gdpPc: state.econ.gdp * 1e9 / (sc.totalPop * 1e6), income,
  };
}

export function clone(state) { return JSON.parse(JSON.stringify(state)); }
