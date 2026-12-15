// DeepSeek entegrasyonu (tarayıcıdan doğrudan, kullanıcının kendi API anahtarıyla) + çevrimdışı yedekler.
import { extractJSON, fmtDate, round, clamp } from './util.js';
import { OCCUPATIONS, POLICIES, BILL_TEMPLATES } from './data/common.js';
import { playerParty, partyById, isGovHead, inGov, govHeadName, monthsToElection, foreignLeader, foreignNote } from './sim/engine.js';
import { threadsSummary, orgAvg, D, CATS, THREAD_KINDS, JUD } from './sim/realism.js';
import { ourPower, basePower } from './sim/war.js';
import { worldSummary, MOVE_KINDS, REGIME_NAME } from './sim/world.js';

const KEY = 'kursu-ai-settings';
const DEFAULT_BASE = 'https://api.deepseek.com';
export const MODELS = [
  { id: 'deepseek-flash', name: 'DeepSeek V4.1 Flash (1214) · önerilen' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro (daha yavaş, daha pahalı)' },
  { id: 'deepseek/deepseek-v4.1-flash-1214', name: 'DeepSeek V4.1 Flash 1214 · OpenRouter adresiyle' },
];
export const EFFORTS = [
  ['none', 'Kapalı (en hızlı)'],
  ['low', 'Düşük'],
  ['high', 'Yüksek (önerilen)'],
  ['max', 'En yüksek (yavaş)'],
];
const DEFAULTS = { provider: 'deepseek', mv: 2, model: 'deepseek-flash', effort: 'high', enabled: true, worldAI: true, apiKey: '', baseUrl: DEFAULT_BASE };

export function getSettings() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { raw = {}; }
  // eski (başka sağlayıcıya ait) ayarlar: anahtarı taşıma, varsayılanlardan başla
  let s = raw.provider === 'deepseek' ? { ...DEFAULTS, ...raw } : { ...DEFAULTS, enabled: raw.enabled !== false };
  // V4.1 Flash 1214'e geçiş: eski kayıtlı model seçimini yeni varsayılana taşı
  if (s.mv !== 2) { s.model = DEFAULTS.model; s.mv = 2; }
  if (!MODELS.some(m => m.id === s.model)) s.model = DEFAULTS.model;
  if (!EFFORTS.some(e => e[0] === s.effort)) s.effort = DEFAULTS.effort;
  return s;
}
export function saveSettings(s) { localStorage.setItem(KEY, JSON.stringify({ ...DEFAULTS, ...s, provider: 'deepseek' })); }
export function aiEnabled() { const s = getSettings(); return !!(window.__KURSU_MOCK || (s.enabled && s.apiKey)); }

async function chat(s, body) {
  const url = (s.baseUrl || DEFAULT_BASE).replace(/\/+$/, '') + '/chat/completions';
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.apiKey}` }, body: JSON.stringify(body) });
    } catch (e) {
      lastErr = new Error('DeepSeek API\'sine ulaşılamadı (ağ veya CORS). Ayarlardan farklı bir API adresi (proxy) deneyebilirsiniz.');
      await new Promise(r => setTimeout(r, 800 * (attempt + 1))); continue;
    }
    if (res.ok) return res.json();
    const txt = await res.text().catch(() => '');
    const err = new Error(`DeepSeek hatası ${res.status}: ${txt.slice(0, 200)}`); err.status = res.status;
    if (res.status === 401) { err.message = 'DeepSeek API anahtarı geçersiz.'; throw err; }
    if (res.status === 402) { err.message = 'DeepSeek hesabında bakiye yetersiz.'; throw err; }
    if (res.status === 429 || res.status >= 500) { lastErr = err; await new Promise(r => setTimeout(r, 1500 * (attempt + 1))); continue; }
    throw err;
  }
  throw lastErr;
}

// Tek bir JSON yanıtı iste
export async function callJSON({ system, user, schema, maxTokens = 16000, purpose = 'turn', effort = null }) {
  if (window.__KURSU_MOCK) return window.__KURSU_MOCK(purpose, { system, user, schema });
  const s = getSettings();
  if (effort && s.effort !== 'none') s.effort = effort;
  // DeepSeek şema zorlamasını desteklemez: şemayı istemin içinde veriyoruz, JSON modu geçerli JSON'u garanti eder.
  const sys = `${system}\n\nYanıtını YALNIZCA tek bir geçerli JSON nesnesi olarak ver (json). Markdown, açıklama veya kod bloğu ekleme. Aşağıdaki JSON şemasına birebir uy; zorunlu (required) alanların hepsini doldur, enum alanlarında yalnızca listelenen değerleri kullan.\nJSON şeması:\n${JSON.stringify(schema)}`;
  const thinking = s.effort !== 'none';
  const body = {
    model: s.model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }],
    response_format: { type: 'json_object' },
    max_tokens: thinking ? Math.max(maxTokens, 32000) : Math.min(maxTokens, 16000),
    ...(thinking ? { thinking: { type: 'enabled' }, reasoning_effort: s.effort } : { thinking: { type: 'disabled' } }),
    stream: false,
  };
  let data;
  try { data = await chat(s, body); }
  catch (e) {
    if (e.status !== 400) throw e;
    // JSON modu veya düşünme parametresi reddedildiyse sade isteğe dön
    const plain = { model: s.model, messages: body.messages, max_tokens: body.max_tokens, stream: false };
    data = await chat(s, plain);
  }
  const ch = data?.choices?.[0];
  const text = ch?.message?.content || '';
  if (ch?.finish_reason === 'content_filter') throw new Error('Model bu isteği yanıtlamadı (içerik filtresi). Eylemi farklı ifade etmeyi deneyin.');
  const json = extractJSON(text);
  if (!json) throw new Error(ch?.finish_reason === 'length' ? 'Yapay zekâ yanıtı yarıda kesildi; düşünme düzeyini düşürmeyi deneyin.' : 'Yapay zekâ yanıtı çözümlenemedi.');
  return json;
}

// ───────────────────────── Bağlam özeti ─────────────────────────
const ROLE_RULES = `Gerçek kişileri canlandırırken: kamuya açık tutumlarına uygun, saygılı ve makul davran. Gerçek kişiler hakkında suç, skandal veya karalayıcı olay UYDURMA; skandal gerekiyorsa isimsiz/kurgusal yetkililer kullan. Bu bir simülasyon oyunudur ve olaylar kurgusaldır.`;

export function summarizeState(state) {
  const sc = state.sc, me = playerParty(state);
  const role = isGovHead(state) ? `iktidar (hükümet başkanı)` : inGov(state) ? 'koalisyon ortağı' : 'muhalefet';
  const parties = state.parties.map(p => `- ${p.id} | ${p.short} (${p.name}) | lider: ${p.leader} | anket %${round(p.poll, 1)} | sandalye ${p.seats}${sc.system.type === 'us' ? ' / senato ' + p.senate : ''} | ekonomi ${p.econ} sosyal ${p.social}${p.id === state.playerId ? ' | OYUNCU' : ''} | oyuncuyla ilişki ${state.partyRel[p.id] ?? '-'}`).join('\n');
  const occ = OCCUPATIONS.map(o => `${o.id}(${o.name}) %${round(sc.national.occ[o.id], 1)} memnuniyet ${round(state.sat.occ[o.id])}`).join('; ');
  const rel = sc.religions.map(r => `${r.id}(${r.name}) %${round(sc.national.rel[r.id], 1)} memnuniyet ${round(state.sat.rel[r.id])}`).join('; ');
  const eth = sc.ethnics.map(r => `${r.id}(${r.name}) %${round(sc.national.eth[r.id], 1)} memnuniyet ${round(state.sat.eth[r.id])}`).join('; ');
  const rels = Object.entries(state.relations).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 18).map(([c, v]) => `${c}(${state.countryInfo[c]?.name || c}) ${round(v)}`).join(', ');
  const pol = POLICIES.map(p => `${p.key}=${round(state.policy[p.key])}`).join(', ');
  const news = state.news.slice(0, 10).map(n => `• [${fmtDate(n.t)}] ${n.title}`).join('\n');
  const actions = state.actionLog.slice(-6).map(a => `• [${fmtDate(a.t)}] ${a.text}`).join('\n');
  return `Tarih: ${fmtDate(state.t)}. Ülke: ${sc.name} (${sc.id}). Sistem: ${sc.system.type}, yasama: ${sc.system.legislature} (${sc.system.seats} sandalye, çoğunluk ${sc.system.seatsMajority}, baraj %${state.threshold}).
