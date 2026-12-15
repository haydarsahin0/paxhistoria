// İç siyaset dinamikleri: partiler arası ilişki ağı, parti içi liderlik (istifa, kurultay, sağlık),
// ittifak kurma/bozma, vekil transferleri, bölünmeler, hükümet krizleri, darbe girişimleri ve cunta dönemi.
// Her şey durumdan türetilir (anket eğilimi, seçim sonucu, ideoloji, gündem, ordu sadakati); rastgelelik
// yalnızca zamanlamayı belirler. realism.js'in HOOKS nesnesine bağlanır.
import { clamp, round, sum, gauss, pick, fmtDate, ek, tYear } from '../util.js';
import { addNews, partyById, playerParty, isGovHead, inGov, ideoDist, aiFormGovernment, installGovernment, normalizePolls, monthsToElection, applyPollDelta } from './engine.js';
import { HOOKS, D, JUD, spawnThread, appr, stab, sat, pollFx } from './realism.js';

// ───────────────────────── Veri ─────────────────────────
// Liderlik değişiminde öne çıkan gerçek isimler (parti içi olası halefler)
const SUCC = {
  TUR: { akp: ['Hakan Fidan', 'Numan Kurtulmuş', 'Binali Yıldırım'], chp: ['Mansur Yavaş', 'Ekrem İmamoğlu', 'Ali Mahir Başarır'], mhp: ['Semih Yalçın', 'Feti Yıldız'], dem: ['Pervin Buldan & Mithat Sancar'], iyi: ['Koray Aydın', 'Buğra Kavuncu'], yrp: ['Suat Kılıç'], zafer: ['Azmi Karamahmutoğlu'], tip: ['Ercüment Akdeniz'], deva: ['İdris Şahin'], gelecek: ['Selçuk Özdağ'], saadet: ['Temel Karamollaoğlu'] },
  DEU: { union: ['Hendrik Wüst', 'Markus Söder', 'Daniel Günther'], afd: ['Tino Chrupalla', 'Björn Höcke'], spd: ['Boris Pistorius', 'Manuela Schwesig'], gruene: ['Cem Özdemir', 'Ricarda Lang'], linke: ['Heidi Reichinnek & Jan van Aken'], bsw: ['Sahra Wagenknecht'], fdp: ['Wolfgang Kubicki', 'Marie-Agnes Strack-Zimmermann'] },
  GBR: { lab: ['Wes Streeting', 'Andy Burnham', 'Angela Rayner', 'Shabana Mahmood'], con: ['Robert Jenrick', 'James Cleverly', 'Priti Patel'], reform: ['Richard Tice', 'Zia Yusuf'], ld: ['Daisy Cooper', 'Layla Moran'], green: ['Carla Denyer', 'Adrian Ramsay'], snp: ['Kate Forbes', 'Stephen Flynn'] },
  USA: { gop: ['JD Vance', 'Marco Rubio', 'Ron DeSantis'], dem: ['Gavin Newsom', 'Josh Shapiro', 'Alexandria Ocasio-Cortez', 'Pete Buttigieg'] },
};
const NAMES = {
  TUR: [['Ahmet', 'Mehmet', 'Ayşe', 'Zeynep', 'Kemal', 'Murat', 'Selin', 'Burak', 'Elif', 'Hasan', 'Fatma', 'Emre', 'Gülay', 'Okan'], ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Arslan', 'Doğan', 'Aydın', 'Öztürk', 'Koç', 'Kılıç', 'Polat', 'Erdem', 'Tekin']],
  DEU: [['Thomas', 'Anna', 'Julia', 'Michael', 'Katrin', 'Stefan', 'Lena', 'Jens', 'Sabine', 'Felix'], ['Müller', 'Schmidt', 'Fischer', 'Weber', 'Wagner', 'Becker', 'Hoffmann', 'Krause', 'Richter', 'Wolf']],
  GBR: [['James', 'Sarah', 'Emma', 'Oliver', 'Rachel', 'Daniel', 'Helen', 'Tom', 'Priya', 'Alex'], ['Smith', 'Jones', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Hughes', 'Clarke', 'Patel', 'Walker']],
  USA: [['Michael', 'Jennifer', 'Chris', 'Emily', 'David', 'Sarah', 'Marcus', 'Laura', 'Kevin', 'Maria'], ['Johnson', 'Miller', 'Davis', 'Garcia', 'Martinez', 'Anderson', 'Thompson', 'Walker', 'Reed', 'Hayes']],
};
// sağlık riski hesabı için bilinen doğum yılları
const BORN = { 'Recep Tayyip Erdoğan': 1954, 'Devlet Bahçeli': 1948, 'Donald Trump': 1946, 'Friedrich Merz': 1955, 'Nigel Farage': 1964, 'Keir Starmer': 1962, 'Ümit Özdağ': 1961, 'Temel Karamollaoğlu': 1941, 'Mahmut Arıkan': 1972, 'Hakeem Jeffries': 1970 };
// darbe kültürü / ordunun siyasetteki ağırlığı (1 = yüksek)
const COUP_BASE = { TUR: 0.85, PAK: 1, EGY: 1, THA: 1, MMR: 1, BGD: 0.8, NGA: 0.7, BRA: 0.35, ARG: 0.3, IDN: 0.4, FRA: 0.08, ITA: 0.08, ESP: 0.1, POL: 0.12, DEU: 0.04, GBR: 0.03, USA: 0.05, JPN: 0.03 };
const GENERAL = { TUR: 'Orgeneral Kemal Aksoylu', DEU: 'General Frank Brenner', GBR: 'General Sir Alistair Grant', USA: 'General Thomas Whitfield' };
const JUNTA = { TUR: 'Millî Güvenlik ve Yeniden Yapılanma Konseyi', DEU: 'Nationaler Sicherheitsrat', GBR: 'Ulusal Kurtarma Konseyi', USA: 'Anayasal Düzen Komitesi' };
const WEST_BIG = ['USA', 'DEU', 'FRA', 'GBR', 'ITA', 'CAN', 'JPN', 'NLD', 'ESP', 'POL', 'SWE'];

const ACCUSE = ['bu ülkeyi uçuruma sürüklüyorsunuz', 'milletin cebindeki parayı eritiyorsunuz', 'sorumluluktan kaçıyorsunuz', 'samimi değilsiniz', 'yalnızca kendi koltuğunuzu düşünüyorsunuz', 'ülkeyi kutuplaştırıyorsunuz', 'vatandaşı kaderine terk ettiniz'];
const REPLY = ['bu iftiralara milletimiz sandıkta cevap verecek', 'kendi geçmişinize bakın', 'hamaset yerine çözüm üretin', 'rakamlar sizi yalanlıyor', 'boş vaatlerle kimseyi kandıramazsınız', 'biz icraatla konuşuruz'];
const ALLY_NAMES = ['Millet', 'Halk', 'Demokrasi', 'Ulusal', 'Emek', 'Gelecek', 'Adalet', 'Cumhuriyet'];

// ───────────────────────── Yardımcılar ─────────────────────────
const NPC = (s) => s.parties.filter(p => p.id !== s.playerId);
const key = (a, b) => a < b ? a + '|' + b : b + '|' + a;
const ldr = (p) => (p?.leader || '').split(' & ')[0];
const sid = (s) => s.sc.id;
const head = (s) => partyById(s, s.gov.head);
const allied = (s, a, b) => s.alliances.some(al => al.members.includes(a) && al.members.includes(b));
const presidential = (s) => s.sc.system.type !== 'parliamentary';
const lastShare = (s, id) => s.elections[0]?.national?.[id];
const heatOf = (s, kind) => Math.max(0, ...s.threads.filter(t => t.kind === kind).map(t => t.heat));
const lc = (x) => x.toLocaleLowerCase('tr');

function relBase(s, a, b) {
  let r = 25 - 45 * ideoDist(a, b);
  if ((a.refuses || []).includes(b.id) || (b.refuses || []).includes(a.id)) r -= 40;
  if (s.gov.parties.includes(a.id) && s.gov.parties.includes(b.id)) r += 28;
  else if (s.gov.parties.includes(a.id) !== s.gov.parties.includes(b.id) && (a.id === s.gov.head || b.id === s.gov.head)) r -= 12;
  if (allied(s, a.id, b.id)) r += 22;
  return clamp(r, -90, 90);
}
export function prel(s, a, b) {
  if (a === s.playerId) return s.partyRel[b] ?? 0;
  if (b === s.playerId) return s.partyRel[a] ?? 0;
  return s.pd?.rel[key(a, b)] ?? 0;
}
export function addPRel(s, a, b, d) {
  if (a === s.playerId || b === s.playerId) { const o = a === s.playerId ? b : a; s.partyRel[o] = clamp((s.partyRel[o] ?? 0) + d, -100, 100); return; }
  const k = key(a, b); s.pd.rel[k] = clamp((s.pd.rel[k] ?? 0) + d, -100, 100);
}

function genName(s, rng) {
  const [f, l] = NAMES[sid(s)] || NAMES.GBR;
  return `${pick(rng, f)} ${pick(rng, l)}`;
}
function successor(s, p, rng) {
  const used = new Set(s.parties.flatMap(x => x.leader.split(' & ')).concat(s.pd.formerLeaders || []));
  const pool = (SUCC[sid(s)]?.[p.baseId || p.id] || []).filter(n => !n.split(' & ').some(x => used.has(x)));
  return pool.length ? pool[0] : genName(s, rng);
}
function topic(s, rng) {
  const th = s.threads.filter(t => !['parti_ici', 'skandal', 'sorusturma'].includes(t.kind)).sort((a, b) => b.heat - a.heat)[0];
  if (th && th.heat > 25) return th.title;
  const e = s.econ, a = s.sc.economy;
  if (e.inflation > a.inflAnchor * 1.6 + 2) return 'Hayat pahalılığı';
  if (e.unemployment > 9) return 'İşsizlik';
  if (e.growth < 0) return 'Ekonomik durgunluk';
  return pick(rng, ['Yargı reformu', 'Eğitim politikası', 'Göç politikası', 'Dış politika', 'Sağlık sistemi', 'Vergi adaleti', 'Konut krizi']);
}
// İç siyaset olay günlüğü (gazete ve rapor için) + haber akışı
function ev(s, n) {
  s.pd.ev.unshift({ t: s.t, title: n.title, body: n.body || '', kind: n.kind || 'siyaset', imp: n.imp || 4, party: n.party });
  s.pd.n = (s.pd.n || 0) + 1;
  if (s.pd.ev.length > 80) s.pd.ev.length = 80;
  addNews(s, { title: n.title, body: n.body || '', tag: n.tag || 'siyaset', party: n.party });
}

// ───────────────────────── Kurulum ─────────────────────────
export function ensurePolitics(s) {
  if (s.pd?.v === 1) return s.pd;
  const pd = s.pd = { v: 1, rel: {}, ev: [], follow: [], contest: {}, story: {}, coup: { plot: 0, last: -99, rumor: -99, warned: -99 }, lastEl: s.elections.length, formerLeaders: [], splits: 0, lastSplit: -99 };
  const ps = NPC(s);
  for (const p of s.parties) {
    p.ls ??= clamp(60 + (p.poll - (p.base ?? p.poll)) * 2 + (s.gov.parties.includes(p.id) ? 5 : 0), 30, 85);
    p.lt0 ??= s.t - 30;
    p.coh ??= 66;
    p.baseId ??= p.id;
  }
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) pd.rel[key(ps[i].id, ps[j].id)] = round(relBase(s, ps[i], ps[j]), 1);
  return pd;
}

// ───────────────────────── Aylık akış ─────────────────────────
export function politicsMonth(s, rng, rep) {
  const pd = ensurePolitics(s);
  if (s.parties.length < 2) return;
  rep && (rep.politics = []);
  const n0 = pd.ev.length;
  afterElections(s, pd, rng);
  drift(s, pd, rng);
  followups(s, pd, rng, rep);
  leadership(s, pd, rng);
  npcActions(s, pd, rng);
  govCrisis(s, pd, rng);
  coupStep(s, pd, rng, rep);
  juntaStep(s, pd, rng);
  if (rep) rep.politics = pd.ev.slice(0, Math.max(0, pd.ev.length - n0)).map(e => e.title);
}

function afterElections(s, pd, rng) {
  if (s.elections.length === pd.lastEl) return;
  pd.lastEl = s.elections.length;
  const now = s.elections[0]?.national || {}, prev = s.elections[1]?.national;
  for (const p of NPC(s)) {
    const was = prev?.[p.id] ?? p.base ?? now[p.id];
    const d = (now[p.id] ?? p.poll) - was;
    p.ls = clamp(p.ls + clamp(d * 4, -35, 18) + (s.gov.head === p.id ? 12 : 0), 5, 95);
    // ağır yenilgi: lider aynı gece istifa edebilir (parlamenter sistemlerde gelenek)
    if (d < -4 && s.gov.head !== p.id && !pd.contest[p.id] && rng() < clamp(-d / 12, 0.2, 0.8) * (presidential(s) ? 0.6 : 1)) {
      ev(s, { title: `${ldr(p)}, seçim yenilgisinin ardından istifa etti`, body: `${p.short} oylarını ${round(-d)} puan kaybetti. Genel başkan "Sorumluluk bende" dedi; parti olağanüstü kurultaya gidiyor.`, party: p.id, imp: 6 });
      pd.contest[p.id] = { due: s.t + 2, t: s.t, why: 'istifa', cands: [successor(s, p, rng)] };
    }
  }
  // seçim sonrası ilişkiler: kazanan blok yakınlaşır, kaybedenler birbirini suçlar
  for (const p of NPC(s)) for (const q of NPC(s)) if (p.id < q.id && !allied(s, p.id, q.id) && ideoDist(p, q) < 0.45 && (now[p.id] || 0) < (prev?.[p.id] || 0) && (now[q.id] || 0) < (prev?.[q.id] || 0)) addPRel(s, p.id, q.id, -6);
}

function drift(s, pd, rng) {
  const ps = NPC(s), camp = monthsToElection(s) <= 6;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j], k = key(a.id, b.id);
    const base = relBase(s, a, b);
    let r = pd.rel[k] ?? base;
    r += (base - r) * 0.05;
    if (camp && !allied(s, a.id, b.id) && ideoDist(a, b) < 0.5) r -= 0.8; // aynı seçmen havuzu için rekabet
    pd.rel[k] = round(clamp(r, -100, 100), 1);
  }
  // parti uyumu: lider gücü ve anket eğilimine bağlı
  for (const p of s.parties) {
    const t = 50 + (p.ls ?? 60) * 0.3 + clamp((p.poll - (lastShare(s, p.id) ?? p.base)) * 2, -15, 10);
    p.coh = clamp((p.coh ?? 66) + (t - (p.coh ?? 66)) * 0.06, 5, 98);
  }
}

