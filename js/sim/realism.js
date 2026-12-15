// Derinlik & gerçekçilik katmanı: yetki ve gerekçe tabanlı (zarsız) eylem çözümü, birbirine bağlı gündem
// süreçleri (threads), parti birliği / inandırıcılık / örgüt / piyasa güveni, zorluk ayarı.
import { clamp, sum, round, fmtDate, gauss, mulberry32, hashStr } from '../util.js';
import { OCC, OCCUPATIONS } from '../data/common.js';
import { playerParty, partyById, isGovHead, inGov, addNews, applyPollDelta, monthsToElection, regionalShares, computeApproval } from './engine.js';

// Diğer modüllerin (savaş) kendini bağladığı kancalar — döngüsel içe aktarmayı önler
export const HOOKS = {};

// ───────────────────────── Zorluk ─────────────────────────
export const DIFFS = {
  easy: { name: 'Kolay', desc: 'Eylemler daha kolay tutar, kriz daha seyrek; parti liderliğini kaybetseniz de oyun sürer.', diff: -12, eff: 1.25, cap: 1, shock: 0.7, gameOver: false },
  real: { name: 'Gerçekçi', desc: 'Gerçek dünyadaki kadar zor: yetkiniz dışındaki işleri yapamazsınız, krizler birbirini tetikler, kurultayda düşebilirsiniz.', diff: 0, eff: 1, cap: 0, shock: 1, gameOver: true },
  hard: { name: 'Zor', desc: 'Kurumlar ve rakipler acımasız: düşük başarı şansı, daha sert krizler, daha az eylem hakkı.', diff: 10, eff: 0.8, cap: -1, shock: 1.3, gameOver: true },
};
export const D = (s) => DIFFS[s.diff] || DIFFS.real;

const JUDICIARY = { TUR: 0.3, DEU: 0.85, GBR: 0.25, USA: 0.65, FRA: 0.75, ITA: 0.7, ESP: 0.7, POL: 0.45, HUN: 0.3, RUS: 0.05, CHN: 0.02, IRN: 0.05, IND: 0.55, BRA: 0.55, JPN: 0.7, NLD: 0.85, SWE: 0.9, GRC: 0.6 };
export const JUD = (s) => JUDICIARY[s.sc.id] ?? 0.5;

// ───────────────────────── Kurulum / göç ─────────────────────────
export function ensure(state, worldCountries) {
  state.v = 4;
  state.diff = state.diff || 'real';
  const me = playerParty(state);
  if (state.unity == null) state.unity = me.custom ? 78 : 66;
  if (state.cred == null) state.cred = me.custom ? 50 : 55;
  if (state.market == null) {
    const e = state.econ, a = state.sc.economy;
    state.market = round(clamp(64 - Math.max(0, e.inflation - a.inflAnchor) * 1.1 - Math.max(0, -e.deficit - 3) * 4 - Math.max(0, e.debt - 75) * 0.25, 18, 82), 1);
  }
  if (!state.org) {
    const sh = regionalShares(state);
    state.org = {};
    for (const rid in state.sc.regions) state.org[rid] = round(clamp((sh[rid]?.[state.playerId] || 0) * 1.6 + 12 + (me.custom && state.sc.regions[rid] && rid === me.homeRegion ? 15 : 0), 4, 88), 1);
    state.orgBase = { ...state.org };
  }
  state.threads = state.threads || []; state.threadArchive = state.threadArchive || [];
  state.catUse = state.catUse || {}; state.lagged = state.lagged || [];
  state.wars = state.wars || []; state.annexed = state.annexed || []; state.puppets = state.puppets || [];
  state.military = state.military || { morale: 60 };
  state.startPoll = state.startPoll ?? me.poll;
  state.govSince = state.govSince ?? (state.t - 48); // mevcut hükümet en az birkaç yıldır iş başında varsayılır
  state._lastHead = state._lastHead ?? state.gov?.head;
  state.reports = state.reports || [];
  HOOKS.ensureWorld?.(state);
  HOOKS.ensureArmy?.(state);
  HOOKS.ensurePolitics?.(state);
  if (worldCountries) for (const c of worldCountries) {
    const ci = state.countryInfo[c.id];
    if (ci && !ci.nb) Object.assign(ci, { nb: c.nb || [], cont: c.cont, lx: c.lx, ly: c.ly });
  }
  return state;
}

export const orgAvg = (s) => { const r = s.sc.regions; let a = 0, w = 0; for (const id in s.org) { a += s.org[id] * (r[id]?.pop || 0); w += r[id]?.pop || 0; } return w ? a / w : 30; };

export function actionCapacity(state) {
  let c = 3 + D(state).cap + (monthsToElection(state) <= 3 ? 1 : 0) + (isGovHead(state) ? 1 : 0);
  if (state.unity < 35) c--;
  if (state.funds < 8) c--;
  if (state.prison) c -= 2; else if (state.exile) c -= 1;
  return clamp(c, 1, 6);
}

// ───────────────────────── Etki yardımcıları ─────────────────────────
export function sat(state, g, v) {
  const dim = state.sat.occ[g] !== undefined ? 'occ' : state.sat.rel[g] !== undefined ? 'rel' : state.sat.eth[g] !== undefined ? 'eth' : null;
  if (dim) state.satEvent[dim][g] = clamp((state.satEvent[dim][g] || 0) + v, -30, 30);
}
export function tagSat(state, tag, v) {
  for (const r of state.sc.religions) if (r.tags[tag]) state.satEvent.rel[r.id] = clamp((state.satEvent.rel[r.id] || 0) + v * r.tags[tag], -30, 30);
  for (const e of state.sc.ethnics) if (e.tags[tag]) state.satEvent.eth[e.id] = clamp((state.satEvent.eth[e.id] || 0) + v * e.tags[tag], -30, 30);
}
export const appr = (s, v) => { s.approvalMod = clamp((s.approvalMod || 0) + v, -15, 15); };
export const stab = (s, v) => { s.stability = clamp(s.stability + v, 0, 100); };
export function pollFx(state, pid, d, rep, src) {
  if (!pid || !d) return;
  applyPollDelta(state, pid, d, 0.6);
  if (pid === state.playerId && rep) rep.pollBy[src] = (rep.pollBy[src] || 0) + d;
}
// v > 0: hükümet v puan kaybeder, muhalefetin büyükleri kazanır
export function govPoll(state, v, rep, src) {
  pollFx(state, state.gov.head, -v, rep, src);
  const opp = state.parties.filter(p => !state.gov.parties.includes(p.id)).sort((a, b) => b.poll - a.poll);
  if (opp[0]) pollFx(state, opp[0].id, v * 0.5, rep, src);
  if (opp[1]) pollFx(state, opp[1].id, v * 0.3, rep, src);
}
const mostBy = (s, f) => s.parties.slice().sort((a, b) => f(b) - f(a))[0];

// ───────────────────────── Eylem sınıflandırma ─────────────────────────
export const CATS = {
  illegal: { label: 'Hukuk dışı girişim', diff: 92, funds: 0, pc: 8, poll: 0 },
  war: { label: 'Askeri harekât', diff: 80, funds: 0, pc: 0, poll: 0 },
  law: { label: 'Mevzuat değişikliği', diff: 50, funds: 0, pc: 0, poll: 0 },
  exec: { label: 'Yürütme kararı', diff: 45, funds: 0, pc: 6, poll: 0.25 },
  diplo: { label: 'Dış temas', diff: 45, funds: 0, pc: 4, poll: 0.1 },
  protest: { label: 'Sokak eylemi', diff: 55, funds: 8, pc: 0, poll: 0.35 },
  legal: { label: 'Hukuki başvuru', diff: 58, funds: 6, pc: 0, poll: 0.15 },
  charity: { label: 'Yerel hizmet / yardım', diff: 33, funds: 16, pc: 0, poll: 0.25 },
  funds: { label: 'Bağış toplama', diff: 40, funds: 3, pc: 0, poll: 0 },
  org: { label: 'Teşkilat çalışması', diff: 30, funds: 10, pc: 0, poll: 0.05 },
  attack: { label: 'Rakibe yüklenme', diff: 52, funds: 4, pc: 0, poll: 0.15 },
  talks: { label: 'Siyasi temas', diff: 35, funds: 0, pc: 2, poll: 0.05 },
  media: { label: 'Medya kampanyası', diff: 40, funds: 20, pc: 0, poll: 0.3 },
  rally: { label: 'Saha çalışması / miting', diff: 35, funds: 12, pc: 0, poll: 0.34 },
  program: { label: 'Program / vaat', diff: 45, funds: 6, pc: 0, poll: 0.25 },
  outreach: { label: 'Toplumsal kesimle buluşma', diff: 38, funds: 8, pc: 0, poll: 0.2 },
  generic: { label: 'Genel siyasi faaliyet', diff: 50, funds: 4, pc: 0, poll: 0.15 },
};
const PARTY_SCOPE = ['protest', 'legal', 'charity', 'funds', 'org', 'attack', 'talks', 'media', 'rally', 'program', 'outreach', 'generic'];
const RX = [
  ['illegal', /tutukla|hapse at|içeri at|gözaltına al|darbe|seçim\S*\s?(iptal|ertele)|meclis\S*\s?(kapat|feshet|bas)|anayasa\S*\s?(askıya|rafa)|(muhalefet|rakip|gazeteci|genel başkan|lider|vekil)\S*\s?(tutukla|hapse|içeri at|gözaltına al)|parti\S*\s?kapat|sıkıyönetim|oy satın|seçmene para|rüşvet ver|sandık\S*\s?(çal|değiştir)|hile yap|suikast|şiddet uygula|silahlı grup|milis/],
  ['war', /savaş ilan|işgal et|fethet|ilhak et|istila|askeri (operasyon|harekat|harekât|müdahale)|sınır ötesi|bombala|kara harekat|taarruz|saldırı başlat/],
  ['law', /(vergi|kdv|ötv|asgari ücret|emekli aylı|emeklilik yaşı|maaş|harç|seçim baraj|yasa|kanun|anayasa)[^.,;]{0,28}?(indir|düşür|artır|yükselt|kaldır|değiştir|çıkar|getir|zam yap)|referandum/],
  ['protest', /protesto|yürüyüş|boykot|direniş|oturma eylemi|grev çağrı|sokağa (çık|dök)/],
  ['legal', /dava aç|mahkeme|anayasa mahkemesi|suç duyurusu|itiraz et|ysk|seçim kurulu|aihm/],
  ['charity', /yardım dağıt|aşevi|erzak|gıda kolisi|gönüllü|belediye hizmet|burs ver|yardım kampanyası/],
  ['exec', /kararname|genelge|atama yap|görevden al|vali|bakan\S* (değiştir|ata|görevden)|ihale|kamulaştır|jandarma|emniyet|sınır\S* (kapat|aç)|bütçe\S* (ayır|aktar)|kaynak aktar|teşvik|hibe|sübvansiyon|acil durum|kriz masası|afet|olağanüstü|talimat ver/],
  ['diplo', /anlaşma (imzala|yap)|büyükelçi|zirve|dışişleri|nato|avrupa birliği|birleşmiş milletler|yaptırım|dış politika|resmi ziyaret/],
  ['funds', /bağış|para topla|fon topla|gala|aidat|sponsor|kermes/],
  ['org', /kongre|teşkilat|örgüt|kadro|il başkan|ilçe başkan|üye kaydı|gençlik kolları|kadın kolları|sandık görevlisi|müşahit|seçmen kütüğü/],
  ['attack', /skandal|iftira|karala|ifşa|yolsuzluğ|hesap sor|suçla|yüklen|eleştir|teşhir/],
  ['talks', /ittifak|uzlaş|müzakere|koalisyon|görüş|temas|masaya otur|ortak açıklama/],
  ['media', /reklam|medya|televizyon|\btv\b|sosyal medya|billboard|video|röportaj|programına çık|basın toplantısı|kampanya filmi|podcast|youtube|instagram|tiktok|twitter/],
  ['rally', /miting|kampanya|gezi|turne|kapı kapı|saha|stant|esnaf ziyaret|pazar|köy|ziyaret/],
  ['program', /program|vaat|manifesto|paket|politika|vizyon|söz ver|eylem planı|reform|beyanname|açıkla|öner/],
];
export const OCC_WORDS = { retired: /emekli/, farmer: /çiftçi|köylü|tarım|üretici/, worker: /işçi|fabrika|sendika|emekçi/, student: /öğrenci|genç|üniversite/, civil: /memur|kamu çalışan/, artisan: /esnaf|zanaat|küçük işletme|kobi/, unemployed: /işsiz/, homemaker: /kadın|ev hanım|anne/, capitalist: /iş insan|işadam|işveren|sanayici|yatırımcı|sermaye/, whitecollar: /beyaz yaka|mühendis|doktor|hekim|avukat|akademisyen/, service: /hizmet sektör|garson|kurye|şoför/ };
const low = (s) => s.toLocaleLowerCase('tr');

