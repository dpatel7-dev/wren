// The tabs. Most of them are asleep most of the time, and a sleeping tab is nothing but a line of text: no page, no
// program, no memory. It wakes where you left it.
import { tell, ask, on } from './host.js';
import { S, save, visited, remember } from './store.js';
import { inPage, probe, scroll, hide, read, fold, darken } from './page.js';
import { site, plain, tripName, belongs, stretches, asked } from './brain.js';
import { hue } from './elements.js';

export const T = { list: [], now: null, closed: [], trips: {} }; // trips: what's known about each one: { name, folded }
export const now = () => T.list.find(t => t.id === T.now) || null;
const by = id => T.list.find(t => t.id === id);
const heard = []; export const changed = f => heard.push(f); const tellAll = (what, t) => { for (const f of heard) f(what, t); };
let n = 0; const fresh = () => 't' + (++n) + '-' + Date.now().toString(36), setOut = () => 'w' + (++n) + '-' + Date.now().toString(36);

const make = o => ({ id: fresh(), url: '', title: '', icon: null, private: false, pinned: false, awake: false, loading: false, back: false, fwd: false, sound: false, muted: false, blocked: 0, zoom: 1, at: Date.now(), past: [], future: [], y: 0, error: null, shown: false, trip: setOut(), ...o });
/** Not in the middle of somebody else's trip: the next gap between two of them. */
const gap = i => { while (i > 0 && i < T.list.length && !T.list[i].pinned && T.list[i - 1].trip === T.list[i].trip) i++; return Math.max(i, T.list.filter(x => x.pinned).length); };
/** After the tab it came from, and after the others that came from there. */
const after = from => { if (from.pinned) return gap(T.list.filter(x => x.pinned).length); let i = T.list.indexOf(from) + 1; while (T.list[i]?.trip === from.trip && T.list[i].from === from.id) i++; return i; };

