// The country behind the start page. It keeps the real time, and it's a different one each day, or the one you chose.
import { h, $ } from './icons.js';
import { S, save } from './store.js';
import { sky, south } from './brain.js';

export const above = () => sky(new Date(), south());
/** Colour the window for the time it is. True if it changed. */
export function paintSky() { const s = above(), r = document.documentElement.dataset, was = r.sky + r.season; r.sky = s.name; r.season = s.season; return was !== s.name + s.season; }

/** May things move? Your computer has a say ("Animation effects" in Windows), unless you've said otherwise in Settings. */
export const still = () => S.settings.move === 'never' || S.settings.move !== 'always' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const ui_bare = () => document.documentElement.hasAttribute('data-bare');
// ── the country ──
/** The worlds are DiceBoot's (ui/worlds): painted in big pixels, and always a little on the move. */
export const WORLDS = { hills: 'Windy hills', mountains: 'Mountain lake', beach: 'The beach', city: 'The city', forest: 'Misty forest', autumn: 'Autumn', desert: 'The desert', garden: 'The garden', ice: 'The far north', deep: 'Under the sea', meadow: 'The meadow', pond: 'Lily pond' };
export const day = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
/** The one for now: yours if you chose one, and otherwise a different one each day. */
export const worldNow = () => WORLDS[S.settings.world] ? S.settings.world : Object.keys(WORLDS)[day() * 5 % 12];
export function nextWorld() { const l = Object.keys(WORLDS); S.settings.world = l[(l.indexOf(worldNow()) + 1) % l.length]; save('settings'); }
let loading = null; const load = () => loading ??= ['gfx', 'scape', 'traced'].reduce((p, f) => p.then(() => new Promise((yes, no) => document.head.append(h('script', { src: `worlds/${f}.js`, onload: yes, onerror: no })))), Promise.resolve());

/** It keeps your time of day, takes thirty pictures a second (four when you're in another window), and rests when it can't be seen. */
export function country(priv) {
  const c = h('canvas.country', { 'aria-hidden': 'true' }), g = c.getContext('2d'); let scape = null, made = '', last = 0, on = false;
  const night = () => priv || document.documentElement.hasAttribute('data-dark') || /night|dusk/.test(above().name);
  c.paint = async () => {
    if (S.settings.world === 'plain' || ui_bare()) { c.hidden = true; document.documentElement.style.removeProperty('--sky1'); document.documentElement.toggleAttribute('data-plain', true); return; } c.hidden = false; document.documentElement.toggleAttribute('data-plain', false);
    try { await load(); } catch { return; } if (!c.isConnected) return;
    const box = c.parentNode, cell = Math.max(2, Math.round(innerWidth / 440)), W = Math.ceil(box.clientWidth / cell), H = Math.ceil(box.clientHeight / cell), key = [worldNow(), night(), W, H, cell].join(); if (W < 2 || H < 2 || key === made) return go();
    made = key; c.width = W; c.height = H; c.style.width = W * cell + 'px'; c.style.height = H * cell + 'px';
    try { scape = new window.DiceGfx.Scape({ world: worldNow(), night: night(), W, H, seed: 'n' + day(), traced: true }); scape.draw(g, performance.now() / 1000, still()); c.classList.add('ready'); } catch (e) { scape = null; console.warn('No background:', e); return; }
    if (!priv) { const p = g.getImageData(0, 0, 1, 1).data; document.documentElement.style.setProperty('--sky1', `rgb(${p[0]},${p[1]},${p[2]})`); } go(); // the top of the window carries on the same sky
  };
  function go() { if (!on && scape && !still()) { on = true; requestAnimationFrame(tick); } }
  function tick(t) {
    if (!c.isConnected || document.hidden || still()) { on = false; return; }
    if (t - last >= (document.hasFocus() ? 31 : 240)) { last = t; scape.draw(g, t / 1000, false); } requestAnimationFrame(tick);
  }
  c.wake = go; return c;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) $('.country')?.wake(); });