// ───────────────────────── Liderlik ─────────────────────────
function leadership(s, pd, rng) {
  const year = tYear(s.t);
  for (const p of NPC(s)) {
    const ref = lastShare(s, p.id) ?? p.base;
    const tenure = s.t - (p.lt0 ?? s.t);
    const tgt = 58 + clamp((p.poll - ref) * 3, -30, 20) + (inGov(s, p.id) ? 6 : 0) - Math.max(0, tenure - 96) * 0.12 - (s.gov.head === p.id ? Math.max(0, 30 - s.approval) * 0.6 : 0);
    p.ls = clamp(p.ls + (tgt - p.ls) * 0.08 + gauss(rng) * 1.2, 3, 97);
    const isPres = presidential(s) && s.gov.head === p.id;
    // sürmekte olan liderlik yarışı
    const c = pd.contest[p.id];
    if (c && s.t >= c.due) {
      delete pd.contest[p.id];
      if (c.why === 'meydan' && p.ls > 38) {
        p.ls = clamp(p.ls + 10, 0, 100);
        ev(s, { title: `${ldr(p)} kurultaydan güçlenerek çıktı`, body: `${p.short}'de ${c.cands[0]} adaylığını geri çekti; mevcut lider delegelerden güven tazeledi.`, party: p.id });
      } else newLeader(s, p, c.cands[0] || successor(s, p, rng), c.why, rng);
      continue;
    }
    if (c) continue;
    // sağlık sorunları (yaşa bağlı, nadir)
    const born = BORN[ldr(p)];
    if (born && year - born > 72 && rng() < (year - born - 72) * 0.0007) {
      if (isPres) { presidentIncapacity(s, p, rng); continue; }
      ev(s, { title: `${ldr(p)} sağlık sorunları nedeniyle görevi bıraktı`, body: `${p.short} lideri hastaneye kaldırıldı; parti geçici başkanlık ve kurultay takvimi açıkladı.`, party: p.id, imp: 7 });
      pd.contest[p.id] = { due: s.t + 1, t: s.t, why: 'sağlık', cands: [successor(s, p, rng)] };
      continue;
    }
    if (isPres) continue; // görevdeki başkanın partisi dönem içinde liderini değiştirmez
    if (p.ls < 32 && rng() < 0.18 + (32 - p.ls) / 60) {
      const ch = successor(s, p, rng);
      pd.contest[p.id] = { due: s.t + 1 + (rng() < 0.5 ? 1 : 0), t: s.t, why: 'meydan', cands: [ch] };
      const pm = s.gov.head === p.id;
      ev(s, { title: pm ? `${s.sc.system.headTitle} ${ldr(p)} için istifa çağrısı` : `${p.short}'de liderlik krizi: ${ch} aday oldu`, body: pm ? `Kötü anketler ve düşük onay sonrası ${p.short} içinde ${ch} liderliğinde bir grup açıkça değişim istedi.` : `Anketlerde ${round(p.poll)}'e gerileyen partide muhalifler olağanüstü kurultay için imza topluyor. ${ldr(p)}: "Görevimin başındayım."`, party: p.id, imp: pm ? 8 : 5 });
    }
  }
}