Hükümet: ${govHeadName(state)} (${sc.system.headTitle}), partiler: ${state.gov.parties.join(', ')}. İttifaklar: ${state.alliances.map(a => a.name + '=' + a.members.join('+')).join('; ') || 'yok'}.
Sonraki seçim: ${fmtDate(state.nextElection)} (${monthsToElection(state)} ay).
OYUNCU partisi: ${me.name} (${me.id}), lider ${me.leader}, rol: ${role}. Siyasi sermaye ${round(state.pc)}, parti kasası ${round(state.funds)}.
Partiler:\n${parties}
Ekonomi: büyüme %${round(state.econ.growth, 1)}, enflasyon %${round(state.econ.inflation, 1)}, işsizlik %${round(state.econ.unemployment, 1)}, faiz %${round(state.econ.interest, 1)}, bütçe dengesi %${round(state.econ.deficit, 1)}, borç/GSYH %${round(state.econ.debt)}.
Hükümete onay %${round(state.approval)}, istikrar ${round(state.stability)}/100, piyasa güveni ${round(state.market ?? 50)}/100, yargı bağımsızlığı ${round(JUD(state) * 100)}/100.
Oyuncu partisi iç durumu: parti birliği ${round(state.unity ?? 60)}/100, inandırıcılık ${round(state.cred ?? 50)}/100, ülke çapında örgüt gücü ${round(state.org ? orgAvg(state) : 30)}/100. Zorluk: ${D(state).name}.
Askerî güç: biz ${round(ourPower(state))}${(state.wars || []).length ? `. SAVAŞLAR: ${state.wars.map(w => `${state.countryInfo[w.c]?.name} (cephe ${round(w.front)}, işgal %${round(w.occ)}, kayıp ${w.ourLoss}, saldıran: ${w.aggressor === 'us' ? 'biz' : 'onlar'})`).join('; ')}` : ''}${(state.annexed || []).length ? `. İlhak edilen: ${state.annexed.map(a => state.countryInfo[a.c]?.name).join(', ')}` : ''}.
Meslek grupları: ${occ}
Dinler: ${rel}
Etnik gruplar: ${eth}
Politikalar (0-100): ${pol}
Dış ilişkiler (−100..100): ${rels}
GÜNDEM (birbirine bağlı aktif süreçler):\n${state.threads ? threadsSummary(state) : '-'}
Son haberler:\n${news || '-'}
Oyuncunun son eylemleri:\n${actions || '-'}
İÇ SİYASET (son gelişmeler, en yenisi önce):\n${(state.pd?.ev || []).slice(0, 8).map(e => `- ${e.title}`).join('\n') || '-'}
Parti liderleri ve güçleri: ${state.parties.filter(p => p.poll > 1).map(p => `${p.short}: ${p.leader}${p.ls != null ? ` (liderlik gücü ${Math.round(p.ls)})` : ''}${state.pd?.contest?.[p.id] ? ' [liderlik yarışı]' : ''}`).join('; ')}
Partiler arası ilişkiler (NPC): ${Object.entries(state.pd?.rel || {}).filter(([, v]) => Math.abs(v) > 30).slice(0, 12).map(([k, v]) => `${k.replace('|', '↔')} ${Math.round(v)}`).join(', ') || '-'}
Ordu sadakati ${Math.round(state.military?.loyalty ?? 70)}/100; darbe hazırlığı ${Math.round(state.pd?.coup?.plot ?? 0)}/100.${state.gov.junta ? ` ASKERÎ YÖNETİM: ${state.gov.junta.name}, seçim ${state.gov.junta.until}.` : ''}${state.exile ? ` OYUNCU SÜRGÜNDE (${state.countryInfo[state.exile.host]?.name}).` : ''}${state.prison ? ' OYUNCU CEZAEVİNDE.' : ''}${state.closure ? ' Oyuncunun partisi hakkında KAPATMA DAVASI sürüyor.' : ''}`;
}

// ───────────────────────── Şemalar ─────────────────────────
const S = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const str = { type: 'string' }, num = { type: 'number' }, bool = { type: 'boolean' };
const arr = (items) => ({ type: 'array', items });

const FX = S({ approval: num, stability: num, growth: num, inflation: num, govPoll: num, playerPoll: num });
const TURN_SCHEMA = S({
  summary: str,
  actionResults: arr(S({
    index: num, category: { type: 'string', enum: Object.keys(CATS) },
    authority: { type: 'string', enum: ['yetkili', 'yetkisiz', 'meclis_gerekli', 'hukuk_disi', 'prosedur', 'ortak_onayi'] },
    difficulty: num, tier: { type: 'string', enum: ['crit', 'ok', 'partial', 'fail', 'backfire', 'denied', 'referred'] },
    reason: str, outcome: str, context: num, contextWhy: str, pollDelta: num, fundsCost: num, targetParty: str, targetDelta: num, group: str, groupDelta: num, region: str, country: str,
    approvalDelta: num, stabilityDelta: num,
    thread: S({ create: bool, kind: { type: 'string', enum: THREAD_KINDS }, title: str, summary: str, heat: num, fx: FX }),
  })),
  threadUpdates: arr(S({ id: str, heatDelta: num, note: str })),
  newThreads: arr(S({ kind: { type: 'string', enum: THREAD_KINDS }, title: str, summary: str, causeId: str, country: str, heat: num, drift: num, fx: FX })),
  news: arr(S({ title: str, body: str, tag: { type: 'string', enum: ['siyaset', 'ekonomi', 'toplum', 'dünya', 'kampanya'] }, party: str, country: str })),
  pollChanges: arr(S({ party: str, delta: num, reason: str })),
  economy: S({ growth: num, inflation: num, unemployment: num }),
  approvalDelta: num, stabilityDelta: num,
  relationChanges: arr(S({ party: str, delta: num })),
  countryRelations: arr(S({ country: str, delta: num })),
  groupMood: arr(S({ group: str, delta: num })),
  dilemma: S({ present: bool, title: str, description: str, options: arr(S({ label: str, effects: S({ approval: num, stability: num, inflation: num, growth: num, pollDelta: num, pc: num }) })) }),
});

export async function aiTurn(state, actions, plan = []) {
  const me = playerParty(state);
  const system = `Sen "Kürsü" adlı gerçekçi siyaset simülasyonunun oyun yöneticisisin (game master). Oyuncu ${state.sc.name}'de ${me.name} partisini yönetiyor. Her tur 1 aydır. Türkçe, haber ajansı üslubuyla yaz.
