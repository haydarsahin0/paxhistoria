// Kader: başınıza gelebilecekler — parti kapatma davası, siyasi yasak, yakalama kararı, cezaevi,
// yurtdışına kaçış ve sığınma, sürgünden siyaset, yurda dönüş ve halkı sokağa çağırma.
// Sonuçlar durumdan (yargı bağımsızlığı, basın özgürlüğü, anket, onay, örgüt, ilişkiler) hesaplanır.
import { clamp, round, gauss, fmtDate, ek } from '../util.js';
import { addNews, partyById, playerParty, isGovHead, inGov, applyPollDelta, normalizePolls, monthsToElection } from './engine.js';
import { HOOKS, JUD, spawnThread, appr, stab, govPoll, pollFx, orgAvg } from './realism.js';
import { regimeOf } from './world.js';

const cn = (s, c) => s.countryInfo[c]?.name || c;
const heat = (s, kind) => Math.max(0, ...s.threads.filter(t => t.kind === kind).map(t => t.heat));
const note = (s, title, body, tag = 'siyaset') => { addNews(s, { title, body, tag, party: s.playerId }); s.pd?.ev?.unshift({ t: s.t, title, body, imp: 9, party: s.playerId }); };
const F = (s) => (s.fate = s.fate || {});

// ───────────────────────── Sığınma ─────────────────────────
// Ev sahibi adayları: demokrasiler, hükümetinizle arası bozuk ülkeler, diaspora ve yakınlık.
export function asylumOptions(s) {
  const me = s.sc.id, out = [];
  // devrik iktidar: ilişkiler sizin hükümetinizin kurduğu ilişkilerdir (dostlar kabul eder);
  // muhalefet: hükümetle arası bozuk ülkeler muhalifi kabul etmeye yatkındır
  const mine = s.gov.junta?.prev === s.playerId || s.fate?.ousted;
  for (const [c, rel] of Object.entries(s.relations)) {
    const ci = s.countryInfo[c]; if (!ci || s.W?.c[c]?.gone) continue;
    if ((ci.gdp || 0) < 40000 && !(s.countryInfo[me]?.nb || []).includes(c)) continue;
    const reg = regimeOf(s, c);
    let v = mine ? (reg === 'dem' ? 8 : 4) + rel * 0.45 : (reg === 'dem' ? 26 : reg === 'hyb' ? 0 : -15) - rel * 0.18;
    if (['DEU', 'GBR', 'FRA', 'SWE', 'NLD', 'USA', 'CHE', 'BEL', 'AUT', 'GRC'].includes(c)) v += mine ? 4 : 16;
    if ((s.countryInfo[me]?.nb || []).includes(c)) v += 6; // yakınlık ama iade riski
    if (s.W?.c[c]?.align === 'east' && reg !== 'dem') v -= 8;
    const ext = reg === 'dem' || mine ? 0 : clamp(20 + rel * 0.4, 0, 80); // iade riski: otoriter + hükümetle iyi
    out.push({ c, name: cn(s, c), accept: clamp(Math.round(45 + v), 3, 92), extradite: Math.round(ext) });
  }
  return out.sort((a, b) => (b.accept - b.extradite) - (a.accept - a.extradite)).slice(0, 6);
}
export function seekAsylum(s, c, rng = Math.random) {
  const o = asylumOptions(s).find(x => x.c === c) || { accept: 30, extradite: 30, name: cn(s, c) };
  const ok = o.accept + gauss(rng) * 10 >= 50;
  F(s).warrant = F(s).warrant || s.t;
  if (!ok) {
    note(s, `${o.name} sığınma talebini reddetti`, `${playerParty(s).leader.split(' & ')[0]} havalimanından geri gönderildi; bir sonraki durak belirsiz.`);
    return { ok: false, msg: `${o.name} sığınma talebinizi reddetti. Başka bir ülke deneyin ya da ülkeye dönün.` };
  }
  s.exile = { host: c, t0: s.t, extradite: o.extradite };
  delete s.prison;
  s.relations[c] = clamp((s.relations[c] ?? 0) + 10, -100, 100);
  if (!isGovHead(s)) s.unity = clamp(s.unity - 6, 0, 100);
  note(s, `${playerParty(s).leader.split(' & ')[0]}, ${ek(o.name, 'de')} siyasi sığınma aldı`, `Muhalefet lideri faaliyetlerini sürgünden sürdüreceğini açıkladı. Hükümet ${o.name} yönetimini "suçluları korumakla" suçladı.`);
  return { ok: true, msg: `${ek(o.name, 'de')} sığınma hakkı aldınız. Medya, görüşme ve diplomasi yoluyla siyasete devam edebilirsiniz; saha çalışması yapamazsınız.` };
}