export function analyze(state, text) {
  const t = low(text);
  const hits = RX.filter(([, re]) => re.test(t)).map(([id]) => id);
  let cat = hits[0] || (Object.values(OCC_WORDS).some(re => re.test(t)) ? 'outreach' : 'generic');
  const gov = isGovHead(state), partner = inGov(state) && !gov;
  let authority = 'ok', note = '', reduced = false;
  const fallback = hits.find(h => PARTY_SCOPE.includes(h));
  if (cat === 'illegal') authority = 'illegal';
  else if (cat === 'war') authority = gov ? 'procedure' : (fallback ? 'ok' : 'none');
  else if (cat === 'law') authority = 'parliament';
  else if (cat === 'exec' || cat === 'diplo') {
    if (!gov) {
      if (partner) { authority = 'partner'; note = 'Koalisyon ortağısınız: yürütme kararını hükümet başkanına kabul ettirmeniz gerekiyor.'; }
      else if (fallback) { cat = fallback; reduced = true; note = 'Bu bir hükümet yetkisi; sizin için bir çağrı/vaat olarak değerlendirilecek.'; }
      else { authority = 'none'; note = cat === 'exec' ? 'Yürütme yetkisi hükümette; muhalefet bu kararı veremez.' : 'Devlet adına dış temas hükümetin yetkisinde.'; }
    }
  }
  if (cat === 'war' && !gov && authority === 'ok') { cat = fallback; reduced = true; note = 'Savaş kararı hükümetin ve meclisin yetkisinde; bu bir çağrı olarak değerlendirilecek.'; }
  if (cat === 'war' && !gov && authority === 'none') note = 'Savaş ilanı yalnızca hükümet başkanının teklifi ve meclis onayıyla olur.';
  if (cat === 'war' && gov) note = 'Savaş kararı eylem metniyle verilmez: ülke kartındaki askeri seçeneklerden tezkere süreci başlatılır.';
  if (cat === 'law') note = 'Yasa değişikliği meclis oyu gerektirir: teklif olarak meclise sunulacak (8 sermaye).';
  if (cat === 'illegal') note = 'Hukuk dışı bir girişim: kurumlar, yargı ve kamuoyu direnecek.';
  const street = !gov && HOOKS.streetCall && /halkı sokağa|sokağa çağır|sokaklara çağır|meydanlara çağır|genel grev|genel direniş|sivil itaatsizlik|halkı meydan|milyonları sokağa|sokağa dök/.test(t);
  if (street) { cat = 'protest'; authority = 'ok'; note = 'Kitlesel sokak çağrısı: sonuç tabanınıza, hükümete öfkeye, örgüte ve baskı ortamına bağlı.'; }
  const fm = HOOKS.fateMods?.(state, cat);
  if (fm?.block && authority !== 'illegal' && !street) { authority = 'none'; note = fm.block; }
  // hedefler
  const sc = state.sc;
  const region = Object.entries(sc.regions).find(([, r]) => r.name && t.includes(low(r.name)))?.[0] || null;
  const group = Object.entries(OCC_WORDS).find(([, re]) => re.test(t))?.[0] || null;
  const me = playerParty(state);
  const party = state.parties.find(p => p.id !== me.id && (t.includes(low(p.short)) || t.includes(low(p.name)) || (p.leader && p.leader.split(' & ').some(l => { const sur = low(l.trim().split(' ').pop() || ''); return sur.length > 3 && t.includes(sur); }))))?.id || null;
  const country = Object.entries(state.countryInfo).find(([id, c]) => id !== sc.id && c.name && c.name.length > 3 && t.includes(low(c.name)))?.[0] || null;
  const C = CATS[cat];
  const cost = { funds: C.funds, pc: C.pc + (authority === 'partner' ? 4 : 0) };
  // beceri değiştiricileri
  const mods = [];
  const add = (v, why) => { v = Math.round(v); if (v) mods.push({ v, why }); };
  add((state.unity - 60) / 4, state.unity >= 60 ? 'Parti birliği güçlü' : 'Parti içi bölünmüşlük');
  if (['program', 'attack', 'media', 'legal', 'talks', 'outreach'].includes(cat)) add((state.cred - 50) / 4, state.cred >= 50 ? 'Kamuoyunda inandırıcılık' : 'İnandırıcılık sorunu');
  if (['rally', 'org', 'charity', 'outreach', 'protest'].includes(cat)) {
    const o = region ? state.org[region] ?? 30 : orgAvg(state);
    add(clamp((o - 40) / 4, -10, 9), region ? `${sc.regions[region].name} örgütü ${o >= 40 ? 'güçlü' : 'zayıf'}` : `Ülke çapında örgüt ağı ${o >= 40 ? 'güçlü' : 'zayıf'}`);
  }
  const free = state.policy.freedom ?? 50;
  if (cat === 'media') { if (!gov && free < 40) add(-12, 'Basın özgürlüğü kısıtlı, ana akım medya kapalı'); if (gov) add(6, 'Hükümet yanlısı medya desteği'); }
  if (cat === 'protest' && free < 40) add(-10, 'Gösteri hakkı kısıtlı, polis müdahalesi olası');
  if (cat === 'exec' || cat === 'diplo') { add((state.approval - 45) / 4, 'Hükümete onay'); add((state.stability - 55) / 5, 'Devlet kapasitesi ve istikrar'); }
  if (cat === 'diplo' && country) add((state.relations[country] ?? 0) / 8, 'Mevcut ilişkiler');
  if (cat === 'talks' && party) add((state.partyRel[party] ?? 0) / 6, `${partyById(state, party).short} ile ilişkiler`);
  if (cat === 'attack' && party) add(-(partyById(state, party).poll - me.poll) / 3, `${partyById(state, party).short} karşısındaki ağırlığınız`);
  if (cat === 'legal') add((JUD(state) - 0.5) * 30, 'Yargı bağımsızlığı');
  if (['rally', 'media', 'program', 'outreach'].includes(cat) && monthsToElection(state) <= 3) add(4, 'Kampanya dönemi, seçmen ilgisi yüksek');
  // içerik ve bağlam: ölçek, somutluk, taban uyumu, gündem, ivme
  const intents = INTENTS.filter(([, re]) => re.test(t)).map(([id]) => id);
  const scale = SCALE_RX.test(t) ? 1.4 : (region || group) ? 0.85 : 1;
  if (scale > 1) add(-6, 'İddialı ölçek: geniş kapsamlı işler zor yürür');
  if ((region || group || party || country) && text.length > 25) add(3, 'Somut ve hedefli plan');
  else if (text.trim().length < 18) add(-4, 'Belirsiz, genel bir ifade');
  if (['rally', 'media', 'program', 'outreach', 'protest'].includes(cat)) add(clamp((me.poll - 12) / 3, -6, 6), me.poll >= 12 ? 'Geniş seçmen erişimi' : 'Küçük parti, sınırlı erişim');
  if (group) { const af = me.aff?.occ?.[group] || 0; if (af >= 0.4) add(4, `${OCC[group]?.name || group}: doğal tabanınız`); else if (af <= -0.4) add(-5, `${OCC[group]?.name || group} size mesafeli`); }
  const hot = state.threads.find(th => th.heat > 30 && TH[th.kind]?.kw?.test(t));
  if (hot) add(4, `Gündemle örtüşüyor: ${hot.title}`);
  const h3 = state.history[state.history.length - 4]?.polls?.[me.id];
  if (h3 != null) { const mom = me.poll - h3; if (mom > 0.8) add(3, 'Yükselen ivme'); else if (mom < -0.8) add(-3, 'Düşüş eğilimi'); }
  if (gov && (cat === 'exec') && intents.includes('spend') && state.econ.deficit < -4.5) add(-5, 'Bütçe açığı yüksek, maliye direnç gösteriyor');
  if (gov && (cat === 'exec') && state.gov.junta) add(-30, 'Yönetim cuntanın elinde');
  for (const m of fm?.mods || []) add(m.v, m.why);
  const use = state.catUse[cat] || 0;
  if (use > 0.3) add(-use * 9, 'Aynı yöntem sık kullanıldı, etkisi aşınıyor');
  if (cost.funds > state.funds) add(-15, 'Kasa yetersiz');
  if (cost.pc > state.pc) add(-10, 'Siyasi sermaye yetersiz');
  const diff = clamp(C.diff + D(state).diff + (authority === 'partner' ? 20 : 0) + (reduced ? 5 : 0), 5, 99);
  return { text, cat, label: C.label, authority, note, reduced, region, group, party, country, cost, mods, diff, intents, scale, street };
}

export const diffWord = (d) => d < 30 ? 'Kolay' : d < 45 ? 'Orta' : d < 60 ? 'Zor' : d < 80 ? 'Çok zor' : 'Neredeyse imkânsız';
// Sonuç = 50 (temel) + gerekçeli değiştiriciler + küçük bir şans payı (σ≈6) − zorluk.
// Şans payı eylem metnine ve aya bağlıdır: aynı durumda aynı eylem aynı sonucu verir.
const LUCK_SD = 6;
const Phi = (z) => 1 / (1 + Math.exp(-1.702 * z));
export function successChance(a) {
  const m = 50 + sum(a.mods.map(x => x.v)) - a.diff;
  return Math.round(clamp(Phi((m + 12) / LUCK_SD), 0.01, 0.99) * 100);
}
export function expectedTier(a) { return tierOf(50, 50 + sum(a.mods.map(x => x.v)), a.diff); }
function luckOf(state, text, i) {
  const r = mulberry32((hashStr(text.trim().toLocaleLowerCase('tr')) ^ (state.seed + state.t * 131 + i * 7)) >>> 0);
  return clamp(Math.round(gauss(r) * LUCK_SD), -14, 14);
}
export function prepareActions(state, actions, rng) {
  return actions.map((text, i) => { const luck = luckOf(state, text, i); return { ...analyze(state, text), luck, roll: 50 + luck }; });
}

