// Ordu: kara/hava/deniz gücü, teknoloji, hazırlık, moral, sadakat, seferberlik ve silah alımı.
// Askerî güç savaş hesabına (war.js → HOOKS.armyPower) girer; bütçe savunma politikasından gelir.
import { ek, clamp, round, gauss } from '../util.js';
import { addNews, isGovHead } from './engine.js';
import { HOOKS, D, spawnThread, appr, stab, tagSat } from './realism.js';
import { MIL, BLOCS, basePower } from './world.js';

// Bilinen aktif asker sayıları (bin); diğerleri nüfustan tahmin edilir
const ACTIVE = { USA: 1310, CHN: 2035, IND: 1455, RUS: 1320, PRK: 1280, PAK: 660, KOR: 500, IRN: 610, VNM: 480, TUR: 355, EGY: 440, MMR: 400, IDN: 400, BRA: 366, UKR: 900, THA: 360, FRA: 203, DEU: 182, GBR: 138, ITA: 165, JPN: 247, ESP: 122, POL: 216, GRC: 142, ISR: 170, SAU: 257, DZA: 140, MAR: 196, IRQ: 193, SYR: 170, MEX: 216, COL: 293, AZE: 67, ARM: 45, NLD: 34, SWE: 25, HUN: 42, ROU: 72, AUS: 59, CAN: 64, TWN: 215, AFG: 150, ETH: 160, NGA: 143 };
export const MOBIL = [
  { name: 'Barış düzeni', desc: 'Normal kadro ve bütçe.' },
  { name: 'Kısmi seferberlik', desc: 'Yedekler silah altına alınır: güç +%18, ekonomi ve kamuoyu baskı altında.' },
  { name: 'Genel seferberlik', desc: 'Yalnızca savaşta: güç +%40; üretim aksar, ağır siyasi bedel.' },
];
// Silah alımı kataloğu (cost: GSYH puanı, toplam; months: teslim süresi)
export const ARMS = [
  { id: 'f35', name: 'F-35A savaş uçağı filosu', sup: 'USA', br: 'air', add: 9, q: 7, cost: 1.2, months: 36, rel: 45, west: true },
  { id: 'f16', name: 'F-16 Block 70 modernizasyonu', sup: 'USA', br: 'air', add: 5, q: 3, cost: 0.55, months: 24, rel: 25 },
  { id: 'patriot', name: 'Patriot hava savunma bataryaları', sup: 'USA', br: 'air', add: 3, q: 4, cost: 0.5, months: 18, rel: 35 },
  { id: 'himars', name: 'HIMARS roketatar sistemleri', sup: 'USA', br: 'land', add: 4, q: 3, cost: 0.35, months: 14, rel: 35 },
  { id: 'rafale', name: 'Rafale savaş uçakları', sup: 'FRA', br: 'air', add: 7, q: 5, cost: 0.85, months: 30, rel: 25 },
  { id: 'fremm', name: 'FREMM fırkateynleri', sup: 'ITA', br: 'sea', add: 6, q: 3, cost: 0.7, months: 36, rel: 25 },
  { id: 'typhoon', name: 'Eurofighter Typhoon', sup: 'GBR', br: 'air', add: 6, q: 4, cost: 0.9, months: 30, rel: 30 },
  { id: 'leo', name: 'Leopard 2A8 tankları', sup: 'DEU', br: 'land', add: 6, q: 3, cost: 0.6, months: 26, rel: 30 },
  { id: 'u214', name: 'Tip 214 denizaltıları', sup: 'DEU', br: 'sea', add: 6, q: 3, cost: 0.8, months: 40, rel: 30 },
  { id: 'k2', name: 'K2 Kara Panter tankları', sup: 'KOR', br: 'land', add: 6, q: 3, cost: 0.5, months: 22, rel: 15 },
  { id: 'k9', name: 'K9 kundağı motorlu obüsler', sup: 'KOR', br: 'land', add: 4, q: 2, cost: 0.3, months: 12, rel: 15 },
  { id: 'tb3', name: 'Bayraktar TB3 ve Akıncı SİHA filosu', sup: 'TUR', br: 'air', add: 4, q: 4, cost: 0.3, months: 12, rel: 15 },
  { id: 'kaan', name: 'KAAN milli muharip uçak ortaklığı', sup: 'TUR', br: 'air', add: 6, q: 5, cost: 0.9, months: 48, rel: 40 },
  { id: 'barak', name: 'Barak MX hava savunma sistemi', sup: 'ISR', br: 'air', add: 3, q: 3, cost: 0.35, months: 16, rel: 30 },
  { id: 'su35', name: 'Su-35 savaş uçakları', sup: 'RUS', br: 'air', add: 5, q: 2, cost: 0.5, months: 20, rel: 25, east: true },
  { id: 's400', name: 'S-400 hava savunma sistemi', sup: 'RUS', br: 'air', add: 4, q: 2, cost: 0.45, months: 18, rel: 25, east: true },
  { id: 'j10', name: 'J-10C savaş uçakları', sup: 'CHN', br: 'air', add: 4, q: 2, cost: 0.35, months: 18, rel: 20, east: true },
  { id: 'type054', name: 'Tip 054A fırkateynleri', sup: 'CHN', br: 'sea', add: 5, q: 2, cost: 0.45, months: 30, rel: 20, east: true },
  // yerli programlar (tedarikçi = oyuncu)
  { id: 'industry', name: 'Milli savunma sanayii yatırımı', sup: '_self', br: 'q', add: 0, q: 6, cost: 0.6, months: 36, rel: 0 },
  { id: 'cyber', name: 'Siber savunma komutanlığı', sup: '_self', br: 'q', add: 0, q: 3, cost: 0.15, months: 12, rel: 0 },
  { id: 'reserve', name: 'Yedek kuvvetlerin eğitimi', sup: '_self', br: 'land', add: 4, q: 1, cost: 0.2, months: 10, rel: 0 },
  { id: 'navyyard', name: 'Yerli korvet ve fırkateyn programı', sup: '_self', br: 'sea', add: 5, q: 2, cost: 0.6, months: 42, rel: 0, minMil: 25 },
];
const BR = { land: 'Kara Kuvvetleri', air: 'Hava Kuvvetleri', sea: 'Deniz Kuvvetleri' };
export const BRANCH_NAME = BR;
const nm = (s, c) => s.countryInfo[c]?.name || c;

