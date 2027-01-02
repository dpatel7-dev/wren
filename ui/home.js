// The start page, piece by piece. Everything on it can be moved, resized, taken off, or put back: press Customise.
import { ask, tell } from './host.js';
import { S, save, history } from './store.js';
import { T, onWire, pick } from './tabs.js';
import { h, icon, face, $ } from './icons.js';
import { ui, menu, say, view } from './ui.js';
import { today, symbol, hue } from './elements.js';
import { reckon } from './reckon.js';
import { site, family, size, address, count } from './brain.js';
import { day as dayNumber, WORLDS, worldNow } from './sky.js';
import { logo, LOGOS } from './logo.js';
import { alive } from './codes.js';
import { startTimer, stopTimer, timer } from './jobs.js';
import { K } from './keys.js';

export const START = { main: ['clock', 'hello', 'search', 'places'], side: ['groups'], tiles: 'element', many: 8, corner: ['element', 'private', 'world'], wide: 'middle' };
/** What you have, with anything missing filled in. */
export const home = () => { const s = S.settings.home; return { ...START, ...(s && typeof s === 'object' ? s : {}) }; };
export const setHome = o => { S.settings.home = { ...home(), ...o }; save('settings'); };
let editing = false; export const isEditing = () => editing; export function customise(yes = !editing) { editing = yes; ui.view = null; ui.paint(true); }

const every = (e, ms, f) => { f(); const t = setInterval(() => { if (!e.isConnected) clearInterval(t); else if (!document.hidden) f(); }, ms); return e; }, card = (name, ...inside) => h('section.widget', h('h2', name), ...inside);
/** The pieces that don't come from views.js. Each makes one element. */
export const MORE = {
  calendar: ['Calendar', () => { const d = new Date(), y = d.getFullYear(), m = d.getMonth(), from = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(); return card(d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), h('div.month', ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => h('i', x)), Array.from({ length: from }, () => h('span')), Array.from({ length: n }, (_, i) => h(i + 1 === d.getDate() ? 'b' : 'span', i + 1)))); }],
  timer: ['Timer', () => { const big = h('b.big'), e = card('Timer', big, h('div.btns', [5, 15, 25, 50].map(m => h('button.btn', { onclick: () => startTimer(m) }, m)), h('button.btn', { onclick: () => stopTimer() }, 'Stop'))); return every(e, 1000, () => { big.textContent = timer() || 'Ready'; }); }],
  sums: ['Calculator', () => { const out = h('b.big', '0'), i = h('input.filter', { type: 'text', placeholder: '12 km in miles', 'aria-label': 'Something to work out', spellcheck: false, oninput: () => { const r = reckon(i.value); out.textContent = r ? r.a : i.value ? '…' : '0'; } }); return card('Calculator', out, i); }],
  codes: ['2FA codes', () => { const box = h('div.codes.small'), e = h('section.widget', h('h2', '2FA codes'), box, h('button.link', { onclick: () => view('codes') }, 'Open the authenticator')); if (K.state === 'open') alive(box, null, l => l.slice(0, 4))(); return e; }, () => K.codes !== undefined],
  memory: ['Memory', () => { const big = h('b.big', '…'), small = h('small'), e = card('Memory', big, small); return every(e, 8000, async () => { const m = await ask('memory').catch(() => null); if (m) big.textContent = size(m.all); small.textContent = `${count(T.list.filter(t => t.awake).length, 'tab')} awake`; }); }],
  recent: ['Recent pages', () => card('Recent pages', [...history.values()].slice(-5).reverse().map(x => h('button.line', { title: x.u, onclick: () => ui.visit(x.u) }, face({}, site(x.u)), h('span', x.t))))],
  world: ['World clocks', () => { const l = [['London', 'Europe/London'], ['New York', 'America/New_York'], ['Tokyo', 'Asia/Tokyo'], ['Sydney', 'Australia/Sydney']], rows = l.map(([n]) => h('div.line', h('span', n), h('b'))); return every(card('World clocks', rows), 5000, () => l.forEach(([, z], i) => { rows[i].lastChild.textContent = new Date().toLocaleTimeString(undefined, { timeZone: z, hour: 'numeric', minute: '2-digit' }); })); }],
  logo: ['Logo', () => h('div.biglogo', logo(88))],
};
export const NAMES = { clock: 'Clock', hello: 'Greeting', search: 'Search box', places: 'Saved pages', groups: 'Groups', note: 'Note', ...Object.fromEntries(Object.entries(MORE).filter(([k]) => k !== 'search').map(([k, [n]]) => [k, n])) };
const can = k => !MORE[k]?.[2] || MORE[k][2]();

