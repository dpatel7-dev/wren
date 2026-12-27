// The pieces every part of the interface uses: what's showing, menus, the side panel, and what Miles says.
import { tell } from './host.js';
import { save } from './store.js';
import { T, now } from './tabs.js';
import { h, $, icon } from './icons.js';
import * as bird from './bird.js';

export const ui = { view: null, data: null, paint: () => {}, look: () => {}, act: (p, ms) => bird.act(p, ms), seat: () => {}, save };
export const STRIP = 58, LINE = 27, BAR = STRIP + 42; // the strip the tabs hang in, where the wire runs, and the bottom of the bar

/** Is the interface covering everything, or is there a page to see? */
export const covered = () => { const t = now(); return !!ui.view || !t || !t.url || !t.shown || !!t.error; };

// ── shape ──
// The window has two layers, and this one is cut so the page shows through. Say which parts are really here.
let asked = 0, last = '';
export function shape() { if (!asked) asked = requestAnimationFrame(() => { asked = 0; fit(); }); }
export function reshape() { last = ''; shape(); }
function fit() {
  const cover = covered(), p = $('#panel');
  const pops = cover ? [] : [...document.querySelectorAll('[data-pop]:not([hidden])')].map(e => {
    const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 };
  });
  const m = { cover, l: 0, t: BAR, r: p.hidden ? 0 : p.offsetWidth, b: 0, pops }, s = JSON.stringify(m);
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
    if (i === '-') return h('hr'); if (typeof i === 'string') return h('p', i);
    const [pic, name, run, o = {}] = i;
    return h('button.row', { role: 'menuitem', title: o.title || null, onclick: () => { hush('menu'); run(); } }, icon(pic), h('span', name, o.hint && h('small', o.hint)), o.key && h('kbd', o.key), o.on && icon('check'));
  }));
  m.hidden = false;
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, top: at.y, bottom: at.y }, w = m.offsetWidth, k = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px';
  m.style.top = Math.max(8, up || r.bottom + k + 12 > innerHeight ? r.top - k - 8 : r.bottom + 6) + 'px';
  shut = closed; shape(); m.querySelector('button')?.focus({ preventScroll: true });
}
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
document.addEventListener('pointerdown', e => { if (menuOpen() && !e.target.closest('#menu,#miles')) hush('menu'); }, true);

// ── what Miles says ──
let quiet = 0;
/** say('Two tabs were the same.', { Undo: () => ... }) stays a few seconds. With 0 it stays until something else is said. */
export function say(text, does = {}, ms = 6500) {
  const e = $('#say'); clearTimeout(quiet);
  e.replaceChildren(h('div', text), ...Object.entries(does).map(([name, f]) => h('button', { onclick: () => { hush('say'); f(); } }, name)));
  e.hidden = false; place(); shape(); if (ms) quiet = setTimeout(() => hush('say'), ms + text.length * 30);
}
/** Keep the bubble by the bird: under the wire beside a page, over his head on the start page. */
export function place() {
  const e = $('#say'); if (e.hidden) return; const d = bird.box(), w = e.offsetWidth, high = d.y < BAR || d.flying;
  e.style.left = Math.max(12, Math.min(innerWidth - w - 12, (d.flying ? innerWidth / 2 : d.cx) - w / 2)) + 'px'; e.style.top = (high ? BAR + 8 : d.y - e.offsetHeight - 12) + 'px';
}

// ── the panel on the right ──
export function panel(title, ...inside) {
  const p = $('#panel'); p.dataset.tab = T.now;
  p.replaceChildren(h('header.top', h('span', title), h('button.ib', { title: 'Close', 'aria-label': 'Close', onclick: unpanel }, icon('stop'))), h('div.in', ...inside));
  p.hidden = false; document.body.classList.add('panel'); ui.paint();
}
export function unpanel() { const p = $('#panel'); if (p.hidden) return; p.hidden = true; document.body.classList.remove('panel'); ui.paint(); }