function newLeader(s, p, name, why, rng) {
  const old = p.leader;
  (s.pd.formerLeaders = s.pd.formerLeaders || []).push(...old.split(' & '));
  p.leader = name; p.leaderWiki = name.split(' & ')[0];
  p.lt0 = s.t;
  const weak = clamp((45 - p.ls) / 30, 0, 1);
  p.ls = 66; p.coh = clamp(p.coh + 8, 0, 100);
  // yeni lider: balayı etkisi + kaybedilen seçmene doğru küçük ideolojik kayma
  const bump = round(0.3 + weak * 0.9 + (p.poll > 15 ? 0.3 : 0), 2);
  applyPollDelta(s, p.id, bump, 0.5); normalizePolls(s);
  if (why === 'meydan' || why === 'istifa') { p.econ = clamp((p.econ || 0) * 0.9, -1.5, 1.5); p.social = clamp((p.social || 0) * 0.9, -1.5, 1.5); }
  for (const q of s.parties) if (q.id !== p.id && q.id !== s.playerId) s.pd.rel[key(p.id, q.id)] = round((s.pd.rel[key(p.id, q.id)] ?? 0) * 0.7 + relBase(s, p, q) * 0.3, 1);
  if (s.partyRel[p.id] != null) s.partyRel[p.id] = clamp(s.partyRel[p.id] * 0.6 + 6, -100, 100); // yeni lider, sayfa açar
  const pm = s.gov.head === p.id && !presidential(s);
  if (pm) delete s.gov.headName;
  ev(s, {
    title: pm ? `Yeni ${s.sc.system.headTitle}: ${name.split(' & ')[0]}` : `${p.short}'nin yeni lideri ${name}`,
    body: `${old} dönemi kapandı (${why === 'sağlık' ? 'sağlık nedenleriyle' : why === 'istifa' ? 'seçim yenilgisi sonrası istifa' : 'parti içi meydan okuma'}). ${name.split(' & ')[0]} ${pm ? 'hükümeti devraldı ve kabinede değişiklik sinyali verdi' : 'partiyi yeniden yapılandıracağını açıkladı'}; ilk anketlerde ${round(bump, 1)} puanlık bir kıpırdanma var.`,
    party: p.id, imp: pm ? 9 : 6,
  });
}

function presidentIncapacity(s, p, rng) {
  const succ = successor(s, p, rng);
  if (sid(s) === 'USA') {
    s.gov.headName = succ;
    newLeader(s, p, succ, 'sağlık', rng);
    ev(s, { title: `${succ} yemin ederek Başkan oldu`, body: `${ldr({ leader: s.pd.formerLeaders.at(-1) })} sağlık nedeniyle görevini sürdüremeyince anayasa gereği yardımcısı göreve geldi.`, party: p.id, imp: 10 });
    return;
  }
  s.nextElection = Math.min(s.nextElection, s.t + 2); s.campaignNotified = false;
  newLeader(s, p, succ, 'sağlık', rng);
  s.gov.headName = `${succ.split(' & ')[0]} (vekâleten)`;
  stab(s, -6);
  ev(s, { title: `${s.sc.system.headTitle} görevini yapamaz hâle geldi: erken seçim`, body: `Anayasa gereği vekâlet ${succ.split(' & ')[0]}'a geçti; seçim ${fmtDate(s.nextElection)} tarihinde yapılacak.`, party: p.id, imp: 10 });
}

// ───────────────────────── Takip olayları (oyuncu eylemlerine yanıt) ─────────────────────────
export function queueFollow(s, f) { ensurePolitics(s); s.pd.follow.push({ t: s.t + 1, ...f }); }
function followups(s, pd, rng, rep) {
  const due = pd.follow.filter(f => f.t <= s.t);
  pd.follow = pd.follow.filter(f => f.t > s.t);
  const me = playerParty(s);
  for (const f of due) {
    const p = partyById(s, f.party);
    if (f.kind === 'counter' && p) {
      const strong = p.ls > 55;
      ev(s, { title: `${ldr(p)}'den ${me.short}'ye yanıt: "${pick(rng, REPLY)}"`, body: `Geçen ayki suçlamaların ardından ${p.short} karşı atağa geçti${strong ? ' ve dosya dosya yanıt verdi' : ''}. ${f.text ? `Tartışma "${f.text.slice(0, 60)}" çıkışıyla başlamıştı.` : ''}`, party: p.id });
      if (strong) pollFx(s, s.playerId, -0.12, rep, 'Rakip yanıtı');
      addPRel(s, s.playerId, p.id, -4);
    }
    if (f.kind === 'warm' && p && prel(s, s.playerId, p.id) > 30) {
      const canAlly = s.sc.system.allianceThreshold && !inGov(s, p.id) && !allied(s, s.playerId, p.id) && monthsToElection(s) <= 24;
      ev(s, { title: canAlly ? `${p.short}'den ${me.short}'ye ittifak sinyali` : `${p.short} ile ${me.short} arasında yakınlaşma`, body: canAlly ? `${ldr(p)}: "Ortak bir seçim stratejisini konuşmaya hazırız." İttifak için ${p.short} ile yeni bir görüşme yeterli olabilir.` : `${ldr(p)}, ${me.leader.split(' & ')[0]} ile görüşmesini "verimli" olarak niteledi.`, party: p.id });
      if (canAlly) pd.offer = { party: p.id, t: s.t };
    }
    if (f.kind === 'exploit') {
      const opp = s.parties.filter(x => !s.gov.parties.includes(x.id) && x.id !== s.playerId).sort((a, b) => b.poll - a.poll)[0];
      if (opp) { ev(s, { title: `${opp.short}: "${f.text ? f.text.slice(0, 50) + '…' : 'Bu karar'} tam bir fiyasko"`, body: `Ana muhalefet hükümetin geçen ay çuvallayan adımını meclis gündemine taşıdı ve araştırma önergesi verdi.`, party: opp.id }); pollFx(s, opp.id, 0.15, rep, 'Rakip'); }
    }
    if (f.kind === 'repressed' && p) {
      ev(s, { title: `${p.short}'den büyük "adalet" yürüyüşü`, body: `Liderinin gözaltına alınmasının ardından parti tabanı sokağa indi; ${p.short} anketlerde sempati topluyor.`, party: p.id, imp: 7 });
      pollFx(s, p.id, 0.4, rep, 'Rakip');
      spawnThread(s, { kind: 'sokak', heat: 40, cause: { type: 'event', label: `${p.short} liderine gözaltı` } }, rep);
    }
  }
}