/** Put the pieces where you have them. own: the ones views.js makes. */
export function pieces(own) {
  const at = home(), one = (k, col, i) => { const e = own[k]?.() || MORE[k]?.[1]?.(); if (!e || !can(k)) return editing && NAMES[k] && can(k) ? shell(k, col, i, h('div.ghost', NAMES[k] + ': nothing to show yet')) : null; return editing ? shell(k, col, i, e) : e; };
  const main = at.main.map((k, i) => one(k, 'main', i)).filter(Boolean), side = at.side.map((k, i) => one(k, 'side', i)).filter(Boolean); return { main, side };
}
const move = (k, col, i, by) => { const at = home(), l = at[col].slice(); l.splice(i, 1); l.splice(Math.max(0, i + by), 0, k); setHome({ [col]: l }); ui.paint(true); };
function shell(k, col, i, inside) {
  const other = col === 'main' ? 'side' : 'main', b = (pic, name, f, off) => h('button', { title: name, 'aria-label': `${name}: ${NAMES[k]}`, disabled: !!off, onclick: f }, icon(pic, 15)), n = home()[col].length;
  const e = h('div.piece', { draggable: 'true', 'data-piece': k, ondragstart: ev => { ev.dataTransfer.setData('text/plain', k); ev.dataTransfer.effectAllowed = 'move'; }, ondragover: ev => { ev.preventDefault(); e.classList.add('over'); }, ondragleave: () => e.classList.remove('over'), ondrop: ev => { ev.preventDefault(); const from = ev.dataTransfer.getData('text/plain'), at = home(); if (!NAMES[from] || from === k) return e.classList.remove('over'); const main = at.main.filter(x => x !== from), side = at.side.filter(x => x !== from), l = col === 'main' ? main : side; l.splice(l.indexOf(k), 0, from); setHome({ main, side }); ui.paint(true); } },
    h('div.grip', h('span', NAMES[k]), b('up', 'Move up', () => move(k, col, i, -1), i === 0), b('dn', 'Move down', () => move(k, col, i, 1), i === n - 1), b(col === 'main' ? 'fwd' : 'back', 'Move across', () => { const at = home(); setHome({ [col]: at[col].filter(x => x !== k), [other]: [...at[other], k] }); ui.paint(true); }), b('stop', 'Take it off', () => { const at = home(); setHome({ [col]: at[col].filter(x => x !== k) }); ui.paint(true); say(`Took off ${NAMES[k].toLowerCase()}.`, { Undo: () => { setHome({ [col]: at[col] }); ui.paint(true); } }); })), inside); return e;
}
/** The bar you get while changing things. */
export function workbench() {
  const at = home(), off = Object.keys(NAMES).filter(k => can(k) && !at.main.includes(k) && !at.side.includes(k)), paint = () => ui.paint(true), set = (k, v) => { S.settings[k] = v; save('settings'); ui.look(); paint(); };
  const choose = (name, now, all, f) => h('label.choose', name, h('select', { 'aria-label': name, onchange: e => f(e.target.value) }, all.map(([v, n]) => h('option', { value: v, selected: String(now) === String(v) }, n))));
  return h('aside.bench', { 'aria-label': 'Customise the start page' }, h('header', h('b', 'Customise'), h('button.btn.main', { onclick: () => customise(false) }, 'Done')),
    h('h3', 'Add'), h('div.adds', off.length ? off.map(k => h('button.btn', { onclick: () => { const col = ['clock', 'hello', 'search', 'places', 'logo'].includes(k) ? 'main' : 'side'; setHome({ [col]: [...home()[col], k] }); paint(); } }, icon('plus', 14), NAMES[k])) : h('small', 'Everything’s on already.')),
    h('h3', 'Look'), choose('Background', S.settings.world, [['daily', 'A different one each day'], ...Object.entries(WORLDS), ['plain', 'A plain colour']], v => set('world', v)), choose('Movement', S.settings.move, [['auto', 'Same as the computer'], ['always', 'Always'], ['never', 'Never']], v => set('move', v)), choose('Edges', S.settings.edges, [['smooth', 'Smooth'], ['pixel', 'Pixel']], v => set('edges', v)),
    choose('Saved pages', at.tiles, [['element', 'As elements'], ['icon', 'As icons'], ['list', 'As a list']], v => { setHome({ tiles: v }); paint(); }), choose('How many', at.many, [4, 8, 12, 16, 24].map(n => [n, n]), v => { setHome({ many: +v }); paint(); }), choose('Layout', at.wide, [['middle', 'In the middle'], ['left', 'To the left'], ['wide', 'Wide']], v => { setHome({ wide: v }); paint(); }),
    h('h3', 'In the corners'), h('div.adds', [['element', 'Today’s element'], ['private', 'Go private'], ['world', 'Change background']].map(([k, n]) => h('button.btn', { 'aria-pressed': String(at.corner.includes(k)), onclick: () => { setHome({ corner: at.corner.includes(k) ? at.corner.filter(x => x !== k) : [...at.corner, k] }); paint(); } }, n))),
    h('h3', 'Logo'), logos(paint), h('button.link', { onclick: () => { const was = S.settings.home; S.settings.home = null; save('settings'); paint(); say('Back to how it came.', { Undo: () => { S.settings.home = was; save('settings'); paint(); } }); } }, 'Put it all back'));
}
export const logos = (then = () => {}) => h('div.logos', { role: 'radiogroup', 'aria-label': 'Logo' }, Object.entries(LOGOS).map(([k, n]) => h('button', { role: 'radio', 'aria-checked': String(S.settings.logo === k), title: n, 'aria-label': n, onclick: e => { S.settings.logo = k; save('settings'); ui.look(); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-checked', String(b === e.currentTarget)); then(); } }, logo(44, k))));

/** Change, recolour, or take off one of your saved pages. */
export function tileMenu(x, at) {
  const mine = S.saved.find(s => s.u === x.u), draw = () => ui.paint(true), keep = () => { save('saved'); draw(); };
  menu(at, [x.t, ...(mine ? [['pen', 'Rename', () => form(mine)], h('div.swatches', [0, 1, 2, 3, 4, 5, 6, 7].map(c => h('button', { 'aria-label': 'Colour ' + (c + 1), style: `--g:var(--c${c})`, onclick: () => { mine.c = c; ui.hushMenu(); keep(); } }))), ['back', 'Move earlier', () => shift(mine, 1)], ['fwd', 'Move later', () => shift(mine, -1)], '-'] : []),
    ['bin', mine ? 'Remove from saved pages' : 'Don’t show this one', () => { if (mine) { const i = S.saved.indexOf(mine); S.saved.splice(i, 1); keep(); say(`Removed “${x.t}”.`, { Undo: () => { S.saved.splice(i, 0, mine); keep(); } }); } else { S.settings.unshown = [...(S.settings.unshown || []), site(x.u)]; save('settings'); draw(); } }]].filter(Boolean), { small: true });
}
function shift(x, by) { const i = S.saved.indexOf(x), j = i + by; if (j < 0 || j >= S.saved.length) return; S.saved.splice(i, 1); S.saved.splice(j, 0, x); save('saved'); ui.paint(true); }
/** Add a page by hand, or change one. */
export function form(x) {
  const e = $('#dialog') || document.body.appendChild(h('dialog', { id: 'dialog' })), u = h('input.filter', { type: 'text', placeholder: 'example.com', value: x?.u || '', 'aria-label': 'Address', spellcheck: false }), t = h('input.filter', { type: 'text', placeholder: 'What to call it', value: x?.t || '', 'aria-label': 'Name' }), s = h('input.filter', { type: 'text', placeholder: 'Two letters', maxLength: 2, value: x?.s || '', 'aria-label': 'Symbol' }), no = h('p.bad');
  const done = () => { const a = address(u.value.trim()); if (!a) { no.textContent = 'That doesn’t look like an address. Something like example.com'; return; } const v = { u: a, t: t.value.trim() || site(a), s: s.value.trim() || undefined }; if (x) Object.assign(x, v); else S.saved.push({ ...v, at: Date.now() }); save('saved'); e.close(); ui.paint(true); };
  e.replaceChildren(h('h2', x ? 'Change it' : 'Add a page'), u, t, s, no, h('div.feet', h('button.btn', { onclick: () => e.close() }, 'Cancel'), h('span'), h('button.btn.main', { onclick: done }, x ? 'Save' : 'Add it'))); e.onkeydown = ev => { if (ev.key === 'Enter') done(); ev.stopPropagation(); }; e.showModal(); u.focus();
}