// ───────────────────────── Sonuç kademeleri ─────────────────────────
export const TIERS = {
  crit: { label: 'Parlak başarı', m: 1.6, stamp: 'ok' },
  ok: { label: 'Başarılı', m: 1, stamp: 'ok' },
  partial: { label: 'Kısmi', m: 0.4, stamp: 'mid' },
  fail: { label: 'Başarısız', m: 0, stamp: 'no' },
  backfire: { label: 'Ters tepti', m: -0.7, stamp: 'no' },
  denied: { label: 'Yetkisiz', m: 0, stamp: 'no' },
  referred: { label: 'Usule havale', m: 0, stamp: 'mid' },
};
export function tierOf(roll, score, diff) {
  const m = score - diff;
  return m >= 30 ? 'crit' : m >= 5 ? 'ok' : m >= -12 ? 'partial' : m >= -30 ? 'fail' : 'backfire';
}

const OUT = {
  crit: ['Beklentilerin çok üzerinde bir sonuç; gündemin ilk sırasına oturdu.', 'Rakipleri bile şaşırtan bir başarı; haber bültenleri günlerce konuştu.'],
  ok: ['Planlandığı gibi gitti; hedef kitlede olumlu karşılandı.', 'Sağlam bir iş çıkarıldı; etkisi önümüzdeki haftalarda hissedilecek.'],
  partial: ['Sınırlı ilgi gördü; etkisi beklenenin altında kaldı.', 'Kısmen işe yaradı ama gündemi değiştiremedi.'],
  fail: ['Karşılık bulmadı; kamuoyu ilgisiz kaldı.', 'Organizasyon aksadı; kaynaklar boşa gitti.'],
  backfire: ['Ters tepti: eleştiriler ve alaycı yorumlar gündemi kapladı.', 'Bir hata krize dönüştü; rakipler fırsatı kaçırmadı.'],
};
const CAT_OUT = {
  rally: { crit: 'Meydan tıklım tıklım doldu; görüntüler sosyal medyada milyonlara ulaştı.', fail: 'Meydan yarı boş kaldı; rakip medya boş sandalyeleri gösterdi.', backfire: 'Mitingde yaşanan arbede ve bir dil sürçmesi akşam haberlerine düştü.' },
  media: { crit: 'Kampanya filmi viral oldu.', fail: 'Reklamlar gürültüde kayboldu.', backfire: 'Reklamdaki bir ifade tepki çekti; kampanya geri çekildi.' },
  funds: { ok: 'Bağışçılar cömert davrandı.', fail: 'Bağış gecesi beklenen katılımı görmedi.', backfire: 'Bir bağışçının geçmişi ortaya çıktı: "kara para" tartışması başladı.' },
  org: { ok: 'İl ve ilçe teşkilatları canlandı, yeni üyeler kaydoldu.', fail: 'Kongreler küskünlükler yüzünden verimsiz geçti.', backfire: 'Kongrede gruplar arasında arbede çıktı; parti içi kırgınlık büyüdü.' },
  attack: { ok: 'İddialar kamuoyunda karşılık buldu; rakip savunmaya geçti.', fail: 'İddialar kanıtsız bulundu; ilgi görmedi.', backfire: 'İddialar çürütüldü; "karalama siyaseti" eleştirisi size döndü.' },
  protest: { ok: 'Eylem barışçıl ve kalabalık geçti; talepler gündeme oturdu.', fail: 'Katılım düşük kaldı.', backfire: 'Polis müdahalesi ve olaylar eylemin gölgesinde kaldı; "kaos" söylemi size yapıştı.' },
  talks: { ok: 'Görüşme olumlu geçti; kapılar aralandı.', fail: 'Görüşmeden somut bir sonuç çıkmadı.', backfire: 'Görüşme detayları sızdırıldı; iki taraf da birbirini suçladı.' },
  program: { ok: 'Program uzmanlardan da olumlu not aldı.', fail: 'Program "uygulanamaz vaatler" olarak eleştirildi.', backfire: 'Hesap hataları ortaya çıktı; program alay konusu oldu.' },
  exec: { ok: 'Karar sahada hızla uygulandı.', fail: 'Bürokrasi kararı sulandırdı; sahada fark yaratmadı.', backfire: 'Karar uygulamada çuvalladı; mağdurlar ve yargı itirazları gündemde.' },
  legal: { ok: 'Başvuru kabul edildi; dikkat çeken bir ara karar çıktı.', fail: 'Başvuru usulden reddedildi.', backfire: 'Mahkeme başvuruyu "siyasi amaçlı" bulup reddetti.' },
};
function outcomeText(cat, tier, rng) {
  const c = CAT_OUT[cat]?.[tier];
  if (c) return c;
  const arr = OUT[tier] || OUT.fail;
  return arr[Math.floor(rng() * arr.length)];
}

// ───────────────────────── İçerik çözümleme ─────────────────────────
const SCALE_RX = /tüm ülke|bütün|herkes|ülke çapında|devasa|dev |milyonlarca|her ile|81 il|tamamen|kökten|topyekûn|topyekun/;
export const INTENTS = [
  ['spend', /milyar|milyon|bütçe|ödenek|kaynak ayır|kaynak aktar|destek paketi|ikramiye|prim|sübvansiyon|hibe|teşvik|bedava|ücretsiz|zam (yap|ver)|maaş artış|yardım paketi/],
  ['cut', /kemer sık|tasarruf|harcama\S* kıs|bütçe\S* kıs|kesinti|özelleştir/],
  ['build', /\byol\b|köprü|hastane|okul|baraj|konut|metro|demiryolu|altyapı|fabrika|liman|havalimanı|havaalanı|enerji santral/],
  ['repress', /yasakla|sansür|erişim engel|polis müdahale|gösteri\S* yasak|kapatıl/],
  ['security', /terör|güvenlik|asayiş|suç örgüt|uyuşturucu|kaçakçılık|sınır güvenliği/],
  ['relief', /deprem|afet|sel |selzede|yangın|depremzede|kurtarma/],
  ['green', /iklim|yeşil|yenilenebilir|güneş enerjisi|rüzgar|karbon|çevre/],
  ['jobs', /istihdam|iş imkân|iş imkan|işsizlik|meslek eğitimi|staj/],
  ['prices', /fiyat|enflasyon|hayat pahalılığı|kira|pahalılık|zamlar/],
  ['anticorr', /yolsuzluk|şeffaflık|denetim|hesap ver/],
];
const INTENT_GROUPS = { build: 'worker', jobs: 'unemployed', green: 'student', relief: null, prices: 'retired', security: null };
const topWhy = (mods) => mods.slice().sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 3).map(m => `${m.why} (${m.v > 0 ? '+' : ''}${m.v})`);

function intentEffects(state, a, r, mult, rep) {
  const ints = a.intents || [];
  if (!ints.length || mult === 0) return;
  const gov = isGovHead(state);
  const k = (a.scale || 1) * Math.abs(mult);
  const pos = mult > 0;
  const fx = (txt) => r.fx.push(txt);
  const groupOf = (i) => a.group || INTENT_GROUPS[i] || null;
  const gname = (g) => OCC[g]?.name || g;
  const sc = state.sc;
  if (gov && ['exec', 'program', 'outreach', 'charity', 'generic'].includes(a.cat)) {
    for (const i of ints) {
      if (i === 'spend') { const d = round(0.12 * k, 2); state.deficitShock = (state.deficitShock || 0) - d; fx(`Bütçeye yük −${d} puan`); state.econ.inflation += 0.04 * k * Math.max(0.3, sc.economy.vol ?? 0.3); const g = groupOf(i); if (g && pos) { sat(state, g, 3 * mult); fx(`${gname(g)} memnuniyeti +${round(3 * mult)}`); } if (pos) appr(state, 0.4 * mult); }
      if (i === 'cut') { state.deficitShock = (state.deficitShock || 0) + 0.12 * k; appr(state, -0.7 * k); state.market = clamp(state.market + 2 * k, 0, 100); fx(`Bütçe dengesi +${round(0.12 * k, 2)}, onay −${round(0.7 * k)}`); }
      if (i === 'build' && pos) { state.econ.growth += 0.04 * mult; state.deficitShock = (state.deficitShock || 0) - 0.08 * k; fx(`Büyüme +${round(0.04 * mult, 2)}, bütçe −${round(0.08 * k, 2)}`); if (a.region) { state.regionBoost[state.playerId] = state.regionBoost[state.playerId] || {}; state.regionBoost[state.playerId][a.region] = (state.regionBoost[state.playerId][a.region] || 0) + 0.12 * mult; fx(`${sc.regions[a.region]?.name} bölgesinde destek artıyor`); } }
      if (i === 'repress') { state.policy.freedom = clamp((state.policy.freedom ?? 50) - 2 * k, 0, 100); stab(state, pos ? 1 : -1); state.cred = clamp(state.cred - 2, 0, 100); sat(state, 'whitecollar', -3); sat(state, 'student', -3); fx(`Basın özgürlüğü −${round(2 * k)}, beyaz yaka ve öğrenciler tepkili`); }
      if (i === 'security' && pos) { stab(state, 1.2 * mult); fx(`İstikrar +${round(1.2 * mult)}`); }
      if (i === 'relief') { const th = state.threads.find(t => t.kind === 'deprem'); if (th) { th.heat = clamp(th.heat - 15 * mult, 0, 100); fx(`Afet gündemi ${pos ? 'soğudu' : 'kızıştı'}`); } if (pos) appr(state, 0.6 * mult); }
      if (i === 'green' && pos) { sat(state, 'student', 2 * mult); sat(state, 'capitalist', -1); fx('Gençler olumlu, sanayi çevreleri temkinli'); }
      if (i === 'jobs' && pos) { state.econ.unemployment = Math.max(1, state.econ.unemployment - 0.05 * mult); fx(`İşsizlik −${round(0.05 * mult, 2)} puan`); }
      if (i === 'prices') { const th = state.threads.find(t => t.kind === 'hayat'); if (th) { th.heat = clamp(th.heat - 8 * mult, 0, 100); fx(`Hayat pahalılığı öfkesi ${pos ? 'azaldı' : 'büyüdü'}`); } }
      if (i === 'anticorr' && pos) { const th = state.threads.find(t => t.kind === 'yolsuzluk'); if (th) th.heat = clamp(th.heat - 10 * mult, 0, 100); state.cred = clamp(state.cred + 1.5 * mult, 0, 100); fx('İnandırıcılık arttı'); }
    }
  } else if (!gov) {
    // muhalefet: vaatler ilgili kesimlerde yankı bulur; fazla iddialı/pahalı vaatler inandırıcılığı aşındırır
    for (const i of ints) {
      const g = groupOf(i);
      if (g && pos && ['program', 'rally', 'media', 'outreach'].includes(a.cat)) { const me = playerParty(state); me.aff.occ = me.aff.occ || {}; me.aff.occ[g] = clamp((me.aff.occ[g] || 0) + 0.04 * mult, -3, 3); fx(`${gname(g)} arasında ilgi arttı`); }
      if (i === 'spend' && a.scale > 1) { state.cred = clamp(state.cred - 1.5, 0, 100); fx('“Bu vaat nasıl finanse edilecek?” sorusu inandırıcılığı aşındırdı'); }
      if (i === 'anticorr' && pos) { const th = state.threads.find(t => t.kind === 'yolsuzluk'); if (th) { th.heat = clamp(th.heat + 6 * mult, 0, 100); fx('Yolsuzluk gündemi ısındı'); } }
    }
  }
}

