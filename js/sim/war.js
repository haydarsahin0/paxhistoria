// Askeri katman: güç dengesi, gözdağı, ültimatom, savaş (meclis tezkeresi), cephe, işgal, barış, ilhak.
import { clamp, round, gauss, sum } from '../util.js';
import { addNews, isGovHead, voteBill, playerParty, applyPollDelta, govHeadName } from './engine.js';
import { HOOKS, D, spawnThread, tagSat, sat, appr, stab } from './realism.js';

// Yaklaşık göreli askerî güç (0–100). Listede olmayanlar GSYH'den türetilir.
export const MIL = {
  USA: 100, CHN: 86, RUS: 78, IND: 62, FRA: 48, GBR: 46, KOR: 45, TUR: 45, JPN: 42, ISR: 42, PAK: 40, DEU: 38, ITA: 36, IRN: 36, EGY: 32, UKR: 34, BRA: 32,
  IDN: 30, SAU: 30, POL: 32, AUS: 30, PRK: 30, ESP: 28, VNM: 26, TWN: 28, CAN: 24, GRC: 22, THA: 22, DZA: 22, MEX: 20, SWE: 22, NLD: 20, ARE: 20, SYR: 9,
  IRQ: 14, AZE: 16, ARM: 10, GEO: 7, BGR: 10, ROU: 16, HUN: 11, SRB: 11, MAR: 16, NGA: 15, ETH: 14, COL: 16, ARG: 14, CHL: 14, PER: 12, VEN: 11, PHL: 14,
  MMR: 14, BGD: 14, KAZ: 12, BLR: 11, FIN: 18, NOR: 18, DNK: 14, BEL: 13, AUT: 11, CHE: 15, PRT: 13, CZE: 14, CUB: 8, AFG: 8, LBY: 7, YEM: 6, JOR: 9, LBN: 5,
};
const name = (s, c) => s.countryInfo[c]?.name || c;
// İttifak blokları: üyelerden birine saldırı, blok büyüklerini harekete geçirir
export const BLOCS = {
  NATO: ['USA', 'GBR', 'FRA', 'DEU', 'ITA', 'CAN', 'TUR', 'POL', 'ESP', 'NLD', 'BEL', 'NOR', 'DNK', 'PRT', 'GRC', 'ROU', 'BGR', 'HUN', 'CZE', 'SVK', 'SVN', 'HRV', 'ALB', 'MNE', 'MKD', 'EST', 'LVA', 'LTU', 'LUX', 'ISL', 'FIN', 'SWE'],
  CSTO: ['RUS', 'BLR', 'ARM', 'KAZ', 'KGZ', 'TJK'],
};
export const blocOf = (c) => Object.keys(BLOCS).find(b => BLOCS[b].includes(c)) || null;
export function basePower(s, c) {
  if (MIL[c]) return MIL[c];
  const g = s.countryInfo[c]?.gdp || 1000;
  return clamp(4 + 8 * Math.log10(Math.max(1, g / 1000)), 3, 34);
}
export function ourPower(s) {
  const base = MIL[s.sc.id] ?? basePower(s, s.sc.id);
  return base * (0.7 + (s.policy.defense ?? 50) / 170) * (0.85 + (s.military?.morale ?? 60) / 400) * (s.econ.growth < -2 ? 0.92 : 1);
}
const isNb = (s, c) => (s.countryInfo[s.sc.id]?.nb || []).includes(c) || (s.countryInfo[c]?.nb || []).includes(s.sc.id) || s.annexed.some(a => (s.countryInfo[a.c]?.nb || []).includes(c));
const reach = (s) => ({ USA: 0.85, RUS: 0.6, CHN: 0.6, GBR: 0.65, FRA: 0.65 })[s.sc.id] ?? 0.42;
export function balance(s, c) {
  const ours = ourPower(s) * (isNb(s, c) ? 1 : reach(s));
  const w = s.wars.find(x => x.c === c);
  const theirs = basePower(s, c) * (w ? 1 - w.occ / 220 : 1) + (w ? sum((w.enemyAllies || []).map(a => basePower(s, a) * 0.35)) : 0);
  const allies = w ? sum((w.allies || []).map(a => basePower(s, a) * 0.4)) : 0;
  return { ours: ours + allies, theirs, ratio: (ours + allies) / Math.max(1, theirs), near: isNb(s, c) };
}
export const atWar = (s, c) => s.wars.find(w => w.c === c);
export const casusBelli = (s, c) => (s.relations[c] ?? 0) < -30 || (s.flags['cb_' + c] != null && s.t - s.flags['cb_' + c] <= 12) || s.threads.some(t => t.country === c && ['sinir', 'diplo'].includes(t.kind) && t.heat > 50);