export function ensureArmy(s) {
  const m = s.military = s.military || { morale: 60 };
  if (m.v === 1) return m;
  const id = s.sc.id, pop = s.countryInfo[id]?.pop || 5e7;
  const navy = s.countryInfo[id]?.coastal === false ? 25 : 60;
  Object.assign(m, {
    v: 1, morale: m.morale ?? 60, land: 60, air: 60, sea: navy, q: 60, ready: 70, loyalty: 72, mobil: 0, programs: [], log: [],
    active: ACTIVE[id] ?? Math.round(clamp(pop * 0.004, 5e3, 6e5) / 1000), reserve: 0, active0: 0,
  });
  m.active0 = m.active; m.reserve = Math.round(m.active * 1.4);
  return m;
}
HOOKS.ensureArmy = ensureArmy;

// Ordunun bileşik gücü; ilk durumda eski formülle aynı ölçek (≈ taban MIL)
export function armyPower(s) {
  const m = ensureArmy(s);
  const base = MIL[s.sc.id] ?? basePower(s, s.sc.id);
  const S = (0.45 * m.land + 0.35 * m.air + 0.2 * m.sea) / 60;
  const Q = 0.8 + m.q / 300, R = 0.6 + m.ready / 175, M = 0.85 + m.morale / 400, Mob = [1, 1.18, 1.4][m.mobil || 0];
  return base * S * Q * R * M * Mob * (s.econ.growth < -2 ? 0.94 : 1);
}
HOOKS.armyPower = armyPower;
export const breakdown = (s) => { const m = ensureArmy(s); const base = MIL[s.sc.id] ?? basePower(s, s.sc.id); return { base, branches: (0.45 * m.land + 0.35 * m.air + 0.2 * m.sea) / 60, tech: 0.8 + m.q / 300, ready: 0.6 + m.ready / 175, morale: 0.85 + m.morale / 400, mobil: [1, 1.18, 1.4][m.mobil || 0] }; };
// Savunma harcaması (GSYH %)
export const defSpend = (s) => round(0.8 + (s.policy.defense ?? 50) / 100 * 3.2 + (ensureArmy(s).mobil || 0) * 0.8 + s.military.programs.reduce((a, p) => a + p.cost / p.months * 12 * 0.5, 0), 1);