// ───────────────────────── NPC parti hamleleri ─────────────────────────
function npcActions(s, pd, rng) {
  if (s.gov.junta) return;
  const ps = NPC(s).filter(p => p.poll > 0.6);
  if (ps.length < 2) return;
  const cands = [];
  const recent = pd.recentKinds || [];
  let kind = '';
  const add = (w, run) => { if (w > 0) cands.push({ w: w * (recent.includes(kind) ? 0.35 : 1), run, kind }); };
  const gh = head(s);
  const oppMain = s.parties.filter(p => !s.gov.parties.includes(p.id)).sort((a, b) => b.poll - a.poll)[0];
  const mte = monthsToElection(s);
  // 1) çatışmalar: önce iktidar ↔ ana muhalefet, sonra ilişkisi bozuk çiftler
  const pairs = [];
  if (gh && oppMain && gh.id !== s.playerId && oppMain.id !== s.playerId) pairs.push([gh, oppMain, 3]);
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const r = prel(s, ps[i].id, ps[j].id);
    if (r < -15 && ps[i].poll + ps[j].poll > 8) pairs.push([ps[i], ps[j], 0.6 + (-r - 15) / 40]);
  }
  kind = 'clash';
  for (const [a, b, w] of pairs) add(w * 0.55 * (mte <= 6 ? 1.5 : 1), () => clash(s, pd, a, b, rng));
  // 2) muhalefet işbirliği
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    if (inGov(s, a.id) || inGov(s, b.id)) continue;
    const r = prel(s, a.id, b.id);
    kind = 'joint'; if (r > 15) add(0.4 + r / 60, () => joint(s, pd, a, b, rng));
  }
  // 3) ittifak bozulması
  for (const al of s.alliances) for (const m of al.members) for (const o of al.members) {
    if (m >= o || m === s.playerId || o === s.playerId) continue;
    kind = 'break'; if (prel(s, m, o) < -8) add(1.5, () => breakAlliance(s, al, m, o));
  }
  // 4) transferler: zayıf liderlik, düşen anket
  kind = 'defect';
  for (const p of ps) if ((p.seats || 0) >= 4 && (p.ls < 40 || p.coh < 45)) add((45 - Math.min(p.ls, p.coh)) / 15, () => defect(s, p, rng));
  // 5) bölünme (nadir): büyük parti, çok zayıf lider, düşük uyum
  kind = 'split';
  for (const p of ps) if (p.poll > 6 && p.ls < 30 && p.coh < 42 && s.t - pd.lastSplit > 30 && pd.splits < 3) add(0.35, () => split(s, pd, p, rng));
  // 6) skandallar: iktidar yıpranması ve basın özgürlüğü
  kind = 'scandal';
  if (gh && gh.id !== s.playerId) add(0.25 + Math.max(0, s.t - (s.govSince ?? s.t)) / 120 + ((s.policy.freedom ?? 50) > 55 ? 0.2 : 0), () => scandal(s, pd, gh, rng));
  // 7) program / miting
  kind = 'program';
  for (const p of ps.slice().sort((a, b) => b.poll - a.poll).slice(0, 4)) add(0.5 + (mte <= 4 ? 0.8 : 0), () => program(s, p, rng));
  // 8) oyuncuya yönelik: düşmanca ya da sıcak
  for (const p of ps) {
    const r = prel(s, p.id, s.playerId);
    kind = 'attackP'; if (r < -35 && p.poll > 4) add((-r - 35) / 40, () => attackPlayer(s, p, rng));
    kind = 'court'; if (r > 35 && !inGov(s, p.id)) add(0.25, () => courtPlayer(s, p));
  }
  // 9) meclis boykotu (baskı ortamında)
  kind = 'boycott';
  if ((s.policy.freedom ?? 50) < 38 && oppMain && oppMain.id !== s.playerId) add(0.5, () => { ev(s, { title: `${oppMain.short} meclis çalışmalarını boykot ediyor`, body: `${ldr(oppMain)}: "Basın ve ifade özgürlüğü askıya alınmışken bu meclis tiyatrosuna ortak olmayız."`, party: oppMain.id }); stab(s, -1); });
  const n = 1 + (rng() < 0.6 ? 1 : 0) + (mte <= 4 ? 1 : 0);
  const used = [];
  for (let i = 0; i < n && cands.length; i++) {
    const tot = sum(cands.map(c => c.w)); let x = rng() * tot, k = 0;
    while (k < cands.length - 1 && (x -= cands[k].w) > 0) k++;
    const c = cands.splice(k, 1)[0];
    c.run(); used.push(c.kind);
    for (const o of cands) if (o.kind === c.kind) o.w *= 0.3; // aynı ay aynı türden ikinci olay seyrek
  }
  pd.recentKinds = used;
}

function clash(s, pd, a, b, rng) {
  const k = 'clash:' + key(a.id, b.id), prev = pd.story[k];
  const top = prev && s.t - prev.t <= 2 && rng() < 0.6 ? prev.topic : topic(s, rng);
  const cont = prev && s.t - prev.t <= 2;
  // kim kazanır: lider gücü + gündemin hükümet aleyhine olması
  const govHurts = s.threads.some(t => t.title === top && t.heat > 40);
  const sa = a.ls + (govHurts && !inGov(s, a.id) ? 15 : 0) + a.poll * 0.5, sb = b.ls + (govHurts && !inGov(s, b.id) ? 15 : 0) + b.poll * 0.5;
  const [w, l] = sa >= sb ? [a, b] : [b, a];
  addPRel(s, a.id, b.id, -5);
  applyPollDelta(s, w.id, 0.15, 0.5); applyPollDelta(s, l.id, -0.1, 0.5); normalizePolls(s);
  ev(s, {
    title: cont ? `${a.short}–${b.short} kavgası büyüyor: ${top}` : `${top} tartışması: ${ldr(a)} ile ${ldr(b)} karşı karşıya`,
    body: `${cont ? `Geçen ay başlayan polemik bu ay da sürdü. ` : ''}${ldr(a)}, ${b.short}'yi "${pick(rng, ACCUSE)}" sözleriyle eleştirdi; ${ldr(b)} "${pick(rng, REPLY)}" diye karşılık verdi. Yorumcular bu turu ${w.short} lehine okudu.`,
    party: w.id, imp: cont ? 5 : 4,
  });
  pd.story[k] = { t: s.t, topic: top, n: (prev?.n || 0) + 1 };
}

function joint(s, pd, a, b, rng) {
  const top = topic(s, rng);
  addPRel(s, a.id, b.id, 6);
  const r = prel(s, a.id, b.id);
  // yeterince yakınsa seçim ittifakına dönüşür (ittifak sistemli ülkelerde)
  if (r > 45 && s.sc.system.allianceThreshold && monthsToElection(s) <= 20 && !allied(s, a.id, b.id)) {
    const al = s.alliances.find(x => (x.members.includes(a.id) || x.members.includes(b.id)) && !x.members.includes(s.playerId));
    if (al && !s.alliances.some(x => x !== al && (x.members.includes(a.id) || x.members.includes(b.id)))) {
      const nw = al.members.includes(a.id) ? b : a;
      al.members.push(nw.id);
      ev(s, { title: `${nw.short}, ${al.name}'na katıldı`, body: `Haftalardır süren temaslar sonuç verdi; ${ldr(nw)} ortak listeyle seçime girileceğini açıkladı.`, party: nw.id, imp: 7 });
      return;
    }
    if (!s.alliances.some(x => x.members.includes(a.id) || x.members.includes(b.id))) {
      const name = `${pick(rng, ALLY_NAMES.filter(n => !s.alliances.some(x => x.name.startsWith(n))))} İttifakı`;
      s.alliances.push({ id: 'al' + s.t + a.id, name, members: [a.id, b.id], t: s.t });
      ev(s, { title: `Yeni seçim ittifakı: ${name} (${a.short} + ${b.short})`, body: `${ldr(a)} ve ${ldr(b)} ortak basın toplantısında ittifakı duyurdu. Ortak gündem: ${lc(top)}.`, party: a.id, imp: 8 });
      return;
    }
  }
  ev(s, { title: `${a.short} ve ${b.short}'den ortak ${pick(rng, ['önerge', 'açıklama', 'basın toplantısı'])}: ${top}`, body: `İki muhalefet partisi ${lc(top)} konusunda hükümete karşı ortak tutum aldı; kulislerde işbirliğinin derinleşebileceği konuşuluyor.`, party: a.id, imp: 3 });
}

function breakAlliance(s, al, m, o) {
  const pm = partyById(s, m), po = partyById(s, o);
  const leaver = pm.poll < po.poll ? pm : po;
  al.members = al.members.filter(x => x !== leaver.id);
  if (al.members.length < 2) s.alliances = s.alliances.filter(x => x !== al);
  ev(s, { title: `${leaver.short}, ${al.name}'ndan ayrıldı`, body: `Aylardır süren gerginlik kopuşla sonuçlandı. ${ldr(leaver)}: "Bu ittifak artık ilkelerimizi temsil etmiyor."`, party: leaver.id, imp: 7 });
  if (s.gov.parties.includes(leaver.id) && s.gov.head !== leaver.id && s.gov.head !== s.playerId) {
    s.gov.parties = s.gov.parties.filter(x => x !== leaver.id);
    ev(s, { title: `${leaver.short} hükümetten de çekildi`, body: `Hükümetin meclis çoğunluğu tartışmalı hâle geldi.`, party: leaver.id, imp: 7 });
  }
}

