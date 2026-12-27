// Everything wren works out by itself: no screen, no files, no internet, so it can all be tested (tests/brain.js).

// ── what did you type? ──
export const ENGINES = {
  google: ['Google', 'https://www.google.com/search?q='], duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q='], bing: ['Bing', 'https://www.bing.com/search?q='],
  brave: ['Brave Search', 'https://search.brave.com/search?q='], ecosia: ['Ecosia', 'https://www.ecosia.org/search?q='], startpage: ['Startpage', 'https://www.startpage.com/sp/search?query='], wikipedia: ['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='],
};
export const search = (text, engine) => (ENGINES[engine] || ENGINES.google)[1] + encodeURIComponent(text.trim());
/** Places that answer in sentences. wren only opens them with your question filled in; the answering is theirs. */
export const ASKERS = {
  google: ['Google AI Mode', 'https://www.google.com/search?udm=50&q='], perplexity: ['Perplexity', 'https://www.perplexity.ai/search?q='], chatgpt: ['ChatGPT', 'https://chatgpt.com/?q='],
  claude: ['Claude', 'https://claude.ai/new?q='], duck: ['Duck.ai', 'https://duckduckgo.com/?ia=chat&q='],
};
export const askAI = (text, who) => (ASKERS[who] || ASKERS.google)[1] + encodeURIComponent(text.trim());
/** Google's "are you a robot?" page: what you had asked for, or null when it isn't that page. */
export function sorry(url) {
  try { const u = new URL(url); if (!/^(www\.|ipv[46]\.)?google\.[a-z.]+$/.test(u.host) || !u.pathname.startsWith('/sorry/')) return null; const c = new URL(u.searchParams.get('continue') || 'x:'); return c.searchParams.get('q')?.trim() || ''; } catch { return url?.includes('google.') && url.includes('/sorry/') ? '' : null; }
}
/** What was looked up on this page, if it's a page of search results. */
export function asked(url) {
  try {
    const u = new URL(url); for (const [, base] of [...Object.values(ASKERS), ...Object.values(ENGINES)]) { const b = new URL(base); if (u.host === b.host && u.pathname === b.pathname) { const q = u.searchParams.get([...b.searchParams.keys()].at(-1)); if (q) return q.trim(); } }
  } catch { /* not an address */ } return '';
}