// ───────────── Krizden önceki basamaklar ─────────────
export function drill(s, c) {
  if (!isGovHead(s)) return { ok: false, msg: 'Orduya talimat yalnızca hükümet başkanı verebilir.' };
  if (s.pc < 6) return { ok: false, msg: 'Yetersiz siyasi sermaye (6).' };
  s.pc -= 6;
  s.relations[c] = clamp((s.relations[c] ?? 0) - 8, -100, 100);
  tagSat(s, 'nationalist', 3); s.military.morale = clamp(s.military.morale + 2, 5, 95);
  spawnThread(s, { kind: 'diplo', country: c, heat: 25, cause: { type: 'action', label: 'Sınırda askerî tatbikat' } });
  addNews(s, { title: `${name(s, c)} sınırına yakın büyük tatbikat`, body: `${govHeadName(s)}: "Egemenlik haklarımızdan taviz vermeyiz."`, tag: 'dünya', country: c });
  return { ok: true, msg: 'Tatbikat yapıldı; gerginlik arttı.' };
}

export function ultimatum(s, c, rng = Math.random) {
  if (!isGovHead(s)) return { ok: false, msg: 'Ültimatom yalnızca hükümet başkanı tarafından verilebilir.' };
  if (s.pc < 12) return { ok: false, msg: 'Yetersiz siyasi sermaye (12).' };
  if ((s.relations[c] ?? 0) > 10) return { ok: false, msg: 'İlişkiler bu kadar iyiyken ültimatom inandırıcı olmaz.' };
  s.pc -= 12;
  const b = balance(s, c);
  const p = clamp(1 / (1 + Math.exp(-(b.ratio - 1.6) * 2.6)) * ((s.relations[c] ?? 0) > -60 ? 1 : 0.6), 0.03, 0.85);
  if (rng() < p) {
    appr(s, 2.5); tagSat(s, 'nationalist', 4); s.cred = clamp(s.cred + 3, 0, 100);
    s.relations[c] = clamp((s.relations[c] ?? 0) - 12, -100, 100);
    addNews(s, { title: `${name(s, c)} geri adım attı`, body: 'Ültimatomdaki talepler kabul edildi; kriz diplomatik bir zaferle sonuçlandı.', tag: 'dünya', country: c });
    return { ok: true, accepted: true, msg: `${name(s, c)} taleplerinizi kabul etti.` };
  }
  s.relations[c] = clamp((s.relations[c] ?? 0) - 15, -100, 100);
  s.flags['cb_' + c] = s.t;
  spawnThread(s, { kind: 'diplo', country: c, heat: 70, cause: { type: 'action', label: 'Reddedilen ültimatom' } });
  addNews(s, { title: `${name(s, c)} ültimatomu reddetti`, body: '"Tehditlere boyun eğmeyiz" açıklaması yapıldı. Gerginlik tırmanıyor.', tag: 'dünya', country: c });
  return { ok: true, accepted: false, msg: `${name(s, c)} ültimatomu reddetti. Artık bir savaş gerekçeniz var.` };
}

