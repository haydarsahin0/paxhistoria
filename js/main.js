// Kürsü — ana arayüz
import { $, $$, ek, esc, fmt, fmtInt, pct, signed, fmtDate, clamp, sum, round, debounce, hashColor, MONTHS } from './util.js';
import { OCCUPATIONS, OCC, POLICIES, POLICY, BILL_TEMPLATES, DIPLO_ACTIONS } from './data/common.js';
import buildTR from './data/tr.js';
import buildDE from './data/de.js';
import buildGB from './data/gb.js';
import buildUS from './data/us.js';
import * as E from './sim/engine.js';
import * as AI from './ai.js';
import * as R from './sim/realism.js';
import * as W from './sim/war.js';
import * as WD from './sim/world.js';
import * as AR from './sim/army.js';
import * as PO from './sim/politics.js';
import * as AU from './sim/audience.js';
import * as FA from './sim/fate.js';
import { GameMap, RAMP, APPROVAL_RAMP } from './ui/map.js';
import { hemicycle, donut, legend, bars, satColor, lineChart, compass, gauge } from './ui/charts.js';
import { hydrate, partyLogo, leaderPhoto, badge } from './logos.js';
import { ic, EMBLEM, flagImg } from './ui/icons.js';

const CURATED = { TUR: buildTR, DEU: buildDE, GBR: buildGB, USA: buildUS };
const SAVE_KEY = 'kursu-save-v3';
const PANEL_NO = { actions: '01', chats: '02', government: '03', parliament: '04', people: '05', economy: '06', diplomacy: '07', parties: '08', news: '09', agenda: '10', army: '11' };

let world = null, map = null, state = null;
const ui = { panel: null, sel: null, chatId: null, busy: false, peopleScope: null, billDraft: null };

// ───────────────────────── yardımcılar ─────────────────────────
function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.innerHTML = msg;
  $('#toasts').appendChild(t);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  setTimeout(() => t.remove(), 4600);
}
function openModal(html, { wide = false, onClose = null, cls = '' } = {}) {
  const m = $('#modal');
  $('#toasts').innerHTML = '';
  m.innerHTML = `<div class="box ${wide ? 'wide' : ''} ${cls}">${html}</div>`;
  m.classList.remove('hidden');
  m._onClose = onClose;
  hydrate(m);
  return m;
}
const mhead = (kicker, title, extra = '') => `<header>${kicker ? `<div class="kicker">${kicker}</div>` : ''}<h2>${title}</h2>${extra}</header>`;
function closeModal() { const m = $('#modal'); m.classList.add('hidden'); m.innerHTML = ''; m._onClose?.(); }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { console.warn('Kayıt başarısız', e); } }
const P = (id) => E.partyById(state, id);
const me = () => E.playerParty(state);
const leaderName = (p) => (p.leader || '').split(' & ')[0];
const roleText = () => E.isGovHead(state) ? `İktidar · ${state.sc.system.headTitle}` : E.inGov(state) ? 'Koalisyon ortağı' : 'Muhalefet';
let _iso2 = null;
const iso2Of = (a3) => { if (!_iso2 && world) _iso2 = Object.fromEntries(world.countries.map(c => [c.id, c.iso2])); return _iso2?.[a3]; };
const flagOf = (a3, w = 26) => flagImg(iso2Of(a3), w);
const today = () => { const d = new Date(); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

// ───────────────────────── açılış ─────────────────────────
async function boot() {
  $('#brand').innerHTML = `${EMBLEM}<div><b>KÜRSÜ</b><i>SİYASET · DEVLET · HALK</i></div>`;
  $$('[data-ic]').forEach(el => el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic, el.closest('#dock') ? 22 : 18)));
  world = await fetch('assets/world.json').then(r => r.json());
  map = new GameMap($('#map'), { onSelect: onMapSelect, onHover });
  map.setWorld(world);
  map.insets = () => {
    const mob = innerWidth < 820, sh = $('#sheet');
    const l = !mob && sh && !sh.classList.contains('hidden') ? sh.getBoundingClientRect().right + 10 : 20;
    return { l, r: mob || $('#status').classList.contains('collapsed') ? 20 : 334, t: 70, b: mob ? 150 : 110 };
  };
  map.focusWorld();
  bindChrome();
  $('#loading').remove();
  const saved = localStorage.getItem(SAVE_KEY);
  if (saved) {
    try {
      const s = JSON.parse(saved);
      if (s.v >= 3 && s.v <= E.SAVE_VERSION) return startScreen(s);
    } catch { /* bozuk kayıt */ }
  }
  startScreen(null);
}

function startScreen(saved) {
  const cards = Object.entries(CURATED).map(([id, fn]) => {
    const sc = fn();
    return `<button class="country-card" data-c="${id}">${flagImg(iso2Of(id), 48)}<b>${esc(sc.name)}</b><span class="meta">${sc.parties.length} gerçek parti · ${Object.keys(sc.regions).length} ${esc(sc.regionLabel.toLowerCase())}<br>${esc(sc.system.legislature)} · ${sc.system.seats} sandalye<br>${esc(sc.districtLabel.toLowerCase())} düzeyinde harita</span></button>`;
  }).join('');
  const sp = saved?.parties.find(p => p.id === saved.playerId);
  ui.modalLocked = true;
  openModal(`<div class="masthead"><div class="top"><span>Sayı 1</span><span>${today()}</span><span>Fiyatı: 1 oy</span></div>
    ${EMBLEM}<h1>KÜRSÜ</h1><div class="sub">Halkın iradesi, sizin kararlarınız — gerçek partilerle siyaset ve devlet yönetimi simülasyonu</div></div>
  <div class="content">
    ${saved ? `<div class="saved-card">${flagImg(iso2Of(saved.sc.id), 36)}<div class="grow"><div class="mono small muted">KAYITLI DOSYA</div><b style="font-family:var(--display);font-size:18px">${esc(saved.sc.name)} — ${esc(sp?.name || '')}</b><div class="small muted">${fmtDate(saved.t)}</div></div><button class="btn primary" id="contBtn">Dosyayı aç ${ic('right', 16)}</button></div>` : ''}
    <div class="section-t">Ülkeni seç</div>
    <div class="country-grid">${cards}<button class="country-card" data-c="other"><span class="globe-ic">${ic('globe', 22)}</span><b>Başka bir ülke</b><span class="meta">Dünyadaki herhangi bir ülke.<br>Gerçek partiler ve liderler<br>yapay zekâ ile derlenir.</span></button></div>
    <div class="disclaimer">Gerçek siyasetçiler ve partiler kurgusal bir simülasyonda yer alır; oyunda yaşanan olaylar gerçek değildir. Anket ve lider bilgileri yaklaşık 2026 ortası verileridir.</div>
  </div>`, { wide: true });
  $('#contBtn')?.addEventListener('click', () => { ui.modalLocked = false; closeModal(); loadGame(saved); });
  $$('.country-card').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.c;
    if (id === 'other') return pickOtherCountry();
    choosePartyScreen(CURATED[id](), id);
  }));
}

function pickOtherCountry() {
  const list = world.countries.filter(c => c.pop > 300000 && !CURATED[c.id]).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  openModal(`${mhead('Dosya seçimi', 'Bir ülke seç')}<div class="content">
    <input id="cSearch" placeholder="Ülke ara…" autofocus>
    <div class="col" id="cList" style="max-height:50vh;overflow:auto;gap:0"></div>
    <div class="note ${AI.aiEnabled() ? '' : 'red'}">${AI.aiEnabled() ? 'Yapay zekâ bu ülkenin gerçek partilerini, liderlerini ve demografisini derleyecek.' : 'Yapay zekâ kapalı: bu ülke jenerik partilerle oynanır. Gerçek partiler için sağ üstteki ayarlardan DeepSeek API anahtarı ekleyin.'}</div>
  </div><footer><button class="btn" id="backBtn">${ic('left', 15)} Geri</button></footer>`);
  const render = (q = '') => {
    $('#cList').innerHTML = list.filter(c => c.name.toLowerCase().includes(q.toLowerCase()) || c.en.toLowerCase().includes(q.toLowerCase())).slice(0, 80)
      .map(c => `<div class="list-item" data-c="${c.id}">${flagImg(c.iso2, 30)}<div class="grow"><div class="ttl">${esc(c.name)}</div><div class="sub">${fmt(c.pop / 1e6, 1)} milyon · ${esc(c.cont)}</div></div>${ic('right', 16, 'arrow')}</div>`).join('');
    $$('#cList .list-item').forEach(li => li.addEventListener('click', () => prepareOtherCountry(world.countries.find(c => c.id === li.dataset.c))));
  };
  render();
  $('#cSearch').addEventListener('input', (e) => render(e.target.value));
  $('#backBtn').addEventListener('click', () => startScreen(null));
}

async function prepareOtherCountry(country) {
  openModal(`<div class="content" style="padding:44px;text-align:center"><div style="font-family:var(--display);font-size:24px;font-weight:700">${esc(country.name)}</div><div class="mono small muted" style="margin:6px 0 14px">DOSYA HAZIRLANIYOR <span class="spinner"></span></div><p class="muted small">Bölge sınırları yükleniyor${AI.aiEnabled() ? '; yapay zekâ partileri, liderleri ve demografiyi derliyor (1–2 dk sürebilir)' : ''}.</p></div>`);
  const a1 = await fetch(`assets/admin1/${country.id}.json`).then(r => r.ok ? r.json() : { regions: [] }).catch(() => ({ regions: [] }));
  let regions = a1.regions.map(r => ({ id: r.id, name: r.name, tr: r.tr, grp: r.grp, area: areaFromD(r.d) }));
  if (!regions.length) regions = [{ id: country.id + '-1', name: country.name, area: 1 }];
  let sc;
  if (AI.aiEnabled()) {
    try { sc = AI.scenarioFromAI(await AI.aiGenerateCountry(country, regions), country, regions); }
    catch (e) { console.error(e); toast('Yapay zekâ ülke verisi üretemedi: ' + esc(e.message) + ' — jenerik senaryo kullanılıyor.', 'bad'); }
  }
  if (!sc) sc = AI.genericScenario(country, regions);
  choosePartyScreen(sc, country.id);
}
function areaFromD(d) {
  let a = 0;
  for (const ring of d.split('M').filter(Boolean)) {
    const pts = ring.replace('Z', '').split('L').map(p => p.split(',').map(Number));
    let s = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; s += x1 * y2 - x2 * y1; }
    a += Math.abs(s) / 2;
  }
  return a;
}

function choosePartyScreen(sc, a3) {
  let chosen = sc.parties[0].id, custom = false;
  const lang = sc.wikiLang;
  const regionOpts = Object.entries(sc.regions).sort((a, b) => a[1].name.localeCompare(b[1].name, 'tr')).map(([id, r]) => `<option value="${id}">${esc(r.name)}</option>`).join('');
  ui.modalLocked = true;
  openModal(`${mhead(`${esc(sc.system.legislature)} · ${sc.system.seats} sandalye${sc.system.threshold ? ` · %${sc.system.threshold} baraj` : ''} · ${esc(sc.system.headTitle)} · seçim ${fmtDate((sc.nextElection.y) * 12 + sc.nextElection.m - 1)}`, `<span class="row" style="gap:12px">${flagImg(iso2Of(a3), 40)}${esc(sc.name)} — partini seç</span>`)}
  <div class="content">
    <div class="party-grid">${sc.parties.map(p => `<button class="party-card ${p.id === chosen ? 'on' : ''}" data-p="${p.id}" style="--c:${p.color}">
      ${badge({ lang, title: p.wiki, text: p.short, color: p.color, size: 44, round: false, cls: 'logo' })}
      <div class="grow"><div class="pc-name">${esc(p.short)}</div><div class="muted small">${esc(p.leader)}</div><div class="pc-num">%${fmt(p.poll)} · ${p.seats} sandalye</div></div>
      ${badge({ lang, title: p.leaderWiki, text: p.leader, color: p.color, size: 40, cls: 'face' })}</button>`).join('')}
      <button class="party-card" data-p="__custom" style="--c:var(--red)"><span class="badge" style="--c:var(--paper2);--s:44px;color:var(--ink);text-shadow:none">${ic('plus', 22)}</span><div><div class="pc-name">Kendi partini kur</div><div class="muted small">Sıfırdan başla (%1,5)</div></div></button>
    </div>
    <div class="card"><h3>Zorluk</h3><div class="diff-row">${Object.entries(R.DIFFS).map(([id, d]) => `<button class="diff-opt ${id === 'real' ? 'on' : ''}" data-diff="${id}"><b>${d.name}</b><span>${esc(d.desc)}</span></button>`).join('')}</div></div>
    <div id="customForm" class="card hidden"><h3>Kuruluş dilekçesi</h3><div class="form-grid">
      <label>Parti adı<input id="cfName" value="Yeni Yol Partisi"></label>
      <label>Kısaltma<input id="cfShort" value="YYP" maxlength="8"></label>
      <label>Genel başkan (siz)<input id="cfLeader" value="Genel Başkan"></label>
      <label>Parti rengi<input id="cfColor" type="color" value="#d4561c" style="height:40px;padding:2px"></label>
      <label>Ekonomi: <span id="cfEconV">Merkez</span><input id="cfEcon" type="range" min="-100" max="100" value="0"></label>
      <label>Sosyal: <span id="cfSocV">Merkez</span><input id="cfSoc" type="range" min="-100" max="100" value="0"></label>
      <label>Memleket / güçlü bölge<select id="cfHome"><option value="">—</option>${regionOpts}</select></label>
      <label>Azınlık haklarını öne çıkar<select id="cfMin"><option value="">Hayır</option><option value="1">Evet</option></select></label>
    </div></div>
  </div><footer><button class="btn" id="backBtn">${ic('left', 15)} Geri</button><button class="btn primary" id="goBtn">Kürsüye çık ${ic('right', 15)}</button></footer>`, { wide: true });
  const econLbl = (v) => v < -50 ? 'Sol' : v < -15 ? 'Merkez sol' : v <= 15 ? 'Merkez' : v <= 50 ? 'Merkez sağ' : 'Sağ';
  const socLbl = (v) => v < -50 ? 'Özgürlükçü' : v < -15 ? 'İlerici' : v <= 15 ? 'Merkez' : v <= 50 ? 'Muhafazakâr' : 'Milliyetçi-muhafazakâr';
  $('#cfEcon').addEventListener('input', e => $('#cfEconV').textContent = econLbl(+e.target.value));
  $('#cfSoc').addEventListener('input', e => $('#cfSocV').textContent = socLbl(+e.target.value));
  $$('.party-card').forEach(b => b.addEventListener('click', () => {
    $$('.party-card').forEach(x => x.classList.remove('on')); b.classList.add('on');
    custom = b.dataset.p === '__custom'; chosen = b.dataset.p;
    $('#customForm').classList.toggle('hidden', !custom);
  }));
  let diff = 'real';
  $$('[data-diff]').forEach(b => b.addEventListener('click', () => { diff = b.dataset.diff; $$('[data-diff]').forEach(x => x.classList.toggle('on', x === b)); }));
  $('#backBtn').addEventListener('click', () => startScreen(null));
  $('#goBtn').addEventListener('click', async () => {
    const opts = custom ? { customParty: { name: $('#cfName').value.trim() || 'Yeni Parti', short: $('#cfShort').value.trim() || 'YP', leader: $('#cfLeader').value.trim() || 'Genel Başkan', color: $('#cfColor').value, econ: +$('#cfEcon').value / 100, social: +$('#cfSoc').value / 100, homeRegion: $('#cfHome').value || null, minorityFocus: !!$('#cfMin').value } } : { partyId: chosen };
    ui.modalLocked = false; closeModal();
    state = E.newGame(sc, opts, world.countries);
    state.diff = diff;
    R.ensure(state, world.countries);
    await enterGame(a3);
    toast(`${esc(me().name)} — ${esc(sc.name)} siyasetine hoş geldiniz.`, 'good');
    showPanel('actions');
  });
}

async function loadGame(s) {
  state = R.ensure(s, world.countries);
  await enterGame(state.sc.id);
  if (state.gameOver) gameOverScreen();
}

async function enterGame(a3) {
  await map.loadCountry(state.sc, a3, { localAdm2: !!CURATED[a3] });
  map.update(state);
  setTimeout(() => map.focusCountry(), 50);
  renderAll();
  save();
}

// ───────────────────────── çerçeve ─────────────────────────
function bindChrome() {
  $$('#nav button, #dock button[data-panel]').forEach(b => b.addEventListener('click', () => togglePanel(b.dataset.panel)));
  $('#sheetClose').addEventListener('click', () => showPanel(null));
  $('#nextBtn').addEventListener('click', nextMonth);
  $('#focusBtn').addEventListener('click', () => map.focusCountry());
  $('#settingsBtn').addEventListener('click', settingsModal);
  $('#menuBtn').addEventListener('click', menuModal);
  $('#searchBtn').addEventListener('click', searchModal);
  $('#statusHead').addEventListener('click', () => $('#status').classList.toggle('collapsed'));
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' && !ui.modalLocked) closeModal(); });
}
function onHover(h) {
  const t = $('#tooltip');
  if (!h) return t.classList.add('hidden');
  t.innerHTML = h.label; t.style.left = h.x + 'px'; t.style.top = h.y + 'px'; t.classList.remove('hidden');
}

function renderAll() {
  if (!state) return;
  $('#pcVal').textContent = Math.round(state.pc);
  $('#fundsVal').textContent = fmtInt(state.funds);
  $('#meBadge').innerHTML = `${partyLogo(state, me(), 30)}<span><b>${esc(me().short)}</b><br><span class="muted">${esc(roleText())}</span></span>`;
  const mte = E.monthsToElection(state);
  const y = Math.floor(state.t / 12), m = state.t % 12;
  $('#dateVal').innerHTML = `<div class="cal-y">${y}</div><div class="cal-m">${MONTHS[m]}</div><small class="${mte <= 3 ? 'camp' : ''}">${mte <= 0 ? 'SEÇİM GÜNÜ' : mte <= 3 ? `KAMPANYA · SEÇİME ${mte} AY` : `SEÇİME ${mte} AY`}</small>`;
  $('#dateVal').title = 'Seçim tarihi: ' + fmtDate(state.nextElection);
  $('#actCnt').textContent = `${state.pendingActions.length}/${R.actionCapacity(state)}`;
  $('#actCnt').classList.toggle('hidden', !state.pendingActions.length);
  const hot = state.threads.filter(t => t.heat >= 50).length;
  $('#agCnt').textContent = state.threads.length; $('#agCnt').classList.toggle('hidden', !state.threads.length); $('#agCnt').classList.toggle('hot', hot > 0);
  renderStatus();
  renderModes();
  map.update(state);
  if (ui.panel) showPanel(ui.panel, true);
  if (ui.sel) renderInfo();
  hydrate(document);
}