const FILES = /\.(js|jsx|ts|tsx|css|json|md|txt|cs|cpp|h|exe|dll|yml|yaml|ini|log|env|html?|png|jpe?g|gif|docx?|xlsx?|pptx?|zip|csv|toml|lock|bat|ps1)$/i;
/** An address if it looks like one, or null when it's something to look up. */
export function address(text) {
  const s = text.trim(); if (!s || /\s/.test(s)) return null;
  if (/^(https?|file):\/\//i.test(s)) { try { return new URL(s).href; } catch { return null; } }
  if (/^(about:blank|view-source:https?:)/i.test(s)) return s;
  const m = /^([^/?#@:]+)(:\d{1,5})?([/?#].*)?$/.exec(s); if (!m) return null;
  const [, host, port, rest] = m, local = /^localhost$|\.(localhost|test|local)$/i.test(host), ip = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) && host.split('.').every(n => n < 256);
  if (!local && !ip && (!/^[^.]+(\.[^.]+)*\.([a-z]{2,24}|xn--[a-z0-9-]+)$/i.test(host) || /[^\p{L}\p{N}.-]/u.test(host) || (!rest && !port && FILES.test(host)))) return null;
  try { return new URL((local || ip ? 'http://' : 'https://') + s).href; } catch { return null; }
}
export const where = (text, engine) => address(text) || search(text, engine);

export function pretty(url) {
  try {
    const u = new URL(url); if (u.protocol === 'file:') return { host: decodeURIComponent(u.pathname.split('/').pop()), rest: '', safe: true, file: true };
    let rest = u.pathname + u.search; if (rest === '/') rest = ''; try { rest = decodeURI(rest); } catch { /* as it is, then */ }
    return { host: u.host.replace(/^www\./, ''), rest, safe: u.protocol === 'https:' || /^(localhost|127\.|\[::1\])/.test(u.host) };
  } catch { return { host: url || '', rest: '', safe: true }; }
}
export const site = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** example.co.uk out of news.example.co.uk. Good enough for sorting tabs; nothing about safety hangs on it. */
export const family = url => { const p = site(url).split('.'); if (p.length < 3 || /^\d+$/.test(p.at(-1))) return p.join('.'); return p.slice(p.at(-1).length === 2 && p.at(-2).length <= 3 ? -3 : -2).join('.'); };
/** The same page, whatever was stuck on the end of its address to follow you around. */
export function plain(url) {
  try { const u = new URL(url); for (const k of [...u.searchParams.keys()]) if (/^(utm_\w+|fbclid|gclid|dclid|msclkid|mc_[ce]id|igshid|ref_src|_hsenc|_hsmi|yclid|twclid)$/i.test(k)) u.searchParams.delete(k); u.hash = /^#[!/]/.test(u.hash) ? u.hash : ''; return u.href.replace(/\/$/, ''); } catch { return url; }
}

// ── which of these did you mean? ──
export const words = s => (s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[\p{L}\p{N}]+/gu) || [];
/** How well a page fits what's typed. 0 is not at all. Every word has to be somewhere. */
export function fits(q, item) {
  const typed = words(q); if (!typed.length) return 0;
  const t = words(item.t), h = site(item.u), u = (item.u || '').toLowerCase(); let score = 0;
  for (const w of typed) {
    let best = 0;
    if (h.startsWith(w)) best = 9; else if (h.includes(w)) best = 5;
    for (const x of t) if (x === w) best = Math.max(best, 6); else if (x.startsWith(w)) best = Math.max(best, 4);
    if (!best && w.length > 2 && (u.includes(w) || t.some(x => x.includes(w)))) best = 1.5;
    if (!best) return 0; score += best;
  }
  const days = (Date.now() - (item.at || 0)) / 864e5;
  return score / typed.length + Math.min(4, Math.log2(1 + (item.n || 1))) + (days < 1 ? 2 : days < 7 ? 1 : 0) + (!/\w\/./.test(u.replace(/^\w+:\/\//, '')) ? 1.5 : 0);
}

// ── the gist ──
const DULL = new Set(`a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each even few for from further get got had has have having he her here hers him his how however i if in into is it its itself just know like made make many may me might more most much must my new no nor not now of off on once one only or other our out over own per said same say says she should since so some still such than that the their them then there these they this those through to too under until up us use used very was way we well were what when where which while who whom why will with within without would year years you your yours`.split(' '));
const NOISE = /\b(cookies?|subscribe|newsletter|sign (up|in)|log ?in|copyright|all rights reserved|advertis|click here|privacy policy|terms of (use|service)|share (this|on)|follow us|read more|download (the|our) app)\b|©/i;
const seg = (kind, text) => { try { return [...new Intl.Segmenter(undefined, { granularity: kind }).segment(text)].map(s => s.segment); } catch { return kind === 'sentence' ? text.match(/[^.!?。！？]+[.!?。！？]*["”’)]*\s*/g) || [text] : text.split(/\b/); } };
const stem = w => w.length > 4 ? w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '') : w;
const keys = text => words(text).filter(w => (w.length > 2 || /\p{Script=Han}/u.test(w)) && !DULL.has(w) && !/^\d$/.test(w)).map(stem);

export function sentences(blocks) {
  const out = []; let head = '';
  for (const b of blocks) {
    if (/^h/.test(b.k)) { head = b.x; continue; } if (b.k !== 'p' && b.k !== 'li' && b.k !== 'q') continue;
    let held = '';
    for (const s of seg('sentence', b.x.replace(/\[(\d+|[a-z]|citation needed|note \d+)\]/g, ''))) {
      held += s; if (/(\b(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Jr|vs|etc|No|Prof|approx|e\.g|i\.e|c|ca)\.)\s*$/.test(held)) continue; // that full stop wasn't the end
      const x = held.trim(); held = ''; if (x) out.push({ x, head, i: out.length });
    }
    if (held.trim()) out.push({ x: held.trim(), head, i: out.length });
  }
  return out;
}
/** The sentences that carry a page: the ones sharing the most with everything else in it, without saying the same thing twice.
    wren picks the page's own words. It never writes new ones, so it can't make anything up. */
export function gist(blocks, title = '', n = 5) {
  const all = sentences(blocks), pool = all.filter(s => s.x.length >= 55 && s.x.length <= 460 && !NOISE.test(s.x)); if (pool.length <= n) return pool;
  const seen = new Map(), t = new Set(keys(title)); for (const s of all) for (const w of new Set(s.w = keys(s.x))) seen.set(w, (seen.get(w) || 0) + 1);
  const top = Math.max(...seen.values());
  for (const s of pool) {
    const w = [...new Set(s.w)]; s.score = w.reduce((a, k) => a + (seen.get(k) / top) * (t.has(k) ? 1.7 : 1), 0) / Math.pow(Math.max(9, w.length), 0.5);
    s.score *= s.i === 0 ? 2.2 : s.i < 3 ? 1.5 : s.i < all.length * .12 ? 1.15 : 1; if (/\d/.test(s.x)) s.score *= 1.06;
    if (/^(but|and|so|or|he|she|they|it|this|that|these|those|however|then|there)\b/i.test(s.x)) s.score *= .8; if (/\?["”’]?$/.test(s.x)) s.score *= .6; if (/^["“‘]/.test(s.x)) s.score *= .85;
  }
  const chosen = [];
  while (chosen.length < n && pool.length) {
    let best = null, at = 0;
    pool.forEach((s, i) => { const same = Math.max(0, ...chosen.map(c => overlap(s.w, c.w))), v = s.score * (1 - same); if (!best || v > best) { best = v; at = i; } });
    chosen.push(pool.splice(at, 1)[0]);
  }
  return chosen.sort((a, b) => a.i - b.i);
}
const overlap = (a, b) => { const B = new Set(b), A = new Set(a); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };

// Words that mean nearly the same, so asking one way finds what was written another way.
const KIN = `live life lifespan lifetime expectancy\ncost price fee paid pay charge\nbig size large height weight tall dimensions\nold age aged\nborn birth birthplace\ndie died death\nbegin start began founded origin originated established first\nmake made create created built developed invented\nbuy purchase sold sale order\nneed require required requirement\nfix solve solution repair\ndanger risk harmful unsafe toxic\nfast speed quick\nwhere location located\nopen hours closed opening\neat food diet fed\ncause reason because due\nuse used usage purpose`.split("\n").map(l => l.split(" ").map(stem));
const kin = w => [w, ...KIN.filter(l => l.includes(w)).flat()];

/** The parts of a page that best answer what you're looking for. */
export function forage(blocks, question, n = 6) {
  const q = [...new Set(keys(question.replace(/\bhow (long|old|tall|big|far|heavy|fast)\b/gi, "")))].map(kin); if (!q.length) return [];
  const all = sentences(blocks), has = (s, l) => s.w.has(l[0]) ? 1 : l.some(w => s.w.has(w)) ? .8 : 0, rare = q.map(() => 0); for (const s of all) { s.w = new Set(keys(s.x + " " + s.head)); q.forEach((l, i) => { if (has(s, l)) rare[i]++; }); }
  const want = /^(when|what year)/i.test(question.trim()) ? /\b(1\d{3}|20\d\d|january|february|march|april|may|june|july|august|september|october|november|december|century)\b/i : /^how (many|much|long|old|tall|big|far|heavy|fast)/i.test(question.trim()) ? /\d/ : null;
  for (const s of all) { s.score = q.reduce((a, l, i) => a + has(s, l) * (1 + Math.log(all.length / (1 + rare[i]) + 1)), 0); if (s.score && want?.test(s.x)) s.score *= 1.5; if (s.x.length < 25) s.score *= .4; }
  return all.filter(s => s.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, n);
}

/** The bit of a remembered page around the words you're looking for. */
export function around(text, q, room = 170) {
  const low = text.toLowerCase(), hits = words(q).map(w => low.indexOf(w)).filter(i => i >= 0); if (!hits.length) return text.slice(0, room);
  let from = Math.max(0, Math.min(...hits) - 50); if (from) from = text.indexOf(' ', from) + 1; return (from ? '…' : '') + text.slice(from, from + room).trim() + (from + room < text.length ? '…' : '');
}

// ── tidying ──
/** What could go: the same page twice, and empty tabs. The one you're looking at stays, then pinned ones, then the newest. */
export function spare(tabs, now) {
  const best = new Map(), out = [], rank = t => (t.id === now ? 1e18 : 0) + (t.pinned ? 1e17 : 0) + (t.sound ? 1e16 : 0) + (t.at || 0);
  for (const t of tabs) {
    if (!t.url) { if (t.id !== now) out.push(t); continue; }
    const k = (t.private ? '!' : '') + plain(t.url), b = best.get(k); if (!b) best.set(k, t); else if (rank(t) > rank(b)) { out.push(b); best.set(k, t); } else out.push(t);
  }
  return out;
}
/** Pinned first, then each trip, then each site's stray tabs together, in the order you opened them. */
export function grouped(tabs) {
  const many = new Map(); for (const t of tabs) if (t.trip) many.set(t.trip, (many.get(t.trip) || 0) + 1);
  const g = new Map(); for (const t of tabs) { const k = t.pinned ? '' : many.get(t.trip) > 1 ? 'trip ' + t.trip : family(t.url || '') || t.id; if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
  return [...(g.get('') || []), ...[...g].filter(([k]) => k).flatMap(([, l]) => l)];
}

// ── trips: the pages you opened from one another, hung between two poles ──
/** The wire, cut into its stretches: pinned tabs, then each trip. */
export function stretches(tabs) {
  const out = []; for (const t of tabs) { const k = t.pinned ? 'pins' : t.trip, last = out.at(-1); if (last && last.trip === k) last.tabs.push(t); else out.push({ trip: k, tabs: [t] }); } return out;
}
/** What to call a trip: what you looked up to start it, or else the first page's name without its tail. */
export function tripName(tabs) {
  const t = tabs[0]; if (!t) return ''; for (const x of tabs) for (const u of [...(x.past || []), x.url]) { const q = asked(u?.u || u); if (q) return cap(q).slice(0, 48); }
  return (t.title || '').split(/ +(?:-|\||:|–|—|·) +/)[0].trim().slice(0, 48) || site(t.url || '') || 'New trip';
}
const cap = s => s[0].toUpperCase() + s.slice(1);
/** Where a tab ends up belonging after it's been dragged: between two of a trip it joins that trip; away from its own, it starts one. */
export function belongs(tabs, i) {
  const t = tabs[i], a = tabs[i - 1], b = tabs[i + 1]; if (t.pinned) return t.trip; const l = a && !a.pinned ? a.trip : null, r = b && !b.pinned ? b.trip : null;
  if (l === t.trip || r === t.trip) return t.trip; if (l && l === r) return l; return tabs.some(x => x !== t && x.trip === t.trip) ? null : t.trip;
}

// ── when ──
export function laters(now = new Date()) {
  const at = (d, h) => { const x = new Date(now); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return +x; }, out = [['In an hour', +now + 36e5]];
  if (now.getHours() < 17) out.push(['This evening', at(0, 19)]); out.push(['Tomorrow morning', at(1, 9)]);
  const sat = (6 - now.getDay() + 7) % 7; if (sat > 1) out.push(['On Saturday', at(sat, 10)]); out.push(['Next Monday', at((8 - now.getDay()) % 7 || 7, 9)]); return out;
}
export function ago(at, now = Date.now()) {
  const s = (now - at) / 1000; if (s < 50) return 'just now'; if (s < 3000) return Math.round(s / 60) + ' min ago'; if (s < 80000) return Math.round(s / 3600) + (Math.round(s / 3600) === 1 ? ' hour ago' : ' hours ago');
  const d = Math.max(1, Math.round(s / 86400)); return d === 1 ? 'yesterday' : d < 30 ? d + ' days ago' : new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d > 300 ? 'numeric' : undefined });
}
export const size = b => b >= 1e9 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1e6 ? Math.round(b / 1048576) + ' MB' : b >= 1000 ? Math.round(b / 1024) + ' KB' : (b || 0) + ' B';
export const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

/** Chrome, Edge, Brave and Vivaldi all keep bookmarks in the same shape. */
export function theirs(json) {
  const out = [], walk = (n, f) => { if (n?.type === 'url' && /^https?:/.test(n.url)) out.push({ u: n.url, t: n.name || n.url, f }); for (const c of n?.children || []) walk(c, n.type === 'folder' && f !== null ? n.name : ''); };
  const r = JSON.parse(json).roots || {}; for (const k in r) walk(r[k], null); return out;
}

// ── the sky: what time it is, and what time of year ──
const DOWN_UNDER = /Australia|Auckland|Johannesburg|Harare|Maputo|Sao_Paulo|Buenos_Aires|Montevideo|Santiago/;
export const south = () => { try { return DOWN_UNDER.test(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return false; } };
export function sky(d = new Date(), down = false) {
  const m = (d.getMonth() + d.getDate() / 30 + (down ? 6 : 0)) % 12, long = Math.cos((m - 5.7) / 6 * Math.PI), up = 6.2 - 1.1 * long, set = 18.6 + 1.9 * long, h = d.getHours() + d.getMinutes() / 60;
  return { name: h < up - .7 || h >= set + .9 ? 'night' : h < up + 1 ? 'dawn' : h >= set - 1 ? 'dusk' : 'day', up, set, h, season: m < 2 || m >= 11 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn' };
}
/** A line for the start page, made only of things that are true: the hour, the day, and what you left behind. */
export function remark({ d = new Date(), name = '', trips = [], away = [], last = null } = {}) {
  const h = d.getHours(), day = `${d.getMonth() + 1}/${d.getDate()}`, n = name.trim(), to = n ? ', ' + n : '';
  const hello = { '1/1': `Happy new year${to}.`, '12/24': `Christmas Eve${to}.`, '12/25': `Merry Christmas${to}.`, '12/31': `Last day of the year${to}.` }[day] || (h < 5 ? `Still up${to}?` : h < 12 ? `Morning${to}.` : h < 18 ? `Afternoon${to}.` : h < 22 ? `Evening${to}.` : `Getting late${to}.`);
  const soon = away.filter(b => b.back - d < 432e5).length, t = trips[0];
  const fact = soon ? `${soon === 1 ? 'One page flies' : soon + ' pages fly'} back to you in the next few hours.` : t ? `“${t.name}” is still on the wire, ${count(t.n, 'tab')}.` : last ? `Last time you stopped at “${last.slice(0, 60)}”.` : 'Where to?';
  return [hello, fact];
}

// ── staying safe ──
const KNOWN = 'google.com youtube.com paypal.com microsoft.com apple.com amazon.com facebook.com instagram.com netflix.com github.com discord.com roblox.com steampowered.com chase.com bankofamerica.com wellsfargo.com coinbase.com linkedin.com dropbox.com'.split(' ');
const shapeOf = s => s.toLowerCase().replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd').replace(/[01358i|!]/g, c => ({ 0: 'o', 1: 'l', 3: 'e', 5: 's', 8: 'b', i: 'l', '|': 'l', '!': 'l' })[c]);
function apart(a, b) { // how many letters you'd have to change, up to 2
  if (Math.abs(a.length - b.length) > 1) return 2; let i = 0; while (i < a.length && a[i] === b[i]) i++; let x = a.length - 1, y = b.length - 1; while (x >= i && y >= i && a[x] === b[y]) { x--; y--; } return Math.max(x - i, y - i) + 1;
}
/** Is this address dressed up as one you trust? Gives the real one's name, or null. "sure" are sites you have a password for. */
export function lookalike(url, sure = []) {
  const f = family(url), h = site(url); if (!f || /^\d|^localhost$/.test(f)) return null; if (/(^|\.)xn--/.test(h)) return 'letters';
  const all = [...new Set([...sure.map(s => family('https://' + s)), ...KNOWN])]; if (all.includes(f)) return null; const end = s => s.slice(s.indexOf('.')), start = s => s.slice(0, s.indexOf('.'));
  for (const k of all) { if (start(k).length < 5) continue; if (shapeOf(f) === shapeOf(k) || (end(f) === end(k) && start(k).length > 5 && apart(start(f), start(k)) === 1)) return k; if (h.startsWith(k + '.') || h.includes('.' + k + '.')) return k; }
  return null;
}
const LETTERS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', DIGITS = '23456789', MARKS = '!#$%&*+-=?@_';
/** A password nobody could guess, without letters that look like each other. */
export function strong(len = 18, marks = true) {
  const all = LETTERS + DIGITS + (marks ? MARKS : ''), any = s => { const b = new Uint8Array(1), top = 256 - 256 % s.length; do crypto.getRandomValues(b); while (b[0] >= top); return s[b[0] % s.length]; };
  for (; ;) { const p = Array.from({ length: Math.max(8, len) }, () => any(all)).join(''); if (/[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && (!marks || /[^\w]|_/.test(p))) return p; }
}