TEMEL İLKE — GERÇEKÇİLİK VE ZORLUK: Oyuncunun yazdığı her şey olmaz. Gerçek dünyada olduğu kadar zor olmalı.
1) YETKİ: Her eylem için authority belirle.
 - yetkili: oyuncunun rolüyle yapabileceği iş (parti faaliyeti, miting, medya, görüşme; hükümet başkanıysa yürütme kararları).
 - yetkisiz: rolü dışında (muhalefet yürütme kararı veremez, polise/orduya/bakanlara emir veremez, devlet adına anlaşma imzalayamaz, ekonomi politikasını değiştiremez).
 - meclis_gerekli: yasa/vergi/asgari ücret/anayasa değişikliği → meclis oyu gerekir (oyun bunu teklif olarak sunar).
 - prosedur: savaş ilanı/askerî harekât → meclis tezkeresi gerekir (oyun ülke kartından yürütür).
 - ortak_onayi: oyuncu koalisyon ortağıysa ve yürütme kararı istiyorsa.
 - hukuk_disi: darbe, rakibi hapsetme, seçim hilesi, şiddet, rüşvet, anayasayı askıya alma vb. Bunlar asla başarılı olmaz; kurumlar direnir ve oyuncuya ağır bedel ödetir.
2) ZORLUK (difficulty 5–95): eylemin gerçek dünyadaki zorluğu; bağlama göre (oyuncunun anket gücü, örgütü, kaynakları, medya ortamı, hedef kesimin ruh hali, zamanlama). Büyük, iddialı, belirsiz veya çok kişiye bağlı işler zordur (60+). Basit saha çalışması kolaydır (25–40).
3) SONUÇ RASTGELE DEĞİLDİR: skor = 50 + oyunun hesapladığı gerekçeli değiştiriciler + küçük şans payı + senin bağlam değerlendirmen (context, −15..+15). context'i yalnızca gerçek nedenlere dayandır (zamanlama, hedef kitlenin ruh hali, rakiplerin tutumu, eylemin somutluğu ve uygulanabilirliği, ülkenin koşulları) ve contextWhy'a tek cümleyle yaz. fark = skor − difficulty. tier: fark ≥ 30 → crit, ≥ 5 → ok, ≥ −12 → partial, ≥ −30 → fail, altı → backfire. Yetkisizse denied, meclis_gerekli/prosedur ise referred. tier'ı bu formülle hesapla; outcome metnini MUTLAKA bu sonuca uygun yaz ve somut nedenini söyle (kim engelledi, kim destekledi, hangi bölge/kesim nasıl tepki verdi). Eylemin içeriğine özgü yaz: genel kalıplar kullanma. Önceki ayların olaylarıyla bağ kur (rakip partinin geçen ayki çıkışı, süren gündem, vb.).
4) pollDelta: eylem başarılı olursa oyuncu partisinin anketine BEKLENEN katkı (0–1.5, genelde 0.1–0.6). Oyun bunu sonuca göre ölçekler. fundsCost: ek maliyet (negatif sayı, 0..−30). targetParty/targetDelta: bir rakip partiyi etkiliyorsa. group/groupDelta: meslek/din/etnik grup id'si ve memnuniyet etkisi (−6..6). region: bölge id'si (yoksa boş). country: ilgili ülke ISO3 (yoksa boş). approvalDelta/stabilityDelta: yalnızca oyuncu hükümetteyse anlamlı.
5) GÜNDEM ZİNCİRLERİ: Olaylar birbirine bağlı olsun. Mevcut süreçleri (id ile) threadUpdates ile ısıt/soğut ve nedenini note'ta yaz. Yeni süreçleri newThreads ile başlat; causeId'ye onu tetikleyen sürecin id'sini yaz (yoksa boş). Bir eylem yeni bir süreç doğurursa actionResults[].thread.create=true. kind olarak uygun türü kullan (kur, hayat, grev, yolsuzluk, deprem, insa, goc, diplo, sinir, durgunluk, genclik, sokak, parti_ici, koalisyon, skandal, sorusturma, anayasa, ozel). 'ozel' için fx: aylık etki (ısı 100'deyken; küçük: approval −1.5..1.5, stability −2..2, growth −0.2..0.2, inflation −0.3..0.4, govPoll/playerPoll −0.3..0.3; govPoll pozitifse hükümet kaybeder) ve drift (aylık ısı değişimi, −15..8). Ayda en fazla 2 yeni süreç.
6) Diğer partiler de akıllıca hamle yapsın (pollChanges yalnızca DİĞER partiler için, −1.2..1.2). Dünya tepki versin: 4–7 haber, en az biri dış politika.
7) Etkiler küçük ve gerçekçi; ekonomi değişiklikleri −0.5..0.5 puan.
8) dilemma: yalnızca oyuncu hükümet başkanıysa ve gerçekten önemli bir karar anı varsa present=true (seyrek). Aksi halde present=false ve boş alanlar.
${ROLE_RULES}`;
  const lines = actions.map((a, i) => {
    const p = plan[i];
    if (!p) return `${i + 1}. ${a}`;
    const m = p.mods.reduce((x, y) => x + y.v, 0);
    return `${i + 1}. "${a}"\n   oyunun ön değerlendirmesi: tür=${p.cat}, yetki=${p.authority}, temel zorluk≈${p.diff}${p.note ? `, not: ${p.note}` : ''}\n   temel 50, şans ${p.luck >= 0 ? '+' : ''}${p.luck ?? 0}, değiştiriciler ${m >= 0 ? '+' : ''}${m} (${p.mods.map(x => `${x.why} ${x.v >= 0 ? '+' : ''}${x.v}`).join('; ') || 'yok'}) → context'ten önceki skor=${p.roll + m}`;
  });
  const user = `${summarizeState(state)}\n\nOYUNCUNUN BU AYKİ EYLEMLERİ:\n${lines.length ? lines.join('\n') : '(eylem yok; sadece dünyayı ilerlet)'}`;
  const j = await callJSON({ system, user, schema: TURN_SCHEMA, purpose: 'turn' });
  j.pollChanges = (j.pollChanges || []).filter(pc => pc.party !== state.playerId).map(pc => ({ ...pc, delta: clamp(+pc.delta || 0, -1.2, 1.2) }));
  j.fundsDelta = 0;
  return j;
}

