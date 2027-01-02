// The periodic table, the box that does sums, the pictures, the moving country, and the Copy buttons. Without any of it,
// the page still says everything it has to say.
import { ELEMENTS } from './elements.js';
import { reckon } from './reckon.js';

const $ = s => document.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)], el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }, still = matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.add('js');

// ── the table: the real one, with the features lit up. What's picked is told in the gap at the top, where the real table has one too ──
{
  const list = $('#features'), feats = new Map($$('div', list).map(d => [d.dataset.s, { name: d.querySelector('dt').textContent, text: d.querySelector('dd').textContent, c: d.dataset.c, short: d.dataset.n }])), grid = el('div', 'grid'), told = el('div', 'told'); told.setAttribute('aria-live', 'polite');
  const place = z => { // row and column, the lanthanides and actinides in two rows of their own
    if (z === 1) return [1, 1]; if (z === 2) return [1, 18]; for (const [from, row] of [[3, 2], [11, 3]]) if (z < from + 8) return [row, z < from + 2 ? z - from + 1 : z - from + 11];
    for (const [from, row] of [[19, 4], [37, 5]]) if (z < from + 18) return [row, z - from + 1]; for (const [from, row] of [[55, 6], [87, 7]]) if (z < from + 32) { const n = z - from; return n < 2 ? [row, n + 1] : n < 17 ? [row + 3, n + 1] : [row, n - 13]; } };
  let on = null; const tell = (e, b) => { const f = feats.get(e.s); on?.classList.remove('on'); on = b; b.classList.add('on'); told.dataset.c = f.c; told.replaceChildren(el('span', 'big', el('i', '', String(e.z)), e.s), el('div', '', el('h3', '', f.name), el('p', '', f.text), el('small', '', `On the other table, ${e.s} is ${e.n.toLowerCase()}.`))); };
  for (const e of ELEMENTS) {
    const f = feats.get(e.s), [r, c] = place(e.z), b = el(f ? 'button' : 'span', f ? 'el lit' : 'el', el('i', '', String(e.z)), el('b', '', e.s)); b.style.gridArea = `${r} / ${c}`;
    if (f) { b.type = 'button'; b.dataset.c = f.c; b.setAttribute('aria-label', f.name); b.append(el('span', '', f.short || f.name)); b.onclick = b.onpointerenter = b.onfocus = () => tell(e, b); } else b.setAttribute('aria-hidden', 'true'); grid.append(b); if (e.s === 'Ne') setTimeout(() => tell(e, b));
  }
  grid.append(told); list.hidden = true; $('#periodic').append(grid);
}

// ── sums ──
{
  const box = $('#sum'), out = $('.trybox output'), work = () => { const r = reckon(box.value); out.replaceChildren(el('b', '', r ? r.a : box.value.trim() ? '…' : ''), el('span', '', r ? r.b : '')); out.style.setProperty('--dot', r?.colour || 'transparent'); }; box.oninput = work;
  $('.tries').append(...['72 f to c', '255 in hex', '5 feet to cm', 'sqrt(2)', '#234f8f', 'gold'].map(t => { const b = el('button', '', t); b.type = 'button'; b.onclick = () => { box.value = t; work(); }; return b; }));
}

// ── pictures ──
const ALT = { 'widgets.png': 'A start page with 2FA codes, a calendar and a calculator beside the search box, in front of a beach.', 'pixel.png': 'The start page with chunky pixel corners and letters, in front of a forest.', 'codes.png': 'The authenticator: four accounts as tiles, each with six digits and the seconds left.', 'tabs.png': 'Nerdium with a page open. Above it are two groups of tabs, each with a coloured name.', 'table.png': 'The Table: open tabs as element tiles. Two groups are columns, and the rest sit underneath.', 'menu.png': 'The menu: big buttons for a new tab, a private tab and the Table, then passwords, history and downloads, then zoom and tools.', 'side.png': 'Nerdium in the dark, with its tabs in a list down the left.', 'passwords.png': 'The passwords page: a list of sites and names, each password shown as dots.' };
for (const b of $$('.shots button')) b.onclick = () => { for (const x of $$('.shots button')) x.setAttribute('aria-pressed', String(x === b)); const i = $('#shot'); i.src = b.dataset.pic; i.alt = ALT[b.dataset.pic]; };

