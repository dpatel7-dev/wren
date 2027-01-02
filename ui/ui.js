// The pieces every part of the interface uses: what's showing, menus, the side panel, and what Nert says.
import { tell } from './host.js';
import { S, save } from './store.js';
import { T, now } from './tabs.js';
import { h, $, icon } from './icons.js';
import * as bird from './nert.js';

/** On its own Chromium, pages sit above this layer, so what has to stay up beside a page makes room for itself: see docked(). */
export const ui = { layered: false, bare: false, view: null, data: null, paint: () => {}, look: () => {}, act: (p, ms) => bird.act(p, ms), seat: () => {}, save };
/** Are the tabs down the side? Not in a window too narrow for it. */
export const side = () => S.settings.place === 'side' && innerWidth > 720;
export const SIDE = 224, bar = () => side() ? 46 : 88; // how wide the side is, and where the bar ends

/** Is the interface covering everything, or is there a page to see? */
export const covered = () => { const t = now(); return !!ui.view || !t || !t.url || !t.shown || !!t.error; };

// ── shape ──
// The window has two layers, and this one is cut so the page shows through. Say which parts are really here.
let asked = 0, last = '';
export function shape() { if (!asked) asked = requestAnimationFrame(() => { asked = 0; fit(); }); }
/** How much room the bubble and the find bar need, between the bar and the page. */
function docked(cover) { document.body.classList.toggle('dock', ui.layered && !cover); if (!ui.layered || cover) return 0; return ['say', 'findbar'].reduce((a, id) => { const e = $('#' + id); e.style.setProperty('--at', a + 'px'); return a + (e.hidden ? 0 : e.offsetHeight); }, 0); }
export function reshape() { last = ''; shape(); }
function fit() {
  const cover = covered(), p = $('#panel');
  const dock = docked(cover), top = bar() + dock; document.body.style.setProperty('--dock', dock + 'px');
  const pops = cover ? [] : [...document.querySelectorAll('[data-pop]:not([hidden])')].filter(e => !ui.layered || !/^(say|findbar|hover)$/.test(e.id)).map(e => {
    const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 };
  });
  const m = { cover, l: side() ? SIDE : 0, t: top, r: p.hidden ? 0 : p.offsetWidth, b: 0, pops }, s = JSON.stringify(m);
  document.body.classList.toggle('see', !cover);
  if (s !== last) { last = s; tell('layout', m); }
}

export function view(name = null, data = null) {
  ui.view = name; ui.data = data; hush('menu'); ui.paint();
  tell('focus', { page: !name && !covered() });
}

// ── menus ──
let shut = null;
/** Opens by a point or an element. items: [icon, name, run, { hint, key, on }], or '-' for a line, or a few words. */
export function menu(at, items, { small, up, closed } = {}) {
  const m = $('#menu'); hush('menu'); m.className = 'pop' + (small ? ' small' : '');
  m.replaceChildren(...items.filter(Boolean).map(i => {
    if (i === '-') return h('hr'); if (typeof i === 'string') return h('p', i); if (i instanceof Node) return i;
    const [pic, name, run, o = {}] = i;
    return h('button.row', { role: 'menuitem', title: o.title || null, onclick: () => { hush('menu'); run(); } }, o.colour === undefined ? icon(pic) : h('i.dot', { style: `--g:var(--c${o.colour})` }), h('span', name, o.hint && h('small', o.hint)), o.key && h('kbd', o.key), o.on && icon('check'));
  }));
  m.hidden = false;
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, top: at.y, bottom: at.y }, w = m.offsetWidth, k = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  m.style.top = Math.max(8, up || r.bottom + k + 12 > innerHeight ? r.top - k - 8 : r.bottom + 6) + 'px';
  shut = closed; shape(); m.querySelector('button')?.focus({ preventScroll: true });
}
/** Something bigger than a list, in the menu's place. */
export function popup(at, cls, ...inside) {
  const m = $('#menu'); hush('menu'); m.className = 'pop ' + cls; m.replaceChildren(...inside); m.hidden = false; m.scrollTop = 0;
  const r = at.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px'; m.style.top = Math.min(r.bottom + 6, Math.max(8, innerHeight - m.offsetHeight - 8)) + 'px'; shape(); m.querySelector('button')?.focus({ preventScroll: true });
}
ui.hushMenu = () => hush('menu');
export function hush(id = 'menu') {
  const e = $('#' + id); if (e.hidden) return; e.hidden = true;
  if (id === 'menu') { const f = shut; shut = null; f?.(); } shape();
}
export const menuOpen = () => !$('#menu').hidden;
document.addEventListener('keydown', e => {
  if (!menuOpen()) return; const b = [...$('#menu').querySelectorAll('button')], i = b.indexOf(document.activeElement), d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === 'Escape') hush('menu'); else if (d) b[(i + d + b.length) % b.length]?.focus(); else return;
  e.preventDefault(); e.stopPropagation();
}, true);
document.addEventListener('pointerdown', e => { if (menuOpen() && !e.target.closest('#menu,#nert')) hush('menu'); }, true);

// ── what Nert says ──
let quiet = 0;
/** say('Two tabs were the same.', { Undo: () => ... }) stays a few seconds. With 0 it stays until something else is said. */
export function say(text, does = {}, ms = 6500) {
  const e = $('#say'); clearTimeout(quiet);
  e.replaceChildren(h('div', text), ...Object.entries(does).map(([name, f]) => h('button', { onclick: () => { hush('say'); f(); } }, name)));
  e.hidden = false; place(); shape(); if (ms) quiet = setTimeout(() => hush('say'), ms + text.length * 30);
}
/** Keep the bubble by the bird: under the bar beside a page, over his head on the start page. */
export function place() {
  if (ui.layered && !covered()) { shape(); return; }
  const e = $('#say'); if (e.hidden) return; const d = bird.box(), w = e.offsetWidth, high = d.y < bar() || d.flying;
  e.style.left = Math.max(12, Math.min(innerWidth - w - 12, (d.flying ? innerWidth / 2 : d.cx) - w / 2)) + 'px'; e.style.top = (high ? bar() + 8 : d.y - e.offsetHeight - 12) + 'px';
}

// ── the panel on the right ──
export function panel(title, ...inside) {
  const p = $('#panel'); p.dataset.tab = T.now;
  p.replaceChildren(h('header.top', h('span', title), h('button.ib', { title: 'Close', 'aria-label': 'Close', onclick: unpanel }, icon('stop'))), h('div.in', ...inside));
  p.hidden = false; document.body.classList.add('panel'); ui.paint();
}
export function unpanel() { const p = $('#panel'); if (p.hidden) return; p.hidden = true; document.body.classList.remove('panel'); ui.paint(); }