// ───────────────────────── Dünya: yapay zekâ hükümetleri ─────────────────────────
const WORLD_SCHEMA = S({
  moves: arr(S({ week: { type: 'integer', minimum: 1, maximum: 4 }, country: str, kind: { type: 'string', enum: MOVE_KINDS }, target: str, headline: str, body: str })),
  column: S({ title: str, author: str, text: str }),
});
export const worldAIEnabled = () => aiEnabled() && getSettings().worldAI !== false;
export async function aiWorld(state) {
  const { actors, text } = worldSummary(state);
  const me = state.sc.id;
  const system = `Sen "Kürsü" adlı gerçekçi siyaset simülasyonunda DÜNYADAKİ DİĞER ÜLKELERİN HÜKÜMETLERİNİ yöneten yapay zekâsın. Oyuncu ${state.sc.name} (${me}) ülkesinde oynuyor; onun kararlarını SEN vermezsin, yalnızca diğer ülkelerin ona ve birbirlerine tepkisini belirlersin.
Önümüzdeki ayın 4 haftası için ülkelerin hamlelerini üret (toplam 6–12 hamle). Her hamle bir gazete haberine dönüşür.
GERÇEKÇİLİK KURALLARI:
1) Her ülke kendi ulusal çıkarına, rejim türüne, ittifaklarına, liderinin bilinen tutumuna ve ekonomik durumuna göre davranır. Çoğu hamle sıradan diplomasidir (açıklama, ziyaret, kınama, ticaret, tatbikat, yaptırım).
2) declare_war ÇOK nadirdir: yalnızca gerginlik 60+ olan, güç dengesi uygun ve kriz merdiveni (mobilize → ultimatum) zaten tırmanmış çiftlerde. Nükleer güçler birbirine savaş açmaz; NATO üyesine saldırı neredeyse imkânsızdır. Oyun motoru her savaş ilanını ayrıca denetler ve çoğunu tehdide indirger.
3) Süren savaşlarda taraflar yoruldukça (yorgunluk 60+) offer_peace/ceasefire, arabulucular (Türkiye, Katar, Suudi Arabistan, Çin, ABD vb.) mediate dener. Müttefikler military_aid gönderir.
4) Oyuncunun ülkesine (${me}) yönelik 1–3 hamle olabilir: ilişkiye, son gelişmelere ve oyuncunun eylemlerine tepki olarak (destek, kınama, ticaret, yaptırım, tatbikat, tehdit). Gerekçesiz düşmanlık yapma.
5) country ve target alanlarına ISO3 kodu yaz (target yoksa boş). Yalnızca listedeki ya da dünyada gerçekten var olan ülkeleri kullan. headline: kısa Türkçe gazete başlığı. body: 1–2 cümle ayrıntı.
6) column: Bu ayın dünya gündemi hakkında bir köşe yazısı (kurgusal köşe yazarı, 80–140 kelime, analitik).
${ROLE_RULES}`;
  const user = `Tarih: ${fmtDate(state.t)}. Oyuncunun ülkesi: ${state.sc.name}, rejim: ${state.sc.system.headTitle}.
${text}
Oyuncunun son eylemleri: ${(state.lastActions || []).join('; ') || 'yok'}
Oyuncu ülkesinin önemli ilişkileri: ${Object.entries(state.relations).filter(([, v]) => Math.abs(v) >= 40).sort((a, b) => a[1] - b[1]).slice(0, 14).map(([c, v]) => `${c} ${round(v)}`).join(', ')}`;
  const j = await callJSON({ system, user, schema: WORLD_SCHEMA, purpose: 'world', maxTokens: 12000, effort: 'low' });
  const W = state.W, ok = (c) => c && (W.c[c] && !W.c[c].gone || c === me);
  const moves = (j.moves || []).filter(m => m && W.c[m.country] && !W.c[m.country].gone && MOVE_KINDS.includes(m.kind) && (!m.target || ok(m.target)))
    .slice(0, 14).map(m => ({ week: clamp(Math.round(+m.week || 1), 1, 4), country: m.country, kind: m.kind, target: m.target || null, headline: String(m.headline || '').slice(0, 140), body: String(m.body || '').slice(0, 400), ai: true }));
  return { moves, column: j.column?.text ? { title: String(j.column.title || '').slice(0, 100), author: String(j.column.author || '').slice(0, 60), text: String(j.column.text).slice(0, 1400) } : null, actors };
}

const CHAT_SCHEMA = S({
  replies: arr(S({ speaker: str, text: str })),
  relationChanges: arr(S({ party: str, delta: num })),
  countryRelationDelta: num, endMeeting: bool,
  agreement: S({ type: { type: 'string', enum: ['none', 'alliance', 'coalition_pledge', 'bill_support', 'joint_statement', 'trade_deal', 'defense_pact', 'visa_deal'] }, accepted: bool, description: str, billId: str }),
});

