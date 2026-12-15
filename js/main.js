// Kürsü — ana arayüz
import { $, $$, esc, fmt, fmtInt, pct, signed, fmtDate, clamp, sum, round, debounce, hashColor, MONTHS } from './util.js';
import { OCCUPATIONS, OCC, POLICIES, POLICY, BILL_TEMPLATES, DIPLO_ACTIONS } from './data/common.js';
import buildTR from './data/tr.js';
import buildDE from './data/de.js';
import buildGB from './data/gb.js';
import buildUS from './data/us.js';
import * as E from './sim/engine.js';
import * as AI from './ai.js';
import { GameMap, RAMP, APPROVAL_RAMP } from './ui/map.js';
import { hemicycle, donut, legend, bars, satColor, lineChart, compass, gauge } from './ui/charts.js';
import { hydrate, partyLogo, leaderPhoto, badge } from './logos.js';
import { ic, EMBLEM, flagImg } from './ui/icons.js';

const CURATED = { TUR: buildTR, DEU: buildDE, GBR: buildGB, USA: buildUS };
const SAVE_KEY = 'kursu-save-v3';
const PANEL_NO = { actions: '01', chats: '02', government: '03', parliament: '04', people: '05', economy: '06', diplomacy: '07', parties: '08', news: '09' };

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
function openModal(html, { wide = false, onClose = null } = {}) {
  const m = $('#modal');
  m.innerHTML = `<div class="box ${wide ? 'wide' : ''}">${html}</div>`;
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
const iso2Of = (a3) => world?.countries.find(c => c.id === a3)?.iso2;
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
      if (s.v === E.SAVE_VERSION) return startScreen(s);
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
    <div class="note ${AI.aiEnabled() ? '' : 'red'}">${AI.aiEnabled() ? 'Yapay zekâ bu ülkenin gerçek partilerini, liderlerini ve demografisini derleyecek.' : 'Yapay zekâ kapalı: bu ülke jenerik partilerle oynanır. Gerçek partiler için sağ üstteki ayarlardan Claude API anahtarı ekleyin.'}</div>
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
  $('#backBtn').addEventListener('click', () => startScreen(null));
  $('#goBtn').addEventListener('click', async () => {
    const opts = custom ? { customParty: { name: $('#cfName').value.trim() || 'Yeni Parti', short: $('#cfShort').value.trim() || 'YP', leader: $('#cfLeader').value.trim() || 'Genel Başkan', color: $('#cfColor').value, econ: +$('#cfEcon').value / 100, social: +$('#cfSoc').value / 100, homeRegion: $('#cfHome').value || null, minorityFocus: !!$('#cfMin').value } } : { partyId: chosen };
    ui.modalLocked = false; closeModal();
    state = E.newGame(sc, opts, world.countries);
    await enterGame(a3);
    toast(`${esc(me().name)} — ${esc(sc.name)} siyasetine hoş geldiniz.`, 'good');
    showPanel('actions');
  });
}

async function loadGame(s) {
  state = s;
  await enterGame(state.sc.id);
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
  $('#actCnt').textContent = state.pendingActions.length;
  $('#actCnt').classList.toggle('hidden', !state.pendingActions.length);
  renderStatus();
  renderModes();
  map.update(state);
  if (ui.panel) showPanel(ui.panel, true);
  if (ui.sel) renderInfo();
  hydrate(document);
}