// ───────────── Savaş ilanı (meclis tezkeresi) ─────────────
export function warBill(s, c) {
  const cb = casusBelli(s, c);
  return { id: 'war-' + c + '-' + s.t, title: `${name(s, c)}'e yönelik askerî harekât tezkeresi`, econ: 0, social: 0.55, popularity: cb ? 3 : -5, sponsor: s.playerId, special: 'war', t: s.t };
}
export function declareWar(s, c) {
  if (!isGovHead(s)) return { ok: false, msg: 'Savaş kararı hükümet başkanının teklifi ve meclis onayıyla alınır.' };
  if (atWar(s, c)) return { ok: false, msg: 'Zaten savaştasınız.' };
  if (s.treaties.some(t => t.c === c && t.type === 'defense')) return { ok: false, msg: 'Bu ülkeyle savunma paktınız var.' };
  if (s.pc < 25) return { ok: false, msg: 'Yetersiz siyasi sermaye (25).' };
  if (s.wars.length >= 2) return { ok: false, msg: 'Ordu iki cepheden fazlasını kaldıramaz.' };
  const cb = casusBelli(s, c);
  const bill = warBill(s, c);
  const res = voteBill(s, bill);
  s.pc -= res.passed ? 25 : 10;
  if (!res.passed) {
    s.cred = clamp(s.cred - 4, 0, 100);
    addNews(s, { title: `Meclis savaş tezkeresini reddetti`, body: `${res.yes} evet, ${res.no} hayır. ${name(s, c)}'e yönelik harekât onaylanmadı.`, tag: 'siyaset' });
    return { ok: false, vote: res, msg: `Meclis tezkereyi reddetti (${res.yes}–${res.no}).` };
  }
  startWar(s, c, 'us', cb);
  return { ok: true, vote: res, msg: `Tezkere kabul edildi (${res.yes}–${res.no}). Savaş başladı.` };
}

export function startWar(s, c, aggressor, cb = true) {
  const allies = s.treaties.filter(t => t.type === 'defense' && t.c !== c && aggressor === 'them').map(t => t.c);
  const enemyAllies = Object.keys(s.relations).filter(x => x !== c && (s.relations[x] ?? 0) < -40 && (s.countryInfo[x]?.nb || []).includes(c) && basePower(s, x) > 12).slice(0, 1);
  const bloc = blocOf(c), ourBloc = blocOf(s.sc.id);
  if (aggressor === 'us' && bloc && bloc !== ourBloc) {
    // kolektif savunma: blok büyükleri karşı tarafa katılır
    for (const x of BLOCS[bloc].filter(x => x !== c && s.relations[x] !== undefined).sort((a, b) => basePower(s, b) - basePower(s, a)).slice(0, 3)) if (!enemyAllies.includes(x)) enemyAllies.push(x);
  }
  if (aggressor === 'them' && blocOf(s.sc.id) && blocOf(s.sc.id) !== bloc) for (const x of BLOCS[ourBloc].filter(x => x !== s.sc.id && s.relations[x] !== undefined).sort((a, b) => basePower(s, b) - basePower(s, a)).slice(0, 2)) if (!allies.includes(x)) allies.push(x);
  const w = { id: 'w' + s.t + c, c, t0: s.t, front: 0, occ: 0, lost: 0, ourLoss: 0, theirLoss: 0, stance: 'attack', weary: 0, aggressor, cb, allies, enemyAllies };
  s.wars.push(w);
  s.relations[c] = -100;
  s.treaties = s.treaties.filter(t => !(t.c === c && ['trade', 'visa'].includes(t.type)));
  if (aggressor === 'us') {
    const pen = (cb ? 6 : 14) * (bloc && bloc === ourBloc ? 2 : 1); // ittifak içi saldırı çok daha ağır tepki çeker
    if (bloc && bloc === ourBloc) for (const x of BLOCS[bloc]) if (s.relations[x] !== undefined) s.relations[x] = clamp(s.relations[x] - 20, -100, 100);
    for (const x of Object.keys(s.relations)) if (x !== c) s.relations[x] = clamp(s.relations[x] - pen * ((s.countryInfo[c]?.nb || []).includes(x) ? 2 : 1), -100, 100);
    appr(s, cb ? 3 : -1); tagSat(s, 'nationalist', cb ? 6 : 3);
  } else {
    appr(s, 6); tagSat(s, 'nationalist', 8); stab(s, -4);
  }
  spawnThread(s, { kind: 'savas', country: c, heat: 75, cause: { type: aggressor === 'us' ? 'action' : 'event', label: aggressor === 'us' ? 'Meclis tezkeresi' : `${name(s, c)} saldırısı` } });
  addNews(s, { title: aggressor === 'us' ? `${name(s, c)}'e karşı askerî harekât başladı` : `${name(s, c)} ülkemize saldırdı`, body: aggressor === 'us' ? 'Silahlı kuvvetler sınırı geçti. Dünya başkentlerinden itidal çağrıları geliyor.' : 'Sınır bölgelerine yönelik saldırı başladı; seferberlik ilan edildi.' + (allies.length ? ` Müttefikler (${allies.map(a => name(s, a)).join(', ')}) yardıma geliyor.` : ''), tag: 'dünya', country: c });
  if (enemyAllies.length) addNews(s, { title: `${enemyAllies.map(a => name(s, a)).join(', ')} savaşa ${name(s, c)} tarafında katıldı`, body: bloc && bloc !== ourBloc ? `${bloc} kolektif savunma maddesini işletti.` : '', tag: 'dünya', country: enemyAllies[0] });
  return w;
}
HOOKS.enemyWar = (s, c) => {
  if (atWar(s, c)) return;
  const b = balance(s, c);
  if (b.theirs < ourPower(s) * 0.75) return; // zayıf taraf saldırmaz
  startWar(s, c, 'them');
};

