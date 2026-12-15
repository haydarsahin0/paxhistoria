// Görüşme protokolü: kimin sizinle hangi düzeyde konuşacağı konumunuza göre belirlenir.
// Lider kabul edebilir, bakan/genel başkan yardımcısı veya büyükelçi gönderebilir, kibarca erteleyebilir
// ya da açıkça reddedebilir. Görüşme sırasında karşı tarafın sabrı vardır; ayrıca karşı taraf sizden görüşme isteyebilir.
import { clamp, hashStr, mulberry32, pick } from '../util.js';
import { partyById, playerParty, isGovHead, inGov, monthsToElection, addNews } from './engine.js';
import { HOOKS } from './realism.js';
import { blocOf, regimeOf, tensionOf, leaderOf } from './world.js';

const GREAT = ['USA', 'CHN', 'RUS'];
const MAJOR = ['DEU', 'FRA', 'GBR', 'JPN', 'IND', 'SAU', 'BRA'];
const CAP = { USA: 'Washington', CHN: 'Pekin', RUS: 'Moskova', DEU: 'Berlin', FRA: 'Paris', GBR: 'Londra', JPN: 'Tokyo', IND: 'Yeni Delhi', TUR: 'Ankara', IRN: 'Tahran', SAU: 'Riyad', ISR: 'Tel Aviv', UKR: 'Kiev', GRC: 'Atina', ITA: 'Roma', ESP: 'Madrid', POL: 'Varşova', EGY: 'Kahire', QAT: 'Doha', ARE: 'Abu Dabi', AZE: 'Bakü', BRA: 'Brasília', CAN: 'Ottawa', PAK: 'İslamabad' };
const cn = (s, c) => s.countryInfo[c]?.name || c;
const capOf = (s, c) => CAP[c] || cn(s, c);
const ldr = (p) => (p?.leader || '').split(' & ')[0];
const LEVEL_NAME = { leader: 'Lider düzeyi', deputy: 'Bakan / yardımcı düzeyi', envoy: 'Büyükelçi düzeyi', decline: 'Ertelendi', refuse: 'Reddedildi' };
export { LEVEL_NAME };

function A(s) { s.aud = s.aud || { log: {}, invites: [] }; s.aud.invites = s.aud.invites || []; return s.aud; }
const jitter = (s, k) => (mulberry32((hashStr(k) ^ (s.seed + s.t * 977)) >>> 0)() - 0.5) * 10;
const moodOf = (r) => r > 40 ? 'warm' : r > 10 ? 'cordial' : r > -20 ? 'cool' : 'hostile';
export const MOOD_NAME = { warm: 'Sıcak', cordial: 'Nazik', cool: 'Mesafeli', hostile: 'Soğuk / düşmanca' };
const PATIENCE = { warm: 8, cordial: 6, cool: 4, hostile: 3 };

