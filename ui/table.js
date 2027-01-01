// The Table: every tab you have open, laid out the way the elements are. Each group is a column, and the tabs that don't
// belong to one sit in rows of their own underneath.
import { h, icon, face, $ } from './icons.js';
import { S, save } from './store.js';
import { T, pick, close, isTrip, nameOf, colourOf, pickUp } from './tabs.js';
import * as tabs from './tabs.js';
import { stretches, site, family, fits, count, ago, size } from './brain.js';
import { symbol, hue } from './elements.js';
import { ui, view, say } from './ui.js';
import { tabMenu, putDown } from './strip.js';
import { ask } from './host.js';

/** One tab, as an element: its number in the row, its two letters, its name. */
function tile(t, n, colour) {
  const name = t.title || (t.url ? site(t.url) : 'New tab'), go = () => { ui.view = null; pick(t.id); ui.paint(); };
  return h('div.tile' + (t.id === T.now ? '.now' : '') + (t.url && !t.awake ? '.asleep' : ''), { role: 'button', tabIndex: 0, style: `--g:var(--c${colour})`, title: [name, site(t.url), t.url && !t.awake && 'Asleep: using no memory'].filter(Boolean).join('\n'), onclick: go, onkeydown: e => { if (e.target !== e.currentTarget) return; if (e.key === 'Enter') go(); else if (e.key === 'Delete') { close(t.id); ui.paint(true); } }, onauxclick: e => { if (e.button === 1) { close(t.id); ui.paint(true); } }, oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); tabMenu(t, { x: e.clientX, y: e.clientY }); } },
    h('i', n), t.url ? face(t, site(t.url)) : '', h('b', t.private ? 'Pv' : t.url ? symbol(family(t.url)) : 'Nt'), h('span', name), h('button.x', { title: 'Close', 'aria-label': 'Close ' + name, onclick: e => { e.stopPropagation(); close(t.id); ui.view = 'table'; ui.paint(true); } }, icon('stop', 13)));
}
export function table() {
  const q = h('input.filter', { type: 'text', placeholder: 'Find a tab', 'aria-label': 'Find a tab', spellcheck: false, oninput: () => draw() }), body = h('div'), info = h('span.sum');
  const draw = () => {
    const s = q.value.trim(), ok = t => !s || fits(s, { t: t.title, u: t.url || 'x:' }), number = new Map(T.list.map((t, i) => [t, i + 1])), cols = [], loose = [];
    for (const x of stretches(T.list)) { const l = x.tabs.filter(ok); if (!l.length) continue; if (x.trip === 'pins') cols.push({ name: 'Pinned', l, c: 7 }); else if (isTrip(x.trip)) cols.push({ trip: x.trip, name: nameOf(x.trip), l, c: colourOf(x.trip) }); else loose.push(...l); }
    body.replaceChildren(...[
      cols.length > 0 && h('div.cols', cols.map((c, i) => h('section', { style: `--g:var(--c${c.c})` }, h('header', h('i', i + 1), h('b', { title: c.name }, c.name), c.trip && h('button.ib', { title: 'Put it away for later', 'aria-label': 'Put it away for later', onclick: () => { putDown(c.trip); ui.view = 'table'; ui.paint(true); } }, icon('book', 15))), c.l.map(t => tile(t, number.get(t), c.c))))),
      loose.length > 0 && h('div', cols.length > 0 && h('h2', 'Not in a group'), h('div.loose', loose.map(t => tile(t, number.get(t), hue(family(t.url)))))),
      !cols.length && !loose.length && h('p.none', 'No tab fits that.'),
      !s && S.trips.length > 0 && h('div', h('h2', 'Put away'), h('div.away-list', S.trips.map(p => h('button.btn', { onclick: () => { ui.view = null; pickUp(p); ui.paint(); } }, h('i.dot', { style: `--g:var(--c${p.colour ?? hue(p.name)})` }), p.name, h('small', `${count(p.list.length, 'page')}, ${ago(p.at)}`))))),
    ].filter(Boolean));
    const up = T.list.filter(t => t.awake).length; info.textContent = `${count(T.list.length, 'tab')}, ${up} awake`;
  };
  draw(); ask('memory').then(m => { if (m?.all) info.textContent += `, ${size(m.all)}`; }).catch(() => {}); setTimeout(() => q.isConnected && q.focus());
  q.onkeydown = e => { if (e.key === 'Enter') body.querySelector('.tile')?.click(); };
  return h('div.table', h('div.headrow', h('h1', 'The Table'), info, q, h('div.pickone.small', { role: 'radiogroup', 'aria-label': 'Where the tabs go' }, [['top', 'Tabs on top'], ['side', 'Tabs at the side']].map(([k, n]) => h('button', { role: 'radio', 'aria-checked': String(S.settings.place === k), onclick: () => { S.settings.place = k; save('settings'); ui.paint(true); } }, n)))), body);
}
