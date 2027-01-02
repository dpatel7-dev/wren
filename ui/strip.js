// The tabs: along the top, or down the side if you like that better. Pages you open from one another stay together as a
// group, with a colour and a name. A group can be folded up, put away for another day, or looked at on the Table (table.js).
import { h, icon, face, $ } from './icons.js';
import { T, pick, close, now, move, dropped, mates, nameOf, isTrip, foldUp, rename, setDown, colourOf, paintTrip, joinTo, onWire } from './tabs.js';
import * as tabs from './tabs.js';
import { stretches, pretty, site, count } from './brain.js';
import { S } from './store.js';
import { ui, menu, say, side, view } from './ui.js';
import { later } from './jobs.js';
import { tell } from './host.js';

const E = $('#tabs'), born = new Set(); let hold = null, naming = null, blank = () => {};
export const onNew = f => { blank = f; };
$('#totable').append(icon('table', 17)); $('#totable').onclick = () => view(ui.view === 'table' ? null : 'table');

export function drawTabs() {
  document.body.classList.toggle('side', side()); $('#totable').classList.toggle('on', ui.view === 'table'); if (hold?.on || naming) return; const x = E.scrollLeft, y = E.scrollTop, l = [];
  for (const s of stretches(T.list)) {
    const trip = isTrip(s.trip), folded = trip && !!T.trips[s.trip]?.folded, list = folded ? s.tabs.filter(t => t.id === T.now) : s.tabs;
    l.push(h('div.stretch' + (trip ? '.group' : '') + (s.trip === 'pins' ? '.pins' : ''), { 'data-trip': s.trip, style: trip ? `--g:var(--c${colourOf(s.trip)})` : '' }, trip && sign(s, folded), ...list.map(tag)));
  }
  E.replaceChildren(...l, h('button.new', { title: 'New tab (Ctrl T)', 'aria-label': 'New tab', onclick: () => blank() }, icon('plus', 16), h('span', 'New tab'))); fitTabs(); E.scrollLeft = x; E.scrollTop = y;
  if (E.dataset.now !== T.now) { E.dataset.now = T.now; E.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
/** Every tab gets the same room, and they narrow together when there are many. After that, the strip slides. */
function fitTabs() {
  if (side()) return; const n = E.querySelectorAll('.tab:not(.pinned)').length, taken = [...E.querySelectorAll('.sign,.tab.pinned')].reduce((a, e) => a + e.offsetWidth + 4, 0) + E.querySelectorAll('.stretch').length * 6 + n * 2, room = E.clientWidth - 60 - taken;
  E.style.setProperty('--tab', Math.max(46, Math.min(216, Math.floor(room / Math.max(1, n)))) + 'px');
}

function sign(s, folded) {
  const name = nameOf(s.trip), e = h('button.sign' + (folded ? '.folded' : ''), { title: `${name}\n${count(s.tabs.length, 'tab')}. Click to ${folded ? 'unfold' : 'fold'}, right-click for more.`, 'aria-expanded': String(!folded), onclick: () => { hop(s); foldUp(s.trip); } }, h('span', name), h('b', s.tabs.length));
  e.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); tripMenu(s.trip, { x: ev.clientX, y: ev.clientY }); }; e.ondblclick = () => call(s.trip); return e;
}
const hop = s => { ui.act?.('happy', 700); };
/** Type a name for it, right on the sign. */
export function call(trip) {
  const b = E.querySelector(`[data-trip="${CSS.escape(trip)}"] .sign span`); if (!b) return; tell('focus', { page: false }); const i = h('input.rename', { type: 'text', value: nameOf(trip), maxLength: 48, spellcheck: false, 'aria-label': 'Name this group' }), end = yes => { if (!naming) return; naming = null; if (yes) rename(trip, i.value); else drawWire(); };
  naming = trip; b.replaceWith(i); i.onclick = i.ondblclick = e => e.stopPropagation(); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); else if (e.key === 'Escape') end(false); }; i.onblur = () => end(true); i.focus(); i.select();
}
export function putDown(trip) { const p = setDown(trip); if (p) { ui.act?.('peck', 900); say(`Put “${p.name}” away. It’s on your start page when you want it.`, { Undo: () => tabs.pickUp(p) }); } }
const tripMenu = (trip, at) => menu(at, [
  'Colour', h('div.swatches', [0, 1, 2, 3, 4, 5, 6, 7].map(c => h('button', { title: 'This colour', 'aria-label': 'Colour ' + (c + 1), 'aria-pressed': String(colourOf(trip) === c), style: `--g:var(--c${c})`, onclick: () => { paintTrip(trip, c); ui.hushMenu(); } }))), '-',
  ['pen', 'Rename this group', () => { foldUp(trip, false); call(trip); }], ['book', 'Put it away for later', () => putDown(trip), { hint: 'Closes its tabs, and keeps the lot together' }],
  ['nap', 'Let its tabs sleep', async () => { let n = 0; for (const t of mates(trip)) if (await tabs.sleep(t)) n++; say(n ? `${count(n, 'tab is', 'tabs are')} asleep.` : 'They’re busy, or asleep already.'); }],
  ['star', 'Save all its pages', () => { const have = new Set(S.saved.map(x => x.u)), l = mates(trip).filter(t => t.url && !have.has(t.url)); S.saved.push(...l.map(t => ({ u: t.url, t: t.title || t.url, i: t.icon, f: nameOf(trip), at: Date.now() }))); ui.save('saved'); say(`Saved ${count(l.length, 'page')}.`); }],
  '-', ['stop', 'Close all of it', () => { const l = mates(trip), n = l.filter(t => t.url && !t.private).length; for (const t of l) close(t.id, true); ui.paint(); say(`Closed ${count(l.length, 'tab')}.`, n ? { Undo: () => { for (let i = 0; i < n; i++) tabs.reopen(); } } : {}); }],
], { small: true });