// ───────────────────────── Ülkeler ─────────────────────────
export function countryAudience(s, c, forced = false) {
  const a = A(s), me = s.sc.id;
  const rel = s.relations[c] ?? 0;
  const gov = isGovHead(s), partner = inGov(s) && !gov;
  const f = [];
  const add = (v, why) => { if (v) f.push({ v: Math.round(v), why }); };
  add(rel * 0.6, rel >= 0 ? 'İyi ilişkiler' : 'Kötü ilişkiler');
  if (gov) add(25, `${s.sc.system.headTitle} sıfatıyla görüşme talebi`);
  else if (partner) add(5, 'Koalisyon ortağı');
  else {
    const myPoll = playerParty(s).poll;
    add(myPoll > 18 ? -12 : -26, myPoll > 18 ? 'Muhalefet lideriyle üst düzey görüşme protokolde nadirdir' : 'Küçük bir muhalefet partisi');
    // hükümetle arası bozuk demokrasiler muhalefeti muhatap almaya daha yatkın
    if (rel < -10 && regimeOf(s, c) === 'dem') add(18, `${capOf(s, c)} hükümetinizle arası bozuk olduğu için muhalefeti muhatap almak istiyor`);
    if (myPoll > 25 && monthsToElection(s) <= 8) add(12, 'Seçimi kazanma ihtimaliniz yüksek görülüyor');
  }
  const gdpThem = s.countryInfo[c]?.gdp || 1, gdpUs = s.countryInfo[me]?.gdp || s.econ?.gdp || 1;
  if (GREAT.includes(c) && gdpThem > gdpUs * 3) add(-Math.min(20, Math.log2(gdpThem / gdpUs) * 4), 'Büyük güç: takvimi yoğun, küçük ortaklara mesafeli');
  else if (MAJOR.includes(c) && gdpThem > gdpUs * 2) add(-6, 'Bölgesel/küresel güç');
  if (gdpUs > gdpThem * 3) add(10, 'Ülkeniz onlar için önemli bir ortak');
  if (blocOf(c) && blocOf(c) === blocOf(me)) add(8, 'Aynı ittifak bloğu');
  if (s.treaties.some(t => t.c === c)) add(8, 'Yürürlükte anlaşmalar');
  if ((s.sc.trade?.[c] || 0) > 3) add(6, 'Önemli ticaret ortağı');
  const ten = s.W ? tensionOf(s, me, c) : 0;
  if (ten > 45) add(-(ten - 45) * 0.5, `Gerginlik yüksek (${Math.round(ten)})`);
  if (s.W?.sanc?.some(x => x.by === c && x.on === me)) add(-15, 'Ülkenize yaptırım uyguluyor');
  if (s.wars.some(w => w.c === c)) add(-200, 'Savaş hâlindesiniz: doğrudan temas ancak arabulucuyla');
  if (s.gov.junta && regimeOf(s, c) === 'dem') add(-30, 'Askerî yönetimle meşruiyet kaygısı');
  if (s.pd?.selfCoup && regimeOf(s, c) === 'dem') add(-20, 'Olağanüstü yönetim nedeniyle mesafe');
  if (s.exile) add(s.exile.host === c ? 20 : -10, s.exile.host === c ? 'Ev sahibi ülke' : 'Sürgündeki bir muhalif');
  const L = a.log['c:' + c];
  if (L && s.t - L.t < 2 && L.level === 'leader') add(-15, 'Kısa süre önce görüştünüz');
  if (L?.pre) add(10, 'Ön mutabakat masada');
  if (s.W?.c[c]?.elec === s.t || s.W?.c[c]?.elec === s.t + 1) add(-10, 'Seçim takvimi nedeniyle temkinli');
  const score = f.reduce((x, y) => x + y.v, 0) + jitter(s, 'c' + c);
  if (L?.until && s.t < L.until && !forced) return finish(s, { level: 'refuse', score, f, who: capOf(s, c), reason: `${capOf(s, c)} son reddinin ardından yeni bir talebe ${L.until - s.t} ay boyunca yanıt vermeyecek.`, mood: 'hostile', key: 'c:' + c, repeat: true });
  let level = forced ? 'leader' : score >= 25 ? 'leader' : score >= 5 ? (gov ? 'leader' : 'deputy') : score >= -15 ? 'envoy' : score >= -35 ? 'decline' : 'refuse';
  const lead = leaderOf(s, c);
  const who = level === 'leader' ? (lead || `${cn(s, c)} lideri`) : level === 'deputy' ? `${cn(s, c)} Dışişleri Bakanı` : level === 'envoy' ? `${cn(s, c)} Büyükelçisi` : capOf(s, c);
  const neg = f.filter(x => x.v < 0).sort((x, y) => x.v - y.v)[0], pos = f.filter(x => x.v > 0).sort((x, y) => y.v - x.v)[0];
  const reason = level === 'refuse' ? `${capOf(s, c)} görüşme talebini reddetti. Gerekçe: ${neg?.why || 'ilişkilerin durumu'}.`
    : level === 'decline' ? `${capOf(s, c)} kibar bir notayla "takvimin şu an uygun olmadığını" bildirdi. Kulislere göre asıl neden: ${lc(neg?.why || 'ilişkilerin durumu')}.`
    : level === 'envoy' ? `${capOf(s, c)} görüşmeyi büyükelçi düzeyinde tutmayı tercih etti (${lc(neg?.why || 'protokol')}). Büyükelçi bağlayıcı taahhüt veremez.`
    : level === 'deputy' ? `${lead || 'Lider'} yerine Dışişleri Bakanı görüşecek (${lc(neg?.why || 'protokol')}). Anlaşmalar liderin onayına sunulur.`
    : `${lead || 'Lider'} görüşmeyi kabul etti${pos ? ` (${lc(pos.why)})` : ''}.`;
  return finish(s, { level, score, f, who, reason, mood: moodOf(rel + (level === 'leader' ? 5 : 0)), key: 'c:' + c, interests: interestsOf(s, c) });
}
const lc = (x) => x.charAt(0).toLocaleLowerCase('tr') + x.slice(1);

