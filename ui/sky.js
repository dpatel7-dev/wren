// The sky, and the country under it. The sky keeps the real time: it goes light, gold and dark when yours does, and the
// hills get their snow in winter. It's drawn once, and the few things that move stop when you look away.
import { h, $ } from './icons.js';
import { S } from './store.js';
import { sky, south } from './brain.js';

export const above = () => sky(new Date(), south());
/** Colour the window for the time it is. True if it changed. */
export function paintSky() { const s = above(), r = document.documentElement.dataset, was = r.sky + r.season; r.sky = s.name; r.season = s.season; return was !== s.name + s.season; }

const wave = (w, y, ...ws) => { let d = `M0 ${y + ws.reduce((a, [amp, len, at]) => a + Math.sin(at) * amp, 0)}`; for (let x = 16; x <= w + 16; x += 16) d += `L${x} ${(y + ws.reduce((a, [amp, len, at]) => a + Math.sin(x / len + at) * amp, 0)).toFixed(1)}`; return d; };
const high = (x, y, ...ws) => y + ws.reduce((a, [amp, len, at]) => a + Math.sin(x / len + at) * amp, 0);
/** How far the wire hangs down between two poles. */
export const sag = (x, a, b, deep) => { const u = (x - a) / (b - a); return u <= 0 || u >= 1 ? 0 : 4 * deep * u * (1 - u); };

/** Hills, a house with its light on after dark, and the line going by. poles: where they stand, from 0 to 1. */
export function scene({ poles = [.045, .5, .955], seat = .74 } = {}) {
  const e = h('div.scene', { 'aria-hidden': 'true' }); let w = 0, H = 0, top = 0, xs = [];
  e.paint = () => {
    w = e.clientWidth; H = e.clientHeight; if (!w || !H) return; top = Math.round(H * .2); xs = poles.map(p => Math.round(p * w));
    const far = [[H * .07, 210, 1], [H * .03, 67, 2]], mid = [[H * .06, 260, 3.4], [H * .02, 90, 0]], near = [[H * .035, 330, 5], [H * .012, 120, 1]], hx = w * .2, hy = high(hx, H * .68, ...mid);
    const wire = (dy, deep) => xs.slice(1).reduce((d, b, i) => { const a = xs[i]; return d + `M${a} ${top + dy}Q${(a + b) / 2} ${top + dy + 2 * deep} ${b} ${top + dy}`; }, `M0 ${top + dy + 7}L${xs[0]} ${top + dy}M${xs.at(-1)} ${top + dy}L${w} ${top + dy + 7}`);
    const tree = (x, s) => { const y = high(x, H * .68, ...mid) + 2; return `<path d="M${x} ${y}v${-s * .4}" class="trunk"/><path d="M${x - s * .3} ${y - s * .3}L${x} ${y - s * 1.25}L${x + s * .3} ${y - s * .3}z" class="tree"/>`; };
    e.innerHTML = `<svg width="${w}" height="${H}"><path class="far" d="${wave(w, H * .5, ...far)}V${H}H0z"/><path class="mid" d="${wave(w, H * .68, ...mid)}V${H}H0z"/>
      ${[.105, .13, .26, .43, .62, .635, .86, .89].map((p, i) => tree(p * w, H * (.075 + (i * 7 % 4) * .012))).join('')}
      <g class="house" transform="translate(${hx} ${hy + 3})"><path class="wall" d="M-13 0v-13h26v13z"/><path class="roof" d="M-17 -12L0 -25L17 -12z"/><path class="wall" d="M7 -19v-9h5v13z"/><path class="glass" d="M-7 -9h6v6h-6zM4 -9h6v6h-6z"/><g class="smoke"><circle cx="10" cy="-33" r="2.500"/><circle cx="12" cy="-40" r="3.500"/><circle cx="16" cy="-49" r="4.500"/></g></g>
      <path class="near" d="${wave(w, H * .88, ...near)}V${H}H0z"/>
      ${xs.map(x => `<path class="pole" d="M${x - 2} ${top - 12}h4V${high(x, H * .88, ...near) + 6}h-4z"/><path class="pole" d="M${x - 19} ${top - 2}h38v3h-38zM${x - 13} ${top + 13}h26v3h-26z"/><path class="cup" d="M${x - 17} ${top - 6}h3v4h-3zM${x + 14} ${top - 6}h3v4h-3z"/><path class="cap" d="M${x - 3} ${top - 14}h6v3h-6zM${x - 19} ${top - 4}h${38}v2h-38z"/>`).join('')}
      <path class="cable" d="${wire(0, 15)}"/><path class="cable thin" d="${wire(14, 19)}"/></svg>`;
  };
  /** A place on the wire, in the window: p from 0 to 1 across, or the top of pole n. */
  e.at = (p = seat, k = 4) => { const r = e.getBoundingClientRect(); if (!w || r.height < 60) return null; const x = p * w, i = xs.findIndex((b, j) => j && x <= b); return { x: r.left + x, y: r.top + top + (i > 0 ? sag(x, xs[i - 1], xs[i], 15) : 0), k }; };
  e.pole = (n, k = 4) => { const r = e.getBoundingClientRect(); return w ? { x: r.left + xs[n], y: r.top + top - 12, k } : null; };
  return e;
}
/** The sun or the moon where it would be, and a few stars. */
export function heavens() {
  const s = above(), night = s.name === 'night', p = night ? ((s.h - s.set + 24) % 24) / (24 - s.set + s.up) : (s.h - s.up) / (s.set - s.up), e = h('div.heavens', { 'aria-hidden': 'true' });
  const x = 50 + 45 * Math.max(0, Math.min(1, p)), y = 30 - 22 * Math.sin(Math.PI * Math.max(.04, Math.min(.96, p))); let stars = ''; if (night) for (let i = 0; i < 70; i++) stars += `<circle cx="${(i * 61.803) % 100}%" cy="${(i * 37.17) % 62}%" r="${i % 9 ? .8 : 1.4}"${i % 9 ? '' : ` class="wink" style="animation-delay:${i % 5}s"`}/>`;
  e.innerHTML = `<svg width="100%" height="100%">${stars}<circle class="${night ? 'moon' : 'sun'}" cx="${x}%" cy="${y}%" r="${night ? 17 : 24}"/>${night ? `<circle class="shade" cx="${x}%" cy="${y}%" r="15" transform="translate(-9 -5)"/>` : ''}</svg>`; return e;
}