function defect(s, p, rng) {
  const targets = s.parties.filter(q => q.id !== p.id && q.poll > p.poll * 0.5 && ideoDist(p, q) < 0.7).sort((a, b) => (ideoDist(p, a) - (a.ls - 50) / 100) - (ideoDist(p, b) - (b.ls - 50) / 100));
  const q = targets[0];
  if (!q) return;
  const k = Math.max(1, Math.min(p.seats - 1, Math.round(p.seats * (0.015 + rng() * 0.03))));
  p.seats -= k; q.seats = (q.seats || 0) + k;
  applyPollDelta(s, p.id, -0.12 * Math.min(3, k), 0.6); applyPollDelta(s, q.id, 0.08 * Math.min(3, k), 0.6); normalizePolls(s);
  p.coh = clamp(p.coh - 3, 0, 100);
  addPRel(s, p.id, q.id, -8);
  ev(s, { title: `${p.short}'den ${q.short}'ye ${k} milletvekili geçti`, body: `${p.short} yönetimine tepki gösteren ${k === 1 ? 'vekil' : 'vekiller'} rozetini ${q.short} lideri ${ldr(q)}'den aldı. ${p.short} artık ${p.seats} sandalyeye sahip.`, party: q.id, imp: k >= 3 ? 6 : 4 });
}

function split(s, pd, p, rng) {
  const lead = successor(s, p, rng);
  const id = `${p.baseId || p.id}_y${s.t}`;
  const dir = (p.econ || 0) >= 0 ? -0.35 : 0.35;
  const share = clamp(p.poll * (0.18 + rng() * 0.12), 0.8, 8);
  const seats = Math.round((p.seats || 0) * share / p.poll * 0.8);
  const nameStem = pick(rng, ['Yenilik', 'Değişim', 'Yeni Yol', 'Demokratik Yenilenme', 'Merkez']);
  const np = {
    ...JSON.parse(JSON.stringify(p)), id, baseId: id, name: `${nameStem} Partisi`, short: nameStem.split(' ').map(w => w[0]).join('').toLocaleUpperCase('tr') + 'P',
    leader: lead, leaderWiki: lead, wiki: null, color: shade(p.color), econ: clamp((p.econ || 0) + dir, -1.5, 1.5), social: clamp((p.social || 0) - 0.2, -1.5, 1.5),
    poll: share, base: share, seats, senate: 0, ls: 72, lt0: s.t, coh: 85, custom: false, refuses: [],
  };
  p.poll -= share; p.base = Math.max(0.3, p.base - share); p.seats = Math.max(0, (p.seats || 0) - seats); p.coh = clamp(p.coh + 10, 0, 100);
  s.parties.push(np);
  s.pd.formerLeaders.push(lead);
  s.score0[np.id] = s.score0[p.id] ?? 0;
  for (const q of NPC(s)) if (q.id !== id) pd.rel[key(id, q.id)] = round(relBase(s, np, q) - (q.id === p.id ? 30 : 0), 1);
  if (s.partyRel[p.id] != null) s.partyRel[id] = clamp(s.partyRel[p.id] * 0.5 + 10, -100, 100);
  pd.splits++; pd.lastSplit = s.t;
  ev(s, { title: `${p.short} bölündü: ${lead} yeni parti kurdu`, body: `${np.name} (${np.short}), ${p.short}'den kopan ${seats} milletvekiliyle meclise giriyor. İlk anketler %${round(share)} civarında destek gösteriyor.`, party: id, imp: 9 });
}
function shade(hex) {
  const n = parseInt((hex || '#777777').slice(1), 16);
  const f = (v) => clamp(Math.round(v * 0.75 + 40), 0, 255);
  return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}

function scandal(s, pd, p, rng) {
  const k = 'scandal:' + p.id, prev = pd.story[k];
  if (prev && s.t - prev.t <= 3) {
    const grows = (s.policy.freedom ?? 50) > 45 && JUD(s) > 0.4 ? rng() < 0.6 : rng() < 0.3;
    if (grows) { applyPollDelta(s, p.id, -0.35, 0.6); p.ls = clamp(p.ls - 6, 0, 100); ev(s, { title: `${prev.what} soruşturması genişledi`, body: `Savcılık yeni isimler hakkında işlem başlattı; ${p.short} cephesinde istifa sesleri yükseliyor.`, party: p.id, imp: 6 }); }
    else { applyPollDelta(s, p.id, 0.1, 0.5); ev(s, { title: `${prev.what}: kovuşturmaya yer olmadığına karar verildi`, body: `Muhalefet karara tepki gösterdi; ${p.short} "iftiralar boşa çıktı" dedi.`, party: p.id, imp: 3 }); }
    delete pd.story[k]; normalizePolls(s); return;
  }
  const what = pick(rng, ['İhale', 'Belediye arazisi', 'Kamu bankası kredisi', 'Bakanlık danışmanlığı', 'Enerji sözleşmesi']);
  const free = (s.policy.freedom ?? 50) > 45;
  applyPollDelta(s, p.id, -(free ? 0.5 : 0.2), 0.6); normalizePolls(s);
  p.ls = clamp(p.ls - (free ? 6 : 2), 0, 100);
  ev(s, { title: `${what} skandalı ${p.short}'yi sarstı`, body: free ? `Bir gazetenin yayımladığı belgeler, ${p.short}'ye yakın isimlerin kamu kaynaklarından usulsüz yararlandığını ortaya koydu.` : `İddialar sosyal medyada yayıldı ancak ana akım medya konuyu görmezden geldi.`, party: p.id, imp: 6 });
  pd.story[k] = { t: s.t, what };
}

function program(s, p, rng) {
  const top = topic(s, rng);
  const g = clamp(0.1 + (p.ls - 50) / 250 + (p.coh - 60) / 400, 0, 0.35);
  applyPollDelta(s, p.id, g, 0.5); normalizePolls(s);
  const kind = monthsToElection(s) <= 4 ? 'miting' : pick(rng, ['program', 'miting', 'saha']);
  ev(s, {
    title: kind === 'miting' ? `${ldr(p)} büyük bir miting düzenledi` : kind === 'program' ? `${p.short}'den "${top}" için yeni program` : `${p.short} sahaya indi: "${top}" turu`,
    body: kind === 'miting' ? `${p.short} lideri on binlere seslendi; ${lc(top)} konusunda iddialı sözler verdi.` : `${ldr(p)}, ${lc(top)} meselesine dair ${pick(rng, ['on maddelik', 'yedi başlıklı', 'kapsamlı'])} bir eylem planı açıkladı.`,
    party: p.id, imp: 3,
  });
}

function attackPlayer(s, p, rng) {
  const me = playerParty(s);
  const top = topic(s, rng);
  const hit = clamp(0.05 + p.ls / 600 + (s.cred < 45 ? 0.08 : 0), 0.05, 0.25);
  applyPollDelta(s, s.playerId, -hit, 0.5); normalizePolls(s);
  addPRel(s, p.id, s.playerId, -3);
  ev(s, { title: `${ldr(p)}'den ${me.short}'ye "${top}" çıkışı`, body: `${p.short} lideri ${me.leader.split(' & ')[0]}'i "${pick(rng, ACCUSE)}" diyerek hedef aldı.${s.cred < 45 ? ' İnandırıcılık sorununuz eleştirilerin karşılık bulmasını kolaylaştırıyor.' : ''}`, party: p.id, imp: 5 });
}
function courtPlayer(s, p) {
  const me = playerParty(s);
  if (s.pd.story['court:' + p.id] && s.t - s.pd.story['court:' + p.id].t < 6) return;
  s.pd.story['court:' + p.id] = { t: s.t };
  ev(s, { title: `${ldr(p)}: "${me.short} ile ortak paydalarımız var"`, body: `${p.short} lideri işbirliğine açık olduğunu söyledi. Bir görüşme ilişkiyi ittifak düzeyine taşıyabilir.`, party: p.id, imp: 4 });
}