function interestsOf(s, c) {
  const me = s.sc.id, out = [];
  if (s.W?.sanc?.some(x => x.by === me && x.on === c)) out.push('üzerlerindeki yaptırımların kaldırılması');
  if (s.W?.sanc?.some(x => x.by === c && x.on === me)) out.push('yaptırımların koşulları (karşılık beklerler)');
  if ((s.sc.trade?.[c] || 0) > 2) out.push('ticaret hacmi ve gümrük');
  if (s.W && tensionOf(s, me, c) > 40) out.push('sınır/bölge gerginliğinin yatıştırılması, ama kendi şartlarıyla');
  const w = s.W?.wars.find(x => x.kind === 'inter' && (x.a === c || x.b === c));
  if (w) out.push(`yürüttükleri savaşta (${cn(s, w.a === c ? w.b : w.a)}) destek veya tarafsızlık`);
  if (blocOf(c) === 'NATO' && blocOf(me) === 'NATO') out.push('ittifak yükümlülükleri ve savunma harcaması');
  if (!out.length) out.push('ekonomik işbirliği, yatırım, bölgesel istikrar');
  return out;
}

// ───────────────────────── Partiler ─────────────────────────
export function partyAudience(s, pid, forced = false) {
  const a = A(s), p = partyById(s, pid), me = playerParty(s);
  const rel = s.partyRel[pid] ?? 0;
  const f = [];
  const add = (v, why) => { if (v) f.push({ v: Math.round(v), why }); };
  add(rel * 0.8, rel >= 0 ? 'İlişkiler iyi' : 'İlişkiler gergin');
  if (isGovHead(s)) add(25, `${s.sc.system.headTitle} davetine hayır demek zor`);
  if (inGov(s) && inGov(s, pid)) add(15, 'Hükümet ortağı');
  if ((p.refuses || []).includes(s.playerId) || (me.refuses || []).includes(pid)) add(-40, 'Sizinle aynı masaya oturmama ilkesi var');
  if (p.poll > me.poll * 3 && me.poll < 5) add(-15, `${p.short} küçük bir partiyi muhatap almakta isteksiz`);
  if (monthsToElection(s) <= 4 && rel < 10) add(-10, 'Seçim kampanyasında rakiple fotoğraf vermek istemiyor');
  if (s.pd?.offer?.party === pid) add(30, 'Zaten sizinle görüşmek istiyordu');
  if (s.pd?.contest?.[pid]) add(-30, 'Parti içi liderlik yarışı sürüyor');
  if (s.exile) add(-12, 'Sürgündesiniz: görüşme ancak çevrim içi');
  if (s.prison) add(-20, 'Cezaevindesiniz: yalnızca avukatlar aracılığıyla');
  const L = a.log['p:' + pid];
  if (L && s.t - L.t < 1 && L.level === 'leader') add(-12, 'Bu ay zaten görüştünüz');
  const score = f.reduce((x, y) => x + y.v, 0) + jitter(s, 'p' + pid);
  if (L?.until && s.t < L.until && !forced) return finish(s, { level: 'refuse', score, f, who: p.short, reason: `${p.short} geçen reddin ardından talebinize yanıt vermedi.`, mood: 'hostile', key: 'p:' + pid, repeat: true });
  const level = forced ? 'leader' : score >= 0 ? 'leader' : score >= -25 ? 'deputy' : score >= -50 ? 'decline' : 'refuse';
  const neg = f.filter(x => x.v < 0).sort((x, y) => x.v - y.v)[0];
  const who = level === 'leader' ? ldr(p) : `${p.short} Genel Başkan Yardımcısı`;
  const reason = level === 'refuse' ? `${ldr(p)} görüşme talebinizi kamuoyu önünde reddetti: "${pick(Math.random, ['Bu zihniyetle aynı masaya oturmayız.', 'Görüşecek bir şeyimiz yok.', 'Önce yaptıklarınızın hesabını verin.'])}" (${lc(neg?.why || 'ilişkiler')})`
    : level === 'decline' ? `${p.short} "yoğun program" gerekçesiyle görüşmeyi erteledi. Asıl neden: ${lc(neg?.why || 'ilişkiler')}.`
    : level === 'deputy' ? `${ldr(p)} görüşmeye bizzat katılmıyor; genel başkan yardımcısını gönderdi (${lc(neg?.why || 'protokol')}). Verilen sözler parti yönetiminin onayına tabi.`
    : `${ldr(p)} görüşmeyi kabul etti.`;
  return finish(s, { level, score, f, who, reason, mood: moodOf(rel), key: 'p:' + pid, party: pid });
}