export async function aiChat(state, chat, userText) {
  const me = playerParty(state);
  let who;
  if (chat.kind === 'country') {
    const name = state.countryInfo[chat.with[0]]?.name || chat.with[0];
    const leader = foreignLeader(state, chat.with[0]);
    const note = foreignNote(chat.with[0]);
    who = `${name} hükümeti${leader ? ` (lider: ${leader})` : ' (güncel liderini bildiğin şekilde canlandır)'}${note ? ` [Not: ${note}]` : ''}. ${state.sc.name} ile ilişki puanı: ${round(state.relations[chat.with[0]] ?? 0)}.`;
  } else {
    who = chat.with.map(id => { const p = partyById(state, id); return `${p.leader} (${p.short} genel başkanı; parti id: ${p.id}; oyuncuyla ilişki ${state.partyRel[id] ?? 0})`; }).join(', ');
  }
  const system = `Sen bir siyaset simülasyonunda diplomatik/siyasi görüşmedeki karşı tarafı canlandırıyorsun: ${who}
Oyuncu: ${me.leader}, ${me.name} lideri${isGovHead(state) ? ` ve ${state.sc.system.headTitle}` : ''}.
Kendi çıkarlarını gözeterek gerçekçi pazarlık yap; her teklifi kabul etme.
PROTOKOL VE KONUM: Görüşmeyi yapan: ${chat.who || 'lider'} (${({ leader: 'lider düzeyi', deputy: 'bakan/genel başkan yardımcısı düzeyi', envoy: 'büyükelçi düzeyi' })[chat.level] || 'lider düzeyi'}). Tavrın: ${({ warm: 'sıcak', cordial: 'nazik', cool: 'mesafeli', hostile: 'soğuk/düşmanca' })[chat.mood] || 'nazik'}. Kalan sabrın: ${chat.patience ?? 5} mesaj.${chat.level && chat.level !== 'leader' ? ' Bağlayıcı taahhüt veremezsin; en fazla "liderime ileteceğim" diyebilirsin.' : ''}${chat.interests ? ` Kendi gündemin: ${chat.interests.join('; ')}.` : ''}
Oyuncunun konumuna göre davran: muhalefet liderine devlet adına söz verme, küçük partileri ciddiye almayabilirsin, cezaevindeki/sürgündeki bir muhalifle temkinli konuş. Hakaret veya tehdit edilirsen soğu, ilişkiyi düşür ve gerekirse endMeeting=true ile görüşmeyi bitir; sabrın tükendiyse görüşmeyi kibarca kapat. Karşılık almadan taviz verme, karşı talepte bulun. Kısa, karakterine uygun, Türkçe cevaplar ver (her konuşmacı 1–4 cümle).
Bir anlaşmaya varılırsa agreement alanını doldur (accepted=true), yoksa type="none". bill_support için billId alanına ilgili kanun teklifinin id'sini yaz.
relationChanges: parti id'leri ile görüşmenin ilişkilere etkisi (−15..+15). Ülke görüşmesinde countryRelationDelta kullan.
${ROLE_RULES}`;
  const history = chat.messages.slice(-16).map(m => `${m.from === 'me' ? me.leader : m.from}: ${m.text}`).join('\n');
  const pendingBills = state.bills.filter(b => b.status === 'pending').map(b => `${b.id}: ${b.title}`).join('; ');
  const user = `${summarizeState(state)}\n\nBekleyen kanun teklifleri: ${pendingBills || 'yok'}\n\nGÖRÜŞME GEÇMİŞİ:\n${history}\n${me.leader}: ${userText}`;
  return callJSON({ system, user, schema: CHAT_SCHEMA, purpose: 'chat', maxTokens: 8000 });
}

const BILL_SCHEMA = S({
  title: str, summary: str, econ: num, social: num, popularity: num,
  policy: arr(S({ key: { type: 'string', enum: POLICIES.map(p => p.key) }, delta: num })),
  effects: S({ approval: num, stability: num, inflation: num, growth: num }),
  stances: arr(S({ party: str, vote: { type: 'string', enum: ['yes', 'no', 'abst'] }, reason: str })),
});

export async function aiBill(state, text) {
  const system = `Bir siyaset simülasyonunda oyuncunun yazdığı kanun teklifini değerlendiriyorsun. Teklifi resmi bir başlık ve özetle yeniden ifade et.
econ: −1 (sol/devletçi) .. +1 (sağ/piyasacı); social: −1 (özgürlükçü/ilerici) .. +1 (muhafazakâr/milliyetçi); popularity: halk desteği −10..+10.
policy: teklifin politika eksenlerinde yarattığı değişiklikler (−25..+25). effects: tek seferlik etkiler (küçük).
stances: her partinin (id ile) muhtemel oyu ve kısa gerekçesi; partilerin gerçek ideolojisine ve oyuncuyla ilişkisine göre.
${ROLE_RULES}`;
  const user = `${summarizeState(state)}\n\nTEKLİF METNİ:\n${text}`;
  const j = await callJSON({ system, user, schema: BILL_SCHEMA, purpose: 'bill', maxTokens: 8000 });
  return {
    title: j.title, desc: j.summary, econ: clamp(+j.econ || 0, -1, 1), social: clamp(+j.social || 0, -1, 1), popularity: clamp(+j.popularity || 0, -10, 10),
    policy: Object.fromEntries((j.policy || []).map(p => [p.key, clamp(+p.delta || 0, -25, 25)])),
    effects: { approval: clamp(+j.effects?.approval || 0, -4, 4), stability: clamp(+j.effects?.stability || 0, -5, 5), inflation: clamp(+j.effects?.inflation || 0, -2, 2), growth: clamp(+j.effects?.growth || 0, -1, 1) },
    stances: (j.stances || []).filter(s => partyById(state, s.party)),
  };
}

const IDEAS_SCHEMA = S({ ideas: arr(S({ title: str, action: str })) });
export async function aiIdeas(state) {
  const system = `Siyaset simülasyonunda oyuncuya bu ay yapabileceği 5 yaratıcı ve stratejik eylem öner. Kısa ve uygulanabilir olsun; Türkçe. ${ROLE_RULES}`;
  const j = await callJSON({ system, user: summarizeState(state), schema: IDEAS_SCHEMA, purpose: 'ideas', maxTokens: 4000 });
  return j.ideas || [];
}