function renderStatus() {
  const ps = state.parties.slice().sort((a, b) => b.poll - a.poll);
  const maxPoll = Math.max(...ps.map(p => p.poll));
  $('#statusBody').innerHTML = `
    <div class="row" style="align-items:flex-start">${gauge(state.approval, 'Hükümete onay')}<div class="gov-line grow">
      <div class="mono muted" style="font-size:10px;letter-spacing:.12em">${esc(state.sc.system.headTitle.toUpperCase())}</div><b>${esc(E.govHeadName(state))}</b>
      <div class="muted">${esc(state.gov.parties.map(id => P(id)?.short).join(' + '))}</div>
      <div style="margin-top:3px">İstikrar <b class="num" style="font-family:var(--mono);font-size:13px">${fmt(state.stability, 0)}</b><span class="muted">/100</span></div></div></div>
    <div class="kpis">
      <div class="kpi"><b>${fmt(state.econ.inflation)}</b><span>Enflasyon %</span></div>
      <div class="kpi"><b>${fmt(state.econ.unemployment)}</b><span>İşsizlik %</span></div>
      <div class="kpi"><b>${signed(state.econ.growth)}</b><span>Büyüme %</span></div>
    </div>
    <div class="col" style="gap:7px">${ps.slice(0, 9).map(p => `<div class="poll-row ${p.id === state.playerId ? 'me' : ''}">${partyLogo(state, p, 24)}<div><div class="row" style="justify-content:space-between"><span>${esc(p.short)}</span><span class="seats">${p.seats ? p.seats + ' snd.' : ''}</span></div><div class="pb"><i style="width:${p.poll / maxPoll * 100}%;background:${p.color}"></i></div></div><b>${fmt(p.poll)}</b></div>`).join('')}</div>
    <div class="mono muted" style="font-size:10px;letter-spacing:.06em">AYLIK ANKET ORTALAMASI · % OY</div>`;
}

