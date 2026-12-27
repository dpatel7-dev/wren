// The wire. Your tabs hang from it, and pages you opened from one another hang together between two poles: a trip. A trip
// can be folded up into its sign, set down for another day, or renamed. This file draws all that and lets you move it.
import { h, icon, face, $ } from './icons.js';
import { T, pick, close, now, move, dropped, mates, nameOf, isTrip, foldUp, rename, setDown } from './tabs.js';
import * as tabs from './tabs.js';
import { stretches, pretty, site, count } from './brain.js';
import { S } from './store.js';
import { sag } from './sky.js';
import { ui, menu, say, STRIP, LINE } from './ui.js';
import { later, job } from './jobs.js';
import { tell } from './host.js';

const E = $('#wire'), cable = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); cable.id = 'cable'; cable.setAttribute('aria-hidden', 'true');
let posts = [0, 1000], hold = null, naming = null, blank = () => {};
export const onNew = f => { blank = f; };
const DEEP = 4, hang = x => { for (let i = 1; i < posts.length; i++) if (x <= posts[i]) return sag(x, posts[i - 1], posts[i], Math.min(DEEP, (posts[i] - posts[i - 1]) / 70)); return 0; };

export function drawWire() {
  if (hold?.on || naming) return; const y = E.scrollLeft, all = stretches(T.list), l = [];
  for (const s of all) {
    const trip = isTrip(s.trip), folded = trip && !!T.trips[s.trip]?.folded, tabs = folded ? s.tabs.filter(t => t.id === T.now) : s.tabs;
    l.push(h('div.stretch' + (trip ? '.trip' : '') + (s.trip === 'pins' ? '.pins' : ''), { 'data-trip': s.trip }, trip && sign(s, folded), ...tabs.map(tag)));
  }
  E.replaceChildren(cable, ...l, h('button.new', { title: 'New tab (Ctrl T)', 'aria-label': 'New tab', onclick: () => blank() }, icon('plus', 16))); fitTags(); E.scrollLeft = y;
  if (E.dataset.now !== T.now) { E.dataset.now = T.now; const a = E.querySelector('.tag.on'); if (a) { const r = a.getBoundingClientRect(), b = E.getBoundingClientRect(); if (r.left < b.left + 40) E.scrollLeft += r.left - b.left - 60; else if (r.right > b.right - 60) E.scrollLeft += r.right - b.right + 80; } }
  string();
}
/** Every tag gets the same room, and they narrow together when there are many. After that, the wire slides. */
function fitTags() {
  const n = E.querySelectorAll('.tag:not(.pinned)').length, taken = [...E.querySelectorAll('.sign,.tag.pinned')].reduce((a, e) => a + e.offsetWidth, 0) + E.querySelectorAll('.stretch').length * 21 + n * 3, room = E.clientWidth - 70 - taken;
  E.style.setProperty('--tag', Math.max(44, Math.min(190, Math.floor(room / Math.max(1, n)))) + 'px');
}
/** Put up the poles, and hang the line between them. */
export function string() {
  const w = Math.max(E.scrollWidth, E.clientWidth), marks = [...E.querySelectorAll('.stretch')].filter((s, i) => i || s.classList.contains('trip')).map(s => s.offsetLeft + 7); posts = [...new Set([0, ...marks, w])].sort((a, b) => a - b);
  let d = ''; for (let i = 1; i < posts.length; i++) { const a = posts[i - 1], b = posts[i], deep = Math.min(DEEP, (b - a) / 70); d += `M${a} ${LINE}Q${(a + b) / 2} ${LINE + 2 * deep} ${b} ${LINE}`; }
  cable.setAttribute('width', w); cable.setAttribute('height', STRIP); cable.style.width = w + 'px';
  cable.innerHTML = marks.map(x => `<path class="pole" d="M${x - 1.5} ${LINE - 9}h3V${STRIP}h-3z"/><path class="pole" d="M${x - 7} ${LINE - 4}h14v2h-14z"/>`).join('') + `<path class="cable" d="${d}"/>`;
  lead(); for (const t of E.querySelectorAll('.tag,.new')) t.style.setProperty('--hang', hang(t.offsetLeft + t.offsetWidth / 2).toFixed(1) + 'px');
}
/** The last of the line, behind the window's own buttons. */
const lead = () => $('#lead path').setAttribute('d', `M0 ${(LINE + hang(E.scrollLeft + E.clientWidth)).toFixed(1)}L137 ${LINE}`);
/** Where Miles sits: on the wire, just above the tab you're on. */
export function seat() {
  const a = E.querySelector('.tag.on') || E.querySelector('.tag.here'), r = E.getBoundingClientRect(); if (!a) return { x: r.left + 40, y: LINE, k: 2 };
  const x = a.offsetLeft + Math.min(a.offsetWidth - 12, 46); return { x: Math.max(r.left + 24, Math.min(r.right - 24, r.left + x - E.scrollLeft)), y: Math.round(LINE + hang(x)), k: 2 };
}