export function setStance(s, c, stance) {
  const w = atWar(s, c); if (!w) return;
  if (!isGovHead(s)) return { ok: false, msg: 'Harekâtı hükümet yönetir.' };
  w.stance = stance === 'hold' ? 'hold' : 'attack';
  return { ok: true };
}

// ───────────── Barış ─────────────
export const TERMS = {
  white: { name: 'Beyaz barış (statüko)', desc: 'Sınırlar savaş öncesine döner.' },
  reparations: { name: 'Tazminat', desc: 'Karşı taraf savaş tazminatı öder. Cephe üstünlüğü gerekir (+35).' },
  puppet: { name: 'Vesayet rejimi', desc: 'Dost bir yönetim kurulur. Ülkenin en az %65\'i işgal altında olmalı.' },
  annex: { name: 'İlhak', desc: 'Topraklar ülkenize katılır. Tam işgal gerekir (%85+). Dünya tepki gösterir, direniş başlar.' },
  concede: { name: 'Teslim ol / taviz ver', desc: 'Savaşı kaybettiğinizi kabul edersiniz. Ağır siyasi bedel.' },
};
export function peaceOdds(s, w, terms) {
  if (terms === 'concede') return 1;
  if (terms === 'annex') return w.occ >= 85 ? 0.9 : 0;
  if (terms === 'puppet') return w.occ >= 65 ? 0.75 : 0;
  if (terms === 'reparations') return w.front >= 35 ? clamp(0.35 + w.front / 160, 0, 0.9) : 0;
  return clamp(0.25 + w.front / 100 + w.occ / 150 + (w.aggressor === 'them' ? -0.1 : 0) + (s.t - w.t0) / 60, 0.03, 0.95);
}
export function offerPeace(s, c, terms, rng = Math.random) {
  const w = atWar(s, c); if (!w) return { ok: false, msg: 'Savaş yok.' };
  if (!isGovHead(s)) return { ok: false, msg: 'Barış görüşmelerini hükümet yürütür.' };
  const p = peaceOdds(s, w, terms);
  if (rng() >= p) {
    s.pc = clamp(s.pc - 4, 0, 100);
    addNews(s, { title: `${name(s, c)} barış teklifini reddetti`, body: `"${TERMS[terms].name}" şartları kabul görmedi.`, tag: 'dünya', country: c });
    return { ok: false, msg: `${name(s, c)} reddetti.` };
  }
  endWar(s, w, terms);
  return { ok: true, msg: `Barış imzalandı: ${TERMS[terms].name}.` };
}

