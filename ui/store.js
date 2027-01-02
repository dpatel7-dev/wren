// What Nerdium keeps. Small files, written a moment after something changes, read once at the start.
import { ask, tell } from './host.js';
import { words } from './brain.js';

export const S = {
  settings: { name: '', feathers: 'blue', look: 'auto', engine: 'google', ai: 'google', start: 'last', nap: 15, guard: true, allow: [], remember: false, askWhere: false, folder: '', world: 'daily', move: 'auto', met: false, doors: true, nodoor: [], darks: [], place: 'top', home: null, edges: 'smooth', logo: 'tile', unshown: [], note: '', https: true, smart: true, track: 'balanced', dns: 'auto', keep: true, fill: false },
  saved: [], away: [], trips: [], zaps: {}, perms: {}, downloads: [], session: null, count: { blocked: 0, back: 0 },
};
export const history = new Map(); // address -> { u, t, n, at }

const due = new Map();
export function save(name, wait = 600) { clearTimeout(due.get(name)); due.set(name, setTimeout(() => { due.delete(name); tell('file.write', { name: name + '.json', text: JSON.stringify(S[name]) }); }, wait)); }
/** Write down whatever is still waiting, now. */
export const flush = () => Promise.all([...due.keys()].map(name => { clearTimeout(due.get(name)); due.delete(name); return ask('file.write', { name: name + '.json', text: JSON.stringify(S[name]) }); }));

const lines = text => (text || '').split('\n').flatMap(l => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } });
export async function load() {
  await Promise.all(['settings', 'saved', 'away', 'trips', 'zaps', 'perms', 'downloads', 'session', 'count'].map(async k => {
    try { const v = JSON.parse(await ask('file.read', { name: k + '.json' })); if (v) S[k] = Array.isArray(v) || k === 'session' ? v : { ...S[k], ...v }; } catch { /* a new one, or a broken one: start again */ }
  }));
  const all = lines(await ask('file.read', { name: 'history.jsonl' })); for (const h of all.slice(-6000)) note(h);
  if (all.length > 9000) tell('file.write', { name: 'history.jsonl', text: all.slice(-6000).map(h => JSON.stringify(h)).join('\n') + '\n' });
}
function note({ u, t, at }) { const h = history.get(u); if (h) { h.n++; h.at = at; if (t) h.t = t; history.delete(u); history.set(u, h); } else history.set(u, { u, t: t || u, n: 1, at }); }
export function visited(u, t) {
  const last = [...history.values()].at(-1); if (last?.u === u && Date.now() - last.at < 5000) { last.t = t || last.t; return; }
  const h = { u, t, at: Date.now() }; note(h); tell('file.append', { name: 'history.jsonl', text: JSON.stringify(h) + '\n' });
}
export function forget(which) {
  for (const [u, h] of history) if (which(h)) history.delete(u);
  tell('file.write', { name: 'history.jsonl', text: [...history.values()].map(h => JSON.stringify({ u: h.u, t: h.t, at: h.at }) + '\n').join('') });
}

// ── the words on pages you've read (only if you said yes) ──
export const remember = (u, t, x) => tell('file.append', { name: 'pages.jsonl', text: JSON.stringify({ u, t, at: Date.now(), x: x.slice(0, 7000) }) + '\n' });
export async function recall(q) {
  const w = words(q).filter(x => x.length > 1); if (!w.length || !S.settings.remember) return [];
  const best = new Map(); for (const p of lines((await ask('file.grep', { name: 'pages.jsonl', words: w })).join('\n'))) best.set(p.u, p); return [...best.values()].reverse();
}
/** Once in a while: one copy of each page, and only the newest thousand. */
export async function trim() {
  if (!S.settings.remember || Math.random() > .12) return; const all = lines(await ask('file.read', { name: 'pages.jsonl' })), one = new Map(); for (const p of all) { one.delete(p.u); one.set(p.u, p); }
  if (one.size < all.length || one.size > 1000) tell('file.write', { name: 'pages.jsonl', text: [...one.values()].slice(-1000).map(p => JSON.stringify(p) + '\n').join('') });
}