const GTONE = { crit: 'büyük ilgi gösterdi', ok: 'olumlu karşıladı', partial: 'temkinli yaklaştı', fail: 'ilgisiz kaldı', backfire: 'tepki gösterdi' };
const RTONE = { crit: 'gündemin ilk sırasına oturdu', ok: 'olumlu karşılandı', partial: 'etkisi sınırlı kaldı', fail: 'ilgi görmedi', backfire: 'tepkiyle karşılandı' };
function specificOutcome(state, a, tier, rng) {
  const base = outcomeText(a.cat, tier, rng);
  const sc = state.sc;
  const rn = a.region && sc.regions[a.region]?.name, gn = a.group && OCC[a.group]?.name;
  let tgt = '';
  if (GTONE[tier]) {
    if (rn && gn) tgt = ` ${rn} bölgesindeki ${gn.toLocaleLowerCase('tr')} kesimi ${GTONE[tier]}.`;
    else if (gn) tgt = ` ${gn} kesimi ${GTONE[tier]}.`;
    else if (rn) tgt = ` ${rn} bölgesinde ${RTONE[tier]}.`;
  }
  const p = a.party ? partyById(state, a.party) : null;
  if (p && a.cat === 'attack') tgt += tier === 'ok' || tier === 'crit' ? ` ${p.short} savunmaya geçti; ${p.leader.split(' & ')[0]}'in yanıtı bekleniyor.` : tier === 'backfire' ? ` ${p.short} iddiaları çürüterek karşı saldırıya geçti.` : '';
  if (p && a.cat === 'talks') tgt += tier === 'ok' || tier === 'crit' ? ` ${p.short} ile ilişkiler ısındı.` : tier === 'backfire' ? ` ${p.short} görüşmeyi kamuoyuna olumsuz yansıttı.` : '';
  if (a.country && a.cat === 'diplo') tgt += ` ${state.countryInfo[a.country]?.name || a.country} ${tier === 'ok' || tier === 'crit' ? 'sıcak karşıladı' : tier === 'backfire' ? 'soğuk ve sert bir tavır takındı' : 'temkinli davrandı'}.`;
  return base + tgt;
}

// ───────────────────────── Eylemleri sonuçlandır ─────────────────────────
// ai: yapay zekânın eylem değerlendirmeleri (opsiyonel). hooks.makeBill(text): meclise teklif oluşturur.
export function finalizeActions(state, plan, aiResults, rng, rep, hooks = {}) {
  const me = playerParty(state);
  const out = [];
  const camp = monthsToElection(state) <= 3 ? 1.35 : 1;
  const authMap = { yetkili: 'ok', yetkisiz: 'none', meclis_gerekli: 'parliament', hukuk_disi: 'illegal', prosedur: 'procedure', ortak_onayi: 'partner' };
  plan.forEach((a, i) => {
    const ai = aiResults?.find(r => +r.index === i + 1) || aiResults?.[i] || null;
    let authority = a.authority, diff = a.diff;
    if (ai) {
      authority = authMap[ai.authority] || authority;
      diff = clamp(Math.round(+ai.difficulty || a.diff) + D(state).diff + (authority === 'partner' ? 10 : 0), 5, 99);
      if (ai.category && CATS[ai.category] && a.cat === 'generic') a.cat = ai.category, a.label = CATS[ai.category].label;
      const cx = clamp(Math.round(+ai.context || 0), -15, 15);
      if (cx) a.mods = [...a.mods, { v: cx, why: ai.contextWhy || 'Bağlam (yapay zekâ değerlendirmesi)' }];
    }
    const score = a.roll + sum(a.mods.map(m => m.v));
    const r = { text: a.text, cat: a.cat, label: a.label, roll: a.roll, luck: a.luck ?? (a.roll - 50), mods: a.mods, diff, score, note: a.note, pollEff: 0, funds: 0, pc: 0, fx: [] };
    // yetki
    const il = authority === 'illegal' ? HOOKS.illegalAction?.(state, a, rng) : (a.street && authority === 'ok') ? HOOKS.streetCall?.(state, a, rng) : null;
    if (il) {
      r.tier = il.tier; r.outcome = il.outcome; r.why = il.why;
      const pcc = a.street ? 4 : CATS.illegal.pc; state.pc = clamp(state.pc - pcc, 0, 100); r.pc = -pcc;
      if (a.street) { const fc = Math.min(state.funds, 10); state.funds -= fc; r.funds = -fc; }
      out.push(r); return;
    }
    if (authority === 'illegal') {
      r.tier = 'backfire';
      r.outcome = ai?.outcome || (isGovHead(state) ? 'Bürokrasi, yargı ve güvenlik bürokrasisi talimatı uygulamadı; girişim sızdı ve anayasal bir krize dönüştü.' : 'Girişim hukuken suç teşkil ediyor: savcılık partiniz hakkında soruşturma başlattı.');
      state.cred = clamp(state.cred - 12, 0, 100); state.unity = clamp(state.unity - 8, 0, 100);
      if (isGovHead(state)) {
        appr(state, -6); stab(state, -9);
        for (const c of Object.keys(state.relations)) if ((state.countryInfo[c]?.gdp || 0) > 900000) state.relations[c] = clamp(state.relations[c] - 8, -100, 100);
        spawnThread(state, { kind: 'anayasa', title: 'Anayasal kriz', heat: 70, cause: { type: 'action', label: a.text } }, rep);
      } else {
        pollFx(state, me.id, -0.6, rep, 'Eylemler');
        spawnThread(state, { kind: 'sorusturma', heat: 65, cause: { type: 'action', label: a.text } }, rep);
      }
      out.push(r); return;
    }
    if (authority === 'none') {
      r.tier = 'denied'; r.outcome = ai?.outcome || a.note || 'Bu işi yapmaya yetkiniz yok.';
      state.pc = clamp(state.pc - 2, 0, 100); r.pc = -2; state.cred = clamp(state.cred - 1, 0, 100);
      out.push(r); return;
    }
    if (authority === 'procedure') { r.tier = 'referred'; r.outcome = ai?.outcome || a.note; out.push(r); return; }
    if (authority === 'parliament') {
      r.tier = 'referred';
      const b = hooks.makeBill?.(a.text);
      r.outcome = b ? `Meclis'e kanun teklifi olarak sunuldu: "${b.title}". Ay sonunda oylanacak.` : (ai?.outcome || 'Yasa değişikliği meclis oyu gerektiriyor; teklif sunmak için yeterli sermaye yok.');
      out.push(r); return;
    }
    // zar
    const tier = tierOf(a.roll, score, diff);
    r.tier = tier;
    const T = TIERS[tier];
    const use = state.catUse[a.cat] || 0;
    const dim = 1 / (1 + 0.45 * use);
    const mult = T.m * D(state).eff * camp * dim * (a.reduced ? 0.6 : 1);
    // maliyet
    const fCost = Math.min(state.funds, a.cost.funds + (ai ? clamp(-(+ai.fundsCost || 0), 0, 30) : 0));
    state.funds -= fCost; r.funds -= fCost;
    const pCost = Math.min(state.pc, a.cost.pc); state.pc -= pCost; r.pc -= pCost;
    if (a.cost.funds > fCost + 0.5) r.note = (r.note ? r.note + ' ' : '') + 'Kasa yetmediği için çalışma eksik yapıldı.';
    // anket etkisi (bir kısmı gecikmeli)
    const base = ai ? clamp(Math.abs(+ai.pollDelta || 0), 0, 1.5) : CATS[a.cat].poll;
    let pe = base * mult;
    if (tier === 'backfire') pe = -Math.max(0.25, base) * 0.8 * D(state).shock;
    if (pe) {
      if (pe > 0) { pollFx(state, me.id, pe * 0.45, rep, 'Eylemler'); state.lagged.push({ p: me.id, d: pe * 0.55, t: state.t + 1, src: 'Önceki ayın eylemleri' }); }
      else pollFx(state, me.id, pe, rep, 'Eylemler');
      r.pollEff = pe;
    }
    const pos = Math.max(0, mult);
    // kategoriye özgü
    const region = a.region || (ai?.region && state.sc.regions[ai.region] ? ai.region : null);
    if (region && ['rally', 'charity', 'outreach', 'org', 'protest', 'media', 'program'].includes(a.cat)) {
      state.regionBoost[me.id] = state.regionBoost[me.id] || {};
      state.regionBoost[me.id][region] = (state.regionBoost[me.id][region] || 0) + 0.15 * mult;
      if (state.org[region] != null) state.org[region] = clamp(state.org[region] + 3 * pos, 0, 100);
    }
    const group = a.group || (ai?.group && OCC[ai.group] ? ai.group : null);
    if (group && OCC[group]) {
      me.aff.occ = me.aff.occ || {};
      me.aff.occ[group] = clamp((me.aff.occ[group] || 0) + 0.06 * mult, -3, 3);
      if (isGovHead(state) && a.cat === 'exec') sat(state, group, 4 * mult);
    }
    const target = a.party || (ai?.targetParty && partyById(state, ai.targetParty) ? ai.targetParty : null);
    switch (a.cat) {
      case 'funds': {
        const g = Math.round((12 + me.poll * 1.1 + orgAvg(state) / 4) * pos);
        state.funds += g; r.funds += g;
        if (tier === 'backfire') { state.cred = clamp(state.cred - 4, 0, 100); spawnThread(state, { kind: 'skandal', title: 'Bağış skandalı', heat: 45, cause: { type: 'action', label: a.text } }, rep); }
        break;
      }
      case 'org': {
        for (const rid in state.org) state.org[rid] = clamp(state.org[rid] + 2 * pos, 0, 100);
        state.unity = clamp(state.unity + 3 * mult, 0, 100);
        break;
      }
      case 'program': state.cred = clamp(state.cred + (mult >= 1 ? 1 : mult < 0 ? -4 : 0), 0, 100); break;
      case 'attack':
        if (target) {
          if (mult > 0) pollFx(state, target, -0.35 * mult, rep, 'Eylemler');
          state.partyRel[target] = clamp((state.partyRel[target] ?? 0) - 8, -100, 100);
          if (mult > 0.3) HOOKS.queueFollow?.(state, { kind: 'counter', party: target, text: a.text });
        }
        if (tier === 'backfire') state.cred = clamp(state.cred - 5, 0, 100);
        if (mult > 0) { const th = state.threads.find(x => x.kind === 'yolsuzluk'); if (th && !inGov(state)) th.heat = clamp(th.heat + 10 * mult, 0, 100); }
        break;
      case 'talks':
        if (target) {
          state.partyRel[target] = clamp((state.partyRel[target] ?? 0) + (mult > 0 ? 10 * mult : tier === 'backfire' ? -8 : -2), -100, 100);
          const al = HOOKS.onTalks?.(state, target, mult);
          if (al) r.fx.push(al);
        }
        break;
      case 'protest':
        stab(state, -2);
        if (mult > 0) spawnThread(state, { kind: 'sokak', heat: 25, cause: { type: 'action', label: a.text } }, rep);
        if (tier === 'backfire') spawnThread(state, { kind: 'sokak', heat: 50, cause: { type: 'action', label: a.text } }, rep);
        break;
      case 'legal':
        state.cred = clamp(state.cred + 2 * mult, 0, 100);
        if (mult > 0) { const th = state.threads.find(x => x.kind === 'yolsuzluk'); if (th) th.heat = clamp(th.heat + 12 * mult, 0, 100); }
        break;
      case 'exec':
        appr(state, 2 * mult); stab(state, mult); state.deficitShock = (state.deficitShock || 0) - 0.08;
        if (tier === 'backfire' || tier === 'fail') HOOKS.queueFollow?.(state, { kind: 'exploit', text: a.text });
        if (tier === 'backfire') spawnThread(state, /ihale|kaynak|teşvik|hibe/.test(low(a.text)) ? { kind: 'yolsuzluk', heat: 40, cause: { type: 'action', label: a.text } } : { kind: 'sokak', heat: 35, cause: { type: 'action', label: a.text } }, rep);
        break;
      case 'diplo': {
        const c = a.country || (ai?.country && state.relations[ai.country] !== undefined ? ai.country : null);
        if (c) state.relations[c] = clamp(state.relations[c] + (mult > 0 ? 8 * mult : tier === 'backfire' ? -8 : 0), -100, 100);
        break;
      }
    }
    intentEffects(state, a, r, mult, rep);
    if (tier === 'crit') state.unity = clamp(state.unity + 2, 0, 100);
    if (tier === 'backfire') { state.unity = clamp(state.unity - 3, 0, 100); state.cred = clamp(state.cred - 2, 0, 100); }
    // yapay zekânın ek etkileri (kademe çarpanıyla ölçeklenir, sınırlandırılır)
    if (ai) {
      if (target && +ai.targetDelta && a.cat !== 'attack') pollFx(state, target, clamp(+ai.targetDelta, -1, 1) * Math.abs(mult), rep, 'Eylemler');
      if (ai.group && +ai.groupDelta) sat(state, ai.group, clamp(+ai.groupDelta, -6, 6) * mult);
      if (isGovHead(state)) { appr(state, clamp(+ai.approvalDelta || 0, -3, 3) * mult); stab(state, clamp(+ai.stabilityDelta || 0, -4, 4) * mult); }
      if (ai.thread && ai.thread.create && ai.thread.title) spawnThread(state, { kind: THREAD_KINDS.includes(ai.thread.kind) ? ai.thread.kind : 'ozel', title: ai.thread.title, summary: ai.thread.summary, heat: clamp(+ai.thread.heat || 35, 10, 80), cause: { type: 'action', label: a.text }, fx: ai.thread.fx }, rep);
    } else {
      // çevrimdışı: eylem metni bir gündem sürecine değiyorsa
      const t = low(a.text);
      for (const th of state.threads) {
        const kw = TH[th.kind]?.kw;
        if (!kw || !kw.test(t)) continue;
        if (isGovHead(state) && ['exec', 'program', 'talks', 'diplo'].includes(a.cat)) { th.heat = clamp(th.heat - 18 * mult, 0, 100); logT(state, th, mult > 0 ? `Hükümet adımı gerginliği azalttı: "${a.text.slice(0, 60)}"` : `Hükümetin adımı işe yaramadı: "${a.text.slice(0, 60)}"`); }
        else if (!inGov(state) && mult > 0 && TH[th.kind].hurtsGov) { th.heat = clamp(th.heat + 6 * mult, 0, 100); pollFx(state, me.id, 0.12 * mult, rep, 'Gündem'); logT(state, th, `${me.short} konuyu gündemde tuttu.`); }
      }
    }
    r.why = topWhy(a.mods);
    const aiOk = ai?.outcome && (!ai.tier || ai.tier === tier);
    r.outcome = aiOk ? ai.outcome : specificOutcome(state, a, tier, rng) + (ai?.reason ? ` ${ai.reason}` : '');
    state.catUse[a.cat] = use + 1;
    out.push(r);
  });
  for (const r of out) state.actionLog.push({ t: state.t, text: r.text, outcome: `${TIERS[r.tier].label}: ${r.outcome}`, tier: r.tier });
  if (state.actionLog.length > 80) state.actionLog.splice(0, state.actionLog.length - 80);
  if (rep) rep.actions = out;
  return out;
}

