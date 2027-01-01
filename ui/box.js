// The box you type in, on the start page and at the top of a page. One box for everything: an address, something to
// look up, a tab you have open, a page you've been to, words you remember reading, a question for an AI, or a job for Nert.
import { S, history, recall } from './store.js';
import { T, go, open, pick, now } from './tabs.js';
import { address, search, askAI, where, fits, pretty, plain, site, around, ago, ENGINES, ASKERS } from './brain.js';
import { h, icon, face } from './icons.js';
import { JOBS } from './jobs.js';
import { reckon } from './reckon.js';
import { tell } from './host.js';
import { say } from './ui.js';

const goTo = (url, e, priv) => { if (e?.altKey || e?.ctrlKey || e?.metaKey || (priv && now()?.url)) open({ url, private: priv ?? now()?.private }); else go(url); };

function suggest(q, priv, ai) {
  const s = q.trim(), out = [], seen = new Set(); const t = now();
  if (s) {
    const a = address(s), typed = a && !/^https?:/i.test(s) && a.startsWith('https:');
    const look = { pic: icon('find'), a: s, note: (ENGINES[S.settings.engine] || ENGINES.google)[0], run: e => goTo(search(s, S.settings.engine), e, priv) }, ask = { pic: icon('ask'), a: s, note: 'Ask ' + (ASKERS[S.settings.ai] || ASKERS.google)[0], ai: true, run: e => goTo(askAI(s, S.settings.ai), e, priv) };
    if (a) out.push({ pic: icon('globe'), a: pretty(a).host + pretty(a).rest, note: 'Go', run: e => { goTo(a, e, priv); if (typed && now()) now().http = a.replace('https:', 'http:'); } }); else out.push(...(ai ? [ask, look] : [look, ask]));
    if (a) seen.add(plain(a));
    const r = reckon(s); if (r) out.unshift({ calc: true, pic: r.colour ? h('i.dot', { style: `--g:${r.colour}` }) : r.tile ? h('i.mini', r.tile.s) : icon('sum'), a: r.a, b: r.b, note: 'Copy', run: () => { tell('copy', { text: r.tile ? r.tile.n : r.a }); say(`Copied ${r.tile ? r.tile.n : r.a}.`, {}, 2500); } });
  }
  const score = l => l.map(x => [s ? fits(s, x) : (x.n || 1) * Math.exp((x.at - Date.now()) / 12e8), x]).filter(x => x[0] > 0).sort((x, y) => y[0] - x[0]).map(x => x[1]);
  if (s) for (const { x } of score(T.list.filter(x => x.url && x !== t).map(x => ({ u: x.url, t: x.title, at: x.at, x }))).slice(0, 3)) { seen.add(plain(x.url)); out.push({ pic: face(x, site(x.url)), a: x.title || x.url, b: pretty(x.url).host, note: 'Open now', run: () => pick(x.id) }); }
  const mine = new Map(S.saved.map(x => [plain(x.u), { ...x, n: 9 }])); for (const x of history.values()) { const k = plain(x.u); const m = mine.get(k); mine.set(k, m ? { ...m, n: m.n + x.n, at: x.at } : x); }
  let n = 0; for (const x of score([...mine.values()])) { const k = plain(x.u); if (seen.has(k)) continue; seen.add(k); if (++n > (s ? 5 : 6)) break; out.push({ pic: x.i ? face({ icon: x.i }, site(x.u)) : icon(S.saved.some(y => y.u === x.u) ? 'star' : 'clock'), a: x.t, b: pretty(x.u).host, run: e => goTo(x.u, e, priv) }); }
  if (s.length > 1) for (const j of JOBS.filter(j => (!j.when || j.when(t)) && fits(s, { t: j.name + ' ' + (j.words || ''), u: '' })).slice(0, 2)) out.push({ pic: icon(j.icon), a: j.name, note: 'Nert', run: () => j.run(now()) });
  return out;
}

/** Puts a list under an input, and keeps them working together. */
export function box(input, list, { done = () => {}, grow = () => {}, priv = () => undefined, empty = false, ai = () => false } = {}) {
  let rows = [], at = 0, wait, turn = 0;
  const paint = () => { list.replaceChildren(...rows.map((r, i) => h('button.hit' + (i === at ? '.on' : ''), { type: 'button', tabIndex: -1, onmousemove: () => { if (at !== i) { at = i; mark(); } }, onmousedown: e => e.preventDefault(), onclick: e => choose(i, e), onauxclick: e => { if (e.button === 1) choose(i, { altKey: true }); } }, r.pic, h('div', r.a, r.b && h('small', r.b), r.deep && h('small.deep', r.deep)), r.note && h('em', r.note)))); grow(); };
  const mark = () => [...list.children].forEach((c, i) => c.classList.toggle('on', i === at));
  const choose = (i, e) => { const r = rows[i]; if (!r) return; clear(); done(); r.run(e); };
  const clear = () => { clearTimeout(wait); turn++; rows = []; list.replaceChildren(); grow(); };
  const think = () => {
    const q = input.value, mine = ++turn; clearTimeout(wait); rows = q.trim() || empty ? suggest(q, priv(), ai()) : []; at = rows[0]?.calc && rows[1] ? 1 : 0; // the answer's there to read: Enter still looks it up
    paint();
    if (q.trim().length > 2 && !address(q)) wait = setTimeout(async () => { const got = (await recall(q)).filter(p => !rows.some(r => r.a === p.t)).slice(0, 4); if (mine !== turn || !got.length) return; rows.push(...got.map(p => ({ pic: icon('book'), a: p.t, b: pretty(p.u).host, deep: around(p.x, q), note: ago(p.at), run: e => goTo(p.u, e, priv()) }))); paint(); }, 160);
  };
  input.oninput = e => {
    // a site you go to often finishes itself as you type
    const v = input.value;
    if (/^insertText/.test(e.inputType || '') && /^[\w.-]{2,}$/.test(v) && input.selectionStart === v.length) { let best = null; for (const x of history.values()) { const s = site(x.u); if (s.startsWith(v.toLowerCase()) && s !== v.toLowerCase() && (!best || x.n > best.n) && (x.n > 1 || S.saved.some(y => site(y.u) === s))) best = { s, n: x.n }; } if (best) { input.value = v + best.s.slice(v.length); input.setSelectionRange(v.length, input.value.length); } }
    think();
  };
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) { at = (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); list.children[at]?.scrollIntoView({ block: 'nearest' }); } }
    else if (e.key === 'Enter') { e.preventDefault(); const q = rows.findIndex(r => r.ai); if (e.ctrlKey && q >= 0) choose(q); else if (rows[at]) choose(at, e); else if (input.value.trim()) { const u = where(input.value, S.settings.engine); clear(); done(); goTo(u, e, priv()); } }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (rows.length && !empty) clear(); else { clear(); done(true); } }
  };
  return { think, clear, send: e => choose(at, e) };
}