// ── Nert, standing (../ui/nert.js) ──
{
  const DOTS = '.............####...|............#ooo##..|............ooowo#..|............##ooo#>.|...........=####....|.........===####-...|.......=====###--...|.....======###--....|...======.----......|.###==...---........|##..#.....|.|.......|#....#....|.|.......'.split('|'), rows = DOTS.slice(0, 10).concat('##..#.....o.o.......', '#....#....o.o.......'), KIND = { '#': 'feather', '=': 'wing', '-': 'belly', o: 'dark', '>': 'dark', w: 'lens' };
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 20 12'); svg.setAttribute('shape-rendering', 'crispEdges'); rows.forEach((r, y) => [...r].forEach((c, x) => { if (!KIND[c]) return; const d = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x, y, width: 1, height: 1, class: KIND[c] })) d.setAttribute(k, v); svg.append(d); })); $('#nert').append(svg);
}

// ── Copy ──
for (const line of $$('.paste')) {
  const b = el('button', '', 'Copy'), code = line.querySelector('code'); b.type = 'button'; b.setAttribute('aria-live', 'polite');
  b.onclick = async () => { try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren(code); b.textContent = 'Press Ctrl C'; } setTimeout(() => { b.textContent = 'Copy'; }, 2500); }; line.append(b);
}

// ── the country, the same as in the browser (../ui/worlds), and only while you can see it ──
addEventListener('load', () => {
  if (!window.DiceGfx?.Scape) return; const canvas = $('.country'), g = canvas.getContext('2d'), worlds = ['hills', 'meadow', 'mountains', 'beach', 'city', 'autumn', 'pond', 'desert', 'ice', 'garden', 'forest', 'deep'], h = new Date().getHours(), night = h < 7 || h >= 19;
  document.documentElement.toggleAttribute('data-night', night); let at = 0, scape = null, last = 0, on = false, seen = true;
  const paint = () => { const box = canvas.parentNode, cell = Math.max(2, Math.round(innerWidth / 440)), W = Math.ceil(box.clientWidth / cell), H = Math.ceil(box.clientHeight / cell); canvas.width = W; canvas.height = H; canvas.style.width = W * cell + 'px'; canvas.style.height = H * cell + 'px'; try { scape = new window.DiceGfx.Scape({ world: worlds[at], night, W, H, seed: 'nerdium' + at, traced: true }); scape.draw(g, performance.now() / 1000, still.matches); } catch { scape = null; } go(); };
  const go = () => { if (!on && scape && seen && !still.matches) { on = true; requestAnimationFrame(tick); } }, tick = t => { if (!seen || document.hidden || still.matches || !scape) { on = false; return; } if (t - last >= 48) { last = t; scape.draw(g, t / 1000, false); } requestAnimationFrame(tick); };
  paint(); let wait = 0, w = innerWidth; addEventListener('resize', () => { if (innerWidth === w) return; w = innerWidth; clearTimeout(wait); wait = setTimeout(paint, 200); }); document.addEventListener('visibilitychange', go); new IntersectionObserver(l => { seen = l[0].isIntersecting; go(); }).observe(canvas);
  const more = $('.elsewhere'); more.hidden = false; more.onclick = () => { at = (at + 1) % worlds.length; paint(); };
});

// ── which version it is ── the number on the logo
fetch('version.txt').then(r => r.ok ? r.text() : '').then(v => { if (/^\d+\.\d+\.\d+\s*$/.test(v)) for (const e of $$('.version')) e.textContent = v.trim(); }).catch(() => {});
