// Answers that don't need the internet: sums, units, number bases, colours and times. Typed in the box, worked out here.
import { element } from './elements.js';

const FN = { sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, log: Math.log10, ln: Math.log, log2: Math.log2, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil }, CONST = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };
/** A sum, worked out step by step. null if it isn't one. */
export function sum(text) {
  const t = text.toLowerCase().replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\*\*/g, '^').replace(/(\d),(?=\d{3}(\D|$))/g, '$1').match(/0x[\da-f]+|0b[01]+|0o[0-7]+|\d*\.?\d+(?:e[+-]?\d+)?|[a-z]+\d?|[-+*/^%()!]|\S/g); if (!t || t.length > 120) return null; let i = 0;
  const need = x => { if (t[i++] !== x) throw 0; };
  const atom = () => { const x = t[i++]; if (x === '(') { const v = add(); need(')'); return v; } if (x === '-') return -power(); if (x === '+') return power(); if (/^(0x|0b|0o|\d|\.\d)/.test(x || '')) return Number(x); if (x in FN) { need('('); const v = add(); need(')'); return FN[x](v); } if (x in CONST) return CONST[x]; throw 0; };
  const post = () => { let v = atom(); while (t[i] === '!') { i++; if (v < 0 || v > 170 || v % 1) throw 0; let f = 1; for (let k = 2; k <= v; k++) f *= k; v = f; } return v; };
  const power = () => { const v = post(); if (t[i] === '^') { i++; return v ** power(); } return v; };
  const times = () => { let v = power(); for (;;) { const x = t[i]; if (x === '*') { i++; v *= power(); } else if (x === '/') { i++; v /= power(); } else if (x === '%') { i++; if (i >= t.length || /^[-+*/)]$/.test(t[i])) v /= 100; else v %= power(); } else return v; } };
  const add = () => { let v = times(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + times() : v - times(); return v; };
  try { const v = add(); return i === t.length && Number.isFinite(v) ? v : null; } catch { return null; }
}
const neat = v => Math.abs(v) >= 1e15 || v && Math.abs(v) < 1e-6 ? String(+v.toPrecision(8)) : String(+v.toPrecision(12)).replace(/^(-?\d+)/, m => m.replace(/\B(?=(\d{3})+$)/g, ','));

// how many of the first one in each row
const UNITS = [
  { m: 1, metre: 1, meter: 1, km: 1e3, kilometre: 1e3, kilometer: 1e3, cm: .01, centimetre: .01, centimeter: .01, mm: .001, mile: 1609.344, mi: 1609.344, yard: .9144, yd: .9144, foot: .3048, feet: .3048, ft: .3048, inch: .0254, inche: .0254 },
  { g: 1, gram: 1, kg: 1e3, kilogram: 1e3, mg: .001, tonne: 1e6, lb: 453.59237, pound: 453.59237, oz: 28.349523125, ounce: 28.349523125, stone: 6350.29318 },
  { l: 1, litre: 1, liter: 1, ml: .001, gallon: 3.785411784, quart: .946352946, pint: .473176473, cup: .2365882365 },
  { b: 1, byte: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1048576, gib: 1073741824, tib: 1099511627776, bit: .125 },
  { s: 1, sec: 1, second: 1, min: 60, minute: 60, h: 3600, hour: 3600, day: 86400, week: 604800, year: 31557600 },
  { 'km/h': 1, kph: 1, mph: 1.609344, 'm/s': 3.6, knot: 1.852 },
];
function convert(s) {
  const m = /^(-?[\d.,]+)\s*°?\s*([a-z/]+)\s+(?:in|to|as|into)\s+°?\s*([a-z/]+)$/i.exec(s); if (!m) return null; const n = Number(m[1].replace(/,/g, '')); if (!Number.isFinite(n)) return null;
  const [a, b] = [m[2], m[3]].map(x => x.toLowerCase()), deg = { c: 'C', celsius: 'C', f: 'F', fahrenheit: 'F', k: 'K', kelvin: 'K' }, A = deg[a], B = deg[b];
  if (A && B) { const c = A === 'F' ? (n - 32) / 1.8 : A === 'K' ? n - 273.15 : n, v = B === 'F' ? c * 1.8 + 32 : B === 'K' ? c + 273.15 : c; return neat(+v.toFixed(2)) + (B === 'K' ? ' K' : ' °' + B); }
  const find = (row, x) => Object.hasOwn(row, x) ? row[x] : x.length > 2 && x.endsWith('s') && Object.hasOwn(row, x.slice(0, -1)) ? row[x.slice(0, -1)] : null;
  for (const row of UNITS) { const x = find(row, a), y = find(row, b); if (x !== null && y !== null) return neat(+(n * x / y).toPrecision(7)) + ' ' + m[3]; } return null;
}
const BASES = { binary: 2, bin: 2, octal: 8, oct: 8, decimal: 10, dec: 10, hex: 16, hexadecimal: 16 }, MARK = { 2: '0b', 8: '0o', 10: '', 16: '0x' };
function bases(s) {
  const m = /^(0x[\da-f]+|0b[01]+|0o[0-7]+|\d+)(?:\s+(?:in|to|as)\s+([a-z]+))?$/i.exec(s); if (!m) return null; const n = Number(m[1]); if (!Number.isSafeInteger(n)) return null;
  if (m[2]) { const b = BASES[m[2].toLowerCase()]; return b ? MARK[b] + n.toString(b) : null; } return /^0[xbo]/i.test(m[1]) ? neat(n) : null;
}
/** What the box can answer by itself: { a: the answer, b: what kind }, or null. */
export function reckon(text, now = Date.now()) {
  const s = text.trim().replace(/^=\s*/, '').replace(/\s*=\s*\??$/, '').replace(/^what(?:’|')?s\s+|^what is\s+/i, '').replace(/\?$/, '').trim(), forced = /^\s*=/.test(text); if (!s || s.length > 120) return null; let a;
  if (a = bases(s)) return { a, b: 'number' }; if (a = convert(s)) return { a, b: 'units' };
  if (/^#([\da-f]{3}|[\da-f]{6})$/i.test(s)) { const h = s.length === 4 ? s.slice(1).replace(/./g, '$&$&') : s.slice(1); return { a: `rgb(${[0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ')})`, b: 'colour', colour: '#' + h }; }
  if (/^(unix time|epoch|timestamp)$/i.test(s)) return { a: String(Math.floor(now / 1000)), b: 'seconds since 1970' }; if (/^uuid$/i.test(s)) return { a: crypto.randomUUID(), b: 'a new one' };
  if (/\d/.test(s) && (forced || /[-+*/^%×÷!(]/.test(s)) && !/^\d+([-/.]\d+){1,}$/.test(forced ? '' : s) || forced && /^[a-z]+$/i.test(s)) { const v = sum(s); if (v !== null) return { a: neat(v), b: 'sum' }; }
  const e = element(s); return e ? { a: `${e.n} (${e.s}), number ${e.z}`, b: 'element', tile: e } : null;
}