const MODES = [
  ['party', 'ballot', 'Anket'], ['election', 'box', 'Son seçim'], ['approval', 'smile', 'Memnuniyet'], ['religion', 'dome', 'Din'], ['ethnic', 'faces', 'Etnik'],
  ['occupation', 'tools', 'Meslek'], ['income', 'coins', 'Gelir'], ['education', 'cap', 'Eğitim'], ['urban', 'city', 'Kentleşme'], ['age', 'hourglass', 'Yaşlı nüfus'], ['population', 'dots', 'Yoğunluk'],
];
function renderModes() {
  const occSel = `<select id="occSel">${OCCUPATIONS.map(o => `<option value="${o.id}" ${map.sub === o.id ? 'selected' : ''}>${o.name}</option>`).join('')}</select>`;
  $('#modes').innerHTML = MODES.map(([id, icn, l]) => `<button data-m="${id}" class="${map.mode === id ? 'on' : ''}" ${id === 'election' && !state.elections.length ? 'disabled title="Henüz seçim yapılmadı"' : ''}>${ic(icn, 15)}${l}</button>`).join('') +
    (map.mode === 'occupation' ? occSel : '') + `<span class="sep"></span><button data-w="political" class="${map.worldMode === 'political' ? 'on' : ''}">${ic('globe', 15)}Atlas</button><button data-w="diplomacy" class="${map.worldMode === 'diplomacy' ? 'on' : ''}">${ic('handshake', 15)}İlişkiler</button>`;
  $$('#modes [data-m]').forEach(b => b.addEventListener('click', () => { map.setMode(b.dataset.m); renderModes(); }));
  $$('#modes [data-w]').forEach(b => b.addEventListener('click', () => { map.setWorldMode(b.dataset.w); renderModes(); }));
  $('#occSel')?.addEventListener('change', e => { map.setMode('occupation', e.target.value); renderModes(); });
  renderLegend();
}
function renderLegend() {
  const lb = $('#legendBox');
  const ramp = (stops, lo, hi) => `<span>${lo}<span class="ramp" style="background:linear-gradient(90deg,${stops.join(',')})"></span>${hi}</span>`;
  const label = { income: ['Yoksul', 'Varlıklı'], education: ['Az eğitimli', 'Üniversiteli'], urban: ['Kırsal', 'Kentsel'], age: ['Genç', 'Yaşlı'], population: ['Seyrek', 'Yoğun'], occupation: ['Az', 'Çok'] };
  let html = '';
  if (map.mode === 'party' || map.mode === 'election') html = state.parties.filter(p => p.poll > 1.5).map(p => `<span><i style="background:${p.color}"></i>${esc(p.short)}</span>`).join('') + '<span class="muted">· koyu = açık farkla önde</span>';
  else if (map.mode === 'religion') html = state.sc.religions.map(r => `<span><i style="background:${r.color}"></i>${esc(r.name)}</span>`).join('');
  else if (map.mode === 'ethnic') html = state.sc.ethnics.map(r => `<span><i style="background:${r.color}"></i>${esc(r.name)}</span>`).join('');
  else if (map.mode === 'approval') html = ramp(APPROVAL_RAMP, 'Öfkeli', 'Memnun');
  else html = ramp(RAMP, ...(label[map.mode] || ['Düşük', 'Yüksek']));
  if (map.worldMode === 'diplomacy') html += `<span class="muted">·</span><span><i style="background:#9e2b25"></i>Gergin</span><span><i style="background:#3f7a4f"></i>Dost</span>`;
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
      <div class="stat"><b style="color:${satColor(appr)}">%${fmt(appr, 0)}</b><span>Hükümete memnuniyet</span></div><div class="stat"><b>%${fmt((r.urban ?? 0.6) * 100, 0)}</b><span>Kentleşme</span></div></div>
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
    const rel = state.relations[c.id] ?? 0;
    const tr = state.treaties.filter(t => t.c === c.id).map(t => `<span class="chip">${ic(TREATY[t.type][0], 13)} ${TREATY[t.type][1]}</span>`).join('');
    const leader = E.foreignLeader(state, c.id);
    html = infoHead(`${esc(c.cont)}${c.sub ? ' · ' + esc(c.sub) : ''}`, `<span class="row" style="gap:10px">${flagImg(c.iso2, 34)}${esc(c.name)}</span>`) + `<div class="ibody">
      <div class="stat-grid"><div class="stat"><b>${fmt(c.pop / 1e6, 1)} M</b><span>Nüfus</span></div><div class="stat"><b>$${fmt(c.gdp / 1000, 0)} mlr</b><span>GSYH</span></div></div>
      ${leader ? `<div class="row">${badge({ lang: 'tr', title: leader, text: leader, color: hashColor(c.id), size: 42, cls: 'face' })}<div><div class="mono muted" style="font-size:10px;letter-spacing:.12em">DEVLET/HÜKÜMET BAŞKANI</div><b style="font-family:var(--display);font-size:16px">${esc(leader)}</b></div></div>` : ''}
      <div><div class="row small" style="justify-content:space-between"><span class="mono muted" style="font-size:10px;letter-spacing:.12em">İLİŞKİ</span><b class="num" style="color:${rel >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(rel, 0)}</b></div>
      <div style="height:10px;background:#00000014;margin-top:4px;position:relative;border:1px solid var(--rule)"><i style="position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:var(--ink)"></i><i style="position:absolute;left:${rel >= 0 ? 50 : 50 + rel / 2}%;height:100%;width:${Math.abs(rel) / 2}%;background:${rel >= 0 ? 'var(--good)' : 'var(--bad)'}"></i></div></div>
      ${tr ? `<div class="chips">${tr}</div>` : ''}
      <div class="card"><h3>Diplomatik adımlar</h3><div class="col" style="gap:6px">${DIPLO_ACTIONS.map(a => `<button class="btn sm" style="justify-content:space-between" data-da="${a.id}" ${!E.isGovHead(state) && !a.oppositionOk ? 'disabled' : ''}><span class="row" style="gap:7px">${ic(DIPLO_IC[a.id] || 'globe', 14)}${esc(a.name)}</span><span class="mono" style="font-weight:400">${a.pc} SRM</span></button>`).join('')}
      <button class="btn sm primary" id="infoChat">${ic('chat', 14)} Liderle görüş</button></div></div>
      ${!E.isGovHead(state) ? '<div class="note">Dış politika adımları yalnızca hükümet başkanıyken mümkündür.</div>' : ''}</div>`;
  }
  box.innerHTML = html; box.classList.remove('hidden'); hydrate(box);
  document.body.classList.add('info-open');
  $('#infoClose')?.addEventListener('click', () => { ui.sel = null; map.select(null); renderInfo(); });
  $('#infoPeople')?.addEventListener('click', () => { ui.peopleScope = sel.rid; showPanel('people'); });
  $('#infoRally')?.addEventListener('click', () => {
    const name = sel.kind === 'district' ? `${sel.d.name} (${state.sc.regions[sel.d.district]?.name})` : state.sc.regions[sel.rid].name;
    addAction(`${name}'da büyük bir miting düzenle ve yerel sorunları dinle.`);
  });
  $('#infoChat')?.addEventListener('click', () => startChat('country', [sel.id]));
  $$('#info [data-da]').forEach(b => b.addEventListener('click', () => {
    const r = E.diploAction(state, sel.id, b.dataset.da);
    toast(esc(r.msg), r.ok && r.accepted !== false ? 'good' : 'bad');
    renderAll(); save();
  }));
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
  actions() {
    const p = me();
    return {
      title: 'Eylemler',
      html: `<div>${fmtDate(state.t)} için <b>${esc(p.short)}</b> eylemlerini gönderin. Eylemleriniz dünyanın nasıl tepki vereceğini etkiler.${E.monthsToElection(state) <= 3 ? ' <span class="tag kampanya">Kampanya dönemi: etkiler artırıldı</span>' : ''}</div>
        <button class="ideas-btn" id="ideasBtn">${ic('bulb', 16)} Eylem fikirleri yardımı</button>
        <div id="ideas" class="col"></div>
        <div class="col" id="queue">${state.pendingActions.map((a, i) => `<div class="action-q"><span class="no">${i + 1}.</span><span>${esc(a)}</span><button class="close" data-rm="${i}" title="Kaldır">${ic('x', 14)}</button></div>`).join('') || '<div class="note">Bu ay için henüz eylem yok. Örn: "İzmir\'de emeklilerle buluşma ve miting", "Gençlere yönelik barınma programı açıkla", "DEM Parti ile görüşme".</div>'}</div>
        ${state.actionLog.length ? `<div class="card"><h3>Eylem defteri</h3>${state.actionLog.slice(-8).reverse().map(a => `<div class="small" style="padding:6px 0;border-bottom:1px dotted var(--rule)"><span class="mono muted" style="font-size:10.5px">${fmtDate(a.t).toUpperCase()}</span><div>${esc(a.text)}</div>${a.outcome ? `<div class="muted" style="font-style:italic">— ${esc(a.outcome)}</div>` : ''}</div>`).join('')}</div>` : ''}
        <div class="mono muted" style="font-size:10.5px">${AI.aiEnabled() ? 'Yapay zekâ modu: eylemleriniz serbest metinle yorumlanır.' : 'Çevrimdışı mod: anahtar kelimelerle yorumlanır (miting, reklam, bağış, program, il adları…). Ayarlar\'dan Claude bağlayın.'}</div>`,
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
      const icons = c.kind === 'country' ? badge({ lang: 'tr', title: E.foreignLeader(state, c.with[0]), text: state.countryInfo[c.with[0]]?.name, color: hashColor(c.with[0]), size: 40, cls: 'face' }) : c.with.slice(0, 2).map(id => leaderPhoto(state, P(id), 40)).join('');
      return `<div class="list-item" data-chat="${c.id}"><div class="row" style="gap:-8px">${icons}</div><div class="grow"><div class="ttl">${esc(c.title)}</div><div class="sub">${esc((last?.text || '').slice(0, 90))}</div></div><button class="close" data-del="${c.id}" title="Sil">${ic('trash', 15)}</button></div>`;
    }).join('')).join('');
    return {
      title: 'Görüşmeler',
      html: html || '<div class="muted">Henüz görüşme yok. Parti liderleriyle ittifak, koalisyon veya kanun desteği pazarlığı yapın; hükümetteyseniz yabancı liderlerle diplomasi yürütün.</div>',
      footer: `<button class="btn primary" style="width:100%" id="newChat">Yeni görüşme başlat</button>`,
      after() {
        $$('[data-chat]').forEach(li => li.addEventListener('click', (e) => { if (e.target.dataset.del) return; ui.chatId = li.dataset.chat; showPanel('chats'); }));
        $$('[data-del]').forEach(b => b.addEventListener('click', () => { state.chats = state.chats.filter(c => c.id !== b.dataset.del); save(); showPanel('chats'); }));
        $('#newChat').addEventListener('click', newChatModal);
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
      html: `<div class="card"><div class="row">${leaderPhoto(state, P(state.gov.head), 48)}<div class="grow"><b>${esc(E.govHeadName(state))}</b><div class="muted small">${esc(sys.headTitle)} · ${esc(state.gov.parties.map(id => P(id)?.short).join(' + '))}</div><div class="small">Meclis desteği: ${govSeats}/${sys.seats} ${govSeats >= sys.seatsMajority ? '<span class="good">(çoğunluk)</span>' : '<span class="bad">(azınlık)</span>'}</div></div></div></div>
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
          for (const [k, v] of Object.entries(changes)) { const r = E.setPolicy(state, k, v); if (!r.ok) toast(esc(r.msg), 'bad'); }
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
        ${state.alliances.length ? `<div class="card"><h3>İttifaklar</h3>${state.alliances.map(a => `<div class="row small" style="margin-bottom:6px"><b>${esc(a.name)}</b><span class="muted">${a.members.map(m => esc(P(m)?.short)).join(' + ')}</span>${a.members.includes(state.playerId) ? `<button class="btn sm ghost" data-leave="${a.id}">Ayrıl</button>` : ''}</div>`).join('')}</div>` : ''}
        ${ps.map(p => `<div class="card"><div class="row">${partyLogo(state, p, 46)}<div class="grow"><b>${esc(p.name)}</b><div class="muted small">${esc(p.short)} · %${fmt(p.poll)} · ${p.seats} sandalye${state.gov.parties.includes(p.id) ? ' · <span class="good">hükümette</span>' : ''}</div></div></div>
          <div class="row" style="margin-top:8px">${leaderPhoto(state, p, 40)}<div class="grow small"><b>${esc(p.leader)}</b><div class="muted">Ekonomi ${p.econ > 0.15 ? 'sağ' : p.econ < -0.15 ? 'sol' : 'merkez'} · ${p.social > 0.15 ? 'muhafazakâr' : p.social < -0.15 ? 'özgürlükçü' : 'merkez'}</div></div>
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
    const row = (x) => `<div class="list-item" data-cc="${x.id}"><div class="grow"><div class="ttl">${esc(x.c.name)}</div><div class="sub">${E.foreignLeader(state, x.id) ? esc(E.foreignLeader(state, x.id)) + ' · ' : ''}${fmt(x.c.pop / 1e6, 1)} M</div></div><b style="color:${x.v >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(x.v, 0)}</b></div>`;
    return {
      title: 'Diplomasi',
      html: `<div class="muted small">${E.isGovHead(state) ? 'Haritada bir ülkeye dokunarak diplomatik adımlar atın veya liderleriyle görüşün.' : 'Muhalefetteyken yalnızca resmi ziyaret ve görüşme yapabilirsiniz; dış politika hükümetin elinde.'}</div>
        <input id="dipSearch" placeholder="Ülke ara…">
        <div id="dipResults" class="col"></div>
        ${state.treaties.length ? `<div class="card"><h3>Anlaşmalar</h3>${state.treaties.map(t => `<div class="small">${ic(TREATY[t.type][0], 13)} ${TREATY[t.type][1]} — ${esc(state.countryInfo[t.c]?.name || t.c)} <span class="muted">(${fmtDate(t.t)})</span></div>`).join('')}</div>` : ''}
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

  news() {
    const groups = {};
    for (const n of state.news.slice(0, 120)) (groups[n.t] = groups[n.t] || []).push(n);
    return {
      title: 'Gazete',
      kicker: `${state.sc.name} baskısı · ${fmtDate(state.t)}`,
      html: Object.keys(groups).sort((a, b) => b - a).map(t => `<div class="date-sep">${fmtDate(+t)}</div>` + groups[t].map(n => `<div class="news-item">${n.party && P(n.party) ? partyLogo(state, P(n.party), 34) : `<span class="badge" style="--c:var(--paper2);--s:34px;color:var(--ink);text-shadow:none">${ic(n.tag === 'dünya' ? 'globe' : n.tag === 'ekonomi' ? 'chart' : n.tag === 'toplum' ? 'people' : 'paper', 18)}</span>`}<div class="grow"><span class="tag ${esc(n.tag)}">${esc(n.tag || 'siyaset')}</span><h4>${esc(n.title)}</h4>${n.body ? `<p>${esc(n.body)}</p>` : ''}</div></div>`).join('')).join(''),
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
  if (state.pendingActions.length >= 6) return toast('Bir ayda en fazla 6 eylem planlayabilirsiniz.', 'bad');
  state.pendingActions.push(text);
  toast('EYLEM EKLENDİ — ' + esc(text.slice(0, 70)));
  renderAll(); if (ui.panel !== 'actions') showPanel('actions');
  setTimeout(() => { const i = $('#actInput'); if (i) i.value = ''; }, 0);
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
    $('#ncList').innerHTML = countries.filter(c => !q || c.name.toLowerCase().includes(q) || c.en.toLowerCase().includes(q)).slice(0, 30).map(c => `<div class="list-item" data-nc="${c.id}"><div class="grow"><div class="ttl">${esc(c.name)}</div><div class="sub">${esc(E.foreignLeader(state, c.id) || '')}</div></div><b style="color:${(state.relations[c.id] ?? 0) >= 0 ? 'var(--good)' : 'var(--bad)'}">${signed(state.relations[c.id] ?? 0, 0)}</b></div>`).join('');
    $$('[data-nc]').forEach(li => li.addEventListener('click', () => { closeModal(); startChat('country', [li.dataset.nc]); }));
  };
  render();
  $('#ncSearch').addEventListener('input', e => render(e.target.value.toLowerCase()));
}

function startChat(kind, withIds) {
  const title = kind === 'country' ? `${state.countryInfo[withIds[0]]?.name || withIds[0]} ile diplomatik görüşme` : `${withIds.map(id => P(id).short).join(', ')} ile görüşme`;
  const c = { id: 'c' + Date.now(), kind, with: withIds, title, t: state.t, messages: [] };
  state.chats.unshift(c); ui.chatId = c.id; showPanel('chats');
}

function chatView() {
  const c = state.chats.find(x => x.id === ui.chatId);
  if (!c) { ui.chatId = null; return PANELS.chats(); }
  const speakerBadge = (name) => {
    if (c.kind === 'country') return badge({ lang: 'tr', title: E.foreignLeader(state, c.with[0]), text: name, color: hashColor(c.with[0]), size: 20, cls: 'face' });
    const p = state.parties.find(p => p.leader.includes(name) || p.short === name); return p ? leaderPhoto(state, p, 20) : '';
  };
  const speakerColor = (name) => c.kind === 'country' ? 'var(--ink2)' : (state.parties.find(p => p.leader.includes(name) || p.short === name)?.color || 'var(--ink)');
  return {
    title: c.title,
    html: `<button class="btn sm" id="chatBack">${ic('left', 14)} Görüşmeler</button>
      <div class="msgs">${c.messages.map(m => m.from === 'me' ? `<div class="msg me">${esc(m.text)}</div>` : m.from === 'sys' ? `<div class="msg sys">${esc(m.text)}</div>` : `<div class="msg them" style="--c:${speakerColor(m.from)}"><div class="who">${speakerBadge(m.from)}${esc(m.from)}</div>${esc(m.text)}</div>`).join('') || '<div class="muted small">Görüşmeyi başlatın. Örn: "Önümüzdeki seçimde ittifak kurmaya ne dersiniz?", "Asgari ücret teklifimize destek verir misiniz?"</div>'}</div>
      <div id="chatTyping" class="muted small hidden"><span class="spinner"></span> yazıyor…</div>`,
    footer: `<div class="composer"><textarea id="chatInput" rows="2" placeholder="Mesajınızı yazın…"></textarea><button class="send" id="chatSend" title="Gönder">${ic('right', 20)}</button></div>`,
    scrollBottom: true,
    after() {
      $('#chatBack').addEventListener('click', () => { ui.chatId = null; showPanel('chats'); });
      const send = async () => {
        const text = $('#chatInput').value.trim(); if (!text || ui.busy) return;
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
        save(); if (ui.panel === 'chats' && ui.chatId === c.id) showPanel('chats'); renderStatus();
      };
      $('#chatSend').addEventListener('click', send);
      $('#chatInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    },
  };
}

function applyAgreement(c, ag) {
  if (!ag || ag.type === 'none' || !ag.accepted) return;
  const partners = c.kind === 'party' ? c.with : [];
  const sysMsg = (t) => c.messages.push({ from: 'sys', text: t });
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
async function nextMonth() {
  if (ui.busy || !state) return;
  if (state.dilemma) return showDilemma();
  ui.busy = true;
  const btn = $('#nextBtn'); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span><small>DÜNYA TEPKİ VERİYOR</small>';
  const actions = [...state.pendingActions];
  let fx = null, outcomes = [];
  try {
    if (AI.aiEnabled()) {
      fx = await AI.aiTurn(state, actions);
      outcomes = (fx.actionResults || []).map(r => r.outcome);
      if (fx.summary) toast(esc(fx.summary), '');
    }
  } catch (e) {
    console.error(e);
    toast('Yapay zekâ turu işlenemedi (' + esc(e.message || e) + '). Çevrimdışı motor kullanıldı.', 'bad');
    fx = null;
  }
  if (!fx) {
    const rng = E.rngFor(state, 5);
    const res = E.offlineResolveActions(state, actions, rng);
    outcomes = res.map(r => `${r.note}: anket ${signed(r.delta, 2)}${r.funds ? `, kasa ${signed(r.funds, 0)}` : ''}`);
    fx = E.offlineWorldEvents(state, rng);
  }
  actions.forEach((a, i) => state.actionLog.push({ t: state.t, text: a, outcome: outcomes[i] || '' }));
  if (state.actionLog.length > 80) state.actionLog.splice(0, state.actionLog.length - 80);
  // oyuncu tekliflerinin oylanması
  for (const b of state.bills.filter(b => b.status === 'pending')) {
    const r = E.voteBill(state, b); b.votes = r; b.status = r.passed ? 'passed' : 'failed';
    if (r.passed) { E.applyBill(state, b); E.applyPollDelta(state, state.playerId, 0.3 + (b.popularity || 0) * 0.05); }
    else E.applyPollDelta(state, state.playerId, Math.max(0, (b.popularity || 0) * 0.03));
    E.addNews(state, { title: `"${b.title}" ${r.passed ? 'kabul edildi' : 'reddedildi'}`, body: `${state.sc.system.legislature}: ${r.yes} evet, ${r.no} hayır, ${r.abst} çekimser.${r.senate ? ` Senato: ${r.senate.yes}–${r.senate.no}.` : ''}`, tag: 'siyaset', party: b.sponsor });
    toast(`${r.passed ? 'KABUL' : 'RET'} — ${esc(b.title)}: ${r.yes}–${r.no}`, r.passed ? 'good' : 'bad');
  }
  const { electionDue } = E.advanceMonth(state, fx);
  ui.busy = false; btn.disabled = false; btn.innerHTML = 'Sonraki ay<small>AYI KAPAT</small>';
  save(); renderAll();
  if (electionDue) return electionNight();
  if (state.dilemma) showDilemma();
}

function showDilemma() {
  const d = state.dilemma;
  ui.modalLocked = true;
  openModal(`${mhead('Acil durum · karar bekleniyor', esc(d.title))}<div class="content"><p style="font-size:15.5px;line-height:1.55;margin:0">${esc(d.description)}</p>
    <div class="col">${d.options.map((o, i) => `<button class="btn" data-opt="${i}" style="text-align:left">${esc(o.label)}</button>`).join('')}</div></div>`);
  $$('[data-opt]').forEach(b => b.addEventListener('click', () => { ui.modalLocked = false; E.applyDilemmaOption(state, d.options[+b.dataset.opt]); closeModal(); save(); renderAll(); }));
}

// ───────────────────────── seçim gecesi ─────────────────────────
function electionNight() {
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
    try { const s = JSON.parse(await f.text()); if (s.v !== E.SAVE_VERSION) throw new Error('Sürüm uyumsuz'); closeModal(); ui.sel = null; ui.panel = null; await loadGame(s); toast('Oyun yüklendi.', 'good'); }
    catch (err) { toast('Kayıt okunamadı: ' + esc(err.message), 'bad'); }
  });
  $('#mNew').addEventListener('click', () => { if (confirm('Mevcut oyun silinsin mi?')) { localStorage.removeItem(SAVE_KEY); location.reload(); } });
}

function settingsModal() {
  const s = AI.getSettings();
  openModal(`${mhead('Ayarlar', 'Yapay zekâ')}<div class="content">
    <p class="small">Kürsü, eylemlerinizi yorumlamak, diğer partileri ve dünya liderlerini canlandırmak için <b>Claude</b> kullanır. Kendi Anthropic API anahtarınızı girin (console.anthropic.com, API Keys bölümü). Anahtar yalnızca bu tarayıcıda saklanır ve doğrudan Anthropic'e gönderilir.</p>
    <label class="col small">API anahtarı<input id="sKey" type="password" value="${esc(s.apiKey)}" placeholder="sk-ant-…" autocomplete="off"></label>
    <label class="col small">Model<select id="sModel">${AI.MODELS.map(m => `<option value="${m.id}" ${s.model === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    <label class="col small">Düşünme düzeyi (effort)<select id="sEffort">${['low', 'medium', 'high'].map(e => `<option value="${e}" ${s.effort === e ? 'selected' : ''}>${({ low: 'Düşük (hızlı)', medium: 'Orta (önerilen)', high: 'Yüksek (yavaş, ayrıntılı)' })[e]}</option>`).join('')}</select></label>
    <label class="row small"><input type="checkbox" id="sEnabled" ${s.enabled ? 'checked' : ''}> Yapay zekâyı kullan (kapalıyken çevrimdışı motor çalışır)</label>
    <p class="muted small">Not: Opus ve Sonnet modellerinde, model bir isteği reddederse yanıt sunucu tarafında otomatik olarak yedek modelle yeniden üretilir.</p>
  </div><footer><button class="btn" id="sCancel">İptal</button><button class="btn primary" id="sSave">Kaydet</button></footer>`);
  $('#sCancel').addEventListener('click', closeModal);
  $('#sSave').addEventListener('click', () => {
    AI.saveSettings({ apiKey: $('#sKey').value.trim(), model: $('#sModel').value, effort: $('#sEffort').value, enabled: $('#sEnabled').checked });
    closeModal(); toast(AI.aiEnabled() ? 'Yapay zekâ etkin.' : 'Çevrimdışı mod.', 'good'); if (ui.panel) showPanel(ui.panel, true);
  });
}

window.__kursu = { get state() { return state; }, E, AI, map: () => map };
boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<div class="toast bad" style="position:fixed;top:20px;left:20px">Başlatılamadı: ${esc(e.message)}</div>`); });