// ───────────────────────── Hükümet krizleri (oyuncu hükümet başkanı değilken) ─────────────────────────
function govCrisis(s, pd, rng) {
  if (s.gov.junta || isGovHead(s) || s.sc.system.type !== 'parliamentary') return;
  const h = head(s); if (!h) return;
  for (const pid of [...s.gov.parties]) {
    if (pid === h.id || pid === s.playerId) continue;
    if (prel(s, h.id, pid) < -30 && rng() < 0.3) {
      s.gov.parties = s.gov.parties.filter(x => x !== pid);
      const p = partyById(s, pid);
      ev(s, { title: `Koalisyonda kopuş: ${p.short} hükümetten çekildi`, body: `${ldr(p)}: "${h.short} ile ortak yönetim imkânsız hâle geldi." Bakanlar istifasını verdi.`, party: pid, imp: 8 });
    }
  }
  const seats = sum(s.gov.parties.map(id => partyById(s, id)?.seats || 0));
  if (seats < s.sc.system.seatsMajority && monthsToElection(s) > 4 && rng() < 0.2) {
    const coal = aiFormGovernment(s, true);
    if (!coal.minority && coal.leader !== h.id && rng() < 0.5) {
      installGovernment(s, coal);
      ev(s, { title: `Yapıcı güvensizlik oyu: ${partyById(s, coal.leader).short} iktidara geldi`, body: `${h.short} hükümeti meclis çoğunluğunu kaybetti; yeni koalisyon ${coal.seats} sandalyeyle güvenoyu aldı.`, party: coal.leader, imp: 9 });
    } else {
      s.nextElection = s.t + 3; s.campaignNotified = false;
      ev(s, { title: `${h.short} azınlıkta kaldı: erken seçim kararı`, body: `Hükümet güvenoyu alamayınca meclis feshedildi. Sandık ${fmtDate(s.nextElection)} tarihinde kurulacak.`, party: h.id, imp: 9 });
    }
  }
}

// ───────────────────────── Darbe ─────────────────────────
export function coupRisk(s) {
  const m = s.military || {}, base = COUP_BASE[sid(s)] ?? 0.4;
  const loy = m.loyalty ?? 70;
  const losing = (s.wars || []).some(w => w.front < -30);
  const x = Math.max(0, 55 - loy) / 22 + Math.max(0, 42 - s.stability) / 22 + Math.max(0, 30 - s.approval) / 28 + heatOf(s, 'anayasa') / 160 + heatOf(s, 'sokak') / 220 + (losing ? 0.6 : 0) + (s.pd?.selfCoup ? 0.4 : 0);
  return round(base * x, 3);
}
export function coupPicture(s) {
  const pd = ensurePolitics(s);
  const r = coupRisk(s);
  return { risk: r, plot: round(pd.coup.plot), level: pd.coup.plot > 65 ? 'Yüksek' : pd.coup.plot > 30 ? 'Belirgin' : r > 0.2 ? 'Düşük ama artıyor' : 'Önemsiz', junta: s.gov.junta || null };
}

function coupStep(s, pd, rng, rep) {
  if (s.gov.junta) return;
  const c = pd.coup, loy = s.military?.loyalty ?? 70;
  const r = coupRisk(s);
  c.plot = clamp(c.plot + r * 9 - 2.5 - (loy > 65 ? 2 : 0) + gauss(rng) * 0.8, 0, 100);
  if (c.plot >= 35 && s.t - c.rumor > 10) {
    c.rumor = s.t;
    ev(s, { title: `${sid(s) === 'TUR' ? 'Ankara' : 'Başkent'} kulisleri: orduda hoşnutsuzluk iddiası`, body: `Komuta kademesinde hükümete yönelik rahatsızlık konuşuluyor. Piyasalar tedirgin; muhalefet "demokrasi dışı arayışlara" karşı uyardı.`, tag: 'siyaset', imp: 7 });
    s.market = clamp((s.market ?? 50) - 3, 0, 100);
    rep?.notes?.push('Orduda darbe söylentileri: ordu sadakati ve istikrarı yakından izleyin.');
  }
  if (c.plot >= 65 && s.t - c.warned > 8) {
    c.warned = s.t;
    if (isGovHead(s) && !s.dilemma) {
      s.dilemma = { title: 'İstihbarat raporu: orduda darbe hazırlığı', description: `Bazı komutanların gizli toplantılar yaptığı tespit edildi. Ordu sadakati ${Math.round(loy)}/100, hükümete onay %${Math.round(s.approval)}. Ne yapacaksınız?`, options: [
        { label: 'Geniş çaplı tasfiye başlat (sadakat ↑, özgürlükler ↓, Batı tepkisi)', effects: { hook: 'coup', mode: 'purge' } },
        { label: 'Komutanlarla uzlaş, bütçe ve yetki ver (vesayet riski)', effects: { hook: 'coup', mode: 'appease' } },
        { label: 'Raporu abartılı bul, bekle', effects: { hook: 'coup', mode: 'ignore' } },
      ] };
    } else if (!isGovHead(s)) {
      if (rng() < 0.5) { c.plot -= 35; ev(s, { title: 'Orduda tasfiye: onlarca general görevden alındı', body: `Hükümet "darbe hazırlığı" iddiasıyla geniş bir operasyon başlattı.`, imp: 7 }); s.policy.freedom = clamp((s.policy.freedom ?? 50) - 3, 0, 100); }
    }
  }
  if (c.plot >= 90 && s.t - c.last > 24) attempt(s, pd, rng, rep);
}

function attempt(s, pd, rng, rep) {
  const c = pd.coup; c.last = s.t;
  const gen = GENERAL[sid(s)] || `General ${genName(s, rng)}`;
  if (isGovHead(s)) {
    const loy = Math.round(s.military?.loyalty ?? 70), ap = Math.round(s.approval);
    s.dilemma = { title: `DARBE GİRİŞİMİ: ${gen} yönetime el koymaya çalışıyor`, description: `Gece yarısı tanklar köprüleri kapattı, devlet televizyonu basıldı. Darbeciler "${JUNTA[sid(s)] || 'Ulusal Kurtuluş Konseyi'}" adına bildiri okudu. Ordu sadakati ${loy}/100, halk desteği %${ap}.`, options: [
      { label: `Halkı sokağa çağır (halk desteği %${ap})`, effects: { hook: 'coup', mode: 'people' } },
      { label: `Sadık birlikleri harekete geçir (sadakat ${loy})`, effects: { hook: 'coup', mode: 'army' } },
      { label: 'Darbecilerle masaya otur (görevde kal, yetki devret)', effects: { hook: 'coup', mode: 'deal' } },
      { label: 'Kan dökülmesin: ülkeyi terk et', effects: { hook: 'coup', mode: 'flee' } },
    ], coup: { gen } };
    ev(s, { title: `Darbe girişimi! ${gen} liderliğindeki grup harekete geçti`, body: 'Başkentte çatışma sesleri duyuluyor; hükümetin tavrı belirleyici olacak.', imp: 10 });
    return;
  }
  // oyuncu hükümet başkanı değil: sonuç durum değişkenlerinden belirlenir
  const resist = (s.military?.loyalty ?? 70) * 0.7 + s.approval * 0.5 + (s.policy.freedom ?? 50) * 0.15 + gauss(rng) * 6;
  const push = c.plot * 0.45 + (100 - (s.military?.loyalty ?? 70)) * 0.4 + Math.max(0, 50 - s.stability) * 0.5;
  if (resist >= push) {
    c.plot = 0; stab(s, -8);
    const h = head(s);
    if (h) applyPollDelta(s, h.id, 1.2, 0.6);
    ev(s, { title: 'Darbe girişimi bastırıldı', body: `${gen} ve yandaşları gözaltında. ${h ? ldr(h) + ' "Demokrasi kazandı" dedi; ' : ''}olağanüstü hal ilan edildi.`, imp: 10 });
    s.policy.freedom = clamp((s.policy.freedom ?? 50) - 6, 0, 100);
  } else installJunta(s, gen, rng, rep);
}

