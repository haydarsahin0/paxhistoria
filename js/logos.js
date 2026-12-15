// Parti logoları ve lider fotoğrafları: Wikipedia sayfa görselleri (oyun içinde canlı çekilir, önbelleğe alınır).
import { $$, esc, initials } from './util.js';

const CACHE_KEY = 'kursu-wikiimg-v1';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch { cache = {}; }
const pending = new Map(); // key -> Promise
let queue = {}; let timer = null;

function save() { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* dolu */ } }

function flush() {
  timer = null;
  const q = queue; queue = {};
  for (const [lang, items] of Object.entries(q)) {
    const titles = [...new Set(items.map(i => i.title))];
    for (let i = 0; i < titles.length; i += 40) {
      const chunk = titles.slice(i, i + 40);
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=pageimages&piprop=thumbnail&pithumbsize=200&pilicense=any&redirects=1&titles=${encodeURIComponent(chunk.join('|'))}`;
      fetch(url).then(r => r.json()).then(j => {
        const map = {};
        for (const n of j.query?.normalized || []) map[n.to] = n.from;
        const red = {};
        for (const n of j.query?.redirects || []) red[n.to] = n.from;
        for (const p of Object.values(j.query?.pages || {})) {
          let orig = p.title;
          if (red[orig]) orig = red[orig];
          if (map[orig]) orig = map[orig];
          const src = p.thumbnail?.source || '';
          cache[lang + '|' + orig] = src;
          cache[lang + '|' + p.title] = src;
        }
        for (const t of chunk) { const k = lang + '|' + t; if (!(k in cache)) cache[k] = ''; resolveKey(k); }
        save();
      }).catch(() => { for (const t of chunk) resolveKey(lang + '|' + t, true); });
    }
  }
}
const resolvers = new Map();
function resolveKey(k, failed = false) {
  const r = resolvers.get(k); if (!r) return;
  resolvers.delete(k); pending.delete(k);
  r(failed ? '' : (cache[k] || ''));
}

export function wikiImage(lang, title) {
  if (!title) return Promise.resolve('');
  const k = lang + '|' + title;
  if (k in cache) return Promise.resolve(cache[k]);
  if (pending.has(k)) return pending.get(k);
  const p = new Promise(res => resolvers.set(k, res));
  pending.set(k, p);
  (queue[lang] = queue[lang] || []).push({ title });
  if (!timer) timer = setTimeout(flush, 60);
  return p;
}

// Rozet HTML'i: önce baş harfler, görsel gelince üstüne yerleşir
export function badge({ lang, title, text, color = '#555', size = 32, round = true, cls = '' }) {
  return `<span class="badge ${round ? 'round' : ''} ${cls}" style="--c:${color};--s:${size}px" data-wl="${esc(lang || '')}" data-wt="${esc(title || '')}"><b>${esc(initials(text).slice(0, 3))}</b></span>`;
}

export function hydrate(root = document) {
  for (const el of $$('.badge[data-wt]:not([data-done])', root)) {
    el.dataset.done = '1';
    const lang = el.dataset.wl, title = el.dataset.wt;
    if (!lang || !title) continue;
    wikiImage(lang, title).then(src => {
      if (!src) return;
      const img = new Image();
      img.alt = ''; img.referrerPolicy = 'no-referrer';
      img.onload = () => { el.appendChild(img); el.classList.add('has-img'); };
      img.src = src;
    });
  }
}

export const partyLogo = (state, p, size = 32) => badge({ lang: state.sc.wikiLang, title: p.wiki, text: p.short, color: p.color, size, round: false, cls: 'logo' });
export const leaderPhoto = (state, p, size = 40) => badge({ lang: state.sc.wikiLang, title: p.leaderWiki, text: p.leader, color: p.color, size, round: true, cls: 'face' });