function autoSummary(rep) {
  const me = E.playerParty(state);
  const bits = [];
  const dp = rep.poll1 - rep.poll0;
  const best = (rep.actions || []).filter(a => ['crit', 'ok'].includes(a.tier));
  const worst = (rep.actions || []).filter(a => ['backfire', 'fail'].includes(a.tier));
  bits.push(`${me.short} ayı %${fmt(rep.poll1)} ile kapattı (${signed(dp, 2)}).`);
  if (best.length) bits.push(`En çok ses getiren adım: "${best[0].text.slice(0, 70)}".`);
  if (worst.length) bits.push(`"${worst[0].text.slice(0, 60)}" ise beklenen sonucu vermedi.`);
  const hot = state.threads.slice().sort((a, b) => b.heat - a.heat)[0];
  if (hot && hot.heat > 40) bits.push(`Gündemin merkezinde "${hot.title}" var (${R.threadStage(hot).toLocaleLowerCase('tr')}).`);
  if (rep.politics?.length) bits.push(`Siyasette: ${rep.politics[0]}.`);
  const w = state.W?.gaz?.[0]?.items?.[0];
  if (w) bits.push(`Dünyada: ${w.h}.`);
  return bits.join(' ');
}
function climateCard() {
  const cp = PO.coupPicture(state);
  const ev = (state.pd?.ev || []).slice(0, 8);
  const j = state.gov.junta;
  const lvl = cp.plot > 65 ? 'bad' : cp.plot > 30 ? 'warn' : 'good';
  return `<div class="card"><h3>Siyasi iklim</h3>
    ${j ? `<div class="note bad" style="margin-bottom:8px"><b>${esc(j.name)}</b> yönetimde (${esc(j.gen)}). Meclis kapalı; seçim ${fmtDate(j.until)}.</div>` : ''}
    <div class="row small" style="gap:10px;margin-bottom:6px"><span>Darbe riski</span><div class="lsbar grow" style="margin:0"><i style="width:${Math.round(cp.plot)}%;background:var(--${lvl === 'good' ? 'good' : 'bad'})"></i></div><b class="${lvl === 'good' ? 'good' : 'bad'}">${esc(cp.level)}</b></div>
    <div class="muted small" style="margin-bottom:8px">Ordu sadakati ${fmt(state.military?.loyalty ?? 70, 0)}, istikrar ${fmt(state.stability, 0)}, onay %${fmt(state.approval, 0)} belirler.</div>
    ${ev.length ? `<div class="pol-tl">${ev.map(e => `<div class="pol-ev"><span class="mono muted">${esc(fmtDate(e.t))}</span><b>${esc(e.title)}</b>${e.body ? `<span class="muted">${esc(e.body)}</span>` : ''}</div>`).join('')}</div>` : '<div class="muted small">Henüz kayda değer bir iç siyaset gelişmesi yok.</div>'}</div>`;
}
function relMatrix(ps) {
  if (ps.length < 3) return '';
  const col = (v) => v >= 0 ? `rgba(46,107,69,${Math.min(0.85, v / 70)})` : `rgba(163,39,30,${Math.min(0.85, -v / 70)})`;
  return `<div class="card"><h3>Partiler arası ilişki ağı</h3><div class="relm" style="grid-template-columns:auto repeat(${ps.length},1fr)">
    <span></span>${ps.map(p => `<span class="h" style="color:${p.color}">${esc(p.short)}</span>`).join('')}
    ${ps.map(a => `<span class="h r" style="color:${a.color}">${esc(a.short)}</span>${ps.map(b => a.id === b.id ? '<span class="x"></span>' : (() => { const v = PO.prel(state, a.id, b.id); return `<span style="background:${col(v)}" title="${esc(a.short)} ↔ ${esc(b.short)}: ${Math.round(v)}">${Math.round(v)}</span>`; })()).join('')}`).join('')}
  </div><div class="muted small" style="margin-top:6px">Yeşil: yakın · kırmızı: düşmanca. İlişkiler ideolojiye, hükümet/muhalefet konumuna, ittifaklara ve aylık polemiklere göre değişir.</div></div>`;
}

function fateLine() {
  const f = state.fate || {}, out = [];
  if (state.exile) out.push(`<div class="fate-line">${flagOf(state.exile.host, 16)}<b>SÜRGÜNDE · ${esc(state.countryInfo[state.exile.host]?.name)}</b><span class="grow"></span><button class="btn sm" data-fate="home">Yurda dön</button></div>`);
  if (state.prison) out.push(`<div class="fate-line bad"><b>CEZAEVİNDE</b><span class="muted">${esc(state.prison.why)} · en geç ${esc(fmtDate(state.prison.until))}</span></div>`);
  if (state.closure) out.push(`<div class="fate-line bad"><b>KAPATMA DAVASI</b><span class="muted">karar ~${esc(fmtDate(state.closure.due))} · kapatılma olasılığı %${Math.round(FA.closureOdds(state) * 100)}</span></div>`);
  if (f.warrant != null && !state.exile && !state.prison) out.push(`<div class="fate-line bad"><b>YAKALAMA KARARI</b><span class="grow"></span><button class="btn sm" data-fate="flee">Yurtdışına çık</button></div>`);
  if (f.ban && state.t < f.ban) out.push(`<div class="fate-line"><b>SİYASİ YASAK</b><span class="muted">${esc(fmtDate(f.ban))} tarihine kadar</span></div>`);
  return out.join('');
}
function showAsylum(msg = '') {
  const opts = FA.asylumOptions(state);
  ui.modalLocked = true;
  openModal(`${mhead('Sürgün', 'Sığınma talebi')}<div class="content">${msg ? `<div class="note bad">${esc(msg)}</div>` : ''}<p class="muted small">Ev sahibi ülkenin kabul ihtimali; rejimine, hükümetinizle ilişkisine ve muhaliflere yaklaşımına göre değişir. Otoriter ülkeler sizi iade edebilir.</p>
    <div class="col">${opts.map(o => `<button class="btn" data-asy="${o.c}" style="justify-content:space-between">${flagOf(o.c, 18)} <b class="grow" style="text-align:left;margin-left:8px">${esc(o.name)}</b><span class="mono small">kabul ~%${o.accept}${o.extradite ? ` · iade riski %${o.extradite}` : ''}</span></button>`).join('')}</div></div>
    <footer><button class="btn" id="asyStay">Ülkede kal</button></footer>`);
  $$('[data-asy]').forEach(b => b.addEventListener('click', () => {
    const r = FA.seekAsylum(state, b.dataset.asy);
    delete state.pendingExile;
    if (!r.ok) { save(); return showAsylum(r.msg); }
    ui.modalLocked = false; closeModal(); toast(esc(r.msg), 'good'); save(); renderAll();
  }));
  $('#asyStay').addEventListener('click', () => { delete state.pendingExile; ui.modalLocked = false; closeModal(); save(); renderAll(); });
}

function renderStatus() {
  const ps = state.parties.slice().sort((a, b) => b.poll - a.poll);
  const maxPoll = Math.max(...ps.map(p => p.poll));
  $('#statusBody').innerHTML = `
    <div class="row" style="align-items:flex-start">${gauge(state.approval, 'Hükümete onay')}<div class="gov-line grow">
      <div class="mono muted" style="font-size:10px;letter-spacing:.12em">${esc(state.sc.system.headTitle.toUpperCase())}</div><b>${esc(E.govHeadName(state))}</b>
      <div class="muted">${state.gov.junta ? `<span class="bad">${esc(state.gov.junta.name)} · askerî yönetim</span>` : esc(state.gov.parties.map(id => P(id)?.short).join(' + '))}</div>
      <div style="margin-top:3px">İstikrar <b class="num" style="font-family:var(--mono);font-size:13px">${fmt(state.stability, 0)}</b><span class="muted">/100</span></div></div></div>
    ${fateLine()}
    ${state.wars.map(w => `<div class="war-line" data-war="${w.c}">${ic('shield', 14)}<b>SAVAŞ · ${esc(state.countryInfo[w.c]?.name)}</b><span class="grow"></span><span class="mono">cephe ${signed(w.front, 0)} · işgal %${fmt(w.occ, 0)}</span></div>`).join('')}
    <div class="meters">${meter('Parti birliği', state.unity, 'Düşükse parti içi muhalefet ve kurultay riski doğar')}${meter('İnandırıcılık', state.cred, 'Vaatlerinizin ve iddialarınızın kamuoyunda karşılığı')}${meter('Piyasa güveni', state.market, 'Düşükse kur şoku, faiz artışı ve durgunluk riski')}</div>
    ${state.threads.length ? `<div class="th-chips">${state.threads.slice().sort((a, b) => b.heat - a.heat).slice(0, 4).map(t => `<button class="th-chip ${t.heat >= 65 ? 'hot' : t.heat >= 35 ? 'warm' : ''}" data-th="${t.id}" title="${esc(R.threadStage(t))}"><i style="width:${t.heat}%"></i><span>${esc(t.title)}</span></button>`).join('')}</div>` : ''}
    <div class="kpis">
      <div class="kpi"><b>${fmt(state.econ.inflation)}</b><span>Enflasyon %</span></div>
      <div class="kpi"><b>${fmt(state.econ.unemployment)}</b><span>İşsizlik %</span></div>
      <div class="kpi"><b>${signed(state.econ.growth)}</b><span>Büyüme %</span></div>
    </div>
    <div class="col" style="gap:7px">${ps.slice(0, 9).map(p => `<div class="poll-row ${p.id === state.playerId ? 'me' : ''}">${partyLogo(state, p, 24)}<div><div class="row" style="justify-content:space-between"><span>${esc(p.short)}</span><span class="seats">${p.seats ? p.seats + ' snd.' : ''}</span></div><div class="pb"><i style="width:${p.poll / maxPoll * 100}%;background:${p.color}"></i></div></div><b>${fmt(p.poll)}</b></div>`).join('')}</div>
    <div class="mono muted" style="font-size:10px;letter-spacing:.06em">AYLIK ANKET ORTALAMASI · % OY</div>`;
  $$('#statusBody [data-th]').forEach(b => b.addEventListener('click', () => { ui.thSel = b.dataset.th; showPanel('agenda'); }));
  $$('#statusBody [data-war]').forEach(b => b.addEventListener('click', () => focusCountryOnMap(b.dataset.war)));
  $$('#statusBody [data-fate]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.fate === 'home') { const r = FA.returnHome(state); toast(esc(r.msg), r.ok ? 'good' : 'bad'); save(); renderAll(); }
    if (b.dataset.fate === 'flee') showAsylum();
  }));
}
function meter(label, v, tip) {
  const c = v >= 60 ? 'var(--good)' : v >= 38 ? 'var(--brass)' : 'var(--bad)';
  return `<div class="meter" title="${esc(tip)}"><div class="row" style="justify-content:space-between"><span>${label}</span><b style="color:${c}">${Math.round(v)}</b></div><div class="mbar"><i style="width:${clamp(v, 0, 100)}%;background:${c}"></i></div></div>`;
}

const MODES = [
  ['party', 'ballot', 'Anket'], ['election', 'box', 'Son seçim'], ['approval', 'smile', 'Memnuniyet'], ['religion', 'dome', 'Din'], ['ethnic', 'faces', 'Etnik'],
  ['occupation', 'tools', 'Meslek'], ['income', 'coins', 'Gelir'], ['education', 'cap', 'Eğitim'], ['urban', 'city', 'Kentleşme'], ['age', 'hourglass', 'Yaşlı nüfus'], ['population', 'dots', 'Yoğunluk'], ['org', 'pin', 'Örgütümüz'],
];
function renderModes() {
  const occSel = `<select id="occSel">${OCCUPATIONS.map(o => `<option value="${o.id}" ${map.sub === o.id ? 'selected' : ''}>${o.name}</option>`).join('')}</select>`;
  $('#modes').innerHTML = MODES.map(([id, icn, l]) => `<button data-m="${id}" class="${map.mode === id ? 'on' : ''}" ${id === 'election' && !state.elections.length ? 'disabled title="Henüz seçim yapılmadı"' : ''}>${ic(icn, 15)}${l}</button>`).join('') +
    (map.mode === 'occupation' ? occSel : '') + `<span class="sep"></span><button data-w="political" class="${map.worldMode === 'political' ? 'on' : ''}">${ic('globe', 15)}Atlas</button><button data-w="diplomacy" class="${map.worldMode === 'diplomacy' ? 'on' : ''}">${ic('handshake', 15)}İlişkiler</button><button data-w="conflict" class="${map.worldMode === 'conflict' ? 'on' : ''}">${ic('shield', 15)}Çatışmalar</button>`;
  $$('#modes [data-m]').forEach(b => b.addEventListener('click', () => { map.setMode(b.dataset.m); renderModes(); }));
  $$('#modes [data-w]').forEach(b => b.addEventListener('click', () => { map.setWorldMode(b.dataset.w); renderModes(); }));
  $('#occSel')?.addEventListener('change', e => { map.setMode('occupation', e.target.value); renderModes(); });
  renderLegend();
}
function renderLegend() {
  const lb = $('#legendBox');
  const ramp = (stops, lo, hi) => `<span>${lo}<span class="ramp" style="background:linear-gradient(90deg,${stops.join(',')})"></span>${hi}</span>`;
  const label = { org: ['Örgüt yok', 'Güçlü örgüt'], income: ['Yoksul', 'Varlıklı'], education: ['Az eğitimli', 'Üniversiteli'], urban: ['Kırsal', 'Kentsel'], age: ['Genç', 'Yaşlı'], population: ['Seyrek', 'Yoğun'], occupation: ['Az', 'Çok'] };
  let html = '';
  if (map.mode === 'party' || map.mode === 'election') html = state.parties.filter(p => p.poll > 1.5).map(p => `<span><i style="background:${p.color}"></i>${esc(p.short)}</span>`).join('') + '<span class="muted">· koyu = açık farkla önde</span>';
  else if (map.mode === 'religion') html = state.sc.religions.map(r => `<span><i style="background:${r.color}"></i>${esc(r.name)}</span>`).join('');
  else if (map.mode === 'ethnic') html = state.sc.ethnics.map(r => `<span><i style="background:${r.color}"></i>${esc(r.name)}</span>`).join('');
  else if (map.mode === 'approval') html = ramp(APPROVAL_RAMP, 'Öfkeli', 'Memnun');
  else if (map.mode === 'org') html = ramp(['#efe5cb', '#d8c99c', '#a9a46a', '#6e8a4f', '#3c6440', '#1f3d2b'], ...label.org);
  else html = ramp(RAMP, ...(label[map.mode] || ['Düşük', 'Yüksek']));
  if (map.worldMode === 'diplomacy') html += `<span class="muted">·</span><span><i style="background:#9e2b25"></i>Gergin</span><span><i style="background:#3f7a4f"></i>Dost</span>`;
  if (map.worldMode === 'conflict') html += `<span class="muted">·</span><span><i style="background:#a3342a"></i>Savaşta</span><span><i style="background:#c8743a"></i>İç savaş</span><span><i style="background:#d89a45"></i>Kriz</span><span><i style="background:#c9a44c"></i>Gerginlik</span><span>⚔ Cephe</span>`;
  if (state.wars.length) html += `<span><i style="background:repeating-linear-gradient(-45deg,#8e2a22 0 2px,#d9a48c 2px 5px)"></i>Savaş</span>`;
  lb.innerHTML = html; lb.classList.remove('hidden');
}

// ───────────────────────── harita seçimi ─────────────────────────
function onMapSelect(sel) { ui.sel = sel; renderInfo(); }

function shareBars(sh, n = 6) {
  const items = Object.entries(sh).filter(([k]) => k !== '_others').sort((a, b) => b[1] - a[1]).slice(0, n);
  const mx = items[0]?.[1] || 1;
  return `<div class="col" style="gap:6px">${items.map(([id, v]) => { const p = P(id); return `<div class="poll-row">${partyLogo(state, p, 22)}<div><span class="small">${esc(p.short)}</span><div class="pb"><i style="width:${v / mx * 100}%;background:${p.color}"></i></div></div><b>${fmt(v)}</b></div>`; }).join('')}</div>`;
}
const DIPLO_IC = { visit: 'plane', trade: 'box2', visa: 'passport', defense: 'shield', aid: 'gift', recall: 'undo', sanction: 'ban' };
const TREATY = { trade: ['box2', 'Ticaret anlaşması'], visa: ['passport', 'Vize serbestisi'], defense: ['shield', 'Savunma paktı'], sanction: ['ban', 'Yaptırım'] };
const infoHead = (kicker, title) => `<div class="doc-head"><div class="grow"><div class="kicker">${kicker}</div><h2>${title}</h2></div><button class="close" id="infoClose" title="Kapat">${ic('x', 16)}</button></div>`;

function renderInfo() {
  const box = $('#info'), sel = ui.sel;
  if (!sel || !state) { box.classList.add('hidden'); document.body.classList.remove('info-open'); return; }
  let html = '';
  if (sel.kind === 'region') {
    const r = state.sc.regions[sel.rid];
    if (!r) { box.classList.add('hidden'); document.body.classList.remove('info-open'); return; }
    const sh = E.regionalShares(state)[sel.rid];
    const top3 = (obj, list) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, v]) => `${esc(list.find(x => x.id === id)?.name)} <span class="mono">%${fmt(v, 0)}</span>`).join(' · ');
    const last = state.elections[0]?.regional?.[sel.rid];
    const appr = E.regionApproval(state, r);
    html = infoHead(`${esc(state.sc.regionLabel)}${state.sc.regionGroups?.[r.grp] ? ' · ' + esc(state.sc.regionGroups[r.grp]) : ''}`, `${esc(r.name)}${state.sc.districtOf === 'gb' ? `<div class="sub">${esc(sel.f.name)}</div>` : ''}`) + `<div class="ibody">
      <div class="stat-grid"><div class="stat"><b>${fmt(r.pop, 2)} M</b><span>Nüfus</span></div><div class="stat"><b>${r.seats ?? '—'}${r.ev ? ' / ' + r.ev : ''}</b><span>${r.ev ? 'Sandalye / seçici' : 'Milletvekili'}</span></div>
      <div class="stat"><b style="color:${satColor(appr)}">%${fmt(appr, 0)}</b><span>Hükümete memnuniyet</span></div><div class="stat"><b>%${fmt((r.urban ?? 0.6) * 100, 0)}</b><span>Kentleşme</span></div><div class="stat"><b>${fmt(state.org[sel.rid] ?? 0, 0)}<span class="muted" style="font-size:11px">/100</span></b><span>Örgütümüz</span></div></div>
      <div class="card"><h3>Anket projeksiyonu</h3>${shareBars(sh)}</div>
      ${last ? `<div class="card"><h3>Son seçim</h3>${shareBars(last, 3)}</div>` : ''}
      <div class="card"><h3>Toplum</h3><div class="small">${ic('dome', 14)} ${top3(r.rel, state.sc.religions)}</div><div class="small" style="margin-top:4px">${ic('faces', 14)} ${top3(r.eth, state.sc.ethnics)}</div></div>
      <div class="row wrap"><button class="btn sm" id="infoPeople">${ic('people', 14)} Halk dosyası</button><button class="btn sm primary" id="infoRally">${ic('megaphone', 14)} Miting planla</button></div></div>`;
  } else if (sel.kind === 'district') {
    const info = map.districtInfo(state, sel.d);
    if (!info) { box.classList.add('hidden'); document.body.classList.remove('info-open'); return; }
    html = infoHead(`${esc(state.sc.districtLabel)} · ${esc(info.region.name)}`, esc(sel.d.name)) + `<div class="ibody">
      <div class="stat-grid"><div class="stat"><b>~${info.pop >= 1 ? fmt(info.pop, 2) + ' M' : fmtInt(info.pop * 1e6)}</b><span>Tahmini nüfus</span></div><div class="stat"><b>%${fmt(info.urban * 100, 0)}</b><span>Tahmini kentleşme</span></div></div>
      <div class="card"><h3>Tahmini oy dağılımı</h3>${shareBars(info.shares)}</div>
      <div class="note">İlçe değerleri il verisinden ve yerleşim yoğunluğundan tahmin edilir.</div>
      <div class="row"><button class="btn sm primary" id="infoRally">${ic('megaphone', 14)} Burada miting planla</button></div></div>`;
  } else if (sel.kind === 'country') {
    const c = world.countries.find(x => x.id === sel.id);
    if (c.id === state.sc.id) { box.classList.add('hidden'); document.body.classList.remove('info-open'); return; }
    const annexed = state.annexed.some(a => a.c === c.id);
    const rel = state.relations[c.id] ?? 0;
    const tr = state.treaties.filter(t => t.c === c.id).map(t => `<span class="chip">${ic(TREATY[t.type][0], 13)} ${TREATY[t.type][1]}${t.by === 'them' ? ' (bize karşı)' : ''}</span>`).join('');
    const leader = E.foreignLeader(state, c.id);
    html = infoHead(`${esc(c.cont)}${c.sub ? ' · ' + esc(c.sub) : ''}`, `<span class="row" style="gap:10px">${flagImg(c.iso2, 34)}${esc(c.name)}</span>`) + `<div class="ibody">
      <div class="stat-grid"><div class="stat"><b>${fmt(c.pop / 1e6, 1)} M</b><span>Nüfus</span></div><div class="stat"><b>$${fmt(c.gdp / 1000, 0)} mlr</b><span>GSYH</span></div></div>
      ${annexed ? `<div class="note red">${esc(c.name)} ${esc(state.sc.name)} tarafından ilhak edildi. Uluslararası toplum ilhakı tanımıyor.</div>` : ''}
      ${leader && !annexed ? `<div class="row">${badge({ lang: 'tr', title: leader, text: leader, color: hashColor(c.id), size: 42, cls: 'face' })}<div><div class="mono muted" style="font-size:10px;letter-spacing:.12em">DEVLET/HÜKÜMET BAŞKANI</div><b style="font-family:var(--display);font-size:16px">${esc(leader)}</b></div></div>` : ''}
      ${annexed ? '' : `<div><div class="row small" style="justify-content:space-between"><span class="mono muted" style="font-size:10px;letter-spacing:.12em">İLİŞKİ</span><b class="num" style="color:${rel >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(rel, 0)}</b></div>
      <div style="height:10px;background:#00000014;margin-top:4px;position:relative;border:1px solid var(--rule)"><i style="position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:var(--ink)"></i><i style="position:absolute;left:${rel >= 0 ? 50 : 50 + rel / 2}%;height:100%;width:${Math.abs(rel) / 2}%;background:${rel >= 0 ? 'var(--good)' : 'var(--bad)'}"></i></div></div>`}
      ${tr ? `<div class="chips">${tr}</div>` : ''}
      ${annexed ? '' : worldCard(c)}
      ${annexed ? '' : militaryCard(c)}
      ${annexed || W.atWar(state, c.id) ? '' : `<div class="card"><h3>Diplomatik adımlar</h3><div class="col" style="gap:6px">${DIPLO_ACTIONS.map(a => `<button class="btn sm" style="justify-content:space-between" data-da="${a.id}" ${!E.isGovHead(state) && !a.oppositionOk ? 'disabled' : ''}><span class="row" style="gap:7px">${ic(DIPLO_IC[a.id] || 'globe', 14)}${esc(a.name)}</span><span class="mono" style="font-weight:400">${a.pc} SRM</span></button>`).join('')}
      <button class="btn sm primary" id="infoChat">${ic('chat', 14)} Liderle görüş</button></div></div>`}
      ${!E.isGovHead(state) && !annexed ? '<div class="note">Dış politika ve askerî kararlar yalnızca hükümet başkanının yetkisindedir.</div>' : ''}</div>`;
  }
  box.innerHTML = html; box.classList.remove('hidden'); hydrate(box);
  document.body.classList.add('info-open');
  $('#infoClose')?.addEventListener('click', () => { ui.sel = null; map.select(null); renderInfo(); });
  $('#infoPeople')?.addEventListener('click', () => { ui.peopleScope = sel.rid; showPanel('people'); });
  $('#infoRally')?.addEventListener('click', () => {
    const name = sel.kind === 'district' ? `${sel.d.name} (${state.sc.regions[sel.d.district]?.name})` : state.sc.regions[sel.rid].name;
    addAction(`${ek(name, 'de')} büyük bir miting düzenle ve yerel sorunları dinle.`);
  });
  $('#infoChat')?.addEventListener('click', () => startChat('country', [sel.id]));
  $$('#info [data-mil]').forEach(b => b.addEventListener('click', () => militaryAction(sel.id, b.dataset.mil)));
  $$('#info [data-stance]').forEach(b => b.addEventListener('click', () => { W.setStance(state, sel.id, b.dataset.stance); save(); renderAll(); }));
  $$('#info [data-peace]').forEach(b => b.addEventListener('click', () => {
    const r = W.offerPeace(state, sel.id, b.dataset.peace);
    toast(esc(r.msg), r.ok ? 'good' : 'bad'); save(); renderAll();
  }));
  $$('#info [data-wd]').forEach(b => b.addEventListener('click', () => {
    const r = b.dataset.wd === 'aid' ? WD.aidSide(state, sel.id) : WD.mediate(state, sel.id);
    toast(esc(r.msg), r.ok ? 'good' : 'bad'); save(); renderAll();
  }));
  $$('#info [data-da]').forEach(b => b.addEventListener('click', () => {
    const r = E.diploAction(state, sel.id, b.dataset.da);
    toast(esc(r.msg), r.ok && r.accepted !== false ? 'good' : 'bad');
    renderAll(); save();
  }));
}