export function resolveCoupChoice(s, mode, rng = Math.random) {
  const pd = ensurePolitics(s), c = pd.coup;
  const loy = s.military?.loyalty ?? 70, gen = s.dilemma?.coup?.gen || GENERAL[sid(s)] || 'Darbeci generaller';
  const m = s.military;
  if (mode === 'purge') {
    c.plot = Math.max(0, c.plot - 60); if (m) m.loyalty = clamp(m.loyalty + 12, 0, 100), m.ready = clamp(m.ready - 8, 0, 100);
    s.policy.freedom = clamp((s.policy.freedom ?? 50) - 6, 0, 100); s.cred = clamp(s.cred - 3, 0, 100); stab(s, -3);
    for (const id of WEST_BIG) if (s.relations[id] != null) s.relations[id] = clamp(s.relations[id] - 4, -100, 100);
    ev(s, { title: 'Orduda büyük tasfiye: yüzlerce subay görevden alındı', body: 'Hükümet darbe hazırlığını engellediğini açıkladı. Batılı başkentler "hukukun üstünlüğü" uyarısı yaptı.', imp: 8 });
    return 'Tasfiye başladı.';
  }
  if (mode === 'appease') {
    c.plot = Math.max(0, c.plot - 35); if (m) m.loyalty = clamp(m.loyalty + 6, 0, 100);
    s.deficitShock = (s.deficitShock || 0) - 0.3; appr(s, -1); s.policy.defense = clamp((s.policy.defense ?? 50) + 6, 0, 100);
    ev(s, { title: 'Hükümet ile Genelkurmay arasında "uzlaşma"', body: 'Savunma bütçesi artırıldı, terfi listesine ordu karar verecek. Muhalefet "vesayet geri mi dönüyor?" diye sordu.', imp: 6 });
    return 'Ordu ile uzlaşıldı.';
  }
  if (mode === 'ignore') { c.plot = clamp(c.plot + 6, 0, 100); return 'Rapor dosyaya kaldırıldı.'; }
  // darbe gecesi
  const push = c.plot * 0.45 + (100 - loy) * 0.45 + Math.max(0, 50 - s.stability) * 0.5;
  const noise = gauss(rng) * 5;
  let resist = 0;
  if (mode === 'people') resist = s.approval * 1.05 + ((s.policy.freedom ?? 50) - 50) * 0.15 + s.unity * 0.12 + loy * 0.25 + noise;
  if (mode === 'army') resist = loy * 0.95 + s.approval * 0.2 + noise;
  if (mode === 'deal') {
    c.plot = 30; c.last = s.t;
    s.policy.freedom = clamp((s.policy.freedom ?? 50) - 12, 0, 100); s.cred = clamp(s.cred - 10, 0, 100); appr(s, -4); stab(s, -4);
    if (m) m.loyalty = clamp(m.loyalty + 10, 0, 100);
    pd.tutelage = s.t + 24;
    spawnThread(s, { kind: 'ozel', title: 'Askerî vesayet', summary: 'Hükümet darbecilerle yaptığı anlaşma sonrası ordunun gölgesinde yönetiyor.', heat: 55, cause: { type: 'event', label: 'Darbe gecesi uzlaşması' }, fx: { approval: -0.6, stability: -1, growth: -0.1, inflation: 0, govPoll: 0.1, playerPoll: 0 }, drift: -2 });
    ev(s, { title: 'Darbe gecesi pazarlıkla bitti: hükümet görevde ama ordu masada', body: `${gen} ile varılan anlaşmayla tanklar kışlaya döndü; karşılığında kritik bakanlıklar ve yargı atamalarında ordunun sözü geçecek.`, imp: 9 });
    return 'Uzlaşma.';
  }
  if (mode !== 'flee' && resist >= push) {
    c.plot = 0; c.last = s.t;
    if (m) { m.loyalty = clamp(m.loyalty + 18, 0, 100); m.ready = clamp(m.ready - 12, 0, 100); m.morale = clamp((m.morale ?? 60) - 8, 5, 95); }
    appr(s, 6); stab(s, -8); s.policy.freedom = clamp((s.policy.freedom ?? 50) - 6, 0, 100);
    applyPollDelta(s, s.playerId, mode === 'people' ? 2.5 : 1.2, 0.6); normalizePolls(s);
    s.unity = clamp(s.unity + 10, 0, 100);
    spawnThread(s, { kind: 'ozel', title: 'Darbe sonrası olağanüstü hal', summary: 'Darbe girişimi bastırıldı; tasfiyeler ve olağanüstü hal sürüyor.', heat: 60, cause: { type: 'event', label: 'Bastırılan darbe girişimi' }, fx: { approval: 0.3, stability: -1, growth: -0.15, inflation: 0.1, govPoll: -0.1, playerPoll: 0 }, drift: -6 });
    ev(s, { title: mode === 'people' ? 'Halk sokağa indi, darbe püskürtüldü' : 'Sadık birlikler darbeyi bastırdı', body: mode === 'people' ? `Çağrının ardından meydanları dolduran kalabalık tankların önünü kesti. ${gen} gözaltında. Bedeli ağır: çatışmalarda hayatını kaybedenler var.` : `Özel kuvvetler ve hükümete bağlı komutanlar sabaha karşı kontrolü sağladı. ${gen} teslim oldu.`, imp: 10 });
    return 'Darbe bastırıldı.';
  }
  if (mode === 'flee') s.pendingExile = true;
  installJunta(s, gen, rng);
  return mode === 'flee' ? 'Ülkeyi terk ettiniz; cunta yönetimi devraldı. Sığınacağınız ülkeyi seçin.' : 'Darbe başarılı oldu: gözaltına alındınız.';
}

function installJunta(s, gen, rng, rep) {
  const prev = s.gov.head;
  const wasMe = prev === s.playerId;
  const until = s.t + 18 + Math.floor(rng() * 12);
  s.gov = { head: '_junta', parties: [], headName: gen, junta: { name: JUNTA[sid(s)] || 'Ulusal Kurtuluş Konseyi', gen, t0: s.t, until, prev } };
  s.nextElection = until; s.campaignNotified = false;
  s.pd.coup.plot = 0; s.pd.coup.last = until;
  s.policy.freedom = Math.min(s.policy.freedom ?? 50, 15);
  stab(s, -14); s.market = clamp((s.market ?? 50) - 15, 0, 100);
  for (const id of WEST_BIG) if (s.relations[id] != null) s.relations[id] = clamp(s.relations[id] - 18, -100, 100);
  const ph = partyById(s, prev);
  if (ph) { ph.ls = clamp(ph.ls - 10, 0, 100); }
  if (wasMe) {
    (s.fate = s.fate || {}).ousted = s.t;
    s.funds = Math.round(s.funds * 0.6); s.unity = clamp(s.unity + 6, 0, 100);
    if (!s.pendingExile) s.prison = { t0: s.t, until: s.t + 24, why: 'Darbe sonrası gözaltı' };
    (s.fate = s.fate || {}).warrant = s.t;
    spawnThread(s, { kind: 'sorusturma', heat: 70, cause: { type: 'event', label: 'Cunta yönetiminin soruşturması' } }, rep);
  }
  spawnThread(s, { kind: 'sokak', heat: 45, cause: { type: 'event', label: 'Askerî darbe' } }, rep);
  ev(s, { title: `ASKERÎ DARBE: ${gen} yönetime el koydu`, body: `${s.gov.junta.name} anayasayı askıya aldı, meclisi kapattı ve sokağa çıkma yasağı ilan etti. ${ph ? `Devrik ${s.sc.system.headTitle.toLocaleLowerCase('tr')} ${ldr(ph)} gözaltında. ` : ''}Cunta seçimlerin ${fmtDate(until)} tarihinde yapılacağını duyurdu.`, imp: 10 });
  rep?.notes?.push(`Askerî darbe: meclis kapatıldı, seçimler ${fmtDate(until)} tarihine ertelendi.`);
}

function juntaStep(s, pd, rng) {
  const j = s.gov.junta; if (!j) return;
  stab(s, (45 - s.stability) * 0.04);
  s.policy.freedom = Math.min(s.policy.freedom ?? 50, 22);
  // muhalefete baskı
  if (rng() < 0.15) {
    const p = pick(rng, NPC(s).filter(x => x.poll > 2 && x.id !== j.lastHit));
    if (p) j.lastHit = p.id;
    if (p) { ev(s, { title: `Cunta, ${p.short} yöneticilerini gözaltına aldı`, body: `${ldr(p)} dahil çok sayıda isim "kamu düzenini bozmak" suçlamasıyla gözaltında.`, party: p.id, imp: 6 }); applyPollDelta(s, p.id, 0.3, 0.5); normalizePolls(s); }
  }
  if (!j.announced && s.t >= j.until - 4) {
    j.announced = true;
    ev(s, { title: `${j.name} seçim takvimini açıkladı`, body: `Partiler yeniden faaliyete geçebilecek; sandık ${fmtDate(j.until)} tarihinde kurulacak.`, imp: 8 });
  }
  // halk baskısı ve uluslararası yalnızlık cuntayı erken çekilmeye zorlayabilir
  if (s.stability < 25 && heatOf(s, 'sokak') > 55 && rng() < 0.2 && j.until > s.t + 3) {
    j.until = s.t + 3; s.nextElection = j.until; s.campaignNotified = false;
    ev(s, { title: 'Cunta geri adım attı: erken geçiş takvimi', body: `Kitlesel gösteriler ve ağırlaşan ekonomik kriz karşısında ${j.gen} seçimlerin ${fmtDate(j.until)} tarihine çekildiğini açıkladı.`, imp: 9 });
  }
}