function tag(t) {
  const name = t.title || (t.url ? pretty(t.url).host : t.private ? 'Private tab' : 'New tab'), asleep = t.url && !t.awake, here = t.id === T.now;
  const e = h('div.tab' + (here ? ui.view ? '.here' : '.on' : '') + (asleep ? '.asleep' : '') + (t.loading ? '.load' : '') + (t.pinned ? '.pinned' : '') + (t.private ? '.private' : '') + (born.has(t.id) ? '' : '.born'), { role: 'tab', tabIndex: -1, 'aria-selected': String(here), title: [name, t.url && pretty(t.url).host, asleep && 'Asleep: using no memory'].filter(Boolean).join('\n'), 'data-id': t.id },
    t.private ? icon('mask', 16) : t.url ? face(t, site(t.url)) : icon('home', 16), h('span', name), t.awake && (t.sound || t.muted) && h('button.s', { title: t.muted ? 'Turn its sound on' : 'Mute it', onclick: () => mute(t) }, icon(t.muted ? 'mute' : 'sound', 14)), !t.pinned && h('button.x', { title: 'Close (Ctrl W)', 'aria-label': 'Close ' + name, onclick: () => close(t.id) }, icon('stop', 14)));
  born.add(t.id); e.onauxclick = ev => { if (ev.button === 1) close(t.id); }; e.oncontextmenu = ev => { ev.preventDefault(); ev.stopPropagation(); tabMenu(t, { x: ev.clientX, y: ev.clientY }); };
  e.onpointerdown = ev => { if (ev.button || ev.target.closest('button')) return; hold = { t, x: ev.clientX, y: ev.clientY, on: false }; if (T.now !== t.id || ui.view) { ui.view = null; pick(t.id); } }; return e;
}
export const mute = t => { t.muted = !t.muted; if (t.awake) tell('tab.mute', { id: t.id, yes: t.muted }); ui.paint(); };
function others(t) { const all = T.list.filter(x => x !== t && !x.pinned); for (const x of all) close(x.id, true); pick(t.id); const n = all.filter(x => x.url && !x.private).length; say(`Closed ${count(all.length, 'tab')}.`, n ? { Undo: () => { for (let i = 0; i < n; i++) tabs.reopen(); pick(t.id); } } : {}); }
export const tabMenu = (t, at) => menu(at, [
  ['pin', t.pinned ? 'Unpin' : 'Pin to the start', () => tabs.pin(t)], t.url && ['copy', 'Duplicate', () => tabs.open({ url: t.url, private: t.private, from: t })], t.url && [t.muted ? 'sound' : 'mute', t.muted ? 'Turn its sound on' : 'Mute it', () => mute(t)],
  t.awake && t.id !== T.now && !t.private && ['nap', 'Let it sleep', async () => { if (!await tabs.sleep(t, true)) say('That one’s busy.'); }], t.url && !t.private && ['clock', 'Bring it back later', () => later(t, at)],
  !t.pinned && !t.private && onWire().some(s => s.trip !== t.trip) && ['group', 'Move to a group', () => menu(at, ['Which one?', ...onWire().filter(s => s.trip !== t.trip).map(s => ['group', s.name, () => joinTo(t, s.trip), { colour: colourOf(s.trip) }])], { small: true })],
  !t.pinned && !isTrip(t.trip) && t.url && !t.private && ['group', 'Start a group', () => { rename(t.trip, nameOf(t.trip) || 'New group'); call(t.trip); }], !t.pinned && mates(t.trip).length > 1 && ['cut', 'Take it out of the group', () => tabs.alone(t)],
  '-', T.list.length > 1 && ['broom', 'Close the others', () => others(t)], ['stop', 'Close', () => close(t.id), { key: 'Ctrl W' }],
], { small: true });

// ── dragging a tab to another place ──
addEventListener('pointermove', e => {
  const v = side(), at = v ? e.clientY : e.clientX; if (!hold || (!hold.on && Math.abs(at - (v ? hold.y : hold.x)) < 6)) return; if (!e.buttons) return drop(); hold.on = true;
  const me = E.querySelector(`.tab[data-id="${hold.t.id}"]`); if (!me) return; me.classList.add('held'); const ends = r => { const b = r.getBoundingClientRect(); return v ? [b.top, b.bottom] : [b.left, b.right]; };
  const over = [...E.querySelectorAll('.tab')].find(r => { const [a, b] = ends(r); return r !== me && at > a && at < b; }); if (!over || over.classList.contains('pinned') !== me.classList.contains('pinned')) return;
  const [a, b] = ends(over), late = at > (a + b) / 2, after = me.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING; if (after ? late : !late) after ? over.after(me) : over.before(me);
});
function drop() {
  const d = hold; hold = null; if (!d?.on) return; const ids = [...E.querySelectorAll('.tab')].map(r => r.dataset.id), seen = new Set(ids), l = []; // folded tabs aren't drawn, but they still have a place
  for (const id of ids) { const t = T.list.find(t => t.id === id); if (t) l.push(t); } for (const t of T.list) if (!seen.has(t.id)) { const i = l.findLastIndex(x => x.trip === t.trip); l.splice(i < 0 ? l.length : i + 1, 0, t); }
  tabs.put([...l.filter(t => t.pinned), ...l.filter(t => !t.pinned)]); dropped(d.t); drawTabs();
}
addEventListener('pointerup', drop);
E.addEventListener('wheel', e => { if (!side() && E.scrollWidth > E.clientWidth) E.scrollLeft += e.deltaY || e.deltaX; }, { passive: true });
