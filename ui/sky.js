// The sky, and the country under it. The sky keeps the real time, and the country is a different one each day, or the one
// you chose. In front of it goes the wire that Miles sits on.
import { h, $ } from './icons.js';
import { S, save } from './store.js';
import { sky, south } from './brain.js';

export const above = () => sky(new Date(), south());
/** Colour the window for the time it is. True if it changed. */
export function paintSky() { const s = above(), r = document.documentElement.dataset, was = r.sky + r.season; r.sky = s.name; r.season = s.season; return was !== s.name + s.season; }

/** How far the wire hangs down between two poles. */
export const sag = (x, a, b, deep) => { const u = (x - a) / (b - a); return u <= 0 || u >= 1 ? 0 : 4 * deep * u * (1 - u); };

/** May things move? Your computer has a say ("Animation effects" in Windows), unless you've said otherwise in Settings. */
export const still = () => S.settings.move === 'never' || S.settings.move !== 'always' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The line going by. poles: where they stand, from 0 to 1. */
export function scene({ poles = [.045, .5, .955], seat = .74 } = {}) {
  const e = h('div.scene', { 'aria-hidden': 'true' }); let w = 0, H = 0, top = 0, xs = [];
  e.paint = () => {
    w = e.clientWidth; H = e.clientHeight; if (!w || !H) return; top = Math.round(H * .2); xs = poles.map(p => Math.round(p * w));
    const wire = (dy, deep) => xs.slice(1).reduce((d, b, i) => { const a = xs[i]; return d + `M${a} ${top + dy}Q${(a + b) / 2} ${top + dy + 2 * deep} ${b} ${top + dy}`; }, `M0 ${top + dy + 7}L${xs[0]} ${top + dy}M${xs.at(-1)} ${top + dy}L${w} ${top + dy + 7}`);
    e.innerHTML = `<svg width="${w}" height="${H}" shape-rendering="crispEdges">
      ${xs.map(x => `<path class="pole" d="M${x - 2} ${top - 12}h4V${H}h-4z"/><path class="pole" d="M${x - 19} ${top - 2}h38v3h-38zM${x - 13} ${top + 13}h26v3h-26z"/><path class="cup" d="M${x - 17} ${top - 6}h3v4h-3zM${x + 14} ${top - 6}h3v4h-3z"/>`).join('')}
      <g shape-rendering="auto"><path class="cable" d="${wire(0, 15)}"/><path class="cable thin" d="${wire(14, 19)}"/></g></svg>`;
  };
  /** A place on the wire, in the window: p from 0 to 1 across, or the top of pole n. */
  e.at = (p = seat, k = 4) => { const r = e.getBoundingClientRect(); if (!w || r.height < 60) return null; const x = p * w, i = xs.findIndex((b, j) => j && x <= b); return { x: r.left + x, y: r.top + top + (i > 0 ? sag(x, xs[i - 1], xs[i], 15) : 0), k }; };
  e.pole = (n, k = 4) => { const r = e.getBoundingClientRect(); return w ? { x: r.left + xs[n], y: r.top + top - 12, k } : null; };
  return e;
}

// ── the country ──
/** The worlds are DiceBoot's (ui/worlds): painted in big pixels, and always a little on the move. */
export const WORLDS = { hills: 'Windy hills', mountains: 'Mountain lake', beach: 'The beach', city: 'The city', forest: 'Misty forest', autumn: 'Autumn', desert: 'The desert', garden: 'The garden', ice: 'The far north', deep: 'Under the sea', meadow: 'The meadow', pond: 'Lily pond' };
const day = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
/** The one for now: yours if you chose one, and otherwise a different one each day. */
export const worldNow = () => WORLDS[S.settings.world] ? S.settings.world : Object.keys(WORLDS)[day() * 5 % 12];
export function nextWorld() { const l = Object.keys(WORLDS); S.settings.world = l[(l.indexOf(worldNow()) + 1) % l.length]; save('settings'); }
let loading = null; const load = () => loading ??= ['gfx', 'scape', 'traced'].reduce((p, f) => p.then(() => new Promise((yes, no) => document.head.append(h('script', { src: `worlds/${f}.js`, onload: yes, onerror: no })))), Promise.resolve());

/** It keeps your time of day, takes twenty pictures a second (four when you're in another window), and rests when it can't be seen. */
export function country(priv) {
  const c = h('canvas.country', { 'aria-hidden': 'true' }), g = c.getContext('2d'); let scape = null, made = '', last = 0, on = false;
  const night = () => priv || document.documentElement.hasAttribute('data-dark') || /night|dusk/.test(above().name);
  c.paint = async () => {
    try { await load(); } catch { return; } if (!c.isConnected) return;
    const box = c.parentNode, cell = Math.max(2, Math.round(innerWidth / 440)), W = Math.ceil(box.clientWidth / cell), H = Math.ceil(box.clientHeight / cell), key = [worldNow(), night(), W, H, cell].join(); if (W < 2 || H < 2 || key === made) return go();
    made = key; c.width = W; c.height = H; c.style.width = W * cell + 'px'; c.style.height = H * cell + 'px';
    try { scape = new window.DiceGfx.Scape({ world: worldNow(), night: night(), W, H, seed: 'wren' + day(), traced: true }); scape.draw(g, performance.now() / 1000, still()); } catch (e) { scape = null; console.warn('No background:', e); return; }
    if (!priv) { const p = g.getImageData(0, 0, 1, 1).data; document.documentElement.style.setProperty('--sky1', `rgb(${p[0]},${p[1]},${p[2]})`); } go(); // the top of the window carries on the same sky
  };
  function go() { if (!on && scape && !still()) { on = true; requestAnimationFrame(tick); } }
  function tick(t) {
    if (!c.isConnected || document.hidden || still()) { on = false; return; }
    if (t - last >= (document.hasFocus() ? 48 : 240)) { last = t; scape.draw(g, t / 1000, false); } requestAnimationFrame(tick);
  }
  c.wake = go; return c;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) $('.country')?.wake(); });