// Yurda dönüş: yakalama kararı hâlâ geçerliyse tutuklanırsınız; ama kalabalık karşılama da olabilir.
export function returnHome(s, rng = Math.random) {
  const f = F(s), me = playerParty(s);
  if (!s.exile) return { ok: false, msg: 'Zaten ülkedesiniz.' };
  const host = s.exile.host;
  delete s.exile;
  const danger = f.warrant != null && !s.gov.junta && (JUD(s) < 0.6 || (s.policy.freedom ?? 50) < 40) && !inGov(s);
  const juntaDanger = !!s.gov.junta;
  if (danger || juntaDanger) {
    const crowd = me.poll * 1.2 + (50 - s.approval) * 0.5 + s.unity * 0.2 + gauss(rng) * 6;
    if (crowd > 55 && !juntaDanger) {
      delete f.warrant;
      applyPollDelta(s, s.playerId, 2, 0.6); normalizePolls(s); govPoll(s, 0.8);
      note(s, 'Havalimanında tarihi karşılama: tutuklama yapılamadı', `Yüz binler havalimanı yolunu doldurdu; yetkililer yakalama kararını uygulamaktan vazgeçti. ${me.leader.split(' & ')[0]} doğrudan mitinge geçti.`);
      return { ok: true, msg: 'Kalabalık karşılama tutuklamayı engelledi. Ülkedesiniz.' };
    }
    imprison(s, 'Yurda dönüşte havalimanında gözaltı', 18);
    return { ok: false, msg: 'Havalimanında gözaltına alındınız. Cezaevindesiniz.' };
  }
  applyPollDelta(s, s.playerId, 1, 0.6); normalizePolls(s);
  note(s, `${me.leader.split(' & ')[0]} sürgünden döndü`, `${cn(s, host)} dönüşü sonrası ilk mitingini düzenledi.`);
  return { ok: true, msg: 'Yurda döndünüz.' };
}

function imprison(s, why, months) {
  const me = playerParty(s);
  s.prison = { t0: s.t, until: s.t + months, why };
  applyPollDelta(s, s.playerId, 0.8, 0.6); normalizePolls(s); // sempati
  s.unity = clamp(s.unity + 4, 0, 100);
  note(s, `${me.leader.split(' & ')[0]} tutuklandı`, `${why}. Partisi "siyasi rehine" diyerek eylem takvimi açıkladı; parti yönetimini genel başkan yardımcıları yürütecek.`);
}