// Hangi silahlar alınabilir? (ilişki, yaptırım, blok ve sanayi koşulları)
export function armsOptions(s) {
  const me = s.sc.id, myBloc = BLOCS.NATO.includes(me) ? 'NATO' : null, W = s.W;
  return ARMS.map(a => {
    const sup = a.sup === '_self' ? me : a.sup;
    let why = null;
    if (a.sup !== '_self' && sup === me) why = 'Kendi üretiminiz: yerli programlardan seçin.';
    else if (a.sup === '_self' && a.minMil && (MIL[me] || 0) < a.minMil) why = 'Bu ölçekte bir tersane sanayiniz yok.';
    else if (a.sup !== '_self') {
      const rel = s.relations[sup] ?? 0;
      if (W?.owner[sup] || W?.c[sup]?.gone) why = 'Tedarikçi ülke artık yok.';
      else if (s.treaties.some(t => t.c === sup && t.type === 'sanction')) why = `${nm(s, sup)} ile yaptırım ilişkisi var.`;
      else if (rel < a.rel) why = `${nm(s, sup)} ile ilişki en az ${a.rel} olmalı (şu an ${round(rel)}).`;
      else if (a.west && (s.relations.RUS ?? 0) > 40 && BLOCS.CSTO.includes(me)) why = 'ABD, Rusya ittifakındaki bir ülkeye bu sistemi satmaz.';
      else if (a.east && BLOCS.CSTO.includes(me) === false && (s.relations[sup] ?? 0) < 0) why = 'Siyasi olarak mümkün değil.';
    }
    if (s.military.programs.some(p => p.id === a.id)) why = 'Bu program zaten sürüyor.';
    return { ...a, supplier: sup, ok: !why, why, myBloc };
  });
}

export function buyArms(s, id) {
  if (!isGovHead(s)) return { ok: false, msg: 'Silah alımına hükümet karar verir.' };
  const a = armsOptions(s).find(x => x.id === id);
  if (!a) return { ok: false, msg: 'Bilinmeyen sistem.' };
  if (!a.ok) return { ok: false, msg: a.why };
  if (s.pc < 8) return { ok: false, msg: 'Yetersiz siyasi sermaye (8).' };
  if (s.military.programs.length >= 4) return { ok: false, msg: 'Aynı anda en fazla 4 tedarik programı yürütülebilir.' };
  s.pc -= 8;
  s.military.programs.push({ id: a.id, name: a.name, sup: a.supplier, br: a.br, add: a.add, q: a.q, cost: a.cost, months: a.months, t0: s.t, left: a.months });
  const own = a.sup === '_self';
  if (!own) s.relations[a.supplier] = clamp((s.relations[a.supplier] ?? 0) + 6, -100, 100);
  let extra = '';
  // Batı ittifakındaysanız Rus/Çin silahı almak bedelsiz olmaz
  if (a.east && BLOCS.NATO.includes(s.sc.id)) {
    s.relations.USA = clamp((s.relations.USA ?? 0) - 15, -100, 100);
    for (const x of ['GBR', 'FRA', 'DEU']) s.relations[x] = clamp((s.relations[x] ?? 0) - 6, -100, 100);
    spawnThread(s, { kind: 'diplo', country: 'USA', heat: 55, cause: { type: 'action', label: `${a.name} alımı` } });
    extra = ' Washington yaptırım tehdidinde bulundu.';
  }
  if (a.west && (s.relations.RUS ?? 0) > 30) s.relations.RUS = clamp((s.relations.RUS ?? 0) - 6, -100, 100);
  tagSat(s, 'nationalist', 1.5);
  addNews(s, { title: own ? `${a.name} başlatıldı` : `${nm(s, a.supplier)} ile ${a.name} anlaşması`, body: `Teslimat/tamamlanma süresi yaklaşık ${a.months} ay. Toplam maliyet GSYH'nin yaklaşık %${a.cost}'i.${extra}`, tag: 'dünya', country: own ? undefined : a.supplier });
  return { ok: true, msg: `${a.name}: program başladı (${a.months} ay).${extra}` };
}