function sign(s, folded) {
  const name = nameOf(s.trip), e = h('button.sign' + (folded ? '.folded' : ''), { title: `${name}\n${count(s.tabs.length, 'tab')}. Click to ${folded ? 'unfold' : 'fold'}, right-click for more.`, 'aria-expanded': String(!folded), onclick: () => { hop(s); foldUp(s.trip); } }, h('span', name), h('b', s.tabs.length));
  e.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); tripMenu(s.trip, { x: ev.clientX, y: ev.clientY }); }; e.ondblclick = () => call(s.trip); return e;
}
const hop = s => { ui.act?.('happy', 700); };
/** Type a name for it, right on the sign. */
export function call(trip) {
  const b = E.querySelector(`[data-trip="${CSS.escape(trip)}"] .sign span`); if (!b) return; tell('focus', { page: false }); const i = h('input.rename', { type: 'text', value: nameOf(trip), maxLength: 48, spellcheck: false, 'aria-label': 'Name this trip' }), end = yes => { if (!naming) return; naming = null; if (yes) rename(trip, i.value); else drawWire(); };
  naming = trip; b.replaceWith(i); i.onclick = i.ondblclick = e => e.stopPropagation(); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }; i.onblur = () => end(true); i.focus(); i.select();
}
export function putDown(trip) { const p = setDown(trip); if (p) { ui.act?.('peck', 900); say(`Set down “${p.name}”. It’s on your start page when you want it.`, { Undo: () => tabs.pickUp(p) }); } }
const tripMenu = (trip, at) => menu(at, [
  ['pen', 'Rename this trip', () => { foldUp(trip, false); call(trip); }], ['book', 'Set it down for later', () => putDown(trip), { hint: 'Closes its tabs, and keeps the lot together' }],
  ['nap', 'Let its tabs sleep', async () => { let n = 0; for (const t of mates(trip)) if (await tabs.sleep(t)) n++; say(n ? `${count(n, 'tab is', 'tabs are')} asleep.` : 'They’re busy, or asleep already.'); }],
  ['star', 'Save all its pages', () => { const have = new Set(S.saved.map(x => x.u)), l = mates(trip).filter(t => t.url && !have.has(t.url)); S.saved.push(...l.map(t => ({ u: t.url, t: t.title || t.url, i: t.icon, f: nameOf(trip), at: Date.now() }))); ui.save('saved'); say(`Saved ${count(l.length, 'page')}.`); }],
  '-', ['stop', 'Close all of it', () => { const l = mates(trip), n = l.filter(t => t.url && !t.private).length; for (const t of l) close(t.id, true); ui.paint(); say(`Closed ${count(l.length, 'tab')}.`, n ? { Undo: () => { for (let i = 0; i < n; i++) tabs.reopen(); } } : {}); }],
], { small: true });