// ───────────────────────── Gündem süreçleri ─────────────────────────
const vol = (s) => Math.max(0.3, s.sc.economy.vol ?? 0.3);
const cname = (s, c) => s.countryInfo[c]?.name || c;
const big = (s) => Object.entries(s.countryInfo).filter(([id, c]) => id !== s.sc.id && ((c.gdp || 0) > 400000 || s.sc.trade?.[id] || (c.nb || []).includes(s.sc.id) || (s.countryInfo[s.sc.id]?.nb || []).includes(id))).map(([id]) => id);
const isNb = (s, c) => (s.countryInfo[s.sc.id]?.nb || []).includes(c);

export const TH = {
  kur: {
    title: 'Kur şoku ve piyasa çalkantısı', stages: ['Dalgalanma', 'Sert değer kaybı', 'Döviz krizi'], hurtsGov: true,
    kw: /kur|döviz|dolar|euro|piyasa|faiz|merkez bankası|rezerv/,
    spawn: (s) => s.market < 38 ? { p: 0.35, heat: 30 + (38 - s.market), cause: { type: 'cond', label: `Piyasa güveni ${round(s.market)}/100` } } : null,
    drift: (s) => (42 - s.market) / 6 + ((s.policy.monetary ?? 50) > 62 ? -4 : 0) + (s.cbIndependent ? -3 : 0) - 2,
    fx: (s, th, h) => { s.econ.inflation += 0.3 * h * vol(s); s.econ.growth -= 0.1 * h; s.market = clamp(s.market - 1.5 * h, 0, 100); appr(s, -0.8 * h); },
    kids: [['hayat', (s, th) => th.heat > 55, 0.4], ['durgunluk', (s, th) => th.heat > 75, 0.3]],
    dilemma: {
      title: 'Döviz krizi: ne yapılacak?', description: 'Yerel para hızla değer kaybediyor; piyasalar hükümetten net bir adım bekliyor.',
      options: [
        { label: 'Faizi sert biçimde artır', effects: { growth: -0.6, market: 12, heat: -35, occ: { capitalist: -4, artisan: -5 } } },
        { label: 'Rezerv satarak kuru savun', effects: { deficit: -0.4, market: 2, heat: -15 } },
        { label: 'Müdahale etme, piyasa dengelensin', effects: { heat: 6, inflation: 0.6 } },
      ],
    },
  },
  hayat: {
    title: 'Hayat pahalılığı öfkesi', stages: ['Homurdanma', 'Yaygın öfke', 'Sokaklarda'], hurtsGov: true,
    kw: /enflasyon|hayat pahalılığı|fiyat|zam|geçim|mutfak|kira|pahalılık/,
    spawn: (s) => { const x = s.econ.inflation - s.sc.economy.inflAnchor * 1.25 - 1.5; return x > 0 ? { p: 0.3, heat: 25 + x * 4, cause: { type: 'cond', label: `Enflasyon %${round(s.econ.inflation)}` } } : null; },
    drift: (s) => (s.econ.inflation - s.sc.economy.inflAnchor * 1.2) / 2.5 - ((s.policy.minWage ?? 50) - 50) / 12 - ((s.policy.social ?? 50) - 50) / 15 - 2,
    fx: (s, th, h, rep) => { for (const g of ['worker', 'service', 'retired']) sat(s, g, -1.2 * h); stab(s, -0.6 * h); govPoll(s, 0.12 * h, rep, 'Gündem'); },
    kids: [['grev', (s, th) => th.heat > 60 && (s.policy.labor ?? 50) > 35, 0.35], ['sokak', (s, th) => th.heat > 75, 0.25]],
    dilemma: {
      title: 'Hayat pahalılığına karşı acil paket?', description: 'Mutfak enflasyonu dar gelirliyi eziyor; sendikalar ve emekli dernekleri hükümetten adım bekliyor.',
      options: [
        { label: 'Asgari ücrete ve emekli aylıklarına ara zam', effects: { occ: { worker: 6, retired: 6, service: 5 }, inflation: 0.8, deficit: -0.3, heat: -35, market: -6 } },
        { label: 'Temel gıdada KDV\'yi sıfırla', effects: { approval: 2, deficit: -0.4, inflation: -0.2, heat: -20 } },
        { label: 'Sıkı duruş: bütçe disiplininden taviz yok', effects: { growth: -0.3, market: 8, heat: 10, approval: -1 } },
      ],
    },
  },
  grev: {
    title: 'Grev dalgası', stages: ['Uyarı grevleri', 'Sektörel grev', 'Genel grev'], hurtsGov: true,
    kw: /grev|sendika|işçi|toplu sözleşme|ücret/,
    spawn: (s) => s.sat.occ.worker < 30 && (s.policy.labor ?? 50) > 40 ? { p: 0.15, heat: 35, cause: { type: 'cond', label: `İşçi memnuniyeti ${round(s.sat.occ.worker)}` } } : null,
    drift: (s) => 2 + (35 - s.sat.occ.worker) / 6 - ((s.policy.minWage ?? 50) - 50) / 8 - 4,
    fx: (s, th, h, rep) => { s.econ.growth -= 0.15 * h; stab(s, -1 * h); sat(s, 'worker', -0.5 * h); govPoll(s, 0.1 * h, rep, 'Gündem'); },
    kids: [['sokak', (s, th) => th.heat > 80, 0.3]],
    dilemma: {
      title: 'Sendikalar genel grev çağrısı yaptı', description: 'Büyük işçi konfederasyonları ücret artışı talebiyle genel grev ilan etti.',
      options: [
        { label: 'Taleplerin bir kısmını kabul et', effects: { occ: { worker: 6, capitalist: -4 }, inflation: 0.5, pc: -5, heat: -45 } },
        { label: 'Grevi "milli güvenlik" gerekçesiyle ertele', effects: { occ: { worker: -10 }, stability: -4, approval: -1, heat: -20, market: 3 } },
        { label: 'Arabulucu ata, zaman kazan', effects: { occ: { worker: -2 }, pc: -2, heat: -10 } },
      ],
    },
  },
  yolsuzluk: {
    title: 'Yolsuzluk iddiaları', stages: ['İddia', 'Soruşturma', 'Dava ve istifa baskısı'], hurtsGov: true,
    kw: /yolsuzluk|ihale|rüşvet|soruşturma|şeffaflık|denetim|usulsüzlük/,
    spawn: (s) => ({ p: (0.025 + Math.min(0.04, (s.t - (s.govSince ?? s.t0)) / 1500)) * D(s).shock, heat: 30, cause: { type: 'cond', label: (s.t - (s.govSince ?? s.t)) >= 12 ? `${Math.floor((s.t - s.govSince) / 12)} yıllık iktidar yıpranması` : 'İktidar yıpranması' } }),
    drift: (s) => ((s.policy.freedom ?? 50) - 50) / 12 + (JUD(s) - 0.5) * 6 - 2.5,
    fx: (s, th, h, rep) => { govPoll(s, 0.15 * h, rep, 'Gündem'); appr(s, -0.6 * h); if (isGovHead(s)) s.cred = clamp(s.cred - 0.4 * h, 0, 100); },
    peak: (s, th, rng, rep) => { if (th.heat > 80 && rng() < 0.4) { th.heat -= 35; appr(s, 1); addNews(s, { title: 'Yolsuzluk iddiaları: bir bakan istifa etti', body: 'İddiaların merkezindeki bakan "soruşturmanın selameti için" görevinden çekildi.', tag: 'siyaset' }); logT(s, th, 'Bir bakan istifa etti; baskı geçici olarak azaldı.'); } },
    kids: [['koalisyon', (s, th) => th.heat > 60 && s.gov.parties.length > 1, 0.2]],
    dilemma: {
      title: 'Bakan hakkında yolsuzluk iddiaları', description: 'Bir bakanın yakınlarına verilen ihalelerle ilgili belgeler basına sızdı. Muhalefet istifa, savcılık soruşturma izni istiyor.',
      options: [
        { label: 'Bakanı görevden al, soruşturmaya izin ver', effects: { approval: 2, pc: -8, heat: -40 } },
        { label: 'Soruşturma iznini reddet', effects: { approval: -2, heat: 15, market: -3 } },
        { label: 'Bağımsız inceleme komisyonu kur', effects: { pc: -4, heat: -15 } },
      ],
    },
  },
  deprem: {
    title: 'Büyük deprem', stages: ['Toparlanma', 'Barınma krizi', 'Arama kurtarma'], maxAge: 10,
    kw: /deprem|afet|arama kurtarma|çadır|konteyner|barınma/,
    drift: () => -9,
    fx: (s, th, h) => { stab(s, -1.2 * h); s.econ.growth -= 0.15 * h; s.deficitShock = (s.deficitShock || 0) - 0.12 * h; appr(s, (s.policy.infrastructure ?? 50) >= 55 ? 0.4 * h : -1 * h); },
    kids: [['insa', (s, th) => th.heat < 55, 1]],
    dilemma: {
      title: 'Deprem bölgesi için ne yapılacak?', description: 'On binlerce kişi evsiz; muhalefet ve yerel yönetimler devletin yavaş kaldığını söylüyor.',
      options: [
        { label: 'Olağanüstü bütçe ve seferberlik', effects: { deficit: -0.6, stability: 3, heat: -20, approval: 2 } },
        { label: 'Uluslararası yardım çağrısı yap', effects: { approval: 1, heat: -15, pc: -3 } },
        { label: 'Mevcut imkânlarla devam et', effects: { approval: -3, heat: 5 } },
      ],
    },
  },
  insa: {
    title: 'Yeniden inşa seferberliği', stages: ['Son konutlar', 'Şantiyeler', 'İhale ve inşa'], maxAge: 24,
    kw: /inşa|konut|şantiye|toki|kentsel dönüşüm/,
    drift: () => -4,
    fx: (s, th, h) => { s.econ.growth += 0.08 * h; s.deficitShock = (s.deficitShock || 0) - 0.12 * h; sat(s, 'worker', 0.4 * h); },
    kids: [['yolsuzluk', (s, th) => th.heat > 50, 0.05]],
  },
  goc: {
    title: 'Göç baskısı', stages: ['Sınırda hareketlilik', 'Kitlesel giriş', 'Göç krizi'], hurtsGov: true,
    kw: /göç|mülteci|sığınmacı|kaçak|sınır güvenliği/,
    spawn: (s) => (s.policy.migration ?? 50) < 40 ? { p: 0.04 * D(s).shock, heat: 30, cause: { type: 'policy', label: 'Gevşek göç politikası' } } : null,
    drift: (s) => (45 - (s.policy.migration ?? 50)) / 10 - 1.5,
    fx: (s, th, h, rep) => { tagSat(s, 'nationalist', -1.2 * h); sat(s, 'worker', -0.3 * h); pollFx(s, mostBy(s, p => p.social || 0).id, 0.1 * h, rep, 'Gündem'); govPoll(s, 0.06 * h, rep, 'Gündem'); },
    dilemma: {
      title: 'Sınırda göç dalgası', description: 'Komşu bölgedeki çatışmalar nedeniyle on binlerce kişi sınıra dayandı.',
      options: [
        { label: 'Sınırı kapat', effects: { tags: { nationalist: 6, minority: -3 }, rel: -5, approval: 1, heat: -30 } },
        { label: 'İnsani koridor aç', effects: { tags: { nationalist: -6 }, rel: 8, deficit: -0.1, heat: 10 } },
        { label: 'AB/BM ile külfet paylaşımı müzakere et', effects: { pc: -5, heat: -15 } },
      ],
    },
  },
  diplo: {
    title: (s, th) => `${cname(s, th.country)} ile diplomatik kriz`, stages: ['Gerginlik', 'Kriz', 'Kopma noktası'],
    kw: /büyükelçi|diplomat|kriz|nota|özür|misilleme/,
    spawn: (s, rng) => {
      const c = big(s).filter(c => (s.relations[c] ?? 0) < -30 && (s.relations[c] ?? 0) < (s.relations0[c] ?? 0) - 15 && !s.threads.some(t => t.country === c))[0];
      return c ? { p: 0.12, heat: 30, country: c, cause: { type: 'cond', label: `İlişkiler bozuldu (${round(s.relations0[c] ?? 0)} → ${round(s.relations[c])})` } } : null;
    },
    drift: (s, th) => -((s.relations[th.country] ?? 0) - (s.relations0[th.country] ?? 0) + 8) / 5 - 1.5,
    fx: (s, th, h) => { s.relations[th.country] = clamp((s.relations[th.country] ?? 0) - 0.8 * h, -100, 100); tagSat(s, 'nationalist', 0.3 * h); s.econ.growth -= (s.sc.trade?.[th.country] || 0.005) * 2 * h; },
    peak: (s, th, rng) => {
      if (th.heat > 85 && rng() < 0.2 && !s.treaties.some(t => t.c === th.country && t.type === 'sanction')) {
        s.treaties.push({ c: th.country, type: 'sanction', t: s.t, by: 'them' });
        addNews(s, { title: `${cname(s, th.country)} yaptırım kararı aldı`, body: 'Ticari kısıtlamalar ve bazı yetkililere yönelik seyahat yasakları açıklandı.', tag: 'dünya', country: th.country });
        logT(s, th, 'Karşı taraf yaptırım uyguladı.');
      }
    },
    kids: [['sinir', (s, th) => th.heat > 80 && isNb(s, th.country), 0.25]],
    end: (s, th) => (s.relations[th.country] ?? 0) > Math.min(-5, (s.relations0[th.country] ?? 0) - 3) || s.wars?.some(w => w.c === th.country) || s.annexed?.some(a => a.c === th.country),
    dilemma: {
      title: 'Diplomatik kriz derinleşiyor', description: 'Karşı taraf büyükelçimizi bakanlığa çağırdı ve sert bir nota verdi. Kamuoyu tepki bekliyor.',
      options: [
        { label: 'Geri adım at, diyaloğa çağır', effects: { relC: 20, tags: { nationalist: -5 }, heat: -40 } },
        { label: 'Misilleme yap: büyükelçiyi geri çağır', effects: { relC: -15, tags: { nationalist: 5 }, heat: 20, approval: 1 } },
        { label: 'Arabulucu bir ülkeden destek iste', effects: { pc: -5, heat: -15 } },
      ],
    },
  },
  sinir: {
    title: (s, th) => `${cname(s, th.country)} sınırında çatışmalar`, stages: ['Taciz ateşi', 'Çatışma', 'Savaş eşiği'],
    kw: /sınır|asker|ordu|çatışma|tatbikat/,
    drift: (s, th) => (-(s.relations[th.country] ?? 0) - 50) / 10 + 1,
    fx: (s, th, h) => { stab(s, -0.8 * h); tagSat(s, 'nationalist', 0.6 * h); appr(s, 0.3 * h); s.relations[th.country] = clamp((s.relations[th.country] ?? 0) - h, -100, 100); },
    peak: (s, th, rng) => { if (th.heat > 85 && rng() < 0.25) HOOKS.enemyWar?.(s, th.country, th); },
    end: (s, th) => (s.relations[th.country] ?? 0) > -20 || s.wars?.some(w => w.c === th.country),
  },
  durgunluk: {
    title: 'Ekonomik durgunluk', stages: ['Yavaşlama', 'Daralma', 'Resesyon'], hurtsGov: true,
    kw: /büyüme|yatırım|istihdam|işsizlik|ekonomi|teşvik|kredi/,
    spawn: (s) => s.econ.growth < 0.5 ? { p: 0.3, heat: 30 + (0.5 - s.econ.growth) * 10, cause: { type: 'cond', label: `Büyüme %${round(s.econ.growth)}` } } : null,
    drift: (s) => (0.8 - s.econ.growth) * 2.5 - 1,
    fx: (s, th, h, rep) => { s.econ.unemployment = clamp(s.econ.unemployment + 0.05 * h, 0.8, 40); appr(s, -0.7 * h); sat(s, 'capitalist', -0.8 * h); sat(s, 'artisan', -0.8 * h); govPoll(s, 0.1 * h, rep, 'Gündem'); },
    kids: [['genclik', (s) => s.econ.unemployment > (s.sc.economy.natU || 6) + 2, 0.2]],
  },
  genclik: {
    title: 'Gençlik öfkesi', stages: ['Kampüs tepkisi', 'Yaygın protesto', 'Kuşak isyanı'], hurtsGov: true,
    kw: /genç|öğrenci|üniversite|barınma|yurt|burs|kampüs/,
    spawn: (s) => s.sat.occ.student < 32 ? { p: 0.2, heat: 30, cause: { type: 'cond', label: `Öğrenci memnuniyeti ${round(s.sat.occ.student)}` } } : null,
    drift: (s) => (36 - s.sat.occ.student) / 4 - 1,
    fx: (s, th, h, rep) => { stab(s, -0.6 * h); pollFx(s, mostBy(s, p => -(p.social || 0)).id, 0.08 * h, rep, 'Gündem'); govPoll(s, 0.05 * h, rep, 'Gündem'); },
  },
  sokak: {
    title: 'Sokak gerginliği', stages: ['Gösteriler', 'Çatışmalı eylemler', 'Kitle hareketi'], hurtsGov: true,
    kw: /protesto|gösteri|polis|eylem|sokak/,
    drift: (s) => -4 + ((s.policy.freedom ?? 50) < 40 ? 2 : 0) + (s.stability < 40 ? 2 : 0),
    fx: (s, th, h) => { stab(s, -1.2 * h); appr(s, -0.4 * h); sat(s, 'whitecollar', -0.4 * h); },
  },
  parti_ici: {
    title: 'Parti içi muhalefet', stages: ['Homurtu', 'Açık muhalefet', 'Liderlik sorgulanıyor'], own: true,
    kw: /teşkilat|kongre|kurultay|birlik|uzlaş|parti içi|il başkan/,
    spawn: (s) => s.unity < 45 ? { p: 0.4, heat: 30 + (45 - s.unity), cause: { type: 'cond', label: `Parti birliği ${round(s.unity)}/100` } } : null,
    drift: (s) => (50 - s.unity) / 5 - 1,
    fx: (s, th, h, rep) => { s.unity = clamp(s.unity - 0.8 * h, 0, 100); pollFx(s, s.playerId, -0.06 * h, rep, 'Gündem'); },
    peak: (s, th) => {
      if (th.heat > 78 && s.unity < 38 && !s.challenge) {
        s.challenge = { due: s.t + 1, t: s.t };
        addNews(s, { title: `${playerParty(s).short}'de olağanüstü kurultay imzaları toplandı`, body: 'Muhalif kanat, delegelerin çoğunluğunun imzasıyla olağanüstü kurultay talep etti. Genel başkanlık seçimi gündemde.', tag: 'siyaset', party: s.playerId });
        logT(s, th, 'Olağanüstü kurultay için imzalar toplandı.');
      }
    },
  },
  koalisyon: {
    title: 'Koalisyon krizi', stages: ['Sürtüşme', 'Açık kriz', 'Ayrılık eşiği'],
    kw: /koalisyon|ortak|hükümet ortağı|uzlaş/,
    spawn: (s) => {
      if (!inGov(s)) return null;
      const p = s.gov.parties.filter(id => id !== s.playerId && (s.partyRel[id] ?? 0) < -15)[0];
      return p ? { p: 0.3, heat: 35, party: p, cause: { type: 'cond', label: `${partyById(s, p).short} ile ilişki ${round(s.partyRel[p])}` } } : null;
    },
    drift: (s, th) => th.party ? -((s.partyRel[th.party] ?? 0) + 5) / 8 : -3,
    fx: (s, th, h) => { if (th.party && s.partyRel[th.party] != null) s.partyRel[th.party] = clamp(s.partyRel[th.party] - h, -100, 100); stab(s, -0.5 * h); },
    end: (s, th) => th.party && !s.gov.parties.includes(th.party),
  },
  skandal: {
    title: 'Parti skandalı', stages: ['Söylenti', 'Manşetlerde', 'Büyük skandal'], own: true,
    kw: /açıklama|özür|şeffaflık|istifa/,
    drift: (s) => -5 + ((s.policy.freedom ?? 50) > 55 ? 1 : 0),
    fx: (s, th, h, rep) => { pollFx(s, s.playerId, -0.12 * h, rep, 'Gündem'); s.cred = clamp(s.cred - 0.5 * h, 0, 100); },
  },
  sorusturma: {
    title: 'Partiye yönelik soruşturma', stages: ['İfadeye çağrı', 'İddianame', 'Kapatma davası riski'], own: true,
    kw: /savunma|avukat|hukuk|mahkeme/,
    drift: (s) => -4 + (JUD(s) < 0.4 ? 1.5 : 0),
    fx: (s, th, h, rep) => { pollFx(s, s.playerId, -0.1 * h, rep, 'Gündem'); s.unity = clamp(s.unity - 0.4 * h, 0, 100); s.cred = clamp(s.cred - 0.4 * h, 0, 100); },
  },
  anayasa: {
    title: 'Anayasal kriz', stages: ['Tartışma', 'Kurumlar arası çatışma', 'Rejim krizi'],
    kw: /anayasa|mahkeme|yargı|hukuk devleti/,
    drift: (s, th) => th.bill ? -12 : -5,
    fx: (s, th, h) => { if (!th.bill) { stab(s, -1.5 * h); appr(s, -0.6 * h); s.market = clamp(s.market - h, 0, 100); } },
  },
  isyan: {
    title: (s, th) => `${cname(s, th.country)}: işgale karşı direniş`, stages: ['Pasif direniş', 'Silahlı direniş', 'Ayaklanma'],
    kw: /güvenlik|asayiş|yerel halk|özerklik|af/,
    drift: (s, th) => -2.5 + ((s.policy.minority ?? 50) < 40 ? 1.5 : -0.5),
    fx: (s, th, h) => { stab(s, -1 * h); s.deficitShock = (s.deficitShock || 0) - 0.15 * h; appr(s, -0.3 * h); s.military.morale = clamp(s.military.morale - 0.5 * h, 5, 95); },
    maxAge: 120,
  },
  savas: {
    title: (s, th) => `${cname(s, th.country)} ile savaş`, stages: ['Düşük yoğunluk', 'Çatışma', 'Topyekûn savaş'],
    kw: /savaş|cephe|asker|ateşkes|barış/,
    drift: () => 0, maxAge: 999,
    end: (s, th) => !s.wars.some(w => w.c === th.country),
  },
  ozel: {
    title: (s, th) => th.title || 'Gündem', stages: ['Başlangıç', 'Tırmanış', 'Kriz'],
    drift: (s, th) => clamp(+th.drift || -4, -15, 8),
    fx: (s, th, h, rep) => {
      const f = th.fx || {};
      appr(s, clamp(+f.approval || 0, -1.5, 1.5) * h); stab(s, clamp(+f.stability || 0, -2, 2) * h);
      s.econ.growth += clamp(+f.growth || 0, -0.2, 0.2) * h; s.econ.inflation += clamp(+f.inflation || 0, -0.3, 0.4) * h;
      if (+f.govPoll) govPoll(s, clamp(+f.govPoll, -0.3, 0.3) * h, rep, 'Gündem');
      if (+f.playerPoll) pollFx(s, s.playerId, clamp(+f.playerPoll, -0.3, 0.3) * h, rep, 'Gündem');
    },
  },
};
export const THREAD_KINDS = Object.keys(TH);
const stageOf = (th) => th.heat >= 65 ? 2 : th.heat >= 35 ? 1 : 0;
export const threadTitle = (s, th) => typeof TH[th.kind]?.title === 'function' ? TH[th.kind].title(s, th) : (th.title || TH[th.kind]?.title || 'Gündem');
export const threadStage = (th) => (TH[th.kind]?.stages || ['Başlangıç', 'Tırmanış', 'Kriz'])[stageOf(th)];
function logT(s, th, text) { th.log = th.log || []; th.log.push({ t: s.t, text }); if (th.log.length > 12) th.log.shift(); }