export function setMobil(s, lvl) {
  const m = ensureArmy(s);
  if (!isGovHead(s)) return { ok: false, msg: 'Seferberlik kararı hükümete aittir.' };
  lvl = clamp(lvl | 0, 0, 2);
  if (lvl === m.mobil) return { ok: false, msg: 'Zaten bu düzeydesiniz.' };
  if (lvl === 2 && !s.wars.length) return { ok: false, msg: 'Genel seferberlik yalnızca savaş halinde ilan edilebilir.' };
  if (lvl > m.mobil && s.pc < 10) return { ok: false, msg: 'Yetersiz siyasi sermaye (10).' };
  if (lvl > m.mobil) {
    s.pc -= 10;
    appr(s, lvl === 2 ? -4 : -2.5); stab(s, -2);
    s.econ.growth -= lvl === 2 ? 0.8 : 0.3;
    m.ready = clamp(m.ready + 12, 0, 100);
    for (const nb of s.countryInfo[s.sc.id]?.nb || []) s.relations[nb] = clamp((s.relations[nb] ?? 0) - (lvl === 2 ? 6 : 3), -100, 100);
  } else { appr(s, 1); }
  m.mobil = lvl; m.mobilT = s.t;
  addNews(s, { title: lvl ? `${MOBIL[lvl].name} ilan edildi` : 'Seferberlik sona erdi', body: lvl ? `${ek(s.sc.name, 'de')} ${Math.round(m.reserve * (lvl === 2 ? 0.8 : 0.35))} bin yedek asker silah altına çağrıldı.` : 'Yedekler terhis ediliyor.', tag: 'siyaset' });
  return { ok: true, msg: lvl ? `${MOBIL[lvl].name} ilan edildi.` : 'Ordu barış düzenine döndü.' };
}

export function purge(s) {
  const m = ensureArmy(s);
  if (!isGovHead(s)) return { ok: false, msg: 'Komuta kademesinde değişikliği hükümet yapar.' };
  if (s.pc < 12) return { ok: false, msg: 'Yetersiz siyasi sermaye (12).' };
  s.pc -= 12;
  m.loyalty = clamp(m.loyalty + 15, 0, 100); m.ready = clamp(m.ready - 10, 0, 100); m.morale = clamp(m.morale - 6, 5, 95);
  const dem = !['aut', 'jun', 'mon'].includes(s.sc.regime || '');
  if (dem) { appr(s, -1.5); s.cred = clamp((s.cred ?? 50) - 3, 0, 100); }
  addNews(s, { title: 'Genelkurmayda büyük değişiklik', body: 'Hükümet, çok sayıda generali emekliye ayırdı; muhalefet "orduyu siyasallaştırma" eleştirisi yaptı.', tag: 'siyaset' });
  return { ok: true, msg: 'Komuta kademesi yenilendi: sadakat arttı, hazırlık geçici olarak düştü.' };
}