function tag(t) {
  const name = t.title || (t.url ? pretty(t.url).host : t.private ? 'Private tab' : 'New tab'), asleep = t.url && !t.awake, here = t.id === T.now;
  const e = h('div.tag' + (here ? ui.view ? '.here' : '.on' : '') + (asleep ? '.asleep' : '') + (t.loading ? '.load' : '') + (t.pinned ? '.pinned' : '') + (t.private ? '.private' : ''), { role: 'tab', tabIndex: -1, 'aria-selected': String(here), title: [name, t.url && pretty(t.url).host, asleep && 'Asleep: using no memory'].filter(Boolean).join('\n'), 'data-id': t.id },
    t.private ? icon('mask', 16) : t.url ? face(t, site(t.url)) : icon('home', 16), h('span', name), t.awake && (t.sound || t.muted) && h('button.s', { title: t.muted ? 'Turn its sound on' : 'Mute it', onclick: () => mute(t) }, icon(t.muted ? 'mute' : 'sound', 14)), !t.pinned && h('button.x', { title: 'Close (Ctrl W)', 'aria-label': 'Close ' + name, onclick: () => close(t.id) }, icon('stop', 14)));
  e.onauxclick = ev => { if (ev.button === 1) close(t.id); }; e.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); tabMenu(t, { x: ev.clientX, y: ev.clientY }); };
  e.onpointerdown = ev => { if (ev.button || ev.target.closest('button')) return; hold = { t, x: ev.clientX, on: false }; if (T.now !== t.id || ui.view) { ui.view = null; pick(t.id); } }; return e;
}
export const mute = t => { t.muted = !t.muted; if (t.awake) tell('tab.mute', { id: t.id, yes: t.muted }); ui.paint(); };
function others(t) { const all = T.list.filter(x => x !== t && !x.pinned); for (const x of all) close(x.id, true); pick(t.id); const n = all.filter(x => x.url && !x.private).length; say(`Closed ${count(all.length, 'tab')}.`, n ? { Undo: () => { for (let i = 0; i < n; i++) tabs.reopen(); pick(t.id); } } : {}); }
export const tabMenu = (t, at) => menu(at, [
  ['pin', t.pinned ? 'Unpin' : 'Pin to the start', () => tabs.pin(t)], t.url && ['plus', 'Open another of it', () => tabs.open({ url: t.url, private: t.private, from: t })], t.url && [t.muted ? 'sound' : 'mute', t.muted ? 'Turn its sound on' : 'Mute it', () => mute(t)],
  t.awake && t.id !== T.now && !t.private && ['nap', 'Let it sleep', async () => { if (!await tabs.sleep(t, true)) say('That one’s busy.'); }], t.url && !t.private && ['clock', 'Send it off, back later', () => later(t, at)],
  !t.pinned && mates(t.trip).length > 1 && ['cut', 'Start a new trip from here', () => { tabs.apart(t); }],
  '-', T.list.length > 1 && ['broom', 'Close the others', () => others(t)], ['stop', 'Close', () => close(t.id), { key: 'Ctrl W' }],
], { small: true });

// ── dragging a tab along the wire ──
addEventListener('pointermove', e => {
  if (!hold || (!hold.on && Math.abs(e.clientX - hold.x) < 6)) return; if (!e.buttons) return drop(); hold.on = true;
  const me = E.querySelector(`.tag[data-id="${hold.t.id}"]`); if (!me) return; me.classList.add('held');
  const over = [...E.querySelectorAll('.tag')].find(r => { const b = r.getBoundingClientRect(); return r !== me && e.clientX > b.left && e.clientX < b.right; }); if (!over || over.classList.contains('pinned') !== me.classList.contains('pinned')) return;
  const b = over.getBoundingClientRect(), late = e.clientX > b.left + b.width / 2, after = me.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING; if (after ? late : !late) { after ? over.after(me) : over.before(me); string(); }
});
function drop() {
  const d = hold; hold = null; if (!d?.on) return; const ids = [...E.querySelectorAll('.tag')].map(r => r.dataset.id), seen = new Set(ids), l = []; // folded tabs aren't drawn, but they still have a place
  for (const id of ids) { const t = T.list.find(t => t.id === id); if (t) l.push(t); } for (const t of T.list) if (!seen.has(t.id)) { const i = l.findLastIndex(x => x.trip === t.trip); l.splice(i < 0 ? l.length : i + 1, 0, t); }
  tabs.put([...l.filter(t => t.pinned), ...l.filter(t => !t.pinned)]); dropped(d.t); drawWire();
}
addEventListener('pointerup', drop);
E.addEventListener('wheel', e => { if (E.scrollWidth > E.clientWidth) { E.scrollLeft += e.deltaY || e.deltaX; lead(); ui.seat(); } }, { passive: true });