function worldCard(c) {
  const Wd = state.W; if (!Wd) return '';
  const f = Wd.c[c.id];
  const own = Wd.owner[c.id];
  if (own) return `<div class="note red">${esc(c.name)}, ${esc(WD.cname(state, own))} tarafından ilhak edildi.</div>`;
  if (!f) return '';
  const nm = (x) => esc(WD.cname(state, x));
  const tens = Object.entries(Wd.ten).filter(([k]) => k.split('|').includes(c.id)).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const npcWar = WD.npcWarOf(state, c.id), civ = WD.civilWarOf(state, c.id);
  const head = E.isGovHead(state);
  const sanc = Wd.sanc.filter(z => z.on === c.id).length;
  let h = `<div class="card"><h3>Ülke durumu</h3>
    <div class="kv small"><span>Yönetim</span><b>${WD.REGIME_NAME[f.regime]}${f.puppetOf ? ` · ${nm(f.puppetOf)} güdümünde` : ''}</b></div>
    <div class="kv small"><span>Dış eksen</span><b>${WD.ALIGN_NAME[f.align]}${W.blocOf(c.id) ? ' · ' + W.blocOf(c.id) : ''}</b></div>
    <div class="kv small"><span>İç istikrar</span><b class="num">${fmt(f.stab, 0)}/100</b></div>
    <div class="kv small"><span>Büyüme</span><b class="num">%${fmt(f.growth, 1)}</b></div>
    ${f.elec != null && f.elec > state.t ? `<div class="kv small"><span>Sıradaki seçim</span><b>${esc(fmtDate(f.elec))}</b></div>` : ''}
    ${sanc ? `<div class="kv small"><span>Yaptırımlar</span><b style="color:var(--bad)">${sanc} ülke</b></div>` : ''}
    ${tens.length ? `<div class="small muted" style="margin-top:6px">Gerginlikler: ${tens.map(([k, v]) => `${nm(k.split('|').find(x => x !== c.id))} <b class="num">${Math.round(v)}</b>`).join(' · ')}</div>` : ''}`;
  if (civ) h += `<div class="note">İç savaş: hükümet ile ${esc(civ.rebels)} çatışıyor. İsyancı kontrolü %${Math.round(civ.occ)}. Toplam kayıp ≈ ${fmtInt(civ.cas)}.</div>`;
  if (npcWar) {
    const enemy = npcWar.a === c.id ? npcWar.b : npcWar.a;
    h += `<div class="war-box"><div class="mono small" style="letter-spacing:.1em;color:var(--red)">${nm(npcWar.a).toUpperCase()}–${nm(npcWar.b).toUpperCase()} SAVAŞI · ${esc(fmtDate(npcWar.t0)).toUpperCase()}</div>
      <div class="small">İşgal altındaki ${nm(npcWar.b)} toprağı: <b class="num">%${Math.round(npcWar.occ)}</b> · kayıplar ≈ ${fmtInt(npcWar.cas)}${npcWar.remote ? ' · hava ve füze savaşı' : ''}</div>
      <div class="front"><i style="left:${(npcWar.front + 100) / 2}%"></i><span class="l">${nm(npcWar.b)}</span><span class="r">${nm(npcWar.a)}</span></div>
      <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button class="btn sm" data-wd="aid" ${head ? '' : 'disabled'}>${ic('shield', 13)} ${esc(ek(c.name, 'e'))} askerî yardım (10 SS)</button><button class="btn sm" data-wd="mediate" ${head ? '' : 'disabled'}>${ic('handshake', 13)} Arabuluculuk (8 SS)</button></div>
      <div class="small muted">Askerî yardım ${nm(enemy)} ile ilişkileri bozar.</div></div>`;
  }
  return h + '</div>';
}

function militaryCard(c) {
  const head = E.isGovHead(state);
  const w = W.atWar(state, c.id);
  const b = W.balance(state, c.id);
  const share = b.ours / (b.ours + b.theirs) * 100;
  let html = `<div class="card"><h3>Askerî denge</h3>
    <div class="row small" style="justify-content:space-between"><span>Biz <b class="mono">${fmt(b.ours, 0)}</b></span><span class="muted">${b.near ? 'Ortak sınır' : 'Uzak cephe: güç yansıtma zor'}</span><span><b class="mono">${fmt(b.theirs, 0)}</b> ${esc(c.name)}</span></div>
    <div class="balance"><i style="width:${share}%"></i><b style="left:50%"></b></div>`;
  if (w) {
    const fpos = (w.front + 100) / 2;
    html += `<div class="war-box"><div class="mono small" style="letter-spacing:.1em;color:var(--red)">SAVAŞ HALİ · ${esc(fmtDate(w.t0)).toUpperCase()}'DEN BERİ</div>
      <div class="small">Cephe hattı</div><div class="front"><i style="left:${fpos}%"></i><span class="l">Geri çekilme</span><span class="r">Zafer</span></div>
      <div class="stat-grid" style="margin-top:6px"><div class="stat"><b>%${fmt(w.occ, 0)}</b><span>İşgal edilen toprak</span></div><div class="stat"><b>${fmtInt(w.ourLoss)}</b><span>Kayıplarımız</span></div><div class="stat"><b>${fmt(w.weary, 0)}</b><span>Savaş yorgunluğu</span></div><div class="stat"><b>${fmt(state.military.morale, 0)}</b><span>Ordu morali</span></div></div>
      ${head ? `<div class="row" style="margin-top:6px"><button class="btn sm ${w.stance === 'attack' ? 'primary' : ''}" data-stance="attack">Taarruz</button><button class="btn sm ${w.stance === 'hold' ? 'primary' : ''}" data-stance="hold">Savunma hattı</button></div>
      <div class="small" style="margin-top:8px"><b>Barış şartları</b> <span class="muted">(kabul olasılığı)</span></div>
      <div class="col" style="gap:5px">${Object.entries(W.TERMS).map(([id, t]) => { const p = W.peaceOdds(state, w, id); return `<button class="btn sm" style="justify-content:space-between" data-peace="${id}" ${p <= 0 ? 'disabled' : ''} title="${esc(t.desc)}"><span>${esc(t.name)}</span><span class="mono">%${fmt(p * 100, 0)}</span></button>`; }).join('')}</div>` : '<div class="note">Harekâtı hükümet yönetiyor.</div>'}</div>`;
  } else if (head) {
    const cb = W.casusBelli(state, c.id);
    html += `<div class="col" style="gap:6px;margin-top:8px">
      <button class="btn sm" style="justify-content:space-between" data-mil="drill"><span class="row" style="gap:7px">${ic('shield', 14)}Sınırda tatbikat / gözdağı</span><span class="mono">6 SRM</span></button>
      <button class="btn sm" style="justify-content:space-between" data-mil="ultimatum" ${(state.relations[c.id] ?? 0) > 10 ? 'disabled' : ''}><span class="row" style="gap:7px">${ic('warn', 14)}Ültimatom ver</span><span class="mono">12 SRM</span></button>
      <button class="btn sm danger" style="justify-content:space-between" data-mil="war"><span class="row" style="gap:7px">${ic('target', 14)}Savaş tezkeresi (meclis oyu)</span><span class="mono">25 SRM</span></button></div>
      <div class="note ${cb ? '' : 'red'}">${cb ? 'Savaş gerekçesi (casus belli) mevcut.' : 'Savaş gerekçesi yok: meclis desteği zayıf olur, dünya sert tepki verir ve yaptırım riski iki katına çıkar.'}</div>`;
  }
  return html + '</div>';
}
function militaryAction(c, kind) {
  let r;
  if (kind === 'drill') r = W.drill(state, c);
  else if (kind === 'ultimatum') r = W.ultimatum(state, c);
  else {
    const bill = W.warBill(state, c);
    const v = E.voteBill(state, bill);
    ui.modalLocked = false;
    openModal(`${mhead('Gizli · Millî Güvenlik', esc(bill.title))}<div class="content">
      <p class="small">Tezkere meclis oyuna sunulacak. Tahmini oylama: <b class="${v.passed ? 'good' : 'bad'}">${v.yes} evet / ${v.no} hayır — ${v.passed ? 'GEÇER' : 'GEÇMEZ'}</b></p>
      <table class="t">${v.detail.map(d => `<tr><td>${esc(P(d.party).short)}</td><td>${d.seats}</td><td class="vote-${d.vote}">${({ yes: 'Evet', no: 'Hayır', abst: 'Çekimser' })[d.vote]}</td></tr>`).join('')}</table>
      <div class="note red">Savaş; ekonomiyi, bütçeyi ve dış ilişkileri ağır biçimde etkiler. Uzayan savaş yorgunluk yaratır; yenilgi hükümeti düşürebilir.</div></div>
      <footer><button class="btn" id="wNo">Vazgeç</button><button class="btn danger" id="wYes">Tezkereyi sun</button></footer>`);
    $('#wNo').addEventListener('click', closeModal);
    $('#wYes').addEventListener('click', () => { closeModal(); const res = W.declareWar(state, c); toast(esc(res.msg), res.ok ? 'bad' : ''); save(); renderAll(); });
    return;
  }
  toast(esc(r.msg), r.ok && r.accepted !== false ? 'good' : 'bad');
  save(); renderAll();
}

// ───────────────────────── paneller ─────────────────────────
function togglePanel(id) { showPanel(ui.panel === id ? null : id); }
function showPanel(id, refresh = false) {
  ui.panel = id;
  $$('#nav button, #dock button[data-panel]').forEach(b => b.classList.toggle('on', b.dataset.panel === id));
  const sh = $('#sheet');
  document.body.classList.toggle('sheet-open', !!(id && state));
  if (!id || !state) { sh.classList.add('hidden'); return; }
  const scrollTop = refresh ? $('#sheetContent').scrollTop : 0;
  const r = PANELS[id]();
  $('#sheetTitle').innerHTML = r.title;
  $('#sheetKicker').textContent = r.kicker || `Dosya no. ${PANEL_NO[id] || '00'} · ${fmtDate(state.t)}`;
  $('#sheetContent').innerHTML = r.html;
  const f = $('#sheetFooter');
  f.classList.toggle('hidden', !r.footer); f.innerHTML = r.footer || '';
  sh.classList.remove('hidden');
  r.after?.();
  hydrate(sh);
  $('#sheetContent').scrollTop = r.scrollBottom ? 1e6 : scrollTop;
}