// Aylık güncelleme
export function armyMonth(s, rng, rep) {
  const m = ensureArmy(s);
  const def = s.policy.defense ?? 50;
  const spendF = Math.sqrt((0.8 + def / 100 * 3.2) / 2.4); // 1 = olağan bütçe
  const atWar = s.wars.length > 0;
  // bütçe kuvvet yapısını yavaşça belirler
  for (const b of ['land', 'air', 'sea']) {
    const tgt = (b === 'sea' && m.sea < 40 ? 25 : 60) * spendF;
    m[b] = clamp(m[b] + (tgt - m[b]) * 0.012, 5, 130);
  }
  if (atWar) { const loss = s.wars.reduce((a, w) => a + (w.intensity ?? 1), 0); m.land -= 0.35 * loss; m.air -= 0.15 * loss; m.ready = clamp(m.ready - 0.8 * loss, 0, 100); }
  m.q = clamp(m.q + 0.04 * spendF - (def < 25 ? 0.05 : 0), 20, 120);
  const readyT = 40 + def * 0.45 + m.mobil * 12;
  m.ready = clamp(m.ready + (readyT - m.ready) * 0.08, 0, 100);
  // uzun süren seferberlik moral ve ekonomiyi aşındırır
  if (m.mobil) {
    s.deficitShock = (s.deficitShock || 0) - 0.08 * m.mobil;
    s.econ.growth -= 0.04 * m.mobil;
    if (!atWar && s.t - (m.mobilT ?? s.t) > 4) { m.morale = clamp(m.morale - 0.8, 5, 95); appr(s, -0.3); }
  }
  // tedarik programları: taksitler ve teslimat
  for (const p of [...m.programs]) {
    s.deficitShock = (s.deficitShock || 0) - p.cost / p.months * 2;
    p.left--;
    if (p.left <= 0) {
      m.programs = m.programs.filter(x => x !== p);
      if (p.br !== 'q') m[p.br] = clamp(m[p.br] + p.add, 0, 140);
      m.q = clamp(m.q + p.q, 0, 130);
      m.log.unshift({ t: s.t, text: `${p.name} teslim alındı / tamamlandı.` }); m.log = m.log.slice(0, 12);
      rep?.notes.push(`Ordu: ${p.name} envantere girdi.`);
      addNews(s, { title: `${p.name} envantere girdi`, body: `${p.br === 'q' ? 'Teknoloji düzeyi' : BR[p.br]} güçlendi.`, tag: 'siyaset' });
    } else if (p.sup !== s.sc.id && (s.relations[p.sup] ?? 0) < 0 && rng() < 0.15) {
      // tedarikçi ile ilişkiler bozulursa teslimat durdurulabilir
      m.programs = m.programs.filter(x => x !== p);
      m.log.unshift({ t: s.t, text: `${nm(s, p.sup)} ${p.name} teslimatını askıya aldı.` });
      addNews(s, { title: `${nm(s, p.sup)} silah teslimatını durdurdu`, body: `${p.name} programı askıya alındı; ödenen tutarın geri alınması belirsiz.`, tag: 'dünya', country: p.sup });
      rep?.notes.push(`${nm(s, p.sup)}, ${p.name} teslimatını durdurdu.`);
    }
  }
  // sadakat: düşük bütçe, kayıplar, istikrarsızlık ve tasfiyeler belirler
  const loyT = 62 + (def - 50) / 5 + (s.stability - 55) / 4 + (s.approval - 45) / 6 - (atWar && s.wars.some(w => w.front < -30) ? 12 : 0);
  m.loyalty = clamp(m.loyalty + (loyT - m.loyalty) * 0.05 + gauss(rng) * 0.6, 0, 100);
  if (m.loyalty < 35 && rng() < (35 - m.loyalty) / 120 * D(s).shock) {
    spawnThread(s, { kind: 'ozel', title: 'Orduda huzursuzluk', summary: 'Komuta kademesinde hükümete yönelik hoşnutsuzluk büyüyor; darbe söylentileri piyasaları geriyor.', heat: 45, cause: { type: 'cond', label: `Düşük ordu sadakati (${round(m.loyalty)})` }, fx: { approval: -0.5, stability: -1.5, growth: -0.1, inflation: 0.1, govPoll: 0.1, playerPoll: 0 }, drift: m.loyalty < 25 ? 6 : -4 }, rep);
  }
  m.active = Math.round((m.active0 || m.active) * (0.8 + spendF * 0.2) * (1 + m.mobil * 0.25));
}
HOOKS.armyMonth = armyMonth;