function endWar(s, w, terms) {
  const c = w.c, n = name(s, c);
  s.wars = s.wars.filter(x => x !== w);
  const gdp = (s.countryInfo[c]?.gdp || 0) / 1000; // milyar $
  const me = playerParty(s);
  if (terms === 'annex') {
    s.annexed.push({ c, t: s.t });
    s.econ.gdp = (s.econ.gdp || 1000) + gdp * 0.5;
    for (const x of Object.keys(s.relations)) if (x !== c) s.relations[x] = clamp(s.relations[x] - 12 * ((s.countryInfo[c]?.nb || []).includes(x) ? 2 : 1), -100, 100);
    delete s.relations[c];
    tagSat(s, 'nationalist', 8); tagSat(s, 'minority', -5); appr(s, 3);
    for (const x of Object.keys(s.relations).filter(x => (s.countryInfo[x]?.gdp || 0) > 900000 && s.relations[x] < 30).slice(0, 4)) {
      if (Math.random() < 0.5 && !s.treaties.some(t => t.c === x && t.type === 'sanction')) { s.treaties.push({ c: x, type: 'sanction', t: s.t, by: 'them' }); addNews(s, { title: `${name(s, x)} ilhak nedeniyle yaptırım uyguladı`, body: '', tag: 'dünya', country: x }); }
    }
    spawnThread(s, { kind: 'isyan', country: c, heat: 70, cause: { type: 'event', label: `${n}'in ilhakı` } });
    addNews(s, { title: `${n} ilhak edildi`, body: 'Uluslararası toplum ilhakı tanımıyor; işgal altındaki bölgelerde direniş çağrıları yapılıyor.', tag: 'dünya', country: c });
  } else if (terms === 'puppet') {
    s.puppets.push({ c, t: s.t });
    s.relations[c] = 55;
    s.treaties.push({ c, type: 'defense', t: s.t }, { c, type: 'trade', t: s.t });
    for (const x of Object.keys(s.relations)) if (x !== c) s.relations[x] = clamp(s.relations[x] - 5, -100, 100);
    spawnThread(s, { kind: 'isyan', country: c, heat: 40, cause: { type: 'event', label: `${n}'de kurulan vesayet yönetimi` } });
    tagSat(s, 'nationalist', 5); appr(s, 3);
    addNews(s, { title: `${n}'de yeni yönetim: savaş sona erdi`, body: 'Ülkemizle yakın işbirliği içinde olacak yeni bir hükümet kuruldu.', tag: 'dünya', country: c });
  } else if (terms === 'reparations') {
    s.deficitShock = (s.deficitShock || 0) + 0.8; appr(s, 3); tagSat(s, 'nationalist', 4);
    s.relations[c] = -60;
    addNews(s, { title: `${n} ile barış: tazminat ödenecek`, body: 'Ateşkes kalıcı barışa dönüştü.', tag: 'dünya', country: c });
  } else if (terms === 'concede') {
    appr(s, -8); s.unity = clamp(s.unity - 15, 0, 100); s.cred = clamp(s.cred - 8, 0, 100); stab(s, -6);
    applyPollDelta(s, me.id, -3); tagSat(s, 'nationalist', -8); s.relations[c] = -40;
    s.deficitShock = (s.deficitShock || 0) - 0.5;
    addNews(s, { title: `${n} karşısında yenilgi: ağır şartlarla ateşkes`, body: 'Muhalefet hükümetin istifasını istiyor.', tag: 'dünya', country: c });
  } else {
    appr(s, w.aggressor === 'us' ? -1.5 : 1); s.relations[c] = -50;
    addNews(s, { title: `${n} ile ateşkes: sınırlar korunuyor`, body: `Toplam kayıp: ${w.ourLoss.toLocaleString('tr-TR')} asker.`, tag: 'dünya', country: c });
  }
  s.military.morale = clamp(s.military.morale + (terms === 'concede' ? -15 : 6), 5, 95);
}