const PANELS = {
  army() {
    const m = AR.ensureArmy(state), head = E.isGovHead(state);
    const pw = AR.armyPower(state);
    const rank = 1 + Object.keys(state.W?.c || {}).filter(c => !state.W.c[c].gone && W.basePower(state, c) > pw).length;
    const bar = (label, v, color = 'var(--accent)') => ({ label, value: v, color });
    const sev = (v) => v >= 65 ? '#2e6b45' : v >= 45 ? '#a7780f' : '#a3271e';
    const bd = AR.breakdown(state);
    const nb = [...new Set([...(state.countryInfo[state.sc.id]?.nb || []), ...Object.entries(state.relations).filter(([c, v]) => v < -35 && state.W?.c[c] && !state.W.c[c].gone).map(([c]) => c)])]
      .filter(c => state.countryInfo[c] && !state.W?.owner[c]).map(c => ({ c, b: W.balance(state, c) })).sort((a, b) => b.b.theirs - a.b.theirs).slice(0, 8);
    const opts = AR.armsOptions(state);
    const sups = [...new Set(opts.map(o => o.sup))];
    return {
      title: 'Silahlı Kuvvetler',
      html: `<div class="stat-grid">
        <div class="stat"><b>${fmt(pw, 1)}</b><span>Askerî güç · dünyada ${rank}.</span></div>
        <div class="stat"><b>${fmtInt(m.active)} bin</b><span>Aktif asker · yedek ${fmtInt(m.reserve)} bin</span></div>
        <div class="stat"><b>%${fmt(AR.defSpend(state), 1)}</b><span>Savunma harcaması / GSYH</span></div>
        <div class="stat"><b style="color:${m.mobil ? 'var(--bad)' : 'inherit'}">${esc(AR.MOBIL[m.mobil].name)}</b><span>Durum${state.wars.length ? ` · ${state.wars.length} cephede savaş` : ''}</span></div></div>
        <div class="card"><h3>Kuvvet yapısı</h3>${bars([bar('Kara Kuvvetleri', m.land, '#6d6a3c'), bar('Hava Kuvvetleri', m.air, '#4f6e8c'), bar('Deniz Kuvvetleri', m.sea, '#2f4f6a')], { max: 120, unit: '', digits: 0 })}
          ${bars([bar('Teknoloji', m.q, '#7b5aa6'), bar('Hazırlık', m.ready, sev(m.ready)), bar('Moral', m.morale, sev(m.morale)), bar('Hükümete sadakat', m.loyalty, sev(m.loyalty))], { max: 100, unit: '', digits: 0 })}
          <div class="small muted">Güç = taban ${fmt(bd.base, 0)} × kuvvet ${fmt(bd.branches, 2)} × teknoloji ${fmt(bd.tech, 2)} × hazırlık ${fmt(bd.ready, 2)} × moral ${fmt(bd.morale, 2)}${m.mobil ? ` × seferberlik ${fmt(bd.mobil, 2)}` : ''}. Kuvvet yapısı, savunma bütçesine (Hükümet paneli → Savunma) göre yıllar içinde değişir.</div></div>
        <div class="card"><h3>Seferberlik</h3><div class="col" style="gap:6px">${AR.MOBIL.map((x, i) => `<button class="btn sm ${m.mobil === i ? 'primary' : ''}" data-mob="${i}" ${!head || m.mobil === i ? 'disabled' : ''} style="justify-content:space-between"><span>${esc(x.name)}</span><span class="small" style="text-transform:none;letter-spacing:0;opacity:.75">${esc(x.desc)}</span></button>`).join('')}</div>
          <div class="row" style="margin-top:8px;gap:8px"><button class="btn sm" id="armyPurge" ${head ? '' : 'disabled'}>${ic('stamp', 13)} Komuta kademesini değiştir (12 SS)</button><span class="small muted">Sadakat artar, hazırlık geçici olarak düşer.</span></div></div>
        ${m.programs.length ? `<div class="card"><h3>Süren tedarik programları</h3>${m.programs.map(p => `<div class="prog"><div class="row" style="justify-content:space-between"><b>${p.sup !== state.sc.id ? flagOf(p.sup, 18) : ''} ${esc(p.name)}</b><span class="mono small">${p.left} ay kaldı</span></div><div class="balance thin"><i style="width:${(1 - p.left / p.months) * 100}%"></i></div></div>`).join('')}</div>` : ''}
        <div class="card"><h3>Silah pazarı ve yerli programlar</h3><div class="small muted" style="margin-bottom:6px">Tedarikçiyle ilişki yeterli olmalı, yaptırım olmamalı. Maliyet bütçe açığına taksitlerle yansır. NATO üyesiyken Rus ya da Çin silahı almak Washington'la krize yol açar.</div>
          ${sups.map(sp => `<div class="arms-sup"><div class="mono small" style="letter-spacing:.1em;margin:10px 0 4px">${sp === '_self' ? 'YERLİ PROGRAMLAR' : `${flagOf(sp, 18)} ${esc(state.countryInfo[sp]?.name || sp).toLocaleUpperCase('tr')} · ilişki ${signed(state.relations[sp] ?? 0, 0)}`}</div>
            ${opts.filter(o => o.sup === sp).map(o => `<div class="arms-row ${o.ok ? '' : 'off'}"><div class="grow"><b>${esc(o.name)}</b><div class="small muted">${o.br === 'q' ? 'Teknoloji' : AR.BRANCH_NAME[o.br]}${o.add ? ' +' + o.add : ''} · teknoloji +${o.q} · ${o.months} ay · GSYH %${o.cost}${o.why ? ` · <span style="color:var(--bad)">${esc(o.why)}</span>` : ''}</div></div><button class="btn sm" data-buy="${o.id}" ${o.ok && head ? '' : 'disabled'}>Sipariş (8 SS)</button></div>`).join('')}</div>`).join('')}</div>
        ${nb.length ? `<div class="card"><h3>Bölgesel güç dengesi</h3>${nb.map(({ c, b }) => `<div class="cmp-row"><span class="grow">${flagOf(c, 18)} ${esc(state.countryInfo[c]?.name || c)}${W.atWar(state, c) ? ' <b style="color:var(--bad)">· savaşta</b>' : ''}</span><span class="mono small">biz ${fmt(b.ours, 0)} : ${fmt(b.theirs, 0)}</span><div class="balance thin"><i style="width:${b.ours / (b.ours + b.theirs) * 100}%"></i><b style="left:50%"></b></div></div>`).join('')}<div class="small muted">Komşular ve ilişkisi kötü olan ülkeler. Uzak ülkelere karşı güç yansıtmanız sınırlıdır.</div></div>` : ''}
        ${m.log.length ? `<div class="card"><h3>Kayıt</h3>${m.log.map(l => `<div class="small"><span class="mono muted">${esc(fmtDate(l.t))}</span> · ${esc(l.text)}</div>`).join('')}</div>` : ''}
        ${head ? '' : '<div class="note">Ordu ile ilgili kararlar yalnızca hükümet başkanının yetkisindedir.</div>'}`,
      after() {
        $$('#sheet [data-mob]').forEach(b => b.addEventListener('click', () => { const r = AR.setMobil(state, +b.dataset.mob); toast(esc(r.msg), r.ok ? 'good' : 'bad'); save(); renderAll(); }));
        $$('#sheet [data-buy]').forEach(b => b.addEventListener('click', () => { const r = AR.buyArms(state, b.dataset.buy); toast(esc(r.msg), r.ok ? 'good' : 'bad'); save(); renderAll(); }));
        $('#armyPurge')?.addEventListener('click', () => { const r = AR.purge(state); toast(esc(r.msg), r.ok ? 'good' : 'bad'); save(); renderAll(); });
      },
    };
  },
  actions() {
    const p = me();
    return {
      title: 'Eylemler',
      html: `<div>${fmtDate(state.t)} için <b>${esc(p.short)}</b> eylemlerini planlayın. Sonuç yetkinize, kaynaklarınıza, tabanınıza ve ülkenin koşullarına bağlıdır; her şey istediğiniz gibi gitmez.${E.monthsToElection(state) <= 3 ? ' <span class="tag kampanya">Kampanya dönemi: etkiler artırıldı</span>' : ''}</div>
        <div class="cap-line"><span>Bu ay eylem hakkı</span><b>${state.pendingActions.length} / ${R.actionCapacity(state)}</b><span class="muted small">${R.D(state).name} · kasa ${fmtInt(state.funds)} · sermaye ${Math.round(state.pc)}</span></div>
        <button class="ideas-btn" id="ideasBtn">${ic('bulb', 16)} Eylem fikirleri yardımı</button>
        <div id="ideas" class="col"></div>
        <div class="col" id="queue">${state.pendingActions.map((a, i) => actionPreview(a, i)).join('') || '<div class="note">Bu ay için henüz eylem yok. Örn: "İzmir\'de emeklilerle buluşma ve miting", "Gençlere yönelik barınma programı açıkla", "DEM Parti ile ittifak görüşmesi".</div>'}</div>
        ${state.actionLog.length ? `<div class="card"><h3>Eylem defteri</h3>${state.actionLog.slice(-8).reverse().map(a => `<div class="small" style="padding:6px 0;border-bottom:1px dotted var(--rule)"><div class="row" style="justify-content:space-between"><span class="mono muted" style="font-size:10.5px">${fmtDate(a.t).toUpperCase()}</span>${a.tier ? stamp(a.tier, true) : ''}</div><div>${esc(a.text)}</div>${a.outcome ? `<div class="muted" style="font-style:italic">— ${esc(a.outcome)}</div>` : ''}</div>`).join('')}</div>` : ''}
        <div class="mono muted" style="font-size:10.5px">${AI.aiEnabled() ? 'Yapay zekâ modu: eylemleriniz serbest metinle yorumlanır; yetki, zorluk ve bağlamı oyun yöneticisi değerlendirir; sonucu gerekçeli etkenler belirler (zar yok).' : 'Çevrimdışı mod: eylem metni içerik, hedef (bölge, kesim, parti, ülke) ve ölçeğe göre çözümlenir; sonuç gerekçeli etkenlerle belirlenir. Ayarlar\'dan DeepSeek bağlayın.'}</div>`,
      footer: `<div class="composer"><textarea id="actInput" rows="2" placeholder="Eyleminizi girin…"></textarea><button class="send" id="actSend" title="Ekle">${ic('right', 20)}</button></div>`,
      after() {
        const send = () => { const v = $('#actInput').value.trim(); if (v) { addAction(v); } };
        $('#actSend').addEventListener('click', send);
        $('#actInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
        $$('[data-rm]').forEach(b => b.addEventListener('click', () => { state.pendingActions.splice(+b.dataset.rm, 1); renderAll(); }));
        $('#ideasBtn').addEventListener('click', async () => {
          $('#ideas').innerHTML = '<div class="row muted small"><span class="spinner"></span> Fikirler hazırlanıyor…</div>';
          let ideas;
          try { ideas = AI.aiEnabled() ? await AI.aiIdeas(state) : AI.offlineIdeas(state); } catch (e) { ideas = AI.offlineIdeas(state); toast('Yapay zekâ yanıt vermedi, çevrimdışı öneriler gösteriliyor.', 'bad'); }
          $('#ideas').innerHTML = ideas.map((x, i) => `<div class="list-item" data-i="${i}"><div class="grow"><div class="ttl">${esc(x.title)}</div><div class="sub">${esc(x.action)}</div></div>＋</div>`).join('');
          $$('#ideas .list-item').forEach(li => li.addEventListener('click', () => addAction(ideas[+li.dataset.i].action)));
        });
      },
    };
  },

  chats() {
    if (ui.chatId) return chatView();
    const groups = {};
    for (const c of state.chats) (groups[c.t] = groups[c.t] || []).push(c);
    const html = Object.keys(groups).sort((a, b) => b - a).map(t => `<div class="date-sep">${fmtDate(+t)}</div>` + groups[t].map(c => {
      const last = c.messages[c.messages.length - 1];
      const icons = c.kind === 'country' ? `<span class="flag-stack">${badge({ lang: 'tr', title: E.foreignLeader(state, c.with[0]), text: state.countryInfo[c.with[0]]?.name, color: hashColor(c.with[0]), size: 40, cls: 'face' })}${flagOf(c.with[0], 22)}</span>` : c.with.slice(0, 2).map(id => leaderPhoto(state, P(id), 40)).join('');
      return `<div class="list-item" data-chat="${c.id}"><div class="row" style="gap:-8px">${icons}</div><div class="grow"><div class="ttl">${esc(c.title)}</div><div class="sub">${esc((last?.text || '').slice(0, 90))}</div></div><button class="close" data-del="${c.id}" title="Sil">${ic('trash', 15)}</button></div>`;
    }).join('')).join('');
    const inv = (state.aud?.invites || []).filter(i => i.exp >= state.t);
    const invHtml = inv.length ? `<div class="card"><h3>Görüşme talepleri</h3>${inv.map(i => `<div class="inv"><div class="row">${i.kind === 'country' ? flagOf(i.with[0], 20) : partyLogo(state, P(i.with[0]), 22)}<b class="grow">${esc(i.kind === 'country' ? (state.countryInfo[i.with[0]]?.name || i.with[0]) : P(i.with[0])?.short)}</b></div><div class="small muted">${esc(i.topic)}</div><div class="row" style="gap:6px;margin-top:6px"><button class="btn sm primary" data-inv="${i.id}">Kabul et</button><button class="btn sm ghost" data-invx="${i.id}">Reddet</button></div></div>`).join('')}</div>` : '';
    return {
      title: 'Görüşmeler',
      html: invHtml + (html || (inv.length ? '' : '<div class="muted">Henüz görüşme yok. Parti liderleriyle ittifak, koalisyon veya kanun desteği pazarlığı yapın; hükümetteyseniz yabancı liderlerle diplomasi yürütün. Karşı taraf konumunuza göre görüşmeyi kabul edebilir, temsilci gönderebilir ya da reddedebilir.</div>')),
      footer: `<button class="btn primary" style="width:100%" id="newChat">Yeni görüşme başlat</button>`,
      after() {
        $$('[data-chat]').forEach(li => li.addEventListener('click', (e) => { if (e.target.dataset.del) return; ui.chatId = li.dataset.chat; showPanel('chats'); }));
        $$('[data-del]').forEach(b => b.addEventListener('click', () => { state.chats = state.chats.filter(c => c.id !== b.dataset.del); save(); showPanel('chats'); }));
        $('#newChat').addEventListener('click', newChatModal);
        $$('[data-inv]').forEach(b => b.addEventListener('click', () => { const i = AU.takeInvite(state, b.dataset.inv); if (i) startChat(i.kind, i.with, { forced: true, topic: i.topic }); }));
        $$('[data-invx]').forEach(b => b.addEventListener('click', () => { AU.declineInvite(state, b.dataset.invx); save(); showPanel('chats'); toast('Talep reddedildi; karşı taraf bunu not etti.'); }));
      },
    };
  },

  government() {
    const head = E.isGovHead(state);
    const sys = state.sc.system;
    const govSeats = sum(state.gov.parties.map(id => P(id)?.seats || 0));
    const pol = POLICIES.map(Pl => {
      const v = state.policy[Pl.key];
      const disabled = !head || Pl.law || (Pl.needsControl && (!state.sc.economy.monetaryControl || state.cbIndependent));
      const why = Pl.law ? 'kanunla' : (Pl.needsControl && (!state.sc.economy.monetaryControl || state.cbIndependent)) ? 'bağımsız MB' : '';
      return `<div class="policy ${Pl.law ? 'law' : ''}"><div class="ph"><span>${esc(Pl.name)}</span><span><b id="pv-${Pl.key}">${Math.round(v)}</b>${why ? ` <span class="tag">${why}</span>` : ''}</span></div>
        <input type="range" min="0" max="100" value="${Math.round(v)}" data-pol="${Pl.key}" ${disabled ? 'disabled' : ''}><div class="ends"><span>${esc(Pl.lo)}</span><span>${esc(Pl.hi)}</span></div></div>`;
    }).join('');
    return {
      title: head ? `${sys.govTitle} — Kararlar` : sys.govTitle,
      html: `<div class="card"><div class="row">${P(state.gov.head) ? leaderPhoto(state, P(state.gov.head), 48) : badge({ lang: 'tr', title: null, text: E.govHeadName(state), color: '#4a4a3a', size: 48, cls: 'face' })}<div class="grow"><b>${esc(E.govHeadName(state))}</b><div class="muted small">${esc(sys.headTitle)} · ${esc(state.gov.parties.map(id => P(id)?.short).join(' + '))}</div><div class="small">Meclis desteği: ${govSeats}/${sys.seats} ${govSeats >= sys.seatsMajority ? '<span class="good">(çoğunluk)</span>' : '<span class="bad">(azınlık)</span>'}</div></div></div></div>
        ${head ? `<div class="note">Kaydırıcıyı değiştirip "Uygula"ya basın. Maliyet: değişim büyüklüğüne göre siyasi sermaye (eldeki: ${Math.round(state.pc)}). Koalisyon ortakları ideolojilerine ters düşen kararlardan rahatsız olur.</div>` : `<div class="note">${E.inGov(state) ? 'Koalisyon ortağısınız: kararları hükümet başkanı alır, siz Meclis\'te ve görüşmelerde etkilisiniz.' : 'Muhalefettesiniz. Hükümet politikalarını izleyin; Meclis\'e kanun teklifi verebilir, seçimi kazanarak iktidara gelebilirsiniz.'}</div>`}
        <div class="card"><h3>Politikalar</h3>${pol}</div>
        ${head && sys.type === 'parliamentary' ? `<button class="btn danger" id="earlyBtn">${ic('ballot', 15)} Erken seçim çağrısı · 30 sermaye</button>` : ''}
        ${E.inGov(state) && !head ? `<button class="btn danger" id="leaveGov">${ic('door', 15)} Koalisyondan çekil</button>` : ''}`,
      footer: head ? `<div class="row"><span class="muted small grow" id="polCost">Değişiklik yok</span><button class="btn primary" id="polApply" disabled>Uygula</button></div>` : '',
      after() {
        const changes = {};
        $$('[data-pol]').forEach(inp => inp.addEventListener('input', () => {
          const k = inp.dataset.pol; changes[k] = +inp.value; $('#pv-' + k).textContent = inp.value;
          const cost = Object.entries(changes).reduce((s, [kk, v]) => s + Math.ceil(Math.abs(v - state.policy[kk]) * 0.35), 0);
          $('#polCost').textContent = `Maliyet: ${cost} sermaye`; $('#polApply').disabled = cost === 0 || cost > state.pc;
        }));
        $('#polApply')?.addEventListener('click', () => {
          for (const [k, v] of Object.entries(changes)) { const from = state.policy[k]; const r = E.setPolicy(state, k, v); if (!r.ok) toast(esc(r.msg), 'bad'); else R.onPolicyChange(state, k, from, state.policy[k]); }
          E.addNews(state, { title: `${E.govHeadName(state)} yeni kararlar açıkladı`, body: Object.keys(changes).map(k => `${POLICY[k].name}: ${Math.round(state.policy[k])}`).join(', '), tag: 'ekonomi', party: state.playerId });
          toast('Kararlar yürürlüğe girdi.', 'good'); save(); renderAll();
        });
        $('#earlyBtn')?.addEventListener('click', () => {
          if (state.pc < 30) return toast('Yetersiz siyasi sermaye.', 'bad');
          state.pc -= 30; state.nextElection = state.t + 3; state.campaignNotified = false;
          E.addNews(state, { title: 'Erken seçim kararı', body: `${E.govHeadName(state)} seçimlerin ${fmtDate(state.nextElection)} tarihinde yapılacağını açıkladı.`, tag: 'siyaset', party: state.playerId });
          save(); renderAll();
        });
        $('#leaveGov')?.addEventListener('click', () => {
          state.gov.parties = state.gov.parties.filter(x => x !== state.playerId);
          state.partyRel[state.gov.head] = clamp((state.partyRel[state.gov.head] || 0) - 30, -100, 100);
          E.applyPollDelta(state, state.playerId, 0.8);
          E.addNews(state, { title: `${me().short} hükümetten çekildi`, body: `${leaderName(me())}: "Halkımıza verdiğimiz sözlerin arkasındayız."`, tag: 'siyaset', party: state.playerId });
          save(); renderAll();
        });
      },
    };
  },

  parliament() {
    const sys = state.sc.system;
    const order = state.parties.slice().sort((a, b) => a.econ - b.econ);
    const groups = order.filter(p => p.seats > 0).map(p => ({ id: p.id, color: p.color, seats: p.seats, label: p.short }));
    if (state.others.seats) groups.push({ id: '_o', color: '#777', seats: state.others.seats, label: 'Diğer/Bağımsız' });
    const senate = sys.type === 'us' ? hemicycle(order.filter(p => p.senate > 0).map(p => ({ color: p.color, seats: p.senate, label: p.short })), 100, { width: 300, majority: 51 }) : '';
    const pending = state.bills.filter(b => b.status === 'pending');
    const past = state.bills.filter(b => b.status !== 'pending').slice(0, 15);
    const tplOpts = BILL_TEMPLATES.filter(b => !b.needsControl || state.sc.economy.monetaryControl).map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('');
    const draft = ui.billDraft;
    return {
      title: `${sys.legislature}`,
      html: `<div class="card">${hemicycle(groups, sys.seats, { majority: sys.seatsMajority })}
        <div class="chips">${groups.map(g => `<span class="chip"><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${g.color}"></i> ${esc(g.label)} ${g.seats}</span>`).join('')}</div>
        ${sys.threshold ? `<div class="muted small" style="margin-top:6px">Seçim barajı: %${state.threshold}${sys.allianceThreshold ? ' (ittifak toplamı geçerli)' : ''}</div>` : ''}</div>
        ${senate ? `<div class="card"><h3>Senato</h3>${senate}</div>` : ''}
        <div class="card"><h3>Kanun teklifi ver</h3>
          <div class="col"><select id="billTpl"><option value="">— Hazır şablon seç —</option>${tplOpts}</select>
          <textarea id="billText" rows="3" placeholder="…ya da kendi teklifinizi yazın (örn: 'Üniversite öğrencilerine ücretsiz yurt ve aylık burs')"></textarea>
          <button class="btn" id="billEval">${ic('search', 15)} Değerlendir</button></div>
          <div id="billPreview">${draft ? billPreview(draft) : ''}</div></div>
        ${pending.length ? `<div class="card"><h3>Oylama bekleyen (ay sonunda)</h3>${pending.map(b => billRow(b)).join('')}</div>` : ''}
        ${past.length ? `<div class="card"><h3>Son oylamalar</h3>${past.map(b => billRow(b)).join('')}</div>` : ''}`,
      after() {
        $('#billEval').addEventListener('click', async () => {
          const tplId = $('#billTpl').value, text = $('#billText').value.trim();
          let bill;
          if (tplId && !text) bill = { ...BILL_TEMPLATES.find(b => b.id === tplId) };
          else if (text) {
            $('#billPreview').innerHTML = '<div class="row muted small"><span class="spinner"></span> Teklif değerlendiriliyor…</div>';
            try { bill = AI.aiEnabled() ? await AI.aiBill(state, text) : offlineBill(text); }
            catch (e) { toast('Yapay zekâ değerlendiremedi: ' + esc(e.message), 'bad'); bill = offlineBill(text); }
          } else return toast('Bir şablon seçin veya teklif yazın.', 'bad');
          bill.id = (bill.id || 'b') + '-' + state.t + '-' + Math.random().toString(36).slice(2, 5);
          bill.sponsor = state.playerId; bill.t = state.t; bill.status = 'draft';
          ui.billDraft = bill;
          $('#billPreview').innerHTML = billPreview(bill); bindBillPreview(); hydrate($('#billPreview'));
        });
        bindBillPreview();
      },
    };
  },

  people() {
    const scope = ui.peopleScope && state.sc.regions[ui.peopleScope] ? ui.peopleScope : null;
    const sc = state.sc, ns = E.nationalStats(state);
    const r = scope ? sc.regions[scope] : null;
    const D = r ? { pop: r.pop, occ: r.occ, rel: r.rel, eth: r.eth, age: r.age, edu: r.edu, urban: (r.urban ?? .6) * 100, income: r.income } : ns;
    const occItems = OCCUPATIONS.map(o => ({ label: o.name, value: D.occ[o.id] || 0, extra: `memnuniyet <b style="color:${satColor(state.sat.occ[o.id])}">${fmt(state.sat.occ[o.id], 0)}</b> · ${fmt((D.occ[o.id] || 0) / 100 * D.pop * 0.78, 2)} M kişi`, color: satColor(state.sat.occ[o.id]) }));
    const relItems = sc.religions.map(x => ({ label: x.name, value: D.rel[x.id] || 0, color: x.color }));
    const ethItems = sc.ethnics.map(x => ({ label: x.name, value: D.eth[x.id] || 0, color: x.color }));
    const regionRank = Object.entries(sc.regions).sort((a, b) => b[1].pop - a[1].pop).slice(0, 12);
    const shares = E.regionalShares(state);
    return {
      title: scope ? `Halk — ${r.name}` : `Halk — ${sc.name}`,
      html: `${scope ? `<button class="btn sm" id="natBtn">${ic('left', 14)} Ülke geneli</button>` : ''}
        <div class="stat-grid">
          <div class="stat"><b>${fmt(D.pop, 2)} M</b><span>Nüfus</span></div>
          <div class="stat"><b>%${fmt(D.urban, 0)}</b><span>Kentleşme</span></div>
          <div class="stat"><b>%${fmt(D.edu.uni, 0)}</b><span>Üniversite mezunu</span></div>
          <div class="stat"><b>%${fmt(D.age.a65, 1)}</b><span>65 yaş üstü</span></div>
          ${scope ? `<div class="stat"><b>${fmt(r.income * 100, 0)}</b><span>Gelir endeksi (ülke=100)</span></div><div class="stat"><b>%${fmt(E.regionApproval(state, r), 0)}</b><span>Hükümet memnuniyeti</span></div>`
          : `<div class="stat"><b>$${fmtInt(ns.gdpPc)}</b><span>Kişi başı GSYH</span></div><div class="stat"><b>${fmt(sc.economy.gini, 0)}</b><span>Gini (eşitsizlik)</span></div>
             <div class="stat"><b>${fmt(sc.economy.lifeExp, 1)}</b><span>Yaşam beklentisi</span></div><div class="stat"><b>%${fmt(sc.economy.literacy, 0)}</b><span>Okuryazarlık</span></div>`}
        </div>
        <div class="card"><h3>Meslek grupları & memnuniyet</h3>${bars(occItems, { max: Math.max(...occItems.map(i => i.value)) })}</div>
        <div class="card"><h3>Din</h3><div class="donut-wrap">${donut(relItems.map(i => ({ ...i })))}${legend(relItems)}</div>
          <table class="t" style="margin-top:8px"><tr><th>Grup</th><th>Memnuniyet</th></tr>${sc.religions.map(x => `<tr><td>${esc(x.name)}</td><td style="color:${satColor(state.sat.rel[x.id])}">${fmt(state.sat.rel[x.id], 0)}</td></tr>`).join('')}</table></div>
        <div class="card"><h3>Etnik köken</h3><div class="donut-wrap">${donut(ethItems)}${legend(ethItems)}</div>
          <table class="t" style="margin-top:8px"><tr><th>Grup</th><th>Memnuniyet</th></tr>${sc.ethnics.map(x => `<tr><td>${esc(x.name)}</td><td style="color:${satColor(state.sat.eth[x.id])}">${fmt(state.sat.eth[x.id], 0)}</td></tr>`).join('')}</table></div>
        <div class="card"><h3>Yaş yapısı</h3>${bars([{ id: 'a0', l: '0–14' }, { id: 'a15', l: '15–24' }, { id: 'a25', l: '25–44' }, { id: 'a45', l: '45–64' }, { id: 'a65', l: '65+' }].map(a => ({ label: a.l, value: D.age[a.id], color: '#5a8bd8' })))}</div>
        <div class="card"><h3>Eğitim</h3>${bars([['low', 'İlkokul ve altı'], ['mid', 'Ortaokul / Lise'], ['uni', 'Üniversite']].map(([k, l]) => ({ label: l, value: D.edu[k], color: '#9b7be0' })))}</div>
        ${!scope ? `<div class="card"><h3>En kalabalık ${esc(sc.regionLabel.toLowerCase())}ler</h3><table class="t"><tr><th>${esc(sc.regionLabel)}</th><th>Nüfus</th><th>Önde</th><th>Memn.</th></tr>${regionRank.map(([id, rr]) => {
          const top = Object.entries(shares[id]).filter(([k]) => k !== '_others').sort((a, b) => b[1] - a[1])[0]; const tp = P(top[0]);
          return `<tr data-reg="${id}" style="cursor:pointer"><td>${esc(rr.name)}</td><td>${fmt(rr.pop, 2)} M</td><td><span style="color:${tp.color}">●</span> ${esc(tp.short)} %${fmt(top[1], 0)}</td><td style="color:${satColor(E.regionApproval(state, rr))}">${fmt(E.regionApproval(state, rr), 0)}</td></tr>`;
        }).join('')}</table></div>` : ''}
        <p class="muted small">Veriler resmî istatistiklere dayalı yaklaşık tahminlerdir. Memnuniyet: 0 (öfkeli) – 100 (çok memnun); politikalara, ekonomiye ve olaylara göre her ay değişir.</p>`,
      after() {
        $('#natBtn')?.addEventListener('click', () => { ui.peopleScope = null; showPanel('people'); });
        $$('[data-reg]').forEach(tr => tr.addEventListener('click', () => { ui.peopleScope = tr.dataset.reg; showPanel('people'); }));
      },
    };
  },

  economy() {
    const e = state.econ, c = state.sc.currency;
    const hist = state.history.slice(-36);
    const partners = Object.entries(state.sc.trade || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
    return {
      title: 'Ekonomi',
      html: `<div class="stat-grid">
        <div class="stat"><b>$${fmt(e.gdp / 1000, 2)} trilyon</b><span>GSYH</span></div><div class="stat"><b>%${fmt(e.growth)}</b><span>Büyüme (yıllık)</span></div>
        <div class="stat"><b>%${fmt(e.inflation)}</b><span>Enflasyon (yıllık)</span></div><div class="stat"><b>%${fmt(e.unemployment)}</b><span>İşsizlik</span></div>
        <div class="stat"><b>%${fmt(e.interest)}</b><span>Politika faizi${state.cbIndependent || !state.sc.economy.monetaryControl ? ' (bağımsız MB)' : ''}</span></div><div class="stat"><b class="${e.deficit < -3 ? 'bad' : ''}">%${fmt(e.deficit)}</b><span>Bütçe dengesi / GSYH</span></div>
        <div class="stat"><b>%${fmt(e.debt, 0)}</b><span>Kamu borcu / GSYH</span></div><div class="stat"><b>${signed(E.tradeBonus(state), 2)}</b><span>Dış ticaret etkisi (büyüme puanı)</span></div></div>
        <div class="card"><h3>Son 3 yıl</h3>${lineChart(hist.map(h => ({ t: h.t, v: { i: h.infl, u: h.unemp, g: h.growth } })), [{ id: 'i', color: '#a3271e', label: 'Enflasyon' }, { id: 'u', color: '#c79c3e', label: 'İşsizlik' }, { id: 'g', color: '#2e6b45', label: 'Büyüme' }], { key: 'v', yMax: Math.max(10, Math.ceil(Math.max(...hist.map(h => Math.max(h.infl, h.unemp, h.growth))) / 5) * 5) })}
        <div class="chips"><span class="chip"><i style="background:#a3271e"></i>Enflasyon</span><span class="chip"><i style="background:#c79c3e"></i>İşsizlik</span><span class="chip"><i style="background:#2e6b45"></i>Büyüme</span></div></div>
        ${partners.length ? `<div class="card"><h3>Başlıca ticaret ortakları</h3>${bars(partners.map(([id, w]) => ({ label: state.countryInfo[id]?.name || id, value: w * 100, color: (state.relations[id] ?? 0) >= 0 ? '#2e6b45' : '#a3271e', extra: `ilişki ${signed(state.relations[id] ?? 0, 0)}` })))}</div>` : ''}
        <p class="muted small">${E.isGovHead(state) ? 'Ekonomiyi Hükümet panelindeki vergi, harcama, asgari ücret ve (varsa) para politikası kararlarıyla yönetirsiniz.' : 'Ekonomik göstergeler hükümetin politikalarıyla şekillenir; kötü ekonomi iktidarı yıpratır.'} Para birimi: ${esc(c)}</p>`,
    };
  },

  parties() {
    const ps = state.parties.slice().sort((a, b) => b.poll - a.poll);
    const hist = state.history.slice(-36);
    return {
      title: 'Partiler',
      html: `<div class="card"><h3>Anket eğilimi</h3>${lineChart(hist, ps.filter(p => p.poll > 1).map(p => ({ id: p.id, color: p.color, label: p.short })))}</div>
        <div class="card"><h3>İdeolojik konumlar</h3>${compass(state.parties, state.playerId)}</div>
        ${climateCard()}
        ${relMatrix(ps.filter(p => p.poll > 1).slice(0, 7))}
        ${state.alliances.length ? `<div class="card"><h3>İttifaklar</h3>${state.alliances.map(a => `<div class="row small" style="margin-bottom:6px"><b>${esc(a.name)}</b><span class="muted">${a.members.map(m => esc(P(m)?.short)).join(' + ')}</span>${a.members.includes(state.playerId) ? `<button class="btn sm ghost" data-leave="${a.id}">Ayrıl</button>` : ''}</div>`).join('')}</div>` : ''}
        ${ps.map(p => `<div class="card"><div class="row">${partyLogo(state, p, 46)}<div class="grow"><b>${esc(p.name)}</b><div class="muted small">${esc(p.short)} · %${fmt(p.poll)} · ${p.seats} sandalye${state.gov.parties.includes(p.id) ? ' · <span class="good">hükümette</span>' : ''}</div></div></div>
          <div class="row" style="margin-top:8px">${leaderPhoto(state, p, 40)}<div class="grow small"><b>${esc(p.leader)}</b>${state.pd?.contest?.[p.id] ? ' <span class="tag bad">liderlik yarışı</span>' : ''}${p.id !== state.playerId && p.ls != null ? `<div class="lsbar" title="Liderlik gücü / parti içi uyum"><i style="width:${Math.round(p.ls)}%"></i><i class="c" style="width:${Math.round(p.coh)}%"></i></div>` : ''}<div class="muted">Ekonomi ${p.econ > 0.15 ? 'sağ' : p.econ < -0.15 ? 'sol' : 'merkez'} · ${p.social > 0.15 ? 'muhafazakâr' : p.social < -0.15 ? 'özgürlükçü' : 'merkez'}</div></div>
          ${p.id !== state.playerId ? `<div class="col" style="gap:4px;align-items:flex-end"><span class="small">İlişki <b style="color:${(state.partyRel[p.id] ?? 0) >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(state.partyRel[p.id] ?? 0, 0)}</b></span><button class="btn sm" data-talk="${p.id}">${ic('chat', 13)} Görüş</button></div>` : '<span class="tag">Sizin partiniz</span>'}</div></div>`).join('')}`,
      after() {
        $$('[data-talk]').forEach(b => b.addEventListener('click', () => startChat('party', [b.dataset.talk])));
        $$('[data-leave]').forEach(b => b.addEventListener('click', () => {
          const a = state.alliances.find(x => x.id === b.dataset.leave);
          a.members = a.members.filter(m => m !== state.playerId);
          if (a.members.length < 2) state.alliances = state.alliances.filter(x => x !== a);
          E.addNews(state, { title: `${me().short} ${a.name}'ndan ayrıldı`, body: '', tag: 'siyaset', party: state.playerId });
          save(); renderAll();
        }));
      },
    };
  },

  diplomacy() {
    const list = Object.entries(state.relations).map(([id, v]) => ({ id, v, c: world.countries.find(x => x.id === id) })).filter(x => x.c && x.c.pop > 200000);
    const friends = list.slice().sort((a, b) => b.v - a.v).slice(0, 8), foes = list.slice().sort((a, b) => a.v - b.v).slice(0, 6);
    const row = (x) => `<div class="list-item" data-cc="${x.id}">${flagOf(x.id, 30)}<div class="grow"><div class="ttl">${esc(x.c.name)}</div><div class="sub">${E.foreignLeader(state, x.id) ? esc(E.foreignLeader(state, x.id)) + ' · ' : ''}${fmt(x.c.pop / 1e6, 1)} M</div></div><b style="color:${x.v >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(x.v, 0)}</b></div>`;
    return {
      title: 'Diplomasi',
      html: `<div class="muted small">${E.isGovHead(state) ? 'Haritada bir ülkeye dokunarak diplomatik adımlar atın veya liderleriyle görüşün.' : 'Muhalefetteyken yalnızca resmi ziyaret ve görüşme yapabilirsiniz; dış politika hükümetin elinde.'}</div>
        ${state.wars.length ? `<div class="card"><h3>Savaşlar</h3>${state.wars.map(w => `<div class="list-item" data-cc="${w.c}">${flagOf(w.c, 30)}<div class="grow"><div class="ttl">${esc(state.countryInfo[w.c]?.name)}</div><div class="sub">cephe ${signed(w.front, 0)} · işgal %${fmt(w.occ, 0)} · kayıp ${fmtInt(w.ourLoss)}</div></div>${ic('shield', 16)}</div>`).join('')}</div>` : ''}
        ${state.annexed.length || state.puppets.length ? `<div class="card"><h3>Topraklar ve nüfuz</h3>${state.annexed.map(a => `<div class="small">İlhak: ${flagOf(a.c, 18)} <b>${esc(state.countryInfo[a.c]?.name)}</b> <span class="muted">(${fmtDate(a.t)})</span></div>`).join('')}${state.puppets.map(a => `<div class="small">Vesayet: ${flagOf(a.c, 18)} <b>${esc(state.countryInfo[a.c]?.name)}</b> <span class="muted">(${fmtDate(a.t)})</span></div>`).join('')}</div>` : ''}
        <input id="dipSearch" placeholder="Ülke ara…">
        <div id="dipResults" class="col"></div>
        ${state.treaties.length ? `<div class="card"><h3>Anlaşmalar</h3>${state.treaties.map(t => `<div class="small">${ic(TREATY[t.type][0], 13)} ${TREATY[t.type][1]} — ${flagOf(t.c, 18)} ${esc(state.countryInfo[t.c]?.name || t.c)} <span class="muted">(${fmtDate(t.t)})</span></div>`).join('')}</div>` : ''}
        <div class="card"><h3>En yakın dostlar</h3><div class="col">${friends.map(row).join('')}</div></div>
        <div class="card"><h3>En gergin ilişkiler</h3><div class="col">${foes.map(row).join('')}</div></div>`,
      after() {
        const bind = () => $$('[data-cc]').forEach(li => li.addEventListener('click', () => focusCountryOnMap(li.dataset.cc)));
        bind();
        $('#dipSearch').addEventListener('input', debounce(e => {
          const q = e.target.value.toLowerCase();
          $('#dipResults').innerHTML = q ? list.filter(x => x.c.name.toLowerCase().includes(q) || x.c.en.toLowerCase().includes(q)).slice(0, 10).map(row).join('') : '';
          bind();
        }, 150));
        map.setWorldMode('diplomacy'); renderModes();
      },
    };
  },

  agenda() {
    const sel = ui.thSel;
    const all = [...state.threads.slice().sort((a, b) => b.heat - a.heat)];
    const byId = (id) => state.threads.find(t => t.id === id) || state.threadArchive.find(t => t.id === id);
    const chain = (t) => { const out = []; let c = t.cause, guard = 0; while (c && guard++ < 6) { out.unshift(c); c = c.type === 'thread' ? byId(c.id)?.cause : null; } return out; };
    const card = (t, done) => {
      const ch = chain(t);
      return `<div class="th-card ${done ? 'done' : ''} ${t.id === sel ? 'sel' : ''}" id="th-${t.id}">
        <div class="row" style="justify-content:space-between;align-items:flex-start"><div><div class="mono muted" style="font-size:10px;letter-spacing:.12em">${done ? `KAPANDI · ${fmtDate(t.endT).toUpperCase()}` : `${esc(R.threadStage(t).toUpperCase())} · ${fmtDate(t.t0).toUpperCase()}'DEN BERİ`}</div><b class="th-title">${esc(t.title)}</b></div>${done ? '' : `<span class="heat-num ${t.heat >= 65 ? 'bad' : ''}">${Math.round(t.heat)}</span>`}</div>
        ${done ? '' : `<div class="heat"><i style="width:${t.heat}%"></i><span style="left:35%"></span><span style="left:65%"></span></div>`}
        ${ch.length ? `<div class="chain">${ch.map(c => c.type === 'thread' ? `<a data-goth="${c.id}">${esc(c.label)}</a>` : `<span>${esc(c.label)}</span>`).join(' <b>→</b> ')} <b>→</b> <span class="me">${esc(t.title)}</span></div>` : ''}
        ${t.summary ? `<div class="small">${esc(t.summary)}</div>` : ''}
        ${(t.kids || []).length ? `<div class="small muted">Tetiklediği: ${t.kids.map(k => esc(R.threadTitle(state, { kind: k, country: t.country }))).join(', ')}</div>` : ''}
        ${(t.log || []).length ? `<div class="th-log">${t.log.slice(-4).reverse().map(l => `<div><span class="mono">${fmtDate(l.t)}</span> ${esc(l.text)}</div>`).join('')}</div>` : ''}</div>`;
    };
    return {
      title: 'Gündem',
      html: `<div class="muted small">Gündem birbirine bağlı süreçlerden oluşur: bir kur şoku hayat pahalılığına, o da grevlere dönüşebilir. Isı 35'i geçince süreç tırmanır, 65'i geçince krize döner. Hükümetteyseniz kararlarınız süreçleri söndürebilir; muhalefetteyseniz onları gündemde tutabilirsiniz.</div>
        ${all.length ? all.map(t => card(t)).join('') : '<div class="note">Şu an aktif bir gündem süreci yok. Sakin günlerin tadını çıkarın.</div>'}
        ${state.threadArchive.length ? `<div class="section-t" style="margin-top:6px">Kapanan süreçler</div>${state.threadArchive.slice(0, 6).map(t => card(t, true)).join('')}` : ''}`,
      after() {
        $$('[data-goth]').forEach(a => a.addEventListener('click', () => { ui.thSel = a.dataset.goth; showPanel('agenda'); }));
        if (sel) { $('#th-' + sel)?.scrollIntoView({ block: 'center' }); ui.thSel = null; }
      },
    };
  },

  news() {
    const groups = {};
    for (const n of state.news.slice(0, 120)) (groups[n.t] = groups[n.t] || []).push(n);
    const tab = ui.newsTab || 'world';
    const tabs = `<div class="seg"><button data-nt="world" class="${tab === 'world' ? 'on' : ''}">${ic('globe', 14)} Dünya Haftası</button><button data-nt="home" class="${tab === 'home' ? 'on' : ''}">${ic('paper', 14)} ${esc(state.sc.name)}</button></div>`;
    const bindTabs = () => {
      $$('#sheet [data-nt]').forEach(b => b.addEventListener('click', () => { ui.newsTab = b.dataset.nt; showPanel('news', true); }));
      $$('#sheet [data-gzo]').forEach(b => b.addEventListener('click', () => showGazette(+b.dataset.gzo)));
    };
    if (tab === 'world') {
      const gz = state.W?.gaz || [];
      return {
        title: 'Gazete', kicker: `Dünya Haftası arşivi · ${gz.length} sayı`, after: bindTabs,
        html: tabs + (gz.length ? `<p class="small muted">Dünya her ay dört hafta boyunca işler. Her sayıyı açarak cepheleri, piyasaları ve diğer ülkelerin hamlelerini okuyun.</p>` + gz.map(g => `<div class="gz-arch" data-gzo="${g.wk}"><div class="mono small muted">${esc(WD.weekLabel(g.wk))}${g.col ? ' · köşe yazısı' : ''}</div>${g.items.slice(0, 3).map((i, k) => `<div class="${k ? 'small' : 'gz-arch-h'}">${esc(i.h)}</div>`).join('')}</div>`).join('') : '<p class="muted">İlk sayı ayın sonunda yayımlanacak.</p>'),
      };
    }
    return {
      title: 'Gazete',
      kicker: `${state.sc.name} baskısı · ${fmtDate(state.t)}`, after: bindTabs,
      html: tabs + Object.keys(groups).sort((a, b) => b - a).map(t => `<div class="date-sep">${fmtDate(+t)}</div>` + groups[t].map(n => `<div class="news-item">${n.party && P(n.party) ? partyLogo(state, P(n.party), 34) : n.country && iso2Of(n.country) ? `<span class="news-flag">${flagOf(n.country, 34)}</span>` : `<span class="badge" style="--c:var(--paper2);--s:34px;color:var(--ink);text-shadow:none">${ic(n.tag === 'dünya' ? 'globe' : n.tag === 'ekonomi' ? 'chart' : n.tag === 'toplum' ? 'people' : 'paper', 18)}</span>`}<div class="grow"><span class="tag ${esc(n.tag)}">${esc(n.tag || 'siyaset')}</span><h4>${esc(n.title)}</h4>${n.body ? `<p>${esc(n.body)}</p>` : ''}</div></div>`).join('')).join(''),
    };
  },
};

function focusCountryOnMap(id) {
  const elp = map.countryEls[id]; if (!elp) return;
  const b = elp.getBBox();
  const pad = Math.max(b.width, b.height) * 0.4 + 10;
  map.animateTo({ x: b.x - pad, y: b.y - pad, w: b.width + pad * 2, h: (b.width + pad * 2) * (map.vb.h / map.vb.w) });
  map.select('country', id); ui.sel = { kind: 'country', id }; renderInfo();
}

function addAction(text) {
  const cap = R.actionCapacity(state);
  if (state.pendingActions.length >= cap) return toast(`Bu ay en fazla ${cap} eylem yapabilirsiniz (ekip, para ve zaman sınırlı).`, 'bad');
  state.pendingActions.push(text);
  toast('EYLEM EKLENDİ — ' + esc(text.slice(0, 70)));
  renderAll(); if (ui.panel !== 'actions') showPanel('actions');
  setTimeout(() => { const i = $('#actInput'); if (i) i.value = ''; }, 0);
}

function actionPreview(text, i) {
  const a = R.analyze(state, text);
  const auth = { illegal: ['no', 'Hukuk dışı'], none: ['no', 'Yetkiniz yok'], procedure: ['mid', 'Usul gerekli'], parliament: ['mid', 'Meclis oyu gerekir'], partner: ['mid', 'Ortak onayı gerekir'] }[a.authority];
  const ch = ['illegal', 'none', 'procedure', 'parliament'].includes(a.authority) ? null : R.successChance(a);
  return `<div class="action-q"><span class="no">${i + 1}.</span><div class="grow"><div>${esc(text)}</div>
    <div class="adv"><span class="tag">${esc(a.label)}</span>${auth ? `<span class="tag ${auth[0]}">${auth[1]}</span>` : ''}${ch != null ? `<span>Zorluk <b>${R.diffWord(a.diff)}</b> · beklenen sonuç <b>${R.TIERS[R.expectedTier(a)].label.toLocaleLowerCase('tr')}</b> · kısmi ya da daha iyi ~%${ch}${AI.aiEnabled() ? ' (yapay zekâ bağlamı ayrıca değerlendirir)' : ''}</span>` : ''}${a.cost.funds ? `<span>kasa −${a.cost.funds}</span>` : ''}${a.cost.pc ? `<span>sermaye −${a.cost.pc}</span>` : ''}</div>
    ${a.note ? `<div class="adv-note">${esc(a.note)}</div>` : ''}
    ${a.mods.length ? `<div class="adv-mods">${a.mods.map(m => `<span class="${m.v > 0 ? 'good' : 'bad'}">${esc(m.why)} ${m.v > 0 ? '+' : ''}${m.v}</span>`).join('')}</div>` : ''}</div>
    <button class="close" data-rm="${i}" title="Kaldır">${ic('x', 14)}</button></div>`;
}
function stamp(tier, sm = false) {
  const T = R.TIERS[tier] || R.TIERS.fail;
  return `<span class="stamp ${T.stamp}${sm ? ' sm' : ''}">${esc(T.label)}</span>`;
}

// ───────────────────────── kanunlar ─────────────────────────
function offlineBill(text) {
  const t = text.toLowerCase();
  const kw = [['asgari', 'minwage'], ['vergi indir', 'taxcut'], ['servet', 'wealthtax'], ['emekli', 'pension'], ['okul', 'schoolmeal'], ['sağlık', 'health'], ['hastane', 'health'], ['savunma', 'defense'], ['göç', 'migration'], ['basın', 'freedom'], ['özgürlük', 'freedom'], ['iklim', 'climate'], ['çevre', 'climate'], ['altyapı', 'infra'], ['çiftçi', 'farm'], ['tarım', 'farm'], ['sendika', 'union'], ['özelleştir', 'privat'], ['laik', 'secular'], ['anadil', 'minority'], ['memur', 'civilpay'], ['baraj', 'threshold'], ['erken seçim', 'early'], ['öğrenci', 'schoolmeal'], ['burs', 'schoolmeal'], ['yurt', 'schoolmeal']];
  const hit = kw.find(([k]) => t.includes(k));
  const tpl = hit ? BILL_TEMPLATES.find(b => b.id === hit[1]) : null;
  return tpl ? { ...tpl, title: text.length < 80 ? text : tpl.title, desc: text } : { id: 'custom', title: text.slice(0, 80), desc: text, econ: 0, social: 0, popularity: 1, policy: {} };
}
function billPreview(b) {
  const res = E.voteBill(state, b);
  const pol = Object.entries(b.policy || {}).map(([k, v]) => `${POLICY[k]?.name || k} ${signed(v, 0)}`).join(', ');
  return `<div class="paper" style="margin-top:10px;padding:12px;background:var(--paper3);box-shadow:3px 3px 0 var(--ink)"><div class="mono muted" style="font-size:10px;letter-spacing:.14em">KANUN TEKLİFİ TASLAĞI</div><b style="font-family:var(--display);font-size:17px">${esc(b.title)}</b><div class="small muted">${esc(b.desc || '')}</div>
    ${pol ? `<div class="small" style="margin-top:4px">Politika etkisi: ${esc(pol)}</div>` : ''}
    <table class="t" style="margin-top:8px"><tr><th>Parti</th><th>Sandalye</th><th>Tahmini oy</th></tr>${res.detail.map(d => `<tr><td>${esc(P(d.party).short)}</td><td>${d.seats}</td><td class="vote-${d.vote}">${({ yes: 'Evet', no: 'Hayır', abst: 'Çekimser' })[d.vote]}${b.stances?.find(s => s.party === d.party)?.reason ? ` <span class="muted small">— ${esc(b.stances.find(s => s.party === d.party).reason)}</span>` : ''}</td></tr>`).join('')}</table>
    <div class="row" style="margin-top:8px"><span class="grow small">Tahmin: <b class="${res.passed ? 'good' : 'bad'}">${res.yes} evet / ${res.no} hayır — ${res.passed ? 'GEÇER' : 'GEÇMEZ'}</b>${res.need ? ` (gereken ${res.need})` : ''}${res.senate ? ` · Senato ${res.senate.yes}/${res.senate.no}` : ''}</span>
    <button class="btn primary sm" id="billSubmit">${ic('stamp', 14)} Teklifi sun · 8 sermaye</button><button class="btn sm ghost" id="billDiscard">Vazgeç</button></div>
    <div class="muted small">Teklif ay sonunda oylanır. Bu sürede Görüşmeler'den partilerle destek pazarlığı yapabilirsiniz.</div></div>`;
}
function bindBillPreview() {
  $('#billSubmit')?.addEventListener('click', () => {
    if (state.pc < 8) return toast('Yetersiz siyasi sermaye.', 'bad');
    state.pc -= 8;
    const b = ui.billDraft; b.status = 'pending';
    state.bills.unshift(b); ui.billDraft = null;
    E.addNews(state, { title: `${me().short} Meclis'e teklif sundu: "${b.title}"`, body: b.desc || '', tag: 'siyaset', party: state.playerId });
    toast('Teklif Meclis Başkanlığı\'na sunuldu; ay sonunda oylanacak.', 'good');
    save(); renderAll();
  });
  $('#billDiscard')?.addEventListener('click', () => { ui.billDraft = null; showPanel('parliament'); });
}
function billRow(b) {
  const s = b.status === 'pending' ? '<span class="tag">gündemde</span>' : b.status === 'passed' ? '<span class="stamp ok" style="font-size:11px;padding:1px 6px">Kabul</span>' : '<span class="stamp no" style="font-size:11px;padding:1px 6px">Ret</span>';
  return `<div class="row" style="padding:8px 0;border-bottom:1px dotted var(--rule);align-items:flex-start"><div class="grow"><b>${esc(b.title)}</b><div class="mono muted" style="font-size:10.5px">${esc(P(b.sponsor)?.short || '')} · ${fmtDate(b.t).toUpperCase()}${b.votes ? ` · ${b.votes.yes} EVET / ${b.votes.no} HAYIR` : ''}</div></div>${s}</div>`;
}

// ───────────────────────── görüşmeler ─────────────────────────
function newChatModal() {
  const others = state.parties.filter(p => p.id !== state.playerId);
  const countries = Object.keys(state.relations).map(id => world.countries.find(c => c.id === id)).filter(c => c && c.pop > 1e6).sort((a, b) => b.gdp - a.gdp);
  openModal(`${mhead('Görüşme talebi', 'Kiminle görüşeceksiniz?')}<div class="content">
    <div class="card"><h3>Parti liderleri (birden fazla seçebilirsiniz)</h3><div class="party-grid">${others.map(p => `<button class="party-card" data-np="${p.id}">${leaderPhoto(state, p, 40)}<div><b>${esc(leaderName(p))}</b><div class="muted small">${esc(p.short)} · ilişki ${signed(state.partyRel[p.id] ?? 0, 0)}</div></div></button>`).join('')}</div>
      <button class="btn primary" id="startParty" style="margin-top:10px">Partilerle görüş</button></div>
    <div class="card"><h3>Yabancı ülke liderleri</h3><input id="ncSearch" placeholder="Ülke ara…"><div id="ncList" class="col" style="margin-top:8px;max-height:260px;overflow:auto"></div></div>
  </div><footer><button class="btn" onclick="document.getElementById('modal').click()">Kapat</button></footer>`, { wide: true });
  const picked = new Set();
  $$('[data-np]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.np; if (picked.has(id)) picked.delete(id); else picked.add(id); b.classList.toggle('on'); }));
  $('#startParty').addEventListener('click', () => { if (!picked.size) return toast('En az bir parti seçin.', 'bad'); closeModal(); startChat('party', [...picked]); });
  const render = (q = '') => {
    $('#ncList').innerHTML = countries.filter(c => !q || c.name.toLowerCase().includes(q) || c.en.toLowerCase().includes(q)).slice(0, 30).map(c => `<div class="list-item" data-nc="${c.id}">${flagOf(c.id, 30)}<div class="grow"><div class="ttl">${esc(c.name)}</div><div class="sub">${esc(E.foreignLeader(state, c.id) || '')}</div></div><b style="color:${(state.relations[c.id] ?? 0) >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(state.relations[c.id] ?? 0, 0)}</b></div>`).join('');
    $$('[data-nc]').forEach(li => li.addEventListener('click', () => { closeModal(); startChat('country', [li.dataset.nc]); }));
  };
  render();
  $('#ncSearch').addEventListener('input', e => render(e.target.value.toLowerCase()));
}

function startChat(kind, withIds, opts = {}) {
  let aud, ids = withIds;
  const sys = [];
  if (kind === 'country') { aud = AU.countryAudience(state, withIds[0], opts.forced); AU.recordAudience(state, aud); }
  else {
    const res = withIds.map(id => ({ id, a: AU.partyAudience(state, id, opts.forced) }));
    res.forEach(r => AU.recordAudience(state, r.a));
    const no = res.filter(r => ['decline', 'refuse'].includes(r.a.level));
    no.forEach(r => sys.push(r.a.reason));
    const yes = res.filter(r => !no.includes(r));
    ids = yes.length ? yes.map(r => r.id) : withIds;
    aud = yes[0]?.a || no[0].a;
    if (yes.length > 1) aud = { ...aud, who: yes.map(r => r.a.who).join(', '), reason: yes.map(r => r.a.reason).join(' '), patience: Math.min(...yes.map(r => r.a.patience)) };
  }
  const title = kind === 'country' ? `${state.countryInfo[withIds[0]]?.name || withIds[0]} ile diplomatik görüşme` : `${ids.map(id => P(id).short).join(', ')} ile görüşme`;
  const closed = ['decline', 'refuse'].includes(aud.level);
  const c = { id: 'c' + Date.now(), kind, with: ids, title, t: state.t, messages: [], level: aud.level, who: aud.who, mood: aud.mood, patience: aud.patience, interests: aud.interests || null, closed, key: aud.key };
  for (const t of sys) c.messages.push({ from: 'sys', text: t });
  if (!(closed && sys.includes(aud.reason))) c.messages.push({ from: 'sys', text: closed ? aud.reason : `${AU.LEVEL_NAME[aud.level]} · tavır: ${AU.MOOD_NAME[aud.mood]} · ${aud.reason}` });
  if (opts.topic && !closed) c.messages.push({ from: aud.who, text: opts.topic + '.' });
  state.chats.unshift(c); ui.chatId = c.id; save(); showPanel('chats');
  if (closed) toast(esc(aud.reason), 'bad');
}

function chatView() {
  const c = state.chats.find(x => x.id === ui.chatId);
  if (!c) { ui.chatId = null; return PANELS.chats(); }
  const speakerBadge = (name) => {
    if (c.kind === 'country') return flagOf(c.with[0], 22) + badge({ lang: 'tr', title: E.foreignLeader(state, c.with[0]), text: name, color: hashColor(c.with[0]), size: 20, cls: 'face' });
    const p = state.parties.find(p => p.leader.includes(name) || p.short === name); return p ? leaderPhoto(state, p, 20) : '';
  };
  const speakerColor = (name) => c.kind === 'country' ? 'var(--ink2)' : (state.parties.find(p => p.leader.includes(name) || p.short === name)?.color || 'var(--ink)');
  return {
    title: c.title,
    html: `<button class="btn sm" id="chatBack">${ic('left', 14)} Görüşmeler</button>
      <div class="msgs">${c.messages.map(m => m.from === 'me' ? `<div class="msg me">${esc(m.text)}</div>` : m.from === 'sys' ? `<div class="msg sys">${esc(m.text)}</div>` : `<div class="msg them" style="--c:${speakerColor(m.from)}"><div class="who">${speakerBadge(m.from)}${esc(m.from)}</div>${esc(m.text)}</div>`).join('') || '<div class="muted small">Görüşmeyi başlatın. Örn: "Önümüzdeki seçimde ittifak kurmaya ne dersiniz?", "Asgari ücret teklifimize destek verir misiniz?"</div>'}</div>
      <div id="chatTyping" class="muted small hidden"><span class="spinner"></span> yazıyor…</div>`,
    footer: c.closed ? `<div class="muted small" style="padding:8px;text-align:center">Görüşme kapandı.</div>` : `${c.patience != null ? `<div class="patience small muted">Karşı tarafın sabrı: ${'●'.repeat(Math.max(0, c.patience))}${'○'.repeat(Math.max(0, 8 - Math.max(0, c.patience)))}${c.level && c.level !== 'leader' ? ' · bağlayıcı taahhüt verilemez' : ''}</div>` : ''}<div class="composer"><textarea id="chatInput" rows="2" placeholder="Mesajınızı yazın…"></textarea><button class="send" id="chatSend" title="Gönder">${ic('right', 20)}</button></div>`,
    scrollBottom: true,
    after() {
      $('#chatBack').addEventListener('click', () => { ui.chatId = null; showPanel('chats'); });
      const send = async () => {
        if (c.closed) return;
        const text = $('#chatInput').value.trim(); if (!text || ui.busy) return;
        const tick = AU.patienceTick(state, c, text);
        c.messages.push({ from: 'me', text }); showPanel('chats'); $('#chatTyping').classList.remove('hidden');
        ui.busy = true;
        let res;
        try { res = AI.aiEnabled() ? await AI.aiChat(state, c, text) : AI.offlineChat(state, c, text); }
        catch (e) { console.error(e); toast('Yapay zekâ yanıt vermedi: ' + esc(e.message), 'bad'); res = AI.offlineChat(state, c, text); }
        ui.busy = false;
        for (const r of res.replies || []) c.messages.push({ from: r.speaker, text: r.text });
        for (const rc of res.relationChanges || []) if (state.partyRel[rc.party] !== undefined) state.partyRel[rc.party] = clamp(state.partyRel[rc.party] + clamp(+rc.delta || 0, -15, 15), -100, 100);
        if (c.kind === 'country' && res.countryRelationDelta) state.relations[c.with[0]] = clamp((state.relations[c.with[0]] ?? 0) + clamp(+res.countryRelationDelta, -15, 15), -100, 100);
        applyAgreement(c, res.agreement);
        if (res.endMeeting || (tick && c.patience <= 0)) { c.closed = true; c.messages.push({ from: 'sys', text: `${c.who || 'Karşı taraf'} görüşmeyi ${tick?.rude ? 'sert bir şekilde' : 'nazikçe'} sonlandırdı.` }); }
        save(); if (ui.panel === 'chats' && ui.chatId === c.id) showPanel('chats'); renderStatus();
      };
      $('#chatSend')?.addEventListener('click', send);
      $('#chatInput')?.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    },
  };
}

function applyAgreement(c, ag) {
  if (!ag || ag.type === 'none' || !ag.accepted) return;
  const partners = c.kind === 'party' ? c.with : [];
  const sysMsg = (t) => c.messages.push({ from: 'sys', text: t });
  if (c.level && c.level !== 'leader' && ['alliance', 'coalition_pledge', 'trade_deal', 'defense_pact', 'visa_deal'].includes(ag.type)) {
    if (c.key) AU.notePreDeal(state, c.key);
    if (c.kind === 'country') state.relations[c.with[0]] = clamp((state.relations[c.with[0]] ?? 0) + 3, -100, 100);
    else partners.forEach(pid => state.partyRel[pid] = clamp((state.partyRel[pid] || 0) + 3, -100, 100));
    sysMsg(`Ön mutabakat sağlandı (${ag.description || ag.type}). ${c.who} bağlayıcı imza yetkisine sahip değil: lider düzeyinde bir görüşmede kesinleşebilir.`);
    return;
  }
  if (ag.type === 'alliance' && partners.length) {
    let al = state.alliances.find(a => a.members.includes(state.playerId));
    for (const pid of partners) state.alliances.forEach(a => { if (a !== al) a.members = a.members.filter(m => m !== pid); });
    state.alliances = state.alliances.filter(a => a.members.length >= 2 || a === al);
    if (!al) { al = { id: 'al' + Date.now(), name: `${me().short}–${partners.map(id => P(id).short).join('–')} İttifakı`, members: [state.playerId] }; state.alliances.push(al); }
    for (const pid of partners) if (!al.members.includes(pid)) al.members.push(pid);
    partners.forEach(pid => state.partyRel[pid] = clamp((state.partyRel[pid] || 0) + 15, -100, 100));
    E.addNews(state, { title: `Yeni seçim ittifakı: ${al.name}`, body: ag.description || '', tag: 'siyaset', party: state.playerId });
    sysMsg(`İttifak kuruldu: ${al.name}`);
  } else if (ag.type === 'coalition_pledge') {
    partners.forEach(pid => state.flags['pledge_' + pid] = true);
    sysMsg('Seçim sonrası koalisyon sözü verildi.');
  } else if (ag.type === 'bill_support') {
    const bill = state.bills.find(b => b.id === ag.billId) || state.bills.find(b => b.status === 'pending' && b.sponsor === state.playerId);
    if (bill) { partners.forEach(pid => state.flags['support_' + pid + '_' + bill.id] = true); sysMsg(`"${bill.title}" teklifine destek sözü alındı.`); }
  } else if (ag.type === 'joint_statement') {
    E.applyPollDelta(state, state.playerId, 0.2); sysMsg('Ortak açıklama yapıldı.');
    E.addNews(state, { title: `${me().short} ve ${partners.map(id => P(id)?.short).join(', ') || state.countryInfo[c.with[0]]?.name} ortak açıklama yaptı`, body: ag.description || '', tag: 'siyaset', party: state.playerId });
  } else if (['trade_deal', 'defense_pact', 'visa_deal'].includes(ag.type) && c.kind === 'country') {
    if (!E.isGovHead(state)) { sysMsg('Anlaşma niyeti kayda geçti (resmî imza için hükümette olmalısınız).'); return; }
    const type = { trade_deal: 'trade', defense_pact: 'defense', visa_deal: 'visa' }[ag.type];
    state.treaties = state.treaties.filter(t => !(t.c === c.with[0] && t.type === type));
    state.treaties.push({ c: c.with[0], type, t: state.t });
    state.relations[c.with[0]] = clamp((state.relations[c.with[0]] ?? 0) + 8, -100, 100);
    E.addNews(state, { title: `${state.countryInfo[c.with[0]]?.name} ile ${({ trade: 'ticaret', defense: 'savunma', visa: 'vize serbestisi' })[type]} anlaşması imzalandı`, body: ag.description || '', tag: 'dünya', country: c.with[0] });
    sysMsg('Anlaşma imzalandı.');
  }
}

// ───────────────────────── tur akışı ─────────────────────────
function makeBillFromAction(text) {
  if (state.pc < 8) return null;
  state.pc -= 8;
  const b = offlineBill(text);
  b.id = (b.id || 'b') + '-' + state.t + '-' + Math.random().toString(36).slice(2, 5);
  b.sponsor = state.playerId; b.t = state.t; b.status = 'pending';
  state.bills.unshift(b);
  E.addNews(state, { title: `${me().short} Meclis'e teklif sundu: "${b.title}"`, body: b.desc || '', tag: 'siyaset', party: state.playerId });
  return b;
}

async function nextMonth() {
  if (ui.busy || !state || state.gameOver) return;
  if (state.dilemma) return showDilemma();
  if (state.challenge && state.t >= state.challenge.due) return showChallenge();
  ui.busy = true;
  const btn = $('#nextBtn'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span><small>DÜNYA TEPKİ VERİYOR</small>';
  const actions = [...state.pendingActions];
  const rng = E.rngFor(state, 5);
  const rep = R.newReport(state);
  const plan = R.prepareActions(state, actions, rng);
  let fx = null;
  // oyuncu turu ve dünya hükümetleri aynı anda hesaplanır
  const [turnR, worldR] = await Promise.allSettled([
    AI.aiEnabled() ? AI.aiTurn(state, actions, plan) : Promise.resolve(null),
    AI.worldAIEnabled() ? AI.aiWorld(state) : Promise.resolve(null),
  ]);
  if (turnR.status === 'fulfilled') fx = turnR.value;
  else { console.error(turnR.reason); toast('Yapay zekâ turu işlenemedi (' + esc(turnR.reason?.message || turnR.reason) + '). Çevrimdışı motor kullanıldı.', 'bad'); }
  if (worldR.status === 'fulfilled' && worldR.value) { state.W.pending = worldR.value.moves; state.W.column = worldR.value.column; }
  else if (worldR.status === 'rejected') console.warn('Dünya yapay zekâsı:', worldR.reason);
  state.lastActions = actions.slice(0, 6);
  const aiMode = !!fx;
  R.finalizeActions(state, plan, fx?.actionResults || null, rng, rep, { makeBill: makeBillFromAction });
  if (!fx) fx = E.offlineWorldEvents(state, rng);
  R.applyThreadFx(state, fx, rep);
  if (fx.summary) rep.summary = fx.summary;
  // meclis oylamaları
  for (const b of state.bills.filter(b => b.status === 'pending')) {
    const r = E.voteBill(state, b); b.votes = r; b.status = r.passed ? 'passed' : 'failed';
    if (r.passed) { E.applyBill(state, b); E.applyPollDelta(state, state.playerId, 0.3 + (b.popularity || 0) * 0.05); state.cred = clamp(state.cred + 2, 0, 100); R.courtReview(state, b); }
    else E.applyPollDelta(state, state.playerId, Math.max(0, (b.popularity || 0) * 0.03));
    E.addNews(state, { title: `"${b.title}" ${r.passed ? 'kabul edildi' : 'reddedildi'}`, body: `${state.sc.system.legislature}: ${r.yes} evet, ${r.no} hayır, ${r.abst} çekimser.${r.senate ? ` Senato: ${r.senate.yes}–${r.senate.no}.` : ''}`, tag: 'siyaset', party: b.sponsor });
    rep.notes.push(`Meclis: "${b.title}" ${r.passed ? 'kabul edildi' : 'reddedildi'} (${r.yes}–${r.no}).`);
  }
  const { electionDue } = E.advanceMonth(state, fx, (r2) => R.monthEnd(state, r2, rep));
  R.closeReport(state, rep);
  rep.ai = aiMode;
  ui.busy = false; btn.disabled = false; btn.innerHTML = 'Sonraki ay<small>AYI KAPAT</small>';
  save(); renderAll();
  if (electionDue) return electionNight();
  showReport(rep);
}

function showReport(rep) {
  const sumBy = Object.entries(rep.pollBy).filter(([, v]) => Math.abs(v) >= 0.01).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const dd = (a, b, d = 0) => `<b class="${b - a >= 0 ? 'good' : 'bad'}">${signed(b - a, d)}</b>`;
  const thIcon = { new: 'plus', up: 'warn', down: 'check', end: 'check' };
  const thLbl = { new: 'Yeni süreç', up: 'Tırmandı', down: 'Yatıştı', end: 'Kapandı' };
  ui.modalLocked = true;
  openModal(`${mhead(`Ay sonu raporu · ${fmtDate(rep.t)}`, 'Kabine dosyası', `<div class="rep-kpis"><span>Anket ${fmt(rep.poll0)} → <b>${fmt(rep.poll1)}</b> (${dd(rep.poll0, rep.poll1, 2)})</span><span>Onay ${dd(rep.appr0, rep.appr1, 1)}</span><span>Birlik ${dd(rep.unity0, rep.unity1)}</span><span>İnandırıcılık ${dd(rep.cred0, rep.cred1)}</span><span>Piyasa ${dd(rep.market0, rep.market1)}</span><span>Kasa ${dd(rep.funds0, rep.funds1)}</span></div>`)}
  <div class="content">
    <p class="lede">${esc(rep.summary || autoSummary(rep))}</p>
    ${rep.actions.length ? `<div class="card"><h3>Eylemlerin sonucu</h3>${rep.actions.map(a => `<div class="res-row">
      <div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px"><b class="grow">${esc(a.text)}</b>${stamp(a.tier)}</div>
      <div class="small">${esc(a.outcome || '')}</div>
      ${a.fx?.length ? `<div class="res-fx">${a.fx.map(f => `<span>▸ ${esc(f)}</span>`).join('')}</div>` : ''}
      ${a.why?.length && !a.mods?.length ? `<div class="res-why muted">Belirleyen etkenler: ${esc(a.why.join(' · '))}</div>` : ''}
      ${['denied', 'referred'].includes(a.tier) ? '' : `<div class="dice"><span class="die">50</span><span>temel</span>${a.mods.map(m => `<span class="${m.v > 0 ? 'good' : 'bad'}" title="${esc(m.why)}">${m.v > 0 ? '+' : ''}${m.v}</span>`).join('')}${a.luck ? `<span class="muted" title="Küçük şans payı (koşullar aynıysa aynı sonuç)">şans ${signed(a.luck, 0)}</span>` : ''}<span>= <b>${a.score}</b></span><span class="muted">zorluk ${a.diff}</span>${a.pollEff ? `<span class="${a.pollEff > 0 ? 'good' : 'bad'}">anket ${signed(a.pollEff, 2)}${a.pollEff > 0 ? ' (bir kısmı gelecek ay)' : ''}</span>` : ''}${a.funds ? `<span>kasa ${signed(a.funds, 0)}</span>` : ''}</div>
      ${a.mods.length ? `<div class="adv-mods">${a.mods.map(m => `<span class="${m.v > 0 ? 'good' : 'bad'}">${esc(m.why)} ${m.v > 0 ? '+' : ''}${m.v}</span>`).join('')}</div>` : ''}`}</div>`).join('')}</div>` : ''}
    ${rep.threads.length ? `<div class="card"><h3>Gündem gelişmeleri</h3>${rep.threads.map(t => `<div class="row small th-ev" data-goth="${t.id}">${ic(thIcon[t.what], 14)}<span class="tag ${t.what === 'up' || t.what === 'new' ? 'no' : ''}">${thLbl[t.what]}</span><b>${esc(t.title)}</b>${t.cause ? `<span class="muted">← ${esc(t.cause)}</span>` : ''}</div>`).join('')}</div>` : ''}
    ${rep.politics?.length ? `<div class="card"><h3>İç siyaset</h3>${rep.politics.map(t => `<div class="small" style="padding:2px 0">• ${esc(t)}</div>`).join('')}</div>` : ''}
    ${rep.wars.length ? `<div class="card"><h3>Cephe</h3>${rep.wars.map(w => `<div class="small"><b>${esc(w.name)}</b>: cephe ${w.d >= 0 ? 'ilerledi' : 'geriledi'} (${signed(w.d, 0)}), hat ${signed(w.front, 0)}, işgal %${fmt(w.occ, 0)}, bu ayki kayıp ${fmtInt(w.cas)}</div>`).join('')}</div>` : ''}
    <div class="card"><h3>Anket değişiminin nedenleri</h3>${sumBy.map(([k, v]) => `<div class="row small" style="justify-content:space-between;padding:3px 0;border-bottom:1px dotted var(--rule)"><span>${esc(k)}</span><b class="${v >= 0 ? 'good' : 'bad'}">${signed(v, 2)}</b></div>`).join('') || '<div class="muted small">Belirgin bir değişim yok.</div>'}</div>
    ${rep.notes.length || rep.upkeep ? `<div class="card"><h3>Notlar</h3>${rep.notes.map(n => `<div class="small">• ${esc(n)}</div>`).join('')}${rep.upkeep ? `<div class="small">• Teşkilat gideri: −${rep.upkeep} kasa</div>` : ''}</div>` : ''}
  </div><footer><button class="btn" id="repAgenda">${ic('scroll', 15)} Gündem</button><button class="btn primary" id="repOk">Devam ${ic('right', 15)}</button></footer>`, { wide: true, cls: 'report' });
  const after = () => {
    if (state.challenge && state.t >= state.challenge.due) return showChallenge();
    if (state.dilemma) showDilemma();
  };
  const done = () => { ui.modalLocked = false; closeModal(); after(); };
  // ay sonu raporundan sonra o ayın dört haftalık dünya gazetesi
  $('#repOk').addEventListener('click', () => {
    ui.modalLocked = false; closeModal();
    const m0 = (state.t - 1) * 4;
    const first = state.W?.gaz.filter(g => g.wk >= m0 && g.wk < m0 + 4).sort((a, b) => a.wk - b.wk)[0];
    if (gazAuto() && first) showGazette(first.wk, after); else after();
  });
  $('#repAgenda').addEventListener('click', () => { done(); if (!$('#modal').classList.contains('hidden')) return; showPanel('agenda'); });
  $$('#modal [data-goth]').forEach(el => el.addEventListener('click', () => { ui.thSel = el.dataset.goth; done(); showPanel('agenda'); }));
}

// ───────────────────────── Haftalık dünya gazetesi ─────────────────────────
const GAZ_AUTO = 'kursu-gazete-oto';
const gazAuto = () => localStorage.getItem(GAZ_AUTO) !== '0';
const TAGN = { savaş: 'Cephe', diplomasi: 'Diplomasi', siyaset: 'Siyaset', ekonomi: 'Ekonomi', afet: 'Afet', dünya: 'Dünya' };
function gazItem(it, cls = '') {
  const fl = [it.c, it.c2].filter(c => c && iso2Of(c)).map(c => flagOf(c, 22)).join('');
  const ago = it.prevWk != null ? Math.max(1, Math.floor(state.W.wk - it.prevWk) || 1) : 0;
  return `<article class="gz-item ${cls}"><div class="gz-tag ${esc(it.tag)}">${esc(TAGN[it.tag] || it.tag)}${it.n > 1 ? `<span class="gz-file">dosya · ${it.n}. gelişme</span>` : ''}</div><h3>${fl ? `<span class="gz-fl">${fl}</span>` : ''}${esc(it.h)}</h3>${it.b ? `<p>${esc(it.b)}</p>` : ''}${it.prev ? `<p class="gz-prev"><b>Arka plan:</b> ${esc(it.prev)}</p>` : ''}</article>`;
}
function gazHome(t) {
  const ev = (state.pd?.ev || []).filter(e => e.t === t).sort((a, b) => b.imp - a.imp).slice(0, 5);
  if (!ev.length) return '';
  return `<div class="gz-box"><h4>Yurt içinden</h4>${ev.map(e => `<div class="gz-home"><b>${esc(e.title)}</b></div>`).join('')}</div>`;
}
function gazEdition(g) {
  const items = g.items || [];
  const lead = items[0], rest = items.slice(1);
  const nm = (c) => esc(state.countryInfo[c]?.name || c);
  const fronts = (g.wars || []).filter(w => w.kind === 'inter' || w.occ >= 20).slice(0, 7);
  const half = Math.ceil(rest.length / 2);
  return `<div class="gz-body">
    <div class="gz-main">
      ${lead ? gazItem(lead, 'lead') : '<p class="muted">Bu hafta dünyada kayda değer bir gelişme olmadı.</p>'}
      <div class="gz-cols"><div>${rest.slice(0, half).map(i => gazItem(i)).join('')}</div><div>${rest.slice(half).map(i => gazItem(i)).join('')}</div></div>
      ${g.col ? `<div class="gz-col"><div class="gz-tag">Köşe yazısı</div><h3>${esc(g.col.title || 'Haftanın değerlendirmesi')}</h3><div class="gz-by">${esc(g.col.author || 'Dış haberler masası')}</div><p>${esc(g.col.text)}</p></div>` : ''}
    </div>
    <aside class="gz-side">
      <div class="gz-box"><h4>Cepheler</h4>${fronts.length ? fronts.map(w => w.kind === 'civil'
        ? `<div class="gz-front"><div>${flagOf(w.b, 16)} <b>${nm(w.b)}</b> <span class="muted">iç savaş</span></div><div class="small">${esc(w.rebels || 'isyancılar')} kontrolü %${w.occ}</div></div>`
        : `<div class="gz-front"><div>${flagOf(w.a, 16)} <b>${nm(w.a)}</b> – ${flagOf(w.b, 16)} <b>${nm(w.b)}</b></div><div class="front sm"><i style="left:${(w.front + 100) / 2}%"></i></div><div class="small">İşgal %${w.occ}</div></div>`).join('') : '<div class="small muted">Devletler arası savaş yok.</div>'}</div>
      ${gazHome(Math.floor(g.wk / 4))}
      <div class="gz-box"><h4>Piyasalar</h4><div class="kv small"><span>Brent petrol endeksi</span><b class="num">${fmt(g.oil, 0)}</b></div><div class="kv small"><span>Fed politika faizi</span><b class="num">%${fmt(g.fed, 2)}</b></div></div>
      <div class="gz-box small muted">${g.ai ? 'Dünya hükümetlerinin hamleleri bu ay yapay zekâ tarafından belirlendi; oyun motoru gerçekçilik denetiminden geçirdi.' : 'Dünya hükümetleri çevrimdışı motorla yönetiliyor (yapay zekâ kapalı).'}</div>
    </aside></div>`;
}
function showGazette(wk = null, then = null) {
  const all = state.W?.gaz || [];
  if (!all.length) { then?.(); return toast('Henüz yayımlanmış bir sayı yok.'); }
  let cur = wk ?? all[0].wk;
  const render = () => {
    const g = all.find(x => x.wk === cur) || all[0];
    const m0 = Math.floor(g.wk / 4) * 4;
    const weeks = all.filter(x => x.wk >= m0 && x.wk < m0 + 4).sort((a, b) => a.wk - b.wk);
    const no = g.wk - (state.t0 ?? 0) * 4 + 1;
    openModal(`<div class="gz">
      <div class="gz-mast"><div class="gz-ear">Sayı ${no}</div><div class="gz-name">Dünya Haftası</div><div class="gz-ear r">${esc(fmtDate(Math.floor(g.wk / 4)))}</div></div>
      <div class="gz-sub"><span>Haftalık dış haberler bülteni</span><span>${esc(WD.weekLabel(g.wk))}</span><span>${esc(state.sc.name)} baskısı</span></div>
      <div class="gz-tabs">${weeks.map(x => `<button data-gw="${x.wk}" class="${x.wk === g.wk ? 'on' : ''}">${(x.wk % 4) + 1}. hafta</button>`).join('')}<span class="grow"></span>
        ${all.some(x => x.wk < m0) ? `<button data-gw="${all.find(x => x.wk < m0).wk}">${ic('left', 13)} Önceki ay</button>` : ''}${all.some(x => x.wk >= m0 + 4) ? `<button data-gw="${[...all].reverse().find(x => x.wk >= m0 + 4).wk}">Sonraki ay ${ic('right', 13)}</button>` : ''}</div>
      ${gazEdition(g)}</div>
      <footer><label class="small row" style="gap:6px;margin-right:auto"><input type="checkbox" id="gzAuto" ${gazAuto() ? 'checked' : ''}> Her ay sonunda otomatik göster</label><button class="btn primary" id="gzOk">${then ? 'Devam' : 'Kapat'} ${ic('right', 15)}</button></footer>`, { wide: true });
    $$('#modal [data-gw]').forEach(b => b.addEventListener('click', () => { cur = +b.dataset.gw; render(); }));
    $('#gzAuto').addEventListener('change', (e) => localStorage.setItem(GAZ_AUTO, e.target.checked ? '1' : '0'));
    $('#gzOk').addEventListener('click', () => { closeModal(); then?.(); });
  };
  render();
}

function showChallenge() {
  const odds = R.challengeOdds(state);
  ui.modalLocked = true;
  openModal(`${mhead('Olağanüstü kurultay · son çağrı', `${esc(me().short)}'de liderlik krizi`)}<div class="content">
    <p style="font-size:15px;line-height:1.55;margin:0">Parti içindeki muhalif kanat delegelerin imzasını topladı ve genel başkanlığınızı sorguluyor. Parti birliği <b>${Math.round(state.unity)}/100</b>. Bu kriz ya güçlenerek atlatılır ya da koltuğa mal olur.</p>
    <div class="col">
      <button class="btn" data-ch="kurultay" style="text-align:left"><b>Kurultaya git, delegelerle yüzleş</b><br><span class="small muted">Kazanma olasılığı ~%${fmt(odds * 100, 0)}. ${R.D(state).gameOver ? 'Kaybederseniz genel başkanlık ve oyun biter.' : 'Kaybederseniz ağır yara alırsınız.'}</span></button>
      <button class="btn" data-ch="uzlas" style="text-align:left" ${state.pc < 25 ? 'disabled' : ''}><b>Muhaliflerle uzlaş, yönetimde yer ver</b><br><span class="small muted">25 sermaye. Birlik artar, inandırıcılık biraz düşer.</span></button>
      <button class="btn" data-ch="disiplin" style="text-align:left"><b>Muhalifleri disipline sevk et</b><br><span class="small muted">Kriz bastırılır ama parti bölünebilir (~%30).</span></button>
    </div></div>`);
  $$('[data-ch]').forEach(b => b.addEventListener('click', () => {
    const r = R.resolveChallenge(state, b.dataset.ch);
    ui.modalLocked = false; closeModal(); save(); renderAll();
    if (r.over) return gameOverScreen();
    toast(r.win ? 'Liderlik krizi atlatıldı.' : 'Kurultay ağır geçti; koltuğunuzu zorlukla korudunuz.', r.win ? 'good' : 'bad');
  }));
}

function gameOverScreen() {
  const p = me();
  ui.modalLocked = true;
  openModal(`<div class="masthead"><div class="top"><span>Özel baskı</span><span>${fmtDate(state.t)}</span><span>Son sayı</span></div><h1 style="font-size:44px">GENEL BAŞKAN DÜŞTÜ</h1><div class="sub">${esc(state.gameOver.reason)}</div></div>
    <div class="content"><div class="stat-grid"><div class="stat"><b>${state.t - state.t0}</b><span>Ay görevde</span></div><div class="stat"><b>%${fmt(p.poll)}</b><span>Son anket</span></div><div class="stat"><b>${p.seats}</b><span>Sandalye</span></div><div class="stat"><b>${state.elections.length}</b><span>Seçim</span></div></div>
    <p class="muted small">Gerçekçi zorlukta parti liderliğini kaybetmek oyunu bitirir. Kolay zorlukta oyun devam eder.</p></div>
    <footer><button class="btn primary" id="goNew">Yeni oyun</button></footer>`, { wide: true });
  $('#goNew').addEventListener('click', () => { localStorage.removeItem(SAVE_KEY); location.reload(); });
}

function showDilemma() {
  const d = state.dilemma;
  ui.modalLocked = true;
  openModal(`${mhead('Acil durum · karar bekleniyor', esc(d.title))}<div class="content"><p style="font-size:15.5px;line-height:1.55;margin:0">${esc(d.description)}</p>
    <div class="col">${d.options.map((o, i) => `<button class="btn" data-opt="${i}" style="text-align:left">${esc(o.label)}</button>`).join('')}</div></div>`);
  $$('[data-opt]').forEach(b => b.addEventListener('click', () => {
    ui.modalLocked = false;
    const o = d.options[+b.dataset.opt];
    if (o.effects?.call) W.callFx(state, o.effects.call);
    if (o.effects?.hook === 'coup' || o.effects?.hook === 'fate') {
      const msg = o.effects.hook === 'coup' ? R.HOOKS.coupChoice(state, o.effects.mode) : FA.fateChoice(state, o.effects.mode);
      state.dilemma = null; closeModal(); save(); renderAll();
      toast(esc(msg), /bastırıldı|uzlaş|Tasfiye|dosya|korudu/.test(msg) ? 'good' : 'bad');
      if (state.pendingExile) showAsylum();
      return;
    }
    E.applyDilemmaOption(state, o); closeModal(); save(); renderAll();
  }));
}

// ───────────────────────── seçim gecesi ─────────────────────────
function electionNight() {
  ui.prevShare = state.elections[0]?.national?.[state.playerId] ?? state.startPoll;
  const prevSeats = Object.fromEntries(state.parties.map(p => [p.id, p.seats]));
  const prevPoll = Object.fromEntries(state.parties.map(p => [p.id, p.poll]));
  const res = E.runElection(state);
  const sys = state.sc.system;
  const ps = state.parties.slice().sort((a, b) => (res.national[b.id] || 0) - (res.national[a.id] || 0));
  const order = state.parties.slice().sort((a, b) => a.econ - b.econ);
  const won = {};
  for (const rid in res.regional) { const w = Object.entries(res.regional[rid]).filter(([k]) => k !== '_others').sort((a, b) => b[1] - a[1])[0][0]; won[w] = (won[w] || 0) + 1; }
  let pres = '';
  if (res.president) {
    const pr = res.president;
    const rows = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]).map(([pid, v]) => { const c = pr.candidates.find(c => c.party === pid); const p = P(pid); return `<div class="poll-row">${leaderPhoto(state, p, 26)}<div><span class="small">${esc(c?.name)} ${c?.alliance ? `<span class="muted">(${esc(c.alliance)})</span>` : `<span class="muted">(${esc(p.short)})</span>`}</span><div class="pb"><i style="width:${v}%;background:${p.color}"></i></div></div><b class="small">%${fmt(v)}</b></div>`; }).join('');
    pres = `<div class="card"><h3>${esc(sys.headTitle)}lık seçimi</h3>${pr.ev ? `<div class="small muted">Seçici oyları (270 gerekli)</div>${Object.entries(pr.ev).sort((a, b) => b[1] - a[1]).map(([pid, v]) => `<div class="small">${esc(pr.candidates.find(c => c.party === pid)?.name)}: <b>${v}</b></div>`).join('')}<div class="small muted" style="margin-top:6px">Halk oyu</div>` : ''}
      <div class="small muted">${pr.round2 ? '1. tur' : ''}</div>${rows(pr.round1)}${pr.round2 ? `<div class="small muted" style="margin-top:8px">2. tur</div>${rows(pr.round2)}` : ''}
      <div style="margin-top:10px" class="row"><span class="stamp ok">Kazanan</span><b style="font-family:var(--display);font-size:18px">${esc(pr.winnerName)}</b></div></div>`;
  }
  ui.modalLocked = true;
  openModal(`${mhead(`Seçim gecesi · özel baskı · katılım %${fmt(res.turnout)}`, `Seçim sonuçları — ${fmtDate(state.t)}`)}
  <div class="content">${pres}
    <div class="card"><h3>${esc(sys.legislature)}</h3><div class="res-grid"><div>${hemicycle([...order.filter(p => p.seats > 0).map(p => ({ color: p.color, seats: p.seats, label: p.short })), ...(state.others.seats ? [{ color: '#777', seats: state.others.seats, label: 'Diğer' }] : [])], sys.seats, { majority: sys.seatsMajority })}</div>
    <div><table class="t"><tr><th>Parti</th><th class="n">Oy %</th><th class="n">Δ anket</th><th class="n">Sandalye</th><th class="n">Δ</th><th class="n">${esc(state.sc.regionLabel)}</th></tr>
    ${ps.map(p => `<tr class="${p.id === state.playerId ? 'me' : ''}"><td><div class="row">${partyLogo(state, p, 22)} ${esc(p.short)}</div></td><td class="n"><b>${fmt(res.national[p.id] || 0)}</b></td><td class="n ${(res.national[p.id] || 0) - prevPoll[p.id] >= 0 ? 'good' : 'bad'}">${signed((res.national[p.id] || 0) - prevPoll[p.id])}</td><td class="n"><b>${p.seats}</b></td><td class="n ${p.seats - prevSeats[p.id] >= 0 ? 'good' : 'bad'}">${signed(p.seats - prevSeats[p.id], 0)}</td><td class="n">${won[p.id] || 0}</td></tr>`).join('')}</table></div></div>
    ${sys.type === 'us' ? `<div class="small" style="margin-top:6px">Senato: ${state.parties.filter(p => p.senate).map(p => `${esc(p.short)} ${p.senate}`).join(' · ')}</div>` : ''}</div>
  </div><footer><button class="btn primary" id="resCont">Hükümet görüşmelerine geç ${ic('right', 15)}</button></footer>`, { wide: true });
  map.setMode('election'); renderModes();
  $('#resCont').addEventListener('click', () => { ui.modalLocked = false; closeModal(); afterElection(res); });
}

function afterElection(res) {
  const g = E.postElectionGovernment(state, res);
  if (g.done) { finishElection(); return; }
  coalitionModal();
}
function finishElection() {
  state.score0 = Object.fromEntries(state.parties.map(p => [p.id, 0]));
  // yeni dönem: hükümetin başlangıç puanlarını güncelle
  state.policy0 = { ...state.policy }; state.econ0 = { ...state.econ };
  for (const o of OCCUPATIONS) state.sc.sat[o.id] = state.sat.occ[o.id];
  state.score0 = Object.fromEntries(state.parties.map(p => [p.id, 0]));
  state.flags = Object.fromEntries(Object.entries(state.flags).filter(([k]) => !k.startsWith('pledge_')));
  R.afterElection(state, ui.prevShare);
  save(); renderAll();
  toast(E.isGovHead(state) ? `TEBRİKLER — artık ${esc(state.sc.system.headTitle)} sizsiniz.` : E.inGov(state) ? 'Hükümet ortağısınız.' : 'Muhalefettesiniz. Yeni dönem başladı.', E.inGov(state) ? 'good' : '');
}

function coalitionModal() {
  const sys = state.sc.system;
  const mine = E.bestCoalitions(state, state.playerId);
  const order = state.parties.slice().sort((a, b) => b.seats - a.seats);
  // hükümeti kurma görevi: önce en büyük parti; o kuramıyorsa sıradaki
  const first = E.aiFormGovernment(state, false);
  const canLead = me().seats > 0 && (order[0].id === state.playerId || first.leader === state.playerId);
  if (!canLead) return aiCoalition();
  const picked = new Set(mine[0]?.partners || []);
  const render = () => {
    const seats = me().seats + sum([...picked].map(id => P(id).seats));
    $('#coSeats').innerHTML = `Toplam: <b class="${seats >= sys.seatsMajority ? 'good' : 'bad'}">${seats}</b> / ${sys.seatsMajority} gerekli`;
  };
  ui.modalLocked = true;
  openModal(`${mhead(`Hiçbir parti tek başına çoğunluğu (${sys.seatsMajority}) sağlayamadı`, 'Koalisyon görüşmeleri')}
    <div class="content"><div class="party-grid">${order.filter(p => p.id !== state.playerId && p.seats > 0).map(p => {
      const acc = E.coalitionAcceptance(state, state.playerId, p.id);
      return `<button class="party-card ${picked.has(p.id) ? 'on' : ''}" data-co="${p.id}">${partyLogo(state, p, 36)}<div class="grow"><b>${esc(p.short)}</b><div class="small">${p.seats} sandalye</div><div class="small ${acc > .6 ? 'good' : acc > .3 ? '' : 'bad'}">Kabul olasılığı %${fmt(acc * 100, 0)}</div></div></button>`;
    }).join('')}</div><div id="coSeats"></div>
    ${mine.length ? `<div class="muted small">Önerilen: ${mine.slice(0, 3).map(c => c.partners.map(id => P(id).short).join(' + ') + ` (${c.seats})`).join(' · ')}</div>` : '<div class="muted small">Matematiksel olarak uygun bir çoğunluk görünmüyor; azınlık hükümeti deneyebilirsiniz.</div>'}</div>
    <footer><button class="btn" id="coPass">Hükümeti kurmayı başkasına bırak</button><button class="btn" id="coMinority">Azınlık hükümeti kur</button><button class="btn primary" id="coPropose">Teklif et</button></footer>`, { wide: true });
  render();
  $$('[data-co]').forEach(b => b.addEventListener('click', () => { const id = b.dataset.co; picked.has(id) ? picked.delete(id) : picked.add(id); b.classList.toggle('on'); render(); }));
  $('#coPass').addEventListener('click', () => { ui.modalLocked = false; closeModal(); aiCoalition(true); });
  $('#coMinority').addEventListener('click', () => {
    ui.modalLocked = false; closeModal();
    if (Math.random() < 0.45 + (me().seats / sys.seats - 0.35)) { E.installGovernment(state, { leader: state.playerId, partners: [], minority: true }); finishElection(); }
    else { toast('Azınlık hükümeti güvenoyu alamadı.', 'bad'); aiCoalition(true); }
  });
  $('#coPropose').addEventListener('click', () => {
    const partners = [...picked];
    const seats = me().seats + sum(partners.map(id => P(id).seats));
    if (seats < sys.seatsMajority) return toast('Seçilen partilerle çoğunluk sağlanmıyor.', 'bad');
    const bigger = partners.find(id => P(id).seats > me().seats);
    if (bigger) return toast(`${esc(P(bigger).short)} sizden büyük; küçük ortak olmayı kabul etmez.`, 'bad');
    const refusals = partners.filter(id => Math.random() > E.coalitionAcceptance(state, state.playerId, id));
    ui.modalLocked = false; closeModal();
    if (!refusals.length) { E.installGovernment(state, { leader: state.playerId, partners }); finishElection(); return; }
    refusals.forEach(id => state.partyRel[id] = clamp((state.partyRel[id] || 0) - 5, -100, 100));
    toast(`${refusals.map(id => esc(P(id).short)).join(', ')} teklifinizi reddetti.`, 'bad');
    if (!state.flags.coalitionRetry) { state.flags.coalitionRetry = true; return coalitionModal(); }
    state.flags.coalitionRetry = false; aiCoalition(true);
  });
}

function aiCoalition(excludePlayerAsLeader = false) {
  let coal = E.aiFormGovernment(state, false);
  if (excludePlayerAsLeader && coal.leader === state.playerId) coal = E.aiFormGovernment(state, true);
  if (coal.partners.includes(state.playerId)) {
    const L = P(coal.leader);
    ui.modalLocked = true;
    openModal(`${mhead('Gizli · zarf içinde', 'Koalisyon daveti')}<div class="content"><div class="row">${leaderPhoto(state, L, 56)}<div><b>${esc(leaderName(L))}</b> (${esc(L.short)}) sizi hükümete davet ediyor.<div class="muted small">Önerilen hükümet: ${[coal.leader, ...coal.partners].map(id => esc(P(id).short)).join(' + ')} (${coal.seats} sandalye)</div></div></div>
      <p class="muted small">Kabul ederseniz bakanlıklar ve Meclis'te etki kazanırsınız ama hükümetin başarısızlıkları sizi de yıpratır.</p></div>
      <footer><button class="btn" id="invNo">Reddet</button><button class="btn primary" id="invYes">Kabul et</button></footer>`);
    $('#invYes').addEventListener('click', () => { ui.modalLocked = false; closeModal(); E.installGovernment(state, coal); finishElection(); });
    $('#invNo').addEventListener('click', () => { ui.modalLocked = false; closeModal(); state.partyRel[coal.leader] = clamp((state.partyRel[coal.leader] || 0) - 10, -100, 100); E.installGovernment(state, E.aiFormGovernment(state, true)); finishElection(); });
    return;
  }
  E.installGovernment(state, coal);
  finishElection();
}

// ───────────────────────── arama, menü, ayarlar ─────────────────────────
function searchModal() {
  if (!state) return;
  openModal(`${mhead('Arşiv taraması', 'Ara')}<div class="content"><input id="sq" placeholder="İl, ilçe, ülke veya parti…" autofocus><div id="sr" class="col" style="gap:0"></div></div>`);
  const run = (q) => {
    q = q.toLowerCase().trim(); if (q.length < 2) { $('#sr').innerHTML = ''; return; }
    const out = [];
    for (const f of map.adm1) { const nm = state.sc.regions[f.district]?.name || f.name; if ((nm + ' ' + f.name).toLowerCase().includes(q)) out.push({ k: 'a1', id: f.id, label: `${nm}${state.sc.districtOf === 'gb' ? ' · ' + f.name : ''}`, sub: state.sc.regionLabel }); }
    for (const d of map.adm2) if (d.name.toLowerCase().includes(q)) out.push({ k: 'a2', id: d.id, label: d.name, sub: `${state.sc.districtLabel} · ${state.sc.regions[d.district]?.name || ''}` });
    for (const c of world.countries) if (c.name.toLowerCase().includes(q) || c.en.toLowerCase().includes(q)) out.push({ k: 'c', id: c.id, label: c.name, sub: 'Ülke' });
    for (const p of state.parties) if ((p.name + p.short + p.leader).toLowerCase().includes(q)) out.push({ k: 'p', id: p.id, label: p.name, sub: 'Parti · ' + p.leader });
    $('#sr').innerHTML = out.slice(0, 30).map((o, i) => `<div class="list-item" data-i="${i}"><div class="grow"><div class="ttl">${esc(o.label)}</div><div class="sub">${esc(o.sub)}</div></div>›</div>`).join('') || '<div class="muted">Sonuç yok</div>';
    $$('#sr .list-item').forEach(li => li.addEventListener('click', () => {
      const o = out[+li.dataset.i]; closeModal();
      if (o.k === 'c') return focusCountryOnMap(o.id);
      if (o.k === 'p') return showPanel('parties');
      const elp = o.k === 'a1' ? map.adm1Els[o.id] : map.adm2Els[o.id];
      const b = elp.getBBox(); const pad = Math.max(b.width, b.height) * (o.k === 'a2' ? 1.5 : 0.6);
      map.animateTo({ x: b.x - pad, y: b.y - pad, w: b.width + pad * 2, h: (b.width + pad * 2) * (map.vb.h / map.vb.w) });
      if (o.k === 'a1') { const f = map.adm1.find(x => x.id === o.id); map.select('a1', o.id); onMapSelect({ kind: 'region', f, rid: f.district }); }
      else { const d = map.adm2.find(x => x.id === o.id); map.select('a2', o.id); onMapSelect({ kind: 'district', d }); }
    }));
  };
  $('#sq').addEventListener('input', debounce(e => run(e.target.value), 120));
}

function menuModal() {
  openModal(`${mhead('Arşiv', 'Oyun menüsü')}<div class="content">
    <button class="btn" id="mAI">${ic('gear', 15)} Yapay zekâ ayarları</button>
    <button class="btn" id="mSave">${ic('save', 15)} Kaydet</button>
    <button class="btn" id="mExport">${ic('download', 15)} Kaydı dosyaya aktar</button>
    <label class="btn" style="text-align:center">${ic('upload', 15)} Dosyadan yükle<input type="file" id="mImport" accept=".json" class="hidden"></label>
    <button class="btn danger" id="mNew">🆕 Yeni oyun</button>
    <div class="card small"><h3>Hakkında</h3>Kürsü, gerçek partiler ve liderlerle oynanan kurgusal bir siyaset simülasyonudur; olaylar gerçek değildir.<br><br>
    <b>Harita verileri:</b> Natural Earth (kamu malı) · geoBoundaries (CC BY 4.0, wmgeolab/geoBoundaries) · logolar ve fotoğraflar Wikipedia/Wikimedia Commons'tan canlı çekilir.<br>
    <b>Demografi:</b> TÜİK, Destatis, ONS, ABD Nüfus Bürosu ve Pew verilerine dayalı yaklaşık tahminler.</div>
  </div><footer><button class="btn" id="mClose">Kapat</button></footer>`);
  $('#mClose').addEventListener('click', closeModal);
  $('#mSave').addEventListener('click', () => { save(); toast('Kaydedildi.', 'good'); });
  $('#mAI').addEventListener('click', settingsModal);
  $('#mExport').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
    a.download = `kursu-${state.sc.id}-${fmtDate(state.t).replace(' ', '-')}.json`; a.click();
  });
  $('#mImport').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const s = JSON.parse(await f.text()); if (!(s.v >= 3 && s.v <= E.SAVE_VERSION)) throw new Error('Sürüm uyumsuz'); closeModal(); ui.sel = null; ui.panel = null; await loadGame(s); toast('Oyun yüklendi.', 'good'); }
    catch (err) { toast('Kayıt okunamadı: ' + esc(err.message), 'bad'); }
  });
  $('#mNew').addEventListener('click', () => { if (confirm('Mevcut oyun silinsin mi?')) { localStorage.removeItem(SAVE_KEY); location.reload(); } });
}

function settingsModal() {
  const s = AI.getSettings();
  openModal(`${mhead('Ayarlar', 'Yapay zekâ')}<div class="content">
    <p class="small">Kürsü, eylemlerinizi yorumlamak, diğer partileri ve dünya liderlerini canlandırmak için <b>DeepSeek</b> kullanır. Kendi DeepSeek API anahtarınızı girin (platform.deepseek.com, API Keys bölümü). Anahtar yalnızca bu tarayıcıda saklanır ve doğrudan DeepSeek'e gönderilir.</p>
    <label class="col small">DeepSeek API anahtarı<input id="sKey" type="password" value="${esc(s.apiKey)}" placeholder="sk-…" autocomplete="off"></label>
    <label class="col small">Model<select id="sModel">${AI.MODELS.map(m => `<option value="${m.id}" ${s.model === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    <label class="col small">Düşünme düzeyi<select id="sEffort">${AI.EFFORTS.map(([v, l]) => `<option value="${v}" ${s.effort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="col small">API adresi<input id="sBase" type="text" value="${esc(s.baseUrl)}" placeholder="https://api.deepseek.com" autocomplete="off"></label>
    <label class="row small"><input type="checkbox" id="sEnabled" ${s.enabled ? 'checked' : ''}> Yapay zekâyı kullan (kapalıyken çevrimdışı motor çalışır)</label>
    <label class="row small"><input type="checkbox" id="sWorld" ${s.worldAI !== false ? 'checked' : ''}> Diğer ülkelerin hükümetlerini de yapay zekâ yönetsin (her ay ek bir istek; kapalıyken ülkeler basit çıkar hesabıyla davranır)</label>
    <p class="muted small">Tarayıcı DeepSeek'e doğrudan bağlanamazsa (CORS), API adresine kendi proxy adresinizi yazabilirsiniz. Düşünme düzeyi yükseldikçe yanıtlar daha tutarlı ama daha yavaş olur.</p>
  </div><footer><button class="btn" id="sCancel">İptal</button><button class="btn primary" id="sSave">Kaydet</button></footer>`);
  $('#sCancel').addEventListener('click', closeModal);
  $('#sSave').addEventListener('click', () => {
    AI.saveSettings({ apiKey: $('#sKey').value.trim(), model: $('#sModel').value, effort: $('#sEffort').value, baseUrl: $('#sBase').value.trim() || 'https://api.deepseek.com', enabled: $('#sEnabled').checked, worldAI: $('#sWorld').checked });
    closeModal(); toast(AI.aiEnabled() ? 'Yapay zekâ etkin.' : 'Çevrimdışı mod.', 'good'); if (ui.panel) showPanel(ui.panel, true);
  });
}

window.__kursu = { get state() { return state; }, E, AI, map: () => map };
boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<div class="toast bad" style="position:fixed;top:20px;left:20px">Başlatılamadı: ${esc(e.message)}</div>`); });