/** A few drifting specks, for the time of year. Drawn once, onto two sheets that the graphics chip slides about a few
    times a second; painting them afresh each time took ten times the work. They settle after a while, and never move
    when nobody's looking. */
export function specks(where) {
  if (!S.settings.specks) return; $('.specks')?.remove();
  const kind = above().season, flow = { winter: [0, 1, 3], spring: [1, -.25, 2], autumn: [.6, .8, 7], summer: [.15, -.1, 9] }[kind], many = kind === 'winter' ? [[52, 1.6, .5, 347], [30, 2.6, 1, 461]] : [[16, 1.6, .5, 347], [9, 2.6, 1, 461]];
  const sheets = many.map(([n, px, speed, wide]) => ({ n, px, speed, wide, el: h('div', { style: `inset:-${wide}px 0 0 -${wide}px` }) })), box = h('div.specks', sheets.map(s => s.el)); where.land ? where.land.after(box) : where.prepend(box);
  box.paint = () => {
    const d = devicePixelRatio, c = document.createElement('canvas'), g = c.getContext('2d');
    for (const s of sheets) { c.width = c.height = s.wide * d; g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--speck') || '#fff'; g.globalAlpha = s.px > 2 ? .95 : .7; for (let i = 0; i < s.n; i++) { g.beginPath(); g.arc(s.px * d + Math.random() * (c.width - 2 * s.px * d), s.px * d + Math.random() * (c.height - 2 * s.px * d), s.px * d * (.6 + Math.random() * .4), 0, 7); g.fill(); } s.el.style.background = `url(${c.toDataURL()}) 0 0 / ${s.wide}px`; }
  };
  box.paint(); let tick = 0, stop = 0, timer = 0; const wrap = (v, w) => ((v % w) + w) % w;
  const move = () => {
    if (!box.isConnected || document.hidden || !document.hasFocus() || tick > stop) { clearInterval(timer); timer = 0; return; } tick++;
    for (const s of sheets) { const t = tick * 1.1 * s.speed; s.el.style.transform = `translate(${wrap(flow[0] * t + Math.sin(tick / 24) * flow[2] * s.speed, s.wide).toFixed(1)}px,${wrap(flow[1] * t, s.wide).toFixed(1)}px)`; }
  };
  box.wake = () => { stop = tick + 900; if (!timer && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(move, 66); }; box.wake(); // a minute, then it settles
}