// ───────────── Aylık savaş adımı ─────────────
HOOKS.stepWars = (s, rng, rep) => {
  for (const w of [...s.wars]) {
    const b = balance(s, w.c);
    const head = isGovHead(s);
    if (!head) w.stance = w.weary > 60 ? 'hold' : 'attack'; // hükümet (yapay zekâ) yönetir
    const atk = w.stance === 'attack';
    // savunan taraf avantajı: saldıran için düşman gücü ×1.25
    const r = w.aggressor === 'us' ? b.ratio / 1.25 : b.ratio * (atk ? 1 / 1.25 : 1);
    let d = (Math.log(r) * 16 + (atk ? 3 : -2) + gauss(rng) * 7 - D(s).diff / 5 + (s.military.morale - 55) / 12) * 0.75;
    if (!atk) d = d > 0 ? d * 0.35 : d * 0.5;
    w.front = clamp(w.front + d, -100, 100);
    w.occ = clamp(w.occ + (w.front > 0 ? Math.max(0, d) * 0.55 + w.front / 40 : -w.occ * 0.1), 0, 100);
    w.lost = clamp(w.lost + (w.front < -40 ? Math.max(0, -d) * 0.4 : -w.lost * 0.15), 0, 100);
    const cas = Math.round((180 + 900 * Math.sqrt(b.theirs / Math.max(5, b.ours))) * (atk ? 1.4 : 0.8) * (0.7 + rng() * 0.6) / 10) * 10;
    w.ourLoss += cas; w.theirLoss += Math.round(cas * clamp(b.ratio, 0.4, 2.5) / 10) * 10;
    w.weary = clamp(w.weary + 3 + cas / 350 + (w.front < 0 ? 3 : 0) - (s.t - w.t0 < 2 ? 4 : 0), 0, 100);
    // ekonomi
    s.deficitShock = (s.deficitShock || 0) - (atk ? 0.35 : 0.22);
    s.econ.growth -= 0.12 + (b.near ? 0.08 : 0);
    s.econ.inflation += 0.25 * Math.max(0.3, s.sc.economy.vol ?? 0.3);
    // kamuoyu
    const rally = s.t - w.t0 < 3 ? (w.aggressor === 'them' ? 2.2 : 1.2) : 0;
    appr(s, rally - w.weary / 28 - (w.front < -30 ? 1.5 : 0) + (w.front > 40 ? 0.8 : 0) - (w.lost > 10 ? 1.5 : 0));
    tagSat(s, 'nationalist', w.front > 0 ? 0.8 : -1);
    sat(s, 'student', -0.8); sat(s, 'worker', -0.4);
    if (w.lost > 5) stab(s, -1.5);
    s.military.morale = clamp(s.military.morale + (d > 0 ? 1.5 : -2) - w.weary / 50, 5, 95);
    // uluslararası
    if (w.aggressor === 'us') {
      for (const x of Object.keys(s.relations)) {
        if (x === w.c || (s.countryInfo[x]?.gdp || 0) < 800000 || s.treaties.some(t => t.c === x && t.type === 'defense')) continue;
        s.relations[x] = clamp(s.relations[x] - 1, -100, 100);
        if (s.relations[x] < 25 && !s.treaties.some(t => t.c === x && t.type === 'sanction') && rng() < 0.05 * (w.cb ? 1 : 2) * (blocOf(w.c) && blocOf(w.c) === blocOf(x) ? 3 : 1)) {
          s.treaties.push({ c: x, type: 'sanction', t: s.t, by: 'them' });
          addNews(s, { title: `${name(s, x)} savaş nedeniyle yaptırım uyguladı`, body: 'İhracat kısıtlamaları ve finansal yaptırımlar açıklandı.', tag: 'dünya', country: x });
          rep?.notes.push(`${name(s, x)} yaptırım uyguladı.`);
        }
      }
    }
    const th = s.threads.find(t => t.kind === 'savas' && t.country === w.c);
    if (th) { th.heat = clamp(40 + Math.abs(d) * 2 + w.weary / 3, 5, 100); th.log = th.log || []; th.log.push({ t: s.t, text: `Cephe ${d >= 0 ? 'ilerledi' : 'geriledi'} (${d >= 0 ? '+' : ''}${round(d)}); kayıp ${cas}` }); if (th.log.length > 12) th.log.shift(); }
    rep?.wars.push({ c: w.c, name: name(s, w.c), d, front: w.front, occ: w.occ, cas });
    // sonlanma koşulları
    if (w.front <= -95 || w.lost >= 60) { endWar(s, w, 'concede'); rep?.notes.push(`${name(s, w.c)} karşısında yenildiniz.`); continue; }
    if (w.occ >= 99 && !head) { endWar(s, w, 'puppet'); continue; }
    if (!head && w.weary > 75 && rng() < 0.3) { endWar(s, w, 'white'); continue; }
    // düşman barış önerisi
    if (head && !s.dilemma && rng() < 0.18 && (w.front < -45 || w.weary > 70 || w.occ > 90)) {
      const losing = w.front < 0;
      s.dilemma = {
        title: `${name(s, w.c)} ateşkes öneriyor`, description: losing ? 'Cephede durum kötü. Karşı taraf, taviz karşılığında ateşkes teklif ediyor.' : w.occ > 90 ? 'Karşı tarafın direnci kırıldı; teslim olmaya hazırlar.' : 'Savaş yorgunluğu iki tarafı da tüketiyor; arabulucular ateşkes öneriyor.',
        options: losing
          ? [{ label: 'Kabul et: tavizli barış', effects: { call: ['peace', w.c, 'concede'] } }, { label: 'Reddet: savaşmaya devam', effects: { approval: -1, call: ['morale', 4] } }]
          : w.occ > 90
            ? [{ label: 'İlhak et', effects: { call: ['peace', w.c, 'annex'] } }, { label: 'Vesayet yönetimi kur', effects: { call: ['peace', w.c, 'puppet'] } }, { label: 'Tazminat al, çekil', effects: { call: ['peace', w.c, 'reparations'] } }]
            : [{ label: 'Ateşkesi kabul et (statüko)', effects: { call: ['peace', w.c, 'white'] } }, { label: 'Reddet', effects: { call: ['morale', -2] } }],
      };
    }
  }
  // komşu düşmanlardan sınır gerginliği
  for (const c of (s.countryInfo[s.sc.id]?.nb || [])) {
    if (atWar(s, c) || (s.relations[c] ?? 0) > -60 || s.threads.some(t => t.kind === 'sinir' && t.country === c)) continue;
    if (basePower(s, c) > ourPower(s) * 0.9 && rng() < 0.03 * D(s).shock) spawnThread(s, { kind: 'sinir', country: c, heat: 35, cause: { type: 'cond', label: `Düşmanca ilişkiler (${round(s.relations[c])})` } }, rep);
  }
};

// Diyalog seçeneklerinden çağrılan işlemler
export function callFx(s, call) {
  const [fn, ...args] = call || [];
  if (fn === 'peace') { const w = atWar(s, args[0]); if (w) endWar(s, w, args[1]); }
  if (fn === 'morale') s.military.morale = clamp(s.military.morale + (+args[0] || 0), 5, 95);
}