// ───────────────────────── Oyuncunun hukuk dışı girişimleri ─────────────────────────
// Kendi darbesi (meclisi kapatma, seçimleri erteleme, OHAL ile anayasayı askıya alma) — yalnızca hükümet başkanıyken.
const SELF_COUP = /darbe|sıkıyönetim|olağanüstü hal|ohal|meclis\S*\s?(kapat|feshet|askıya)|anayasa\S*\s?(askıya|rafa)|seçim\S*\s?(iptal|ertele)/;
const REPRESS = /tutukla|hapse at|içeri at|gözaltına al|parti\S*\s?kapat/;
export function illegalAction(s, a, rng) {
  if (!isGovHead(s)) return null;
  const t = lc(a.text);
  const loy = s.military?.loyalty ?? 70, free = s.policy.freedom ?? 50, jud = JUD(s);
  const noise = gauss(rng) * 6;
  if (SELF_COUP.test(t)) {
    const margin = loy * 0.5 + (1 - jud) * 35 + (100 - free) * 0.2 + s.approval * 0.4 + ((COUP_BASE[sid(s)] ?? 0.4) * 10) - 106 + noise;
    const why = [`Ordu sadakati ${Math.round(loy)}`, `Yargı bağımsızlığı ${round(jud * 100)}`, `Halk desteği %${Math.round(s.approval)}`];
    if (margin >= 0) {
      s.pd.selfCoup = { t0: s.t };
      s.nextElection = Math.max(s.nextElection, s.t + 24); s.campaignNotified = false;
      s.policy.freedom = clamp(free - 25, 0, 100);
      for (const p of NPC(s)) applyPollDelta(s, p.id, -p.poll * 0.06, 0.6);
      applyPollDelta(s, s.playerId, 1.5, 0.6); normalizePolls(s);
      for (const id of WEST_BIG) if (s.relations[id] != null) s.relations[id] = clamp(s.relations[id] - 20, -100, 100);
      stab(s, -8); s.cred = clamp(s.cred - 10, 0, 100); s.market = clamp((s.market ?? 50) - 10, 0, 100);
      spawnThread(s, { kind: 'anayasa', title: 'Olağanüstü yönetim ve rejim krizi', heat: 60, cause: { type: 'action', label: a.text } });
      spawnThread(s, { kind: 'sokak', heat: 50, cause: { type: 'action', label: a.text } });
      ev(s, { title: 'Olağanüstü yönetim ilan edildi: seçimler ertelendi', body: `Ordu ve emniyet talimatları uyguladı; muhalefet liderleri ev hapsinde. Seçimler en erken ${fmtDate(s.nextElection)}. Batı başkentleri yaptırım tehdidinde bulundu.`, imp: 10 });
      return { tier: 'ok', why, outcome: `Güvenlik bürokrasisi talimatı uyguladı (${why.join(', ')}). Kontrol sizde, ama meşruiyet, piyasalar ve dış ilişkiler ağır yara aldı; sokak gerginliği büyüyor.` };
    }
    if (margin >= -15) {
      appr(s, -6); stab(s, -9); s.cred = clamp(s.cred - 12, 0, 100);
      spawnThread(s, { kind: 'anayasa', title: 'Anayasal kriz', heat: 72, cause: { type: 'action', label: a.text } });
      ensurePolitics(s).coup.plot = clamp(s.pd.coup.plot + 20, 0, 100);
      return { tier: 'fail', why, outcome: `Genelkurmay "anayasal düzen dışında görev almayacağını" açıkladı; geri adım atmak zorunda kaldınız (${why.join(', ')}). Orduda güven sarsıldı, muhalefet görevden alma süreci başlatmak istiyor.` };
    }
    // ağır başarısızlık: görevden uzaklaştırma
    const alt = s.parties.filter(p => p.id !== s.playerId).sort((x, y) => y.seats - x.seats)[0];
    if (s.sc.system.type === 'parliamentary') { const coal = aiFormGovernment(s, true); installGovernment(s, coal); }
    else if (alt) { s.gov = { head: alt.id, parties: [alt.id], headName: `${ldr(alt)} (geçici)` }; s.nextElection = Math.min(s.nextElection, s.t + 3); s.campaignNotified = false; }
    applyPollDelta(s, s.playerId, -playerParty(s).poll * 0.35, 0.8); normalizePolls(s);
    s.unity = clamp(s.unity - 25, 0, 100); s.cred = clamp(s.cred - 20, 0, 100); stab(s, -12);
    spawnThread(s, { kind: 'sorusturma', heat: 85, cause: { type: 'action', label: a.text } });
    ev(s, { title: 'Anayasayı askıya alma girişimi çöktü: hükümet düştü', body: `Ordu ve yargı talimatı reddetti, meclis olağanüstü toplandı. ${alt ? ldr(alt) : 'Muhalefet'} yönetimi geçici olarak devraldı; hakkınızda soruşturma açıldı.`, imp: 10 });
    return { tier: 'backfire', why, outcome: `Girişim çöktü (${why.join(', ')}): devlet kurumları direndi, iktidarı kaybettiniz ve hakkınızda soruşturma başlatıldı.` };
  }
  if (REPRESS.test(t)) {
    const target = a.party ? partyById(s, a.party) : NPC(s).sort((x, y) => y.poll - x.poll)[0];
    const margin = (1 - jud) * 55 + (100 - free) * 0.3 + s.approval * 0.2 - 48 + noise;
    const why = [`Yargı bağımsızlığı ${round(jud * 100)}`, `Basın özgürlüğü ${round(free)}`];
    if (margin >= 0 && target) {
      target.ls = clamp(target.ls - 15, 0, 100);
      target.coh = clamp(target.coh + 12, 0, 100);
      s.cred = clamp(s.cred - 8, 0, 100); s.policy.freedom = clamp(free - 5, 0, 100);
      for (const id of WEST_BIG) if (s.relations[id] != null) s.relations[id] = clamp(s.relations[id] - 8, -100, 100);
      addPRel(s, s.playerId, target.id, -40);
      queueFollow(s, { kind: 'repressed', party: target.id });
      ev(s, { title: `${target.short} lideri ${ldr(target)} gözaltına alındı`, body: `Savcılık "yolsuzluk ve örgüt" iddialarıyla soruşturma başlattı. Muhalefet "siyasi operasyon" dedi; Batı başkentlerinden tepki geldi.`, party: target.id, imp: 9 });
      return { tier: 'partial', why, outcome: `Yargı talimata uydu (${why.join(', ')}): ${ldr(target)} gözaltında. Ancak bedeli büyük: ${target.short} tabanı kenetlendi, sempati dalgası bekleniyor; inandırıcılığınız ve dış ilişkiler zarar gördü.` };
    }
    return null; // klasik ters tepme akışı
  }
  return null;
}

// ───────────────────────── Kanca kayıtları ─────────────────────────
HOOKS.ensurePolitics = ensurePolitics;
HOOKS.politicsMonth = politicsMonth;
HOOKS.queueFollow = queueFollow;
HOOKS.illegalAction = illegalAction;
HOOKS.coupChoice = resolveCoupChoice;
// oyuncu bir partiyle görüştüğünde: önceden ittifak sinyali varsa ittifak kurulur
HOOKS.onTalks = (s, pid, mult) => {
  const pd = ensurePolitics(s), p = partyById(s, pid);
  if (!p || mult <= 0) return null;
  if (pd.offer?.party === pid && s.t - pd.offer.t <= 4 && prel(s, s.playerId, pid) > 35 && s.sc.system.allianceThreshold && !allied(s, s.playerId, pid)) {
    const mine = s.alliances.find(a => a.members.includes(s.playerId));
    const theirs = s.alliances.find(a => a.members.includes(pid));
    if (theirs && mine !== theirs) return null;
    if (mine) mine.members.push(pid);
    else s.alliances.push({ id: 'al' + s.t + 'p', name: `${pick(Math.random, ALLY_NAMES.filter(n => !s.alliances.some(x => x.name.startsWith(n))))} İttifakı`, members: [s.playerId, pid], t: s.t });
    delete pd.offer;
    const al = s.alliances.find(a => a.members.includes(pid));
    ev(s, { title: `${al.name} kuruldu: ${playerParty(s).short} + ${p.short}`, body: `${ldr(p)} ile ortak seçim stratejisi imzalandı.`, party: pid, imp: 8 });
    return `${p.short} ile ${al.name} kuruldu.`;
  }
  queueFollow(s, { kind: 'warm', party: pid });
  return null;
};