export function open({ url = '', behind = false, private: priv = false, from = null, at = null } = {}) {
  const t = make({ url, private: priv, from: from?.id, ...(from && !from.pinned && from.private === priv ? { trip: from.trip } : {}) }); T.list.splice(at ?? (from ? after(from) : T.list.length), 0, t);
  if (url) wake(t); if (!behind) pick(t.id); else tellAll('list'); keep(); return t;
}
export function pick(id) {
  const t = by(id); if (!t) return; const old = now(); if (old) old.at = Date.now(); if (old && old !== t && !old.url && !old.awake) { cool(old); T.list.splice(T.list.indexOf(old), 1); } t.at = Date.now(); T.now = id;
  if (t.url && !t.awake) wake(t); if (t.awake) { t.resting = false; tell('tab.show', { id }); } else tell('tab.show', { id: null }); tellAll('now', t); keep();
}
/** You've begun to type, so you'll want a page in a moment. Making one takes a while, and this way it's done by the time you press Enter. */
export function warm(t = now()) { if (!t || t.awake || t.url || t.warm) return; t.warm = true; tell('tab.new', { id: t.id, private: t.private }); }
/** Never mind. */
export function cool(t) { if (!t?.warm) return; t.warm = false; tell('tab.close', { id: t.id }); }
/** Start its page again, where it was. */
function wake(t) {
  if (t.awake) return; t.awake = true; t.shown = false; t.loading = true; t.error = null; t.wakeTo = t.y; t.woken = !!t.past.length || !!t.future.length;
  if (t.warm) { t.warm = false; tell('tab.go', { id: t.id, url: t.url }); } else tell('tab.new', { id: t.id, url: t.url, private: t.private }); if (t.zoom !== 1) tell('tab.zoom', { id: t.id, zoom: t.zoom }); if (t.muted) tell('tab.mute', { id: t.id, yes: true });
}
export function go(url, t = now()) {
  if (!t) return open({ url }); t.error = null; t.y = 0; t.wakeTo = 0; t.http = null;
  if (t.awake) { t.wentTo = url; tell('tab.go', { id: t.id, url }); } else { t.url = url; wake(t); if (t.id === T.now) tell('tab.show', { id: t.id }); } t.url ||= url; t.loading = true; tellAll('load', t); tellAll('list');
}
export function close(id, quiet) {
  const t = by(id); if (!t) return; const i = T.list.indexOf(t); if (t.url && !t.private) { T.closed.push({ ...t, awake: false, at_: i }); if (T.closed.length > 30) T.closed.shift(); }
  T.list.splice(i, 1); cool(t); if (t.awake) tell('tab.close', { id });
  if (T.now === id) { const next = (t.from && by(t.from)) || T.list[i] || T.list[i - 1]; T.now = null; if (next) pick(next.id); else open(); } if (!quiet) tellAll('list'); keep();
}
export function reopen() { const t = T.closed.pop(); if (!t) return null; const x = make({ ...t, id: fresh(), loading: false, sound: false, resting: false, shown: false }), mate = T.list.findLastIndex(y => y.trip === x.trip && !y.pinned); T.list.splice(mate >= 0 ? mate + 1 : gap(Math.min(t.at_, T.list.length)), 0, x); pick(x.id); return x; }
export function step(d) { const i = T.list.findIndex(t => t.id === T.now); pick(T.list[(i + d + T.list.length) % T.list.length].id); }
export function move(id, to) { const i = T.list.findIndex(t => t.id === id), [t] = T.list.splice(i, 1), pins = T.list.filter(x => x.pinned).length; T.list.splice(t.pinned ? Math.min(to, pins) : Math.max(to, pins), 0, t); tellAll('list'); keep(); }
export function pin(t) { t.pinned = !t.pinned; t.trip = setOut(); T.list.splice(T.list.indexOf(t), 1); T.list.splice(T.list.filter(x => x.pinned).length, 0, t); tellAll('list'); keep(); }
export function arrange(list) { T.list = list; if (!by(T.now)) T.list.length ? pick(T.list[0].id) : open(); tellAll('list'); keep(); }
export function put(tabs) { T.list = tabs; tellAll('list'); keep(); }
/** Dropped somewhere else: it may have changed groups. */
export function dropped(t) { const i = T.list.indexOf(t); if (i < 0 || t.pinned) return; t.trip = belongs(T.list, i) || setOut(); tellAll('list'); keep(); }

// ── trips ──
export const mates = trip => T.list.filter(t => !t.pinned && t.trip === trip);
export const nameOf = trip => T.trips[trip]?.name || tripName(mates(trip));
export const isTrip = trip => trip !== 'pins' && (mates(trip).length > 1 || !!T.trips[trip]?.name);
const about = trip => T.trips[trip] ??= {};
export function rename(trip, name) { about(trip).name = name.trim().slice(0, 48) || undefined; tellAll('list'); keep(); }
export function foldUp(trip, yes = !T.trips[trip]?.folded) { about(trip).folded = yes; tellAll('list'); keep(); }
/** Its colour, 0 to 7: the one you gave it, or one that goes with its name. */
export const colourOf = trip => T.trips[trip]?.colour ?? hue(nameOf(trip));
export function paintTrip(trip, c) { about(trip).colour = c; tellAll('list'); keep(); }
/** Put a tab at the end of a group. */
export function joinTo(t, trip) { const l = mates(trip), i = T.list.indexOf(t); if (!l.length || i < 0) return; T.list.splice(i, 1); t.trip = trip; t.pinned = false; T.list.splice(T.list.indexOf(l.at(-1)) + 1, 0, t); tellAll('list'); keep(); }
/** Out of its group, and right behind it. */
export function alone(t) { const l = mates(t.trip), last = l.at(-1); if (l.length < 2) return; T.list.splice(T.list.indexOf(t), 1); if (last !== t) T.list.splice(T.list.indexOf(last) + 1, 0, t); else T.list.splice(T.list.indexOf(l.at(-2)) + 1, 0, t); t.trip = setOut(); tellAll('list'); keep(); }
/** The groups you have open, the one you're on first. */
export const onWire = () => stretches(T.list).filter(s => isTrip(s.trip) && !s.tabs[0].private).map(s => ({ trip: s.trip, name: nameOf(s.trip), n: s.tabs.length, tabs: s.tabs, at: Math.max(...s.tabs.map(t => t.at)) })).sort((a, b) => b.at - a.at);
/** Close a group and keep it for another day. */
export function setDown(trip) {
  const l = mates(trip).filter(t => t.url && !t.private); if (!l.length) return null; const p = { name: nameOf(trip), colour: colourOf(trip), at: Date.now(), list: l.map(({ url, title, icon, past, y }) => ({ url, title, icon, past, y })) };
  S.trips.unshift(p); save('trips'); for (const t of mates(trip)) close(t.id, true); T.closed.length = Math.max(0, T.closed.length - l.length); delete T.trips[trip]; tellAll('list'); keep(); return p;
}
/** Hang it back up. Nothing loads until you look at it. */
export function pickUp(p) {
  S.trips = S.trips.filter(x => x !== p); save('trips'); const trip = setOut(); Object.assign(about(trip), { name: p.name, colour: p.colour }); const l = p.list.map(t => make({ ...t, trip })); T.list.push(...l); pick(l[0].id); return l;
}