function finish(s, r) {
  r.patience = r.level === 'envoy' ? 3 : (PATIENCE[r.mood] || 4) + (r.level === 'deputy' ? 1 : 0);
  return r;
}

// Talep sonucu kaydedilir: ret → bir süre yeni talep yanıtsız kalır; ısrar ilişkiyi bozar.
export function recordAudience(s, r) {
  const a = A(s), L = a.log[r.key] || {};
  if (r.repeat) {
    if (r.key.startsWith('c:')) s.relations[r.key.slice(2)] = clamp((s.relations[r.key.slice(2)] ?? 0) - 2, -100, 100);
    else s.partyRel[r.key.slice(2)] = clamp((s.partyRel[r.key.slice(2)] ?? 0) - 2, -100, 100);
    return;
  }
  a.log[r.key] = { ...L, t: s.t, level: r.level, until: r.level === 'refuse' ? s.t + 3 : r.level === 'decline' ? s.t + 1 : null };
  if (r.level === 'refuse' && r.key.startsWith('c:')) addNews(s, { title: `${r.who}, görüşme talebini reddetti`, body: r.reason, tag: 'dünya', country: r.key.slice(2) });
  if (r.level === 'refuse' && r.key.startsWith('p:')) addNews(s, { title: r.reason.split(':')[0], body: r.reason, tag: 'siyaset', party: r.key.slice(2) });
}
export function notePreDeal(s, key) { const a = A(s); a.log[key] = { ...(a.log[key] || {}), pre: true }; }

// Görüşme sırasında sabır: hakaret/tehdit sabrı hızla tüketir.
const RUDE = /tehdit|aptal|hain|yalancı|haddini|pişman ederiz|sonunuz|savaş açarız|bedel ödersiniz|terörist|faşist/;
export function patienceTick(s, chat, text) {
  if (chat.patience == null) return null;
  const rude = RUDE.test(text.toLocaleLowerCase('tr'));
  chat.patience -= rude ? 2 : 1;
  if (rude) {
    if (chat.kind === 'country') s.relations[chat.with[0]] = clamp((s.relations[chat.with[0]] ?? 0) - 4, -100, 100);
    else for (const id of chat.with) s.partyRel[id] = clamp((s.partyRel[id] ?? 0) - 4, -100, 100);
  }
  return { rude, left: chat.patience };
}