export function spawnThread(state, o, rep) {
  const kind = TH[o.kind] ? o.kind : 'ozel';
  const ex = state.threads.find(t => t.kind === kind && (t.country || null) === (o.country || null) && (t.party || null) === (o.party || null) && (kind !== 'ozel' || t.title === o.title) && (kind !== 'anayasa' || !o.bill));
  if (ex) {
    ex.heat = clamp(ex.heat + (o.heat || 30) / 2, 0, 100);
    if (o.cause) logT(state, ex, `Yeni gelişme: ${o.cause.label}`);
    return ex;
  }
  const th = {
    id: 'th' + state.t + Math.random().toString(36).slice(2, 6), kind, t0: state.t, heat: clamp(o.heat ?? 30, 5, 100),
    cause: o.cause || null, country: o.country || null, party: o.party || null, region: o.region || null, bill: o.bill || null,
    title: o.title || null, summary: o.summary || '', fx: o.fx || null, drift: o.drift ?? null, log: [],
  };
  th.title = threadTitle(state, th);
  logT(state, th, o.summary || (o.cause ? `Başlangıç: ${o.cause.label}` : 'Süreç başladı.'));
  state.threads.push(th);
  addNews(state, { title: `Gündem: ${th.title}`, body: (o.summary || '') + (o.cause ? ` (Kaynak: ${o.cause.label})` : ''), tag: TH[kind].own ? 'siyaset' : ['kur', 'durgunluk', 'hayat'].includes(kind) ? 'ekonomi' : ['diplo', 'sinir', 'savas', 'isyan'].includes(kind) ? 'dünya' : 'toplum', country: th.country || undefined, party: TH[kind].own ? state.playerId : undefined });
  rep?.threads.push({ id: th.id, title: th.title, what: 'new', cause: th.cause?.label, heat: th.heat });
  // en fazla 9 aktif süreç
  if (state.threads.length > 9) {
    const weakest = state.threads.filter(t => t.kind !== 'savas' && t !== th).sort((a, b) => a.heat - b.heat)[0];
    if (weakest) resolveThread(state, weakest, null, true);
  }
  return th;
}