export function back(t = now()) { if (!t) return; if (t.awake && t.back) tell('tab.back', { id: t.id }); else if (t.past.length) { const u = t.past.pop(); t.future.unshift(t.url); go(u.u || u, t); t.kept = true; } }
export function forward(t = now()) { if (!t) return; if (t.awake && t.fwd) tell('tab.fwd', { id: t.id }); else if (t.future.length) { const u = t.future.shift(); t.past.push(t.url); go(u.u || u, t); t.kept = true; } }
export const canBack = t => !!t && (t.back || t.past.length > 0), canFwd = t => !!t && (t.fwd || t.future.length > 0);
export function reload(hard, t = now()) { if (!t?.url) return; if (!t.awake) return pick(t.id); if (t.error) return go(t.error.url, t); tell('tab.reload', { id: t.id, hard }); }
export function zoom(d, t = now()) { if (!t?.awake) return; const steps = [.5, .67, .75, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3], i = steps.reduce((b, s, j) => Math.abs(s - t.zoom) < Math.abs(steps[b] - t.zoom) ? j : b, 0); t.zoom = d ? steps[Math.max(0, Math.min(steps.length - 1, i + d))] : 1; tell('tab.zoom', { id: t.id, zoom: t.zoom }); tellAll('zoom', t); keep(); }

// ── sleep ──
/** First it's paused: it stops running, but could carry on at once. What it needs for later is written down here. */
async function rest(t) {
  if (t.resting || t.sound || t.loading) return; t.resting = true;
  try { const [p, h] = await Promise.all([inPage(t.id, probe), ask('tab.past', { id: t.id })]); t.typed = p.typed; t.y = p.y; const e = h.entries || [], i = h.currentIndex ?? e.length - 1; t.trail = [e.slice(0, i).map(x => x.url), e.slice(i + 1).map(x => x.url)]; } catch { t.typed = true; }
  if (T.now !== t.id) await ask('tab.rest', { id: t.id }).catch(() => {});
}
/** Then, after a while, it's let go of altogether. Not if you were in the middle of typing something, and not if it's private
    (a private tab that closes has forgotten who you are). */
export async function sleep(t, force) {
  if (!t.awake || t.id === T.now || t.private || t.fetching) return false; if (!t.resting) await rest(t); if ((t.typed && !force) || t.sound || T.now === t.id || !t.awake) return false;
  if (t.trail) { t.past = [...t.past, ...t.trail[0]].filter(u => /^(https?|file):/.test(u)).slice(-20); t.future = [...t.trail[1], ...t.future].slice(0, 20); }
  t.awake = false; t.resting = false; t.back = t.fwd = false; t.trail = null; tell('tab.close', { id: t.id }); tellAll('list'); keep(); return true;
}
/** Every so often, while there's anything awake to look at. */
export async function tend() {
  const nap = S.settings.nap * 6e4; let slept = 0; const before = T.list.some(t => t.awake && t.id !== T.now && nap && Date.now() - t.at > nap) ? (await ask('memory').catch(() => null))?.all : 0;
  for (const t of [...T.list]) { if (!t.awake || t.id === T.now) continue; const idle = Date.now() - t.at; if (nap && idle > nap) { if (await sleep(t)) slept++; } else if (idle > 6e4) await rest(t); }
  if (slept) setTimeout(async () => { const m = (await ask('memory').catch(() => null))?.all; tellAll('slept', { n: slept, back: before && m ? Math.max(0, before - m) : 0 }); }, 1500);
}