// ───────────────────────── Gelen görüşme talepleri ─────────────────────────
export function audienceMonth(s, rng) {
  const a = A(s), me = s.sc.id;
  a.invites = a.invites.filter(i => i.exp >= s.t);
  if (a.invites.length >= 2 || rng() > 0.45) return;
  const c = [];
  const gov = isGovHead(s);
  for (const [id, rel] of Object.entries(s.relations)) {
    if (s.W?.c[id]?.gone) continue;
    const big = (s.countryInfo[id]?.gdp || 0) > 150000 || (s.countryInfo[me]?.nb || []).includes(id);
    if (!big) continue;
    if (gov && rel > 45 && !s.treaties.some(t => t.c === id && t.type === 'trade')) c.push({ w: 1, kind: 'country', with: [id], topic: 'Ticaret ve yatırım anlaşması önermek istiyor' });
    if (gov && s.W && tensionOf(s, me, id) > 55) c.push({ w: 1.5, kind: 'country', with: [id], topic: 'Artan gerginliği doğrudan konuşmak istiyor (tehdit de içerebilir)' });
    if (gov && s.wars.some(w => w.c === id && w.wb > 55)) c.push({ w: 3, kind: 'country', with: [id], topic: 'Ateşkes şartlarını görüşmek istiyor' });
    if (!gov && rel < -15 && s.countryInfo[id] && (playerParty(s).poll > 20) && ['USA', 'DEU', 'FRA', 'GBR', 'SWE', 'NLD'].includes(id)) c.push({ w: 0.6, kind: 'country', with: [id], topic: 'Muhalefet lideri olarak görüşlerinizi almak istiyor' });
    if (s.exile && id === s.exile.host) c.push({ w: 0.8, kind: 'country', with: [id], topic: 'Sürgündeki faaliyetlerinizin sınırlarını konuşmak istiyor' });
  }
  for (const p of s.parties) {
    if (p.id === s.playerId) continue;
    if (s.pd?.offer?.party === p.id) c.push({ w: 2, kind: 'party', with: [p.id], topic: 'İttifak ve ortak seçim stratejisi önermek istiyor' });
    if (isGovHead(s) && s.sc.system.type === 'parliamentary' && s.gov.parties.includes(p.id) && (s.partyRel[p.id] ?? 0) < -10) c.push({ w: 1.5, kind: 'party', with: [p.id], topic: 'Koalisyondaki rahatsızlıklarını iletmek istiyor (talepleri var)' });
    const bill = s.bills.find(b => b.status === 'pending' && b.sponsor === s.playerId);
    if (bill && (s.partyRel[p.id] ?? 0) > 0 && p.seats > 0) c.push({ w: 0.7, kind: 'party', with: [p.id], topic: `"${bill.title}" teklifine destek için pazarlık yapmak istiyor` });
  }
  const fresh = c.filter(x => !a.invites.some(i => i.with[0] === x.with[0]));
  if (!fresh.length) return;
  const tot = fresh.reduce((x, y) => x + y.w, 0); let r = rng() * tot, k = 0;
  while (k < fresh.length - 1 && (r -= fresh[k].w) > 0) k++;
  const inv = fresh[k];
  a.invites.push({ id: 'i' + s.t + inv.with[0], ...inv, t: s.t, exp: s.t + 2 });
}
export function declineInvite(s, id) {
  const a = A(s), i = a.invites.find(x => x.id === id); if (!i) return;
  a.invites = a.invites.filter(x => x !== i);
  if (i.kind === 'country') s.relations[i.with[0]] = clamp((s.relations[i.with[0]] ?? 0) - 4, -100, 100);
  else s.partyRel[i.with[0]] = clamp((s.partyRel[i.with[0]] ?? 0) - 4, -100, 100);
}
export function takeInvite(s, id) { const a = A(s), i = a.invites.find(x => x.id === id); a.invites = a.invites.filter(x => x !== i); return i; }

HOOKS.audienceMonth = audienceMonth;