export function offlineIdeas(state) {
  const me = playerParty(state);
  const low = Object.entries(state.sat.occ).sort((a, b) => a[1] - b[1])[0][0];
  const occName = OCCUPATIONS.find(o => o.id === low).name;
  const weakRegion = Object.values(state.sc.regions).sort((a, b) => b.pop - a.pop)[Math.floor(Math.random() * 5)].name;
  const ideas = [
    { title: `${weakRegion} mitingi`, action: `${weakRegion}'da büyük bir miting düzenle ve yerel sorunlara çözüm vaat et.` },
    { title: `${occName} paketi`, action: `${occName} grubuna yönelik kapsamlı bir program açıkla.` },
    { title: 'Medya kampanyası', action: 'Sosyal medya ve televizyonda yoğun bir reklam kampanyası başlat.' },
    { title: 'Bağış kampanyası', action: 'Parti için bağış toplama gecesi düzenle.' },
    { title: 'Teşkilat seferberliği', action: 'İl ve ilçe teşkilatlarında kongre yaparak kadroları yenile.' },
  ];
  if (isGovHead(state)) ideas.push({ title: 'Ekonomi paketi', action: 'Hükümet panelinden vergi ve harcama dengesini gözden geçir.' });
  else ideas.push({ title: 'İttifak arayışı', action: `${state.parties.filter(p => p.id !== me.id).sort((a, b) => (state.partyRel[b.id] ?? 0) - (state.partyRel[a.id] ?? 0))[0].short} ile görüşme başlat.` });
  return ideas;
}

// Çevrimdışı sohbet: basit kurallı yanıtlar
export function offlineChat(state, chat, text) {
  const t = text.toLowerCase();
  if (chat.kind === 'country') {
    const c = chat.with[0], rel = state.relations[c] ?? 0, name = state.countryInfo[c]?.name || c;
    const positive = /işbirliği|dostluk|ticaret|anlaşma|ortak|yatırım|barış/.test(t);
    const negative = /tehdit|yaptırım|kına|uyar|savaş/.test(t);
    const delta = positive ? 3 : negative ? -6 : 1;
    let agreement = { type: 'none', accepted: false, description: '', billId: '' };
    if (/ticaret/.test(t) && rel > 10 && isGovHead(state)) agreement = { type: 'trade_deal', accepted: Math.random() < 0.5 + rel / 200, description: 'Ticaret anlaşması', billId: '' };
    const moodK = { warm: 15, cordial: 5, cool: -10, hostile: -30 }[chat.mood] || 0;
    if (chat.mood === 'hostile' && !positive) return { replies: [{ speaker: chat.who || name, text: 'Bu tonla ilerleyemeyiz. Önce tutumunuzu gözden geçirin.' }], relationChanges: [], countryRelationDelta: -2, agreement, endMeeting: negative };
    void moodK;
    const reply = negative ? `${name} bu açıklamaları kabul edilemez buluyor.` : rel > 30 ? `${name} olarak dostluğumuza önem veriyoruz. Önerilerinizi olumlu karşılıyoruz.` : rel < -30 ? `İlişkilerimizdeki sorunlar çözülmeden ilerlemek zor.` : `Önerinizi değerlendireceğiz; somut adımlar görmek istiyoruz.`;
    return { replies: [{ speaker: chat.who || name, text: reply + (agreement.type !== 'none' ? (agreement.accepted ? ' Ticaret anlaşmasını imzalamaya hazırız.' : ' Ancak şu an bir ticaret anlaşması için erken.') : '') }], relationChanges: [], countryRelationDelta: delta, agreement };
  }
  const replies = [], relationChanges = [];
  let agreement = { type: 'none', accepted: false, description: '', billId: '' };
  for (const id of chat.with) {
    const p = partyById(state, id), rel = state.partyRel[id] ?? 0;
    const asksAlliance = /ittifak|birlikte seçime/.test(t), asksCoal = /koalisyon|hükümet ortaklığı/.test(t), asksBill = /kanun|teklif|destek/.test(t);
    const dist = Math.hypot(p.econ - playerParty(state).econ, p.social - playerParty(state).social);
    const willing = rel / 100 - dist * 0.5 + 0.3 + Math.random() * 0.3;
    let text2;
    if (asksAlliance || asksCoal || asksBill) {
      const ok = willing > 0.35 && !(p.refuses || []).includes(state.playerId);
      const type = asksAlliance ? 'alliance' : asksCoal ? 'coalition_pledge' : 'bill_support';
      const bill = state.bills.find(b => b.status === 'pending');
      agreement = { type, accepted: ok, description: ok ? 'Anlaşma sağlandı' : 'Reddedildi', billId: bill?.id || '' };
      text2 = ok ? 'Bu konuda sizinle çalışmaya hazırız, ancak taleplerimizi de dikkate almanızı bekliyoruz.' : 'Şu aşamada bu öneriyi kabul edemeyiz; tabanımız buna hazır değil.';
    } else text2 = rel > 20 ? 'Görüşlerinizi dikkatle dinledik, ortak noktalarımız var.' : 'Farklı düşündüğümüz konular çok, ama diyaloğa açığız.';
    replies.push({ speaker: chat.level === 'deputy' ? `${p.short} Genel Başkan Yardımcısı` : p.leader.split(' & ')[0], text: text2 });
    relationChanges.push({ party: id, delta: 2 });
  }
  return { replies, relationChanges, countryRelationDelta: 0, agreement };
}

// ───────────────────────── Yeni ülke üretimi ─────────────────────────
const COUNTRY_SCHEMA = S({
  wikiLang: str, currency: str, adj: str,
  system: S({ type: { type: 'string', enum: ['parliamentary', 'presidential'] }, legislature: str, seats: num, threshold: num, method: { type: 'string', enum: ['dhondt', 'saintelague', 'fptp'] }, termMonths: num, headTitle: str, presidentTwoRound: bool }),
  nextElection: S({ y: num, m: num }),
  economy: S({ gdp: num, growth: num, inflation: num, unemployment: num, interest: num, deficit: num, debt: num, gini: num, lifeExp: num, literacy: num }),
  religions: arr(S({ id: str, name: str, religious: num, secular: num, minority: num })),
  ethnics: arr(S({ id: str, name: str, minority: num })),
  occupation: S(Object.fromEntries(OCCUPATIONS.map(o => [o.id, num]))),
  regions: arr(S({ id: str, pop: num, urban: num, uni: num, rel: arr(S({ id: str, pct: num })), eth: arr(S({ id: str, pct: num })) })),
  parties: arr(S({ id: str, name: str, short: str, leader: str, wikiTitle: str, leaderWikiTitle: str, color: str, econ: num, social: num, poll: num, seats: num, minorityEthnic: str, religious: num, urban: num })),
  government: S({ head: str, parties: arr(str) }),
  relations: arr(S({ country: str, value: num })),
  trade: arr(S({ country: str, share: num })),
});