// ── keeping it for next time ──
export function keep() { S.session = { now: T.now, trips: Object.fromEntries(Object.entries(T.trips).filter(([k]) => T.list.some(t => t.trip === k))), list: T.list.filter(t => !t.private && t.url).map(({ id, url, title, icon, pinned, zoom, past, future, y, at, muted, trip }) => ({ id, url, title, icon, pinned, zoom, past, future, y, at, muted, trip })) }; save('session', 1500); }
export function restore(urls) {
  const s = S.session, last = S.settings.start === 'last';
  if (s?.trips) T.trips = s.trips; if (s?.list) T.list = s.list.filter(t => last || t.pinned).map(t => make({ ...t, id: fresh(), was: t.id }));
  const old = T.list.find(t => t.was === s?.now); for (const u of urls) open({ url: u, behind: u !== urls.at(-1) }); if (!urls.length) old && last ? pick(old.id) : open(); if (T.list.length === 0) open();
}

/** What to hide here. Something known only by its position ("the third box") counts on that one page, not the whole site. */
export const zapsFor = t => (S.zaps[site(t.url)] || []).filter(z => !z.p || z.p === pathOf(t.url)).map(z => z.s);
export const pathOf = url => { try { return new URL(url).pathname; } catch { return ""; } };

// ── what the pages are up to ──
/** Where you left it. Now and then the engine loses the request while a page is just settling in, so look whether it worked. */
async function backTo(t, y) {
  const url = t.url; for (let i = 0; i < 5; i++) {
    try { await inPage(t.id, scroll, y); } catch { /* not ready yet */ } await new Promise(r => setTimeout(r, 350)); if (!t.awake || t.url !== url) return;
    try { if ((await inPage(t.id, probe)).y > 0) return; } catch { /* look again */ }
  }
}
/** Places whose certificate was wrong. Even if you go in anyway, they don't get a padlock. */
export const risky = new Set();
on('tab.opened', m => { const from = by(m.from), t = make({ id: m.id, url: m.url && m.url !== 'about:blank' ? m.url : '', private: m.private, awake: true, loading: true, from: m.from }); if (from && !from.pinned) t.trip = from.trip; T.list.splice(from ? after(from) : T.list.length, 0, t); if (m.behind) tellAll('list'); else pick(t.id); keep(); });
on('tab.start', m => {
  const t = by(m.id); if (!t) return; t.broken = false;
  if (t.error && m.url === t.error.url) { t.retry = true; return; } // the engine tries again by itself now and then: only worth hearing about if it works
  t.retry = false; if (!m.again) { t.blocked = 0; t.error = null; if (t.http && t.http !== m.url) t.http = null; } t.goal = m.url; t.loading = true; tellAll('load', t);
});
on('tab.shown', m => { const t = by(m.id); if (!t) return; if (m.error) { t.broken = true; return; } t.error = null; t.shown = true; tellAll('shown', t); });
on('tab.url', m => {
  const t = by(m.id); if (!t || !m.url || t.warm || m.url === 'about:blank' && t.url) return; const other = plain(m.url) !== plain(t.url); t.back = m.back; t.fwd = m.fwd;
  if (other && t.url && site(m.url) !== site(t.url)) t.icon = null; if (m.url !== t.url) { t.url = m.url; if (other) { t.note = null; if (!t.loading && t.awake) seen(t); } } tellAll('url', t); keep();
});
on('tab.title', m => { const t = by(m.id); if (!t) return; t.title = m.title; tellAll('list'); if (t.id === T.now) tellAll('title', t); keep(); });
on('tab.icon', m => { const t = by(m.id); if (!t) return; t.icon = m.icon; tellAll('list'); keep(); });
on('tab.sound', m => { const t = by(m.id); if (!t) return; t.sound = m.playing; t.muted = m.muted; tellAll('list'); });
on('tab.zoom', m => { const t = by(m.id); if (!t || Math.abs(t.zoom - m.zoom) < .01) return; t.zoom = m.zoom; tellAll('zoom', t); keep(); });
on('tab.blocked', m => { const t = by(m.id); if (!t) return; S.count.blocked += Math.max(0, m.n - t.blocked); t.blocked = m.n; save('count', 5000); tellAll('blocked', t); });
on('tab.dom', m => { const t = by(m.id); if (!t) return; const z = zapsFor(t); if (z.length) inPage(t.id, hide, z).catch(() => {}); if (S.settings.darks.includes(site(t.url))) inPage(t.id, darken, true).catch(() => {}); if (S.settings.guard && !S.settings.allow.includes(site(t.url)) && /^http/.test(t.url) && !asked(t.url)) inPage(t.id, fold).catch(() => {}); tellAll('dom', t); });
on('tab.done', m => {
  const t = by(m.id); if (!t) return; if (t.retry && !m.ok) return; t.loading = false;
  if (t.broken && /^Cert/.test(m.why)) { risky.add(new URL(t.goal || t.url).host); t.shown = true; tellAll('shown', t); } // the engine's own warning says it best, and has the way past it
  else if (t.broken) {
    if (t.http) { const u = t.http; t.http = null; if (!S.settings.https) { go(u, t); return; } if (!/^(HostName|Disconn)/.test(m.why)) { t.error = { why: 'NoHttps', url: u }; t.url ||= u; tellAll('done', t); keep(); return; } } // it was only a guess that it would be https
    t.error = { why: m.why, url: t.goal || t.url }; t.url ||= t.error.url;
  } else if (m.ok) { t.shown = true; if (t.wakeTo) backTo(t, t.wakeTo); t.wakeTo = 0; seen(t); }
  tellAll('done', t); keep();
});
/** It only speaks plain http, and you asked to be told. */
on('tab.nohttps', m => { const t = by(m.id); if (!t) return; t.loading = false; t.retry = false; t.broken = false; t.error = { why: 'NoHttps', url: m.url }; t.url ||= m.url; tellAll('done', t); keep(); });
on('tab.bye', m => close(m.id));
on('tab.crash', m => { const t = by(m.id); if (!t) return; t.loading = false; if (t.id !== T.now) { t.awake = false; tell('tab.close', { id: t.id }); tellAll('list'); } else { t.error = { why: 'Crashed', url: t.url }; tellAll('done', t); } });

/** You've been here. If you said yes to it, and you stay a few seconds, Nert remembers what it says too. */
function seen(t) {
  if (t.private || !/^https?:/.test(t.url)) return; const url = t.url; setTimeout(() => { if (t.url === url) visited(url, t.title); }, 700); clearTimeout(t.reading);
  if (S.settings.remember) t.reading = setTimeout(async () => { if (t.url !== url || !t.awake || T.now !== t.id) return; try { const p = await inPage(t.id, read), x = p.blocks.filter(b => b.k !== 'img').map(b => b.x).join(' '); if (!p.secret && x.length > 400 && !/(^|\.)(mail|outlook|webmail|bank|accounts?|login|health|patient|payroll)\./i.test(new URL(url).hostname)) remember(url, p.title || t.title, x); } catch { /* it's gone already */ } }, 7000);
}
/** This tab and the ones after it go their own way. */
export function apart(t) { const l = mates(t.trip), i = l.indexOf(t), trip = setOut(); if (i === 0) return; for (const x of l.slice(i)) x.trip = trip; tellAll('list'); keep(); }