// ───────────────────────── Aylık ─────────────────────────
export function fateMonth(s, rng, rep) {
  const f = F(s), me = playerParty(s);
  const gov = inGov(s);
  // 1) parti kapatma davası
  if (!s.closure && !gov && heat(s, 'sorusturma') >= 80 && !f.closedOnce) {
    s.closure = { t0: s.t, due: s.t + 4 + Math.floor(rng() * 4) };
    note(s, `${me.short} hakkında kapatma davası açıldı`, `Başsavcılık iddianamesinde partinin "anayasal düzene aykırı faaliyetlerin odağı" olduğunu ileri sürdü. Karar ${fmtDate(s.closure.due)} civarında bekleniyor.`);
    rep?.notes?.push('Partiniz hakkında kapatma davası açıldı. İnandırıcılık, yargı bağımsızlığı ve hükümetin tutumu kararı etkileyecek.');
  }
  if (s.closure && s.t >= s.closure.due) {
    const ch = closureOdds(s);
    const closed = ch + gauss(rng) * 0.08 > 0.5;
    delete s.closure;
    if (closed) closePlayerParty(s, rng); else {
      s.cred = clamp(s.cred + 4, 0, 100); applyPollDelta(s, s.playerId, 0.5, 0.6); normalizePolls(s);
      note(s, `Anayasa Mahkemesi ${ek(me.short, 'i')} kapatmadı`, 'Mahkeme hazine yardımının bir kısmının kesilmesine hükmetti ama kapatma talebini reddetti.');
    }
  }
  // NPC partiler: baskı rejimlerinde kapatma
  if ((s.gov.junta || s.pd?.selfCoup || (s.policy.freedom ?? 50) < 28) && rng() < 0.04) {
    const p = s.parties.filter(x => x.id !== s.playerId && !s.gov.parties.includes(x.id) && x.poll > 3 && !x.closedAt).sort((a, b) => (b.social < 0 ? 1 : 0) - (a.social < 0 ? 1 : 0))[0];
    if (p) {
      const old = p.short; p.closedAt = s.t; p.name = `Yeni ${p.name}`; p.short = `Yeni ${p.short}`; p.wiki = null;
      applyPollDelta(s, p.id, -p.poll * 0.12, 0.7); normalizePolls(s);
      note(s, `${old} kapatıldı, yerine "${p.short}" kuruldu`, `Mahkeme kararıyla kapatılan partinin milletvekilleri yeni partide toplandı.`);
    }
  }
  // 2) yakalama kararı
  const hostileRegime = s.gov.junta || s.pd?.selfCoup || JUD(s) < 0.45;
  if (!s.prison && !s.exile && !gov && !s.dilemma && hostileRegime && f.warrant == null && (heat(s, 'sorusturma') >= 85 || (s.gov.junta && s.gov.junta.prev === s.playerId)) && rng() < 0.4) {
    f.warrant = s.t;
    s.dilemma = {
      title: 'Hakkınızda yakalama kararı çıkarıldı', description: `Savcılık "${s.gov.junta ? 'darbe yönetimine karşı kalkışma' : 'anayasal düzeni yıkmaya teşebbüs'}" iddiasıyla yakalama kararı aldı. Polis genel merkezin önünde. Onay %${Math.round(s.approval)}, anketiniz %${round(me.poll)}.`,
      options: [
        { label: 'Teslim ol, mahkemede hesap sor (sempati ↑, cezaevi)', effects: { hook: 'fate', mode: 'surrender' } },
        { label: 'Yurtdışına kaç, siyasi sığınma iste', effects: { hook: 'fate', mode: 'flee' } },
        { label: `Halkı sokağa çağır (anket %${round(me.poll)}, örgüt ${round(orgAvg(s))})`, effects: { hook: 'fate', mode: 'streets' } },
      ],
    };
  }
  // iktidara gelindiyse sürgün/cezaevi biter
  if (gov && (s.exile || s.prison)) {
    const was = s.exile ? 'sürgünden döndü' : 'cezaevinden çıktı';
    delete s.exile; delete s.prison; delete f.warrant;
    note(s, `${me.leader.split(' & ')[0]} ${was}: artık iktidarda`, 'Yeni dönemin ilk icraatı siyasi davaların düşürülmesi oldu.');
  }
  // 3) cezaevi
  if (s.prison) {
    const p = s.prison;
    if (s.t - p.t0 <= 3) pollFx(s, s.playerId, 0.12, rep, 'Cezaevi sempatisi');
    s.funds = Math.max(0, s.funds - 2);
    const amnesty = s.gov.head !== p.head0 && p.head0 !== undefined && !s.gov.junta;
    if (s.t >= p.until || amnesty) {
      delete s.prison; delete f.warrant;
      applyPollDelta(s, s.playerId, 1.2, 0.6); normalizePolls(s);
      note(s, `${me.leader.split(' & ')[0]} tahliye edildi`, amnesty ? 'Yeni yönetimin çıkardığı af kapsamında serbest bırakıldı.' : 'Tutukluluk süresi doldu; cezaevi önünde binler karşıladı.');
    }
    p.head0 = p.head0 ?? s.gov.head;
  }
  // 4) sürgün
  if (s.exile) {
    s.funds = Math.max(0, s.funds - 3);
    for (const rid in s.org || {}) s.org[rid] = clamp(s.org[rid] * 0.985, 0, 100);
    if (!gov) s.relations[s.exile.host] = clamp((s.relations[s.exile.host] ?? 0) - 1, -100, 100);
    // otoriter ev sahibi iade edebilir
    if (s.exile.extradite > 30 && rng() < s.exile.extradite / 1200) {
      const host = cn(s, s.exile.host); delete s.exile;
      imprison(s, `${ek(host, 'den')} iade edildi`, 24);
    }
    if (s.gov.junta == null && f.warrant == null && s.exile && s.t - s.exile.t0 > 2) rep?.notes?.push('Yakalama kararı kalktı: yurda dönebilirsiniz (Hükümet panelinden).');
  }
  // seçimle iktidar değişince yakalama kararı kalkabilir
  if (f.warrant != null && !s.gov.junta && !s.pd?.selfCoup && s.gov.head !== f.warrantHead && f.warrantHead) delete f.warrant;
  if (f.warrant != null) f.warrantHead = f.warrantHead ?? s.gov.head;
  if (s.pendingExile) { const best = asylumOptions(s)[0]; delete s.pendingExile; if (best) seekAsylum(s, best.c, rng); }
}