function resolveThread(state, th, rep, silent = false) {
  state.threads = state.threads.filter(t => t !== th);
  th.endT = state.t;
  if (th.kind === 'anayasa' && th.bill) courtDecision(state, th, rep);
  else if (!silent) {
    logT(state, th, 'Süreç kapandı.');
    if (th.kind !== 'savas') addNews(state, { title: `${th.title}: gündemden düştü`, body: 'Konu yatıştı; etkileri bir süre daha hissedilebilir.', tag: 'toplum' });
  }
  state.threadArchive.unshift(th);
  if (state.threadArchive.length > 30) state.threadArchive.length = 30;
  rep?.threads.push({ id: th.id, title: th.title, what: 'end' });
}

function courtDecision(state, th, rep) {
  const b = th.bill;
  const annul = Math.random() < (b.chance ?? 0.3);
  if (annul) {
    for (const [k, d] of Object.entries(b.policy || {})) if (state.policy[k] !== undefined) state.policy[k] = clamp(state.policy[k] - d, 0, 100);
    addNews(state, { title: `Anayasa Mahkemesi "${b.title}" kanununu iptal etti`, body: 'Yüksek mahkeme düzenlemeyi temel hak ve özgürlüklere aykırı buldu.', tag: 'siyaset' });
    if (b.sponsor === state.playerId) { state.cred = clamp(state.cred - 3, 0, 100); state.pc = clamp(state.pc - 5, 0, 100); }
    logT(state, th, 'Kanun iptal edildi.');
    rep?.notes.push(`Yargı denetimi: "${b.title}" iptal edildi.`);
  } else {
    addNews(state, { title: `Anayasa Mahkemesi "${b.title}" kanununu onayladı`, body: 'İptal başvurusu reddedildi; düzenleme yürürlükte kalacak.', tag: 'siyaset' });
    logT(state, th, 'Kanun anayasaya uygun bulundu.');
  }
}

// Meclisten geçen tartışmalı kanunlar yargı denetimine takılabilir
export function courtReview(state, bill, rng = Math.random) {
  const pol = bill.policy || {};
  const restrict = (pol.freedom || 0) <= -10 || (pol.minority || 0) <= -12;
  const sensitive = restrict || Math.abs(pol.religion || 0) >= 15 || Math.abs(pol.minority || 0) >= 15 || bill.special === 'lowerThreshold';
  if (!sensitive || rng() > 0.65) return null;
  const chance = clamp(JUD(state) * (restrict ? 0.9 : 0.35), 0.02, 0.85);
  return spawnThread(state, { kind: 'anayasa', title: `Yargı denetimi: ${bill.title}`, heat: 40, bill: { id: bill.id, title: bill.title, policy: pol, sponsor: bill.sponsor, chance }, cause: { type: 'policy', label: `"${bill.title}" kanunu` }, summary: 'Muhalefet kanunu Anayasa Mahkemesi\'ne taşıdı.' });
}

export function stepThreads(state, rng, rep) {
  for (const th of [...state.threads]) {
    const T = TH[th.kind]; if (!T) { state.threads = state.threads.filter(x => x !== th); continue; }
    const h = th.heat / 100;
    T.fx?.(state, th, h, rep);
    const st0 = stageOf(th);
    const dr = T.drift ? T.drift(state, th) : -4;
    const fatigue = th.kind === 'savas' || th.kind === 'isyan' ? 0 : Math.max(0, state.t - th.t0 - 6) * 0.35; // hareketler zamanla güç kaybeder
    th.heat = clamp(th.heat + (dr > 0 ? dr * D(state).shock : dr) - fatigue + gauss(rng) * 3, 0, 100);
    const st1 = stageOf(th);
    if (st1 > st0) { logT(state, th, `Tırmandı: ${threadStage(th)}`); addNews(state, { title: `${th.title}: ${threadStage(th).toLocaleLowerCase('tr')} aşamasına geçti`, body: '', tag: TH[th.kind].own ? 'siyaset' : 'toplum', country: th.country || undefined }); rep?.threads.push({ id: th.id, title: th.title, what: 'up', heat: th.heat }); }
    else if (st1 < st0 && th.t0 !== state.t) { logT(state, th, `Yatıştı: ${threadStage(th)}`); rep?.threads.push({ id: th.id, title: th.title, what: 'down', heat: th.heat }); }
    T.peak?.(state, th, rng, rep);
    for (const [kind, cond, p] of T.kids || []) {
      if (th.kids?.includes(kind)) continue;
      if (cond(state, th) && rng() < p) {
        th.kids = [...(th.kids || []), kind];
        spawnThread(state, { kind, heat: 30 + th.heat * 0.2, country: th.country, cause: { type: 'thread', id: th.id, label: th.title } }, rep);
        logT(state, th, `Yeni bir süreci tetikledi: ${threadTitle(state, { kind, country: th.country })}`);
      }
    }
    // hükümet başkanına karar anı
    if (T.dilemma && isGovHead(state) && !state.dilemma && th.heat > 58 && (th.lastDil == null || state.t - th.lastDil > 5) && rng() < 0.5) {
      th.lastDil = state.t;
      state.dilemma = { ...JSON.parse(JSON.stringify(T.dilemma)), threadId: th.id, country: th.country || null };
      if (th.country) state.dilemma.title = `${cname(state, th.country)}: ${state.dilemma.title}`;
    }
    if (th.heat <= 3 || (state.t - th.t0) > (T.maxAge || 36) || T.end?.(state, th)) resolveThread(state, th, rep);
  }
  // koşula bağlı yeni süreçler
  for (const [kind, T] of Object.entries(TH)) {
    if (!T.spawn) continue;
    if (T.hurtsGov && kind === 'yolsuzluk' && !state.gov.head) continue;
    const r = T.spawn(state, rng);
    if (!r) continue;
    if (state.threads.some(t => t.kind === kind && (t.country || null) === (r.country || null) && (t.party || null) === (r.party || null))) continue;
    if (state.threadArchive.some(t => t.kind === kind && state.t - t.endT < 4 && (t.country || null) === (r.country || null))) continue;
    if (rng() < r.p * D(state).shock) spawnThread(state, { kind, heat: r.heat, country: r.country, party: r.party, cause: r.cause }, rep);
  }
}