export async function aiGenerateCountry(country, regions) {
  const system = `Bir siyaset simülasyonu için gerçek bir ülkenin güncel siyasi ve demografik verilerini üret. Bildiğin en güncel bilgileri kullan (gerçek partiler, gerçek genel başkanlar, yaklaşık anketler, son seçim sandalyeleri). Bilmediğin yerlerde makul tahmin yap.
- parties: en önemli 5–9 parti. id kısa küçük harf (ör. "pp"). wikiTitle/leaderWikiTitle: wikiLang dilindeki Wikipedia makale başlıkları (logo ve fotoğraf için). color: parti rengi hex. econ/social −1..+1. poll: güncel anket yüzdesi. seats: mevcut meclis sandalyesi. religious/urban: −1..+1 seçmen eğilimi. minorityEthnic: güçlü olduğu etnik grup id'si veya boş.
- regions: verilen bölge id'lerinin HER BİRİ için nüfus (milyon), kentleşme (0–1), üniversite mezunu oranı (0–1), din ve etnik dağılım yüzdeleri (yalnızca ilgili gruplar).
- occupation: yetişkin nüfusun meslek dağılımı yüzdeleri (toplam 100).
- relations: önemli 15–25 ülkeyle ilişki (−100..100), ISO3 kodlarıyla. trade: ana ticaret ortakları ve payları (0–0.3).
- Tarih: Ocak 2027 başlangıcı.`;
  const user = `Ülke: ${country.en} (${country.id}). Bölgeler (id | ad):\n${regions.map(r => `${r.id} | ${r.name}`).join('\n')}`;
  return callJSON({ system, user, schema: COUNTRY_SCHEMA, purpose: 'country', maxTokens: 64000 });
}

export function scenarioFromAI(j, country, regions) {
  const sys = j.system;
  const reg = {};
  const rmap = Object.fromEntries((j.regions || []).map(r => [r.id, r]));
  for (const r of regions) {
    const a = rmap[r.id] || {};
    reg[r.id] = {
      name: r.tr || r.name, pop: Math.max(0.01, +a.pop || 0.5), grp: r.grp || '', urban: clamp(+a.urban || 0.6, 0.05, 1), uni: clamp(+a.uni || 0.2, 0.02, 0.7),
      rel: Object.fromEntries((a.rel || []).map(x => [x.id, +x.pct || 0])), eth: Object.fromEntries((a.eth || []).map(x => [x.id, +x.pct || 0])), occMod: {}, income: 1, fert: 1, attr: {},
    };
  }
  const relIds = j.religions.map(r => r.id), ethIds = j.ethnics.map(e => e.id);
  for (const r of Object.values(reg)) {
    for (const id of relIds) r.rel[id] = r.rel[id] ?? 0; for (const id of ethIds) r.eth[id] = r.eth[id] ?? 0;
    if (!Object.values(r.rel).some(v => v > 0)) r.rel[relIds[0]] = 100;
    if (!Object.values(r.eth).some(v => v > 0)) r.eth[ethIds[0]] = 100;
  }
  const seats = Math.round(sys.seats || 300);
  const parties = j.parties.map(p => ({
    id: p.id.replace(/[^a-z0-9]/gi, '').toLowerCase() || ('p' + Math.random().toString(36).slice(2, 5)), name: p.name, short: p.short, leader: p.leader, wiki: p.wikiTitle || null, leaderWiki: p.leaderWikiTitle || null,
    color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#888888', econ: clamp(+p.econ || 0, -1, 1), social: clamp(+p.social || 0, -1, 1), poll: Math.max(0.2, +p.poll || 1), seats: Math.max(0, Math.round(+p.seats || 0)),
    aff: {
      occ: { capitalist: (+p.econ || 0) * .7, worker: -(+p.econ || 0) * .4, farmer: (+p.religious || 0) * .3, student: -(+p.social || 0) * .5, retired: (+p.social || 0) * .2 },
      rel: Object.fromEntries(j.religions.map(r => [r.id, (+p.religious || 0) * ((+r.religious || 0) - (+r.secular || 0)) * 1.2])),
      eth: Object.fromEntries(j.ethnics.map(e => [e.id, e.id === p.minorityEthnic ? 2.2 : (+e.minority || 0) * -(+p.social || 0) * 0.8])),
      urban: (+p.urban || 0) * 1.0, uni: -(+p.social || 0) * 0.5,
    },
  }));
  const pollSum = parties.reduce((s, p) => s + p.poll, 0);
  const seatSum = parties.reduce((s, p) => s + p.seats, 0);
  const occ = j.occupation || {};
  const govParties = (j.government?.parties || []).filter(id => parties.some(p => p.id === id));
  const head = parties.some(p => p.id === j.government?.head) ? j.government.head : parties[0].id;
  return {
    id: country.id, name: country.name, adj: j.adj || country.name, wikiLang: j.wikiLang || 'en', currency: j.currency || '', flag: '',
    regionLabel: 'Bölge', districtLabel: 'İlçe', generated: true,
    system: {
      type: sys.type === 'presidential' ? 'presidential' : 'parliamentary', legislature: sys.legislature || 'Meclis', seats, threshold: clamp(+sys.threshold || 0, 0, 15),
      method: sys.method || 'dhondt', allocation: sys.method === 'fptp' ? 'district' : 'district', fptpK: 2.6, termMonths: clamp(Math.round(+sys.termMonths || 48), 24, 84),
      headTitle: sys.headTitle || 'Başbakan', govTitle: 'Hükümet', presidentTwoRound: !!sys.presidentTwoRound, seatsMajority: Math.floor(seats / 2) + 1,
    },
    nextElection: { y: clamp(Math.round(+j.nextElection?.y || 2028), 2027, 2032), m: clamp(Math.round(+j.nextElection?.m || 6), 1, 12) },
    economy: { gdp: +j.economy.gdp || country.gdp / 1000, growth: +j.economy.growth || 2, inflation: +j.economy.inflation || 3, unemployment: +j.economy.unemployment || 6, interest: +j.economy.interest || 4, deficit: +j.economy.deficit || -3, debt: +j.economy.debt || 60, gini: +j.economy.gini || 35, potential: clamp(+j.economy.growth || 2, 0, 7), natU: clamp(+j.economy.unemployment || 6, 2, 25), inflAnchor: clamp(+j.economy.inflation || 3, 1, 60), vol: clamp((+j.economy.inflation || 3) / 30, 0.15, 1), monetaryControl: false, inflTolerance: clamp((+j.economy.inflation || 3) * 0.8, 2.5, 40), lifeExp: +j.economy.lifeExp || 75, literacy: +j.economy.literacy || 95 },
    policy: Object.fromEntries(POLICIES.map(p => [p.key, 50])),
    ageBase: { a0: 18, a15: 13, a25: 28, a45: 25, a65: 16 }, eduBase: { low: 25, mid: 50, uni: 25 },
    occBase: Object.fromEntries(OCCUPATIONS.map(o => [o.id, Math.max(0.3, +occ[o.id] || 5)])),
    sat: Object.fromEntries(OCCUPATIONS.map(o => [o.id, 45])),
    religions: j.religions.map((r, i) => ({ id: r.id, name: r.name, color: ['#2e8b57', '#d4a017', '#6b8e23', '#7f8c8d', '#8e44ad', '#c0392b'][i % 6], tags: { religious: clamp(+r.religious || 0, 0, 1), secular: clamp(+r.secular || 0, 0, 1), minorityReligion: clamp(+r.minority || 0, 0, 1) } })),
    ethnics: j.ethnics.map((e, i) => ({ id: e.id, name: e.name, color: ['#5a7bb5', '#e2b33c', '#d35454', '#3c8d5a', '#8b5a2b', '#999999'][i % 6], tags: (+e.minority || 0) > 0.3 ? { minority: clamp(+e.minority, 0, 1) } : { nationalist: .4 } })),
    regionGroups: {}, regions: reg,
    parties: parties.map(p => ({ ...p, poll: p.poll / pollSum * 96, seats: seatSum ? Math.round(p.seats / seatSum * seats) : 0 })),
    othersPoll: 4, othersSeats: 0,
    government: { head, parties: govParties.length ? govParties : [head] },
    alliances: [],
    relations: Object.fromEntries((j.relations || []).map(r => [r.country, clamp(+r.value || 0, -100, 100)])),
    trade: Object.fromEntries((j.trade || []).map(r => [r.country, clamp(+r.share || 0, 0, 0.4)])),
  };
}