export function closureOdds(s) {
  const free = s.policy.freedom ?? 50;
  return clamp((1 - JUD(s)) * 0.6 + (free < 35 ? 0.2 : 0) + (s.gov.junta ? 0.3 : 0) + (s.pd?.selfCoup ? 0.2 : 0) - (s.cred - 50) / 200 - (playerParty(s).poll > 20 ? 0.1 : 0), 0.02, 0.95);
}
function closePlayerParty(s, rng) {
  const me = playerParty(s), f = F(s);
  const old = me.short;
  me.name = `Yeni ${me.name}`; me.short = `Yeni ${me.short}`; me.wiki = null;
  applyPollDelta(s, s.playerId, -me.poll * 0.15, 0.8); normalizePolls(s);
  s.funds = Math.round(s.funds * 0.5);
  for (const rid in s.org || {}) s.org[rid] = clamp(s.org[rid] * 0.85, 0, 100);
  s.unity = clamp(s.unity + 5, 0, 100);
  f.ban = s.t + 60; f.closedOnce = true;
  note(s, `${old} kapatıldı: ${me.leader.split(' & ')[0]} için 5 yıl siyasi yasak`, `Anayasa Mahkemesi partiyi kapattı. Milletvekilleri ve teşkilat "${me.short}" çatısı altında yeniden örgütleniyor; mal varlığının yarısı hazineye geçti.`);
  void rng;
}

// Yakalama kararı ikilemi
export function fateChoice(s, mode, rng = Math.random) {
  if (mode === 'surrender') { imprison(s, 'Teslim olduktan sonra tutuklandı', 12 + Math.floor(rng() * 12)); return 'Cezaevindesiniz: sempati dalgası başladı, eylem kapasiteniz kısıtlı.'; }
  if (mode === 'flee') { s.pendingExile = true; return 'Sınırı geçtiniz. Sığınacağınız ülkeyi seçin.'; }
  if (mode === 'streets') {
    const r = streetCall(s, { text: 'Halkı sokağa çağırıyorum' }, rng);
    if (r.tier === 'crit' || r.tier === 'ok') { delete F(s).warrant; return 'Kalabalık genel merkezi korudu; yakalama kararı fiilen uygulanamıyor. ' + r.outcome; }
    imprison(s, 'Eylemlerin dağıtılmasının ardından gözaltına alındı', 18);
    return 'Gösteriler dağıtıldı ve gözaltına alındınız. ' + r.outcome;
  }
  return '';
}