// ───────────────────────── Ay sonu ─────────────────────────
export function newReport(state) {
  const me = playerParty(state);
  return { t: state.t, actions: [], threads: [], pollBy: {}, notes: [], wars: [], poll0: me.poll, appr0: state.approval, funds0: state.funds, unity0: state.unity, cred0: state.cred, market0: state.market };
}

export function monthEnd(state, rng, rep) {
  const me = playerParty(state);
  // gecikmeli etkiler
  const due = state.lagged.filter(l => l.t <= state.t);
  state.lagged = state.lagged.filter(l => l.t > state.t);
  for (const l of due) pollFx(state, l.p, l.d, rep, l.src);
  stepThreads(state, rng, rep);
  HOOKS.stepWars?.(state, rng, rep);
  HOOKS.politicsMonth?.(state, rng, rep);
  HOOKS.fateMonth?.(state, rng, rep);
  HOOKS.audienceMonth?.(state, rng);
  HOOKS.worldMonth?.(state, rng, rep);
  HOOKS.armyMonth?.(state, rng, rep);
  // parti birliği
  const ref = state.elections[0]?.national?.[state.playerId] ?? state.startPoll;
  const ut = 62 + clamp((me.poll - ref) * 2.5, -25, 20) + (inGov(state) ? 6 : 0);
  state.unity = clamp(state.unity + (ut - state.unity) * 0.08, 0, 100);
  // inandırıcılık
  state.cred = clamp(state.cred + (52 - state.cred) * 0.04, 0, 100);
  // örgüt: tabana doğru çekilir; tabanın kendisi anketi izler
  const sh = regionalShares(state);
  for (const rid in state.org) {
    const tgt = clamp((sh[rid]?.[state.playerId] || 0) * 1.6 + 12, 4, 88);
    state.orgBase[rid] = state.orgBase[rid] + (tgt - state.orgBase[rid]) * 0.02;
    state.org[rid] = clamp(state.org[rid] + (state.orgBase[rid] - state.org[rid]) * 0.03, 0, 100);
  }
  // örgüt gideri
  const upkeep = Math.round(orgAvg(state) * 0.25 + (state.pendingCampaign ? 0 : 0));
  state.funds = Math.max(0, state.funds - upkeep);
  if (rep) rep.upkeep = upkeep;
  // piyasa güveni
  const e = state.econ, a = state.sc.economy;
  const tgt = 66 - Math.max(0, e.inflation - a.inflAnchor) * 1.1 - Math.max(0, -e.deficit - 3) * 4 - Math.max(0, e.debt - 75) * 0.25
    + (state.cbIndependent ? 6 : 0) + ((state.policy.monetary ?? 50) - 50) / 6 - (state.polChurn || 0) * 0.6 - (state.wars.length ? 8 : 0) + (state.stability - 55) / 4;
  state.market = clamp(state.market + (tgt - state.market) * 0.18 + gauss(rng) * 1.5, 3, 97);
  state.polChurn = (state.polChurn || 0) * 0.7;
  if (state.market < 45) { e.growth -= (45 - state.market) / 45 * 0.12; e.interest = clamp(e.interest + (45 - state.market) / 45 * 0.4, 0, 120); }
  // yöntem aşınması söner
  for (const k in state.catUse) { state.catUse[k] *= 0.5; if (state.catUse[k] < 0.05) delete state.catUse[k]; }
  state.approval = computeApproval(state);
}

export function closeReport(state, rep) {
  const me = playerParty(state);
  rep.poll1 = me.poll; rep.appr1 = state.approval; rep.funds1 = state.funds;
  rep.unity1 = state.unity; rep.cred1 = state.cred; rep.market1 = state.market;
  const attributed = sum(Object.values(rep.pollBy));
  rep.pollBy['Kamuoyu eğilimi (ekonomi, memnuniyet, rakipler)'] = rep.poll1 - rep.poll0 - attributed;
  state.reports.unshift(rep);
  if (state.reports.length > 6) state.reports.length = 6;
  return rep;
}

// Politika değişikliklerinin inandırıcılık ve piyasa üzerindeki etkisi (U dönüşleri)
export function onPolicyChange(state, key, from, to) {
  state.polHist = state.polHist || {};
  const d = to - from;
  state.polChurn = (state.polChurn || 0) + Math.abs(d) / 6;
  const prev = state.polHist[key];
  if (prev && state.t - prev.t <= 12 && Math.sign(prev.d) !== Math.sign(d) && Math.abs(d) >= 8) {
    state.cred = clamp(state.cred - 3, 0, 100);
    addNews(state, { title: 'Hükümetten U dönüşü', body: 'Kısa süre önce açıklanan karardan geri adım atıldı; muhalefet "plansızlık" eleştirisi yaptı.', tag: 'siyaset' });
  }
  state.polHist[key] = { t: state.t, d };
}

// Seçim sonrası: sonuçlar parti birliğini ve örgütü etkiler
export function afterElection(state, prevShare) {
  const me = playerParty(state);
  const share = state.elections[0]?.national?.[state.playerId] ?? me.poll;
  const d = share - (prevShare ?? share);
  state.unity = clamp(state.unity + clamp(d * 2.5, -20, 15) + (inGov(state) ? 8 : 0), 0, 100);
  if (d < -3) spawnThread(state, { kind: 'parti_ici', heat: 50, cause: { type: 'event', label: `Seçim yenilgisi (${round(d)} puan)` } });
  if (state.gov.head !== state._lastHead) state.govSince = state.t;
  state._lastHead = state.gov.head;
}

// Kurultay / liderlik meydan okuması
export function challengeOdds(state) {
  const me = playerParty(state);
  const ref = state.elections[0]?.national?.[state.playerId] ?? state.startPoll;
  const x = (state.unity - 38) / 9 + (me.poll - ref) * 0.25 + state.pc / 60 + (isGovHead(state) ? 0.8 : 0) - D(state).diff / 15;
  return clamp(1 / (1 + Math.exp(-x)), 0.05, 0.95);
}
export function resolveChallenge(state, choice, rng = Math.random) {
  const me = playerParty(state);
  const th = state.threads.find(t => t.kind === 'parti_ici');
  state.challenge = null;
  if (choice === 'kurultay') {
    const win = rng() < challengeOdds(state);
    if (win) {
      state.unity = clamp(state.unity + 28, 0, 100); applyPollDelta(state, me.id, 0.6);
      if (th) resolveThread(state, th);
      addNews(state, { title: `${me.leader.split(' & ')[0]} kurultaydan güçlenerek çıktı`, body: 'Delegelerin büyük çoğunluğu genel başkana yeniden güvenoyu verdi.', tag: 'siyaset', party: me.id });
      return { win: true };
    }
    if (D(state).gameOver) {
      state.gameOver = { t: state.t, reason: 'Olağanüstü kurultayda genel başkanlığı kaybettiniz.' };
      addNews(state, { title: `${me.short}'de liderlik değişti`, body: `${me.leader.split(' & ')[0]} kurultayda delegelerin desteğini kaybetti.`, tag: 'siyaset', party: me.id });
      return { win: false, over: true };
    }
    state.unity = 50; state.pc = 0; applyPollDelta(state, me.id, -1);
    addNews(state, { title: `${me.short} kurultayı: genel başkan zorlukla koltuğunu korudu`, body: 'Muhalif kanat yönetimde ağırlık kazandı.', tag: 'siyaset', party: me.id });
    return { win: false };
  }
  if (choice === 'uzlas') {
    state.pc = clamp(state.pc - 25, 0, 100); state.unity = clamp(state.unity + 15, 0, 100); state.cred = clamp(state.cred - 4, 0, 100);
    if (th) th.heat = clamp(th.heat - 50, 0, 100);
    addNews(state, { title: `${me.short}'de uzlaşma: muhaliflere yönetimde yer`, body: 'Kurultay talebi geri çekildi.', tag: 'siyaset', party: me.id });
    return { win: true };
  }
  // disiplin
  state.unity = clamp(state.unity - 8, 0, 100); applyPollDelta(state, me.id, -0.6);
  if (th) th.heat = clamp(th.heat - 40, 0, 100);
  if (rng() < 0.3) {
    const loss = Math.min(me.poll * 0.15, 2.5);
    applyPollDelta(state, me.id, -loss, 1); state.others.poll += loss;
    addNews(state, { title: `${me.short}'den kopuş: ihraç edilenler yeni parti kuruyor`, body: `Partiden ayrılan isimler yeni bir hareket başlattı.`, tag: 'siyaset', party: me.id });
    return { win: true, split: true };
  }
  addNews(state, { title: `${me.short} muhalifleri disipline sevk etti`, body: 'Kurultay imzaları "usulsüz" bulundu.', tag: 'siyaset', party: me.id });
  return { win: true };
}

// Yapay zekâya bağlam: gündem özeti
export function threadsSummary(state) {
  return state.threads.map(t => `- ${t.id} | ${t.title} | tür ${t.kind} | aşama: ${threadStage(t)} | ısı ${Math.round(t.heat)}/100${t.cause ? ` | neden: ${t.cause.label}` : ''}${t.log?.length ? ` | son: ${t.log[t.log.length - 1].text}` : ''}`).join('\n') || '(aktif süreç yok)';
}
export function applyThreadFx(state, fx, rep) {
  for (const u of fx?.threadUpdates || []) {
    const th = state.threads.find(t => t.id === u.id);
    if (!th) continue;
    th.heat = clamp(th.heat + clamp(+u.heatDelta || 0, -30, 30), 0, 100);
    if (u.note) logT(state, th, u.note);
  }
  for (const n of fx?.newThreads || []) {
    if (!n?.title && !TH[n?.kind]) continue;
    const kind = THREAD_KINDS.includes(n.kind) && !['savas', 'isyan'].includes(n.kind) ? n.kind : 'ozel';
    const parent = n.causeId ? state.threads.find(t => t.id === n.causeId) : null;
    const country = n.country && state.relations[n.country] !== undefined ? n.country : null;
    if (['diplo', 'sinir'].includes(kind) && !country) continue;
    spawnThread(state, { kind, title: kind === 'ozel' ? n.title : undefined, summary: n.summary, heat: clamp(+n.heat || 30, 10, 75), country, cause: parent ? { type: 'thread', id: parent.id, label: parent.title } : n.cause ? { type: 'event', label: n.cause } : null, fx: n.fx, drift: n.drift }, rep);
  }
}