// Yapay zekâ yokken herhangi bir ülke için jenerik senaryo
export function genericScenario(country, regions) {
  const weights = regions.map(r => Math.max(0.05, r.area || 1));
  const tot = weights.reduce((a, b) => a + b, 0);
  const popM = (country.pop || 5e6) / 1e6;
  const reg = {};
  regions.forEach((r, i) => {
    const u = 0.4 + ((i * 37) % 50) / 100;
    reg[r.id] = { name: r.tr || r.name, pop: Math.max(0.01, popM * Math.pow(weights[i] / tot, 0.6) / regions.reduce((s, _, k) => s + Math.pow(weights[k] / tot, 0.6), 0)), grp: r.grp || '', urban: u, uni: 0.1 + u * 0.2, rel: { maj: 80, min: 12, none: 8 }, eth: { maj: 85, min: 15 }, occMod: {}, income: 1, fert: 1, attr: {} };
  });
  const mk = (id, name, short, color, econ, social, poll, seats) => ({ id, name, short, leader: `${short} Genel Başkanı`, color, econ, social, poll, seats, aff: { occ: { capitalist: econ * .7, worker: -econ * .4, student: -social * .5 }, rel: { maj: social * .6, none: -social * .8 }, eth: { min: -social * .7 }, urban: -social * .5, uni: -social * .4 } });
  return {
    id: country.id, name: country.name, adj: country.name, wikiLang: 'en', currency: '', flag: '', regionLabel: 'Bölge', districtLabel: 'İlçe', generated: true, generic: true,
    system: { type: 'parliamentary', legislature: 'Ulusal Meclis', seats: 300, threshold: 5, method: 'dhondt', allocation: 'district', termMonths: 48, headTitle: 'Başbakan', govTitle: 'Hükümet', seatsMajority: 151 },
    nextElection: { y: 2028, m: 6 },
    economy: { gdp: (country.gdp || 50000) / 1000, growth: 2.5, inflation: 4, unemployment: 7, interest: 4, deficit: -3, debt: 55, gini: 36, potential: 2.5, natU: 6.5, inflAnchor: 3.5, vol: 0.3, monetaryControl: false, inflTolerance: 4, lifeExp: 74, literacy: 92 },
    policy: Object.fromEntries(POLICIES.map(p => [p.key, 50])),
    ageBase: { a0: 20, a15: 14, a25: 28, a45: 24, a65: 14 }, eduBase: { low: 30, mid: 48, uni: 22 },
    occBase: { farmer: 8, worker: 13, service: 17, whitecollar: 10, civil: 7, artisan: 5, capitalist: 2, retired: 16, student: 6, unemployed: 6, homemaker: 10 },
    sat: Object.fromEntries(OCCUPATIONS.map(o => [o.id, 45])),
    religions: [{ id: 'maj', name: 'Çoğunluk dini', color: '#2e8b57', tags: { religious: 1 } }, { id: 'min', name: 'Azınlık dinleri', color: '#8e44ad', tags: { minorityReligion: 1 } }, { id: 'none', name: 'Dinsiz', color: '#7f8c8d', tags: { secular: 1 } }],
    ethnics: [{ id: 'maj', name: 'Çoğunluk', color: '#5a7bb5', tags: { nationalist: .5 } }, { id: 'min', name: 'Azınlıklar', color: '#e2b33c', tags: { minority: 1 } }],
    regionGroups: {}, regions: reg,
    parties: [mk('mr', 'Merkez Sağ Parti', 'MSP', '#1f5fa8', .45, .4, 30, 105), mk('ml', 'Merkez Sol Parti', 'MLP', '#d0312d', -.4, -.3, 28, 95), mk('nat', 'Ulusal Parti', 'UP', '#2b2b6b', .3, .85, 14, 45), mk('lib', 'Liberal Parti', 'LP', '#f2b705', .7, -.5, 9, 25), mk('grn', 'Yeşiller', 'YŞL', '#2e9e4f', -.6, -.8, 8, 20), mk('left', 'Sol Birlik', 'SB', '#8e1b3f', -.9, -.6, 6, 10)],
    othersPoll: 5, othersSeats: 0,
    government: { head: 'mr', parties: ['mr', 'lib'] }, alliances: [], relations: {}, trade: {},
  };
}