// ───────────────────────── Halkı sokağa çağırma ─────────────────────────
export const STREET_RX = /halkı sokağa|sokağa çağır|sokaklara çağır|meydanlara çağır|genel grev|genel direniş|sivil itaatsizlik|halkı meydan|milyonları sokağa|sokağa dök/;
export function streetCall(s, a, rng = Math.random) {
  const me = playerParty(s), free = s.policy.freedom ?? 50;
  const factors = [
    { v: Math.round(me.poll * 1.1 - 15), why: `Tabanınız (%${round(me.poll)})` },
    { v: Math.round((45 - s.approval) * 0.6), why: `Hükümete onay %${Math.round(s.approval)}` },
    { v: Math.round((s.unity - 55) * 0.2), why: `Parti birliği ${round(s.unity)}` },
    { v: Math.round((orgAvg(s) - 35) * 0.3), why: `Örgüt gücü ${round(orgAvg(s))}` },
    { v: Math.round((free - 50) * 0.2), why: free < 40 ? 'Baskı ortamı, gösteri yasakları' : 'Gösteri hakkı görece serbest' },
    { v: s.gov.junta ? 10 : 0, why: 'Cuntaya karşı öfke' },
    { v: Math.round(Math.max(heat(s, 'hayat'), heat(s, 'sokak'), heat(s, 'anayasa')) / 6), why: 'Biriken toplumsal öfke' },
    { v: s.prison ? 8 : s.exile ? -6 : 0, why: s.prison ? 'Liderin tutukluluğu' : 'Lider sürgünde' },
  ].filter(x => x.v);
  const margin = factors.reduce((x, y) => x + y.v, 0) + gauss(rng) * 6;
  const why = factors.slice().sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 3).map(x => `${x.why} (${x.v > 0 ? '+' : ''}${x.v})`);
  const th = (h) => spawnThread(s, { kind: 'sokak', heat: h, cause: { type: 'action', label: a.text } });
  if (margin >= 25) {
    th(80); govPoll(s, 1.5); stab(s, -8); applyPollDelta(s, s.playerId, 1, 0.6); normalizePolls(s);
    let extra = '';
    if (s.gov.junta) { s.gov.junta.until = Math.min(s.gov.junta.until, s.t + 3); s.nextElection = s.gov.junta.until; extra = ' Cunta geri adım attı: seçimler öne çekildi.'; }
    else if (!inGov(s) && monthsToElection(s) > 6 && margin >= 32) { s.nextElection = s.t + 3; s.campaignNotified = false; extra = ` Hükümet baskıya dayanamadı: erken seçim ${fmtDate(s.nextElection)}.`; }
    note(s, 'Milyonlar sokakta', `${me.short} çağrısıyla ülkenin dört bir yanında meydanlar doldu.${extra}`);
    return { tier: 'crit', why, outcome: `Çağrınız karşılık buldu: milyonlar sokakta.${extra}` };
  }
  if (margin >= 5) { th(55); govPoll(s, 0.6); stab(s, -4); return { tier: 'ok', why, outcome: 'Büyük kentlerde on binler yürüdü; hükümet savunmaya geçti.' }; }
  if (margin >= -12) { th(30); return { tier: 'partial', why, outcome: 'Katılım sınırlı kaldı; çekirdek taban dışında karşılık bulmadı.' }; }
  if (free < 45) {
    spawnThread(s, { kind: 'sorusturma', heat: 55, cause: { type: 'action', label: a.text } });
    applyPollDelta(s, s.playerId, -0.3, 0.6); normalizePolls(s); s.unity = clamp(s.unity - 4, 0, 100);
    return { tier: 'backfire', why, outcome: 'Polis eylemleri sert biçimde dağıttı; yüzlerce gözaltı var ve hakkınızda soruşturma başlatıldı.' };
  }
  applyPollDelta(s, s.playerId, -0.2, 0.6); normalizePolls(s);
  return { tier: 'fail', why, outcome: 'Çağrı karşılık bulmadı; meydanlar boş kaldı ve rakipler bunu kullandı.' };
}

// Sürgün / cezaevi / yasak altında eylem kısıtları (realism.analyze içinden)
export function fateMods(s, cat) {
  const out = [];
  const f = F(s);
  if (s.prison) {
    if (['rally', 'org', 'charity', 'outreach', 'protest', 'talks', 'diplo', 'exec'].includes(cat)) return { block: 'Cezaevindesiniz: bu eylemi parti yönetimi ancak sınırlı biçimde yürütebilir.', mods: [] };
    out.push({ v: -6, why: 'Cezaevinden avukatlar aracılığıyla' });
  }
  if (s.exile) {
    if (['rally', 'org', 'charity', 'outreach', 'protest', 'exec'].includes(cat)) return { block: 'Sürgündesiniz: sahada çalışamazsınız (teşkilat bunu yerel yöneticilerle sınırlı yapar).', mods: [] };
    out.push({ v: -5, why: `Sürgünden (${cn(s, s.exile.host)})` });
  }
  if (f.ban && s.t < f.ban && ['rally', 'media', 'program'].includes(cat)) out.push({ v: -4, why: 'Siyasi yasaklı lider' });
  return { block: null, mods: out };
}

HOOKS.fateMonth = fateMonth;
HOOKS.fateChoice = fateChoice;
HOOKS.streetCall = streetCall;
HOOKS.fateMods = fateMods;
void isGovHead; void appr; void partyById;
