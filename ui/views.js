// Everything that fills the big area when it isn't a web page: the start page, your lists, settings, the clean view.
import { ask, tell } from './host.js';
import { S, save, history, forget, recall } from './store.js';
import { T, now, go, open, pick, reload, risky, onWire, pickUp, isTrip, nameOf, warm, cool } from './tabs.js';
import { ENGINES, ASKERS, search, pretty, site, family, ago, size, fits, count, theirs, plain, around, remark } from './brain.js';
import { h, icon, face, $ } from './icons.js';
import { box } from './box.js';
import { ui, view, say, menu } from './ui.js';
import { guard, quiet, voices, job } from './jobs.js';
import { country, paintSky, nextWorld, worldNow, WORLDS, day as dayNumber } from './sky.js';
import { symbol, hue, today } from './elements.js';
import { home, isEditing, customise, pieces, workbench, tileMenu, form, logos } from './home.js';
import { logo } from './logo.js';
import { C } from './cloud.js';
import { K, refresh, lockRow } from './keys.js';
import { LEVELS, level, setLevel, tellSafety, MAY } from './guard.js';
import { putDown } from './strip.js';
import * as bird from './nert.js';

const visit = (u, e) => {
  if (e?.ctrlKey || e?.metaKey || e?.button === 1) return open({ url: u, behind: true });
  ui.view = null; const t = now(); if (t && !t.url) go(u); else open({ url: u }); ui.paint();
};
const pic = u => { const s = S.saved.find(x => x.u === u), t = T.list.find(t => t.url === u); return face({ icon: s?.i || t?.icon }, site(u)); };

// ── the start page ──
function often() {
  const by = new Map(); for (const x of history.values()) { const s = site(x.u); if (s) by.set(s, (by.get(s) || 0) + x.n); }
  return [...by].filter(([s, n]) => n > 2 && !S.saved.some(x => site(x.u) === s)).sort((a, b) => b[1] - a[1]).map(([s]) => ({ u: `https://${s}/`, t: s }));
}
const clock = d => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/** The place to type. The left end says who looks it up, and the switch at the right asks an AI instead. */
function askBar(t, priv, going) {
  let ai = false; const input = h('input.ask', { type: 'text', spellcheck: false, autocomplete: 'off', 'aria-label': 'Search or address', value: going ? going.host + going.rest : '' }), hits = h('div.hits');
  const go_ = h('button.send', { title: 'Go', 'aria-label': 'Go', disabled: true, onclick: e => b.send(e) }, icon('fwd')), b = box(input, hits, { priv: () => now()?.private, ai: () => ai, grow: () => { go_.disabled = !input.value.trim(); if (input.value) warm(t); } });
  const who = h('button.who', { onclick: e => choose(e, ai ? 'ai' : 'engine', ai ? ASKERS : ENGINES) }), swap_ = h('button.ai', { title: 'Ask an AI instead of searching', onclick: () => turn(!ai) }, icon('ask', 16), 'Ask AI');
  const choose = (e, k, all) => { const at = e.currentTarget; menu(at, [k === 'ai' ? 'Who should answer?' : 'Where should I look?', ...Object.entries(all).map(([id, [n]]) => [k === 'ai' ? 'ask' : 'find', n, () => { S.settings[k] = id; save('settings'); turn(ai); }, { on: S.settings[k] === id }])], { small: true }); };
  const turn = v => { ai = v; who.replaceChildren((ai ? ASKERS[S.settings.ai] || ASKERS.google : ENGINES[S.settings.engine] || ENGINES.google)[0], icon('dn', 12)); swap_.setAttribute('aria-pressed', String(ai)); input.placeholder = priv ? 'Nothing from this tab is written down' : ai ? 'Ask it like you’d ask a person' : 'Search, type an address, or try 2^10'; if (input.value) b.think(); input.focus(); };
  const e = h('div.askbar', h('div.field', who, input, swap_, go_), hits); setTimeout(() => input.isConnected && turn(false)); return e;
}
/** Somewhere you go a lot, as an element, an icon, or a line. */
const placeTile = (x, i) => { const f = family(x.u), name = x.t || site(x.u), e = h('button.tile', { title: `${name}\n${site(x.u)}`, style: `--g:var(--c${x.c ?? hue(f)})`, onclick: e => isEditing() ? tileMenu(x, { x: e.clientX, y: e.clientY }) : visit(x.u, e), onauxclick: e => { if (e.button === 1) visit(x.u, e); }, oncontextmenu: ev => { ev.preventDefault(); ev.stopPropagation(); tileMenu(x, { x: ev.clientX, y: ev.clientY }); } }, h('i', i + 1), x.i ? face({ icon: x.i }) : pic(x.u), h('b', x.s || symbol(f)), h('span', name)); return e; };
function places() {
  const at = home(), l = [...S.saved.slice().reverse(), ...often().filter(x => !(S.settings.unshown || []).includes(x.t))].slice(0, at.many); if (!l.length && !isEditing()) return null;
  return h('div.places.as-' + at.tiles, l.map(placeTile), h('button.tile.add', { title: 'Add a page', 'aria-label': 'Add a page', onclick: () => form() }, icon('plus', 22)));
}
/** What's under way: trips on the wire, trips you set down, and pages on their way back. */
function board() {
  const row = (name, note, pics, f, more) => h('div.trip-row', { role: 'button', tabIndex: 0, onclick: f, onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) f(e); } }, h('div', h('b', name), h('small', note)), h('span.pics', pics), more), faces = l => { const seen = new Set(); return l.filter(x => !seen.has(site(x.url)) && seen.add(site(x.url))).slice(0, 4).map(x => face(x, site(x.url))); };
  const live = onWire().slice(0, 3), kept = S.trips.slice(0, 4), due = S.away.slice().sort((a, b) => a.back - b.back).slice(0, 2), stop = f => e => { e.stopPropagation(); f(); };
  if (!live.length && !kept.length && !due.length) return null;
  const when = at => new Date(at).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  return h('section.board', { 'aria-label': 'What’s under way' },
    live.length > 0 && [h('h2', 'Open groups'), live.map(s => row(s.name, count(s.n, 'tab'), faces(s.tabs), () => { ui.view = null; pick(s.tabs.reduce((a, b) => a.at > b.at ? a : b).id); }, h('button.ib', { title: 'Put it away for later', 'aria-label': 'Put it away for later', onclick: stop(() => putDown(s.trip)) }, icon('book', 16))))],
    kept.length > 0 && [h('h2', 'Put away'), kept.map(p => row(p.name, `${count(p.list.length, 'page')}, ${ago(p.at)}`, faces(p.list), () => { pickUp(p); bird.act('happy', 1000); }, h('button.ib', { title: 'Let it go', 'aria-label': 'Let it go', onclick: stop(() => { const i = S.trips.indexOf(p); S.trips.splice(i, 1); save('trips'); ui.paint(true); say(`Let go of “${p.name}”.`, { Undo: () => { S.trips.splice(i, 0, p); save('trips'); ui.paint(true); } }); }) }, icon('stop', 16))))],
    due.length > 0 && [h('h2', 'Coming back'), due.map(b => row(b.t, when(b.back), face({ icon: b.i }, site(b.u)), () => { S.away = S.away.filter(x => x !== b); save('away'); visit(b.u); }))]);
}
function note() {
  const note = h('textarea.note-to-self', { placeholder: 'Leave yourself a note', 'aria-label': 'A note to yourself', rows: 1, spellcheck: false, value: S.settings.note, oninput: () => { S.settings.note = note.value; save('settings'); fit(); } }), fit = () => { note.style.height = '0'; note.style.height = Math.min(120, note.scrollHeight) + 'px'; }; setTimeout(fit);
  return h('section.widget', h('h2', 'Note'), note);
}
export function start(t) {
  const priv = !!t?.private, going = t?.loading && t.url ? pretty(t.url) : null, d = new Date(), last = [...history.values()].at(-1)?.t, at = home(), edit = isEditing() && !priv;
  const swap = () => { const v = $('input.ask')?.value || ''; cool(t); t.private = !t.private; ui.paint(true); const i = $('input.ask'); if (i) { i.value = v; i.focus(); } };
  const time = h('time', clock(d)), own = {
    clock: () => h('div.when', time, h('span', d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))), search: () => askBar(t, priv, going), places, groups: board, note,
    hello: () => { const [a, b] = priv ? ['Just between us.', 'This tab leaves no history, and forgets you when it closes.'] : remark({ d, name: S.settings.name, trips: onWire(), away: S.away, last }); return h('p.hello', h('b', a), ' ', b); } };
  const { main, side } = priv || ui.bare ? { main: [own.clock(), own.hello(), own.search(), !priv && places()].filter(Boolean), side: [] } : pieces(own), el = today(dayNumber()), has = k => at.corner.includes(k) || k === 'private' && priv;
  const e = h('div.start' + (priv ? '.privy' : '') + (edit ? '.editing' : ''), country(priv), h('div.front.at-' + at.wide + (side.length ? '' : '.solo'), h('div.lead', main), side.length > 0 && h('div.aside', side)), edit && workbench(), !edit && h('div.corner',
    !priv && !ui.bare && has('element') && h('button.element', { title: `Today’s element: ${el.n}`, onclick: () => visit(`https://en.wikipedia.org/wiki/${el.n === 'Mercury' ? 'Mercury_(element)' : el.n}`) }, h('span.sym', h('i', el.z), el.s), h('span', h('b', el.n), el.fact)), h('span'),
    has('private') && h('button', { 'aria-pressed': String(priv), title: priv ? 'Back to an ordinary tab' : 'No history, and it forgets you when it closes', onclick: swap }, icon('mask', 15), priv ? 'Private' : 'Go private'),
    !priv && !ui.bare && has('world') && h('button.world', { title: 'Somewhere else', onclick: () => { nextWorld(); ui.paint(true); } }, icon('reload', 15), WORLDS[worldNow()] || 'Background'), !priv && !ui.bare && h('button.tune', { onclick: () => customise(true) }, icon('tune', 15), 'Customise')));
  const tick = setInterval(() => { if (!e.isConnected) return clearInterval(tick); const n = clock(new Date()); if (time.textContent !== n) { time.textContent = n; if (paintSky()) ui.paint(true); } }, 5000); return e;
}
ui.visit = visit;

// ── settings that more than one place shows ──
const PLUMAGE = [['blue', '#234f8f', 'Cobalt'], ['teal', '#0f7a74', 'Copper'], ['pink', '#c2386a', 'Lithium'], ['mustard', '#a8740a', 'Sulfur'], ['violet', '#6a49c4', 'Potassium'], ['ink', '#39434d', 'Carbon']];
export const plumage = () => {
  const all = PLUMAGE.map(([k, c, name]) => h('button', { title: name, 'aria-label': name, style: `--c:${c}`, 'aria-pressed': String(S.settings.feathers === k), onclick: e => { S.settings.feathers = k; save('settings'); ui.look(); for (const b of all) b.setAttribute('aria-pressed', String(b === e.currentTarget)); bird.act('happy', 1000); } }));
  return h('div.plumage', all);
};
export const flip = (on, f, label) => h('button.switch', { role: 'switch', 'aria-checked': String(!!on), 'aria-label': label, onclick: e => { const b = e.currentTarget, v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); } });
export const nameBox = () => h('input', { type: 'text', placeholder: 'Your name, if you like', maxLength: 30, value: S.settings.name, 'aria-label': 'Your name', oninput: e => { S.settings.name = e.target.value; save('settings'); } });

// ── your lists ──
const day = at => {
  const d = new Date(at).setHours(0, 0, 0, 0), x = Math.round((new Date().setHours(0, 0, 0, 0) - d) / 864e5);
  return x === 0 ? 'Today' : x === 1 ? 'Yesterday' : new Date(d).toLocaleDateString(undefined, { weekday: x < 7 ? 'long' : undefined, month: 'long', day: 'numeric', year: x > 300 ? 'numeric' : undefined });
};
const act = f => ({ role: 'button', tabIndex: 0, onclick: f, onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) f(e); } });
const small = (pic, title, f, more) => h('button.ib', { title, 'aria-label': title, ...more, onclick: e => { e.stopPropagation(); f(); } }, icon(pic, 16));
const item = (x, { bin, note, deep } = {}) => { const p = pretty(x.u); return h('div.item', { ...act(e => visit(x.u, e)), onauxclick: e => e.button === 1 && visit(x.u, e) }, x.i ? face({ icon: x.i }) : pic(x.u), h('div', h('b', x.t || x.u), h('small' + (deep ? '.deep' : ''), deep || p.host + p.rest)), note && h('time', note), bin && small('bin', 'Remove', bin)); };
const list = (title, hint, draw) => { const out = h('div'), q = h('input.filter', { type: 'text', placeholder: hint, 'aria-label': hint, spellcheck: false, oninput: () => draw(q.value.trim(), out) }); draw('', out); setTimeout(() => q.isConnected && q.focus()); return h('div.sheet', h('h1', title), q, out); };

export function saved() {
  const drop = x => () => { const i = S.saved.indexOf(x); S.saved.splice(i, 1); save('saved'); ui.paint(true); say('Removed.', { Undo: () => { S.saved.splice(i, 0, x); save('saved'); ui.paint(true); } }); };
  const stay = b => () => { S.away = S.away.filter(x => x !== b); save('away'); ui.paint(true); };
  return list('Saved', 'Find something you saved', (q, out) => {
    const l = S.saved.filter(x => !q || fits(q, x)).reverse(), by = Map.groupBy ? Map.groupBy(l, x => x.f || '') : new Map([['', l]]), soon = q ? [] : S.away.slice().sort((a, b) => a.back - b.back);
    out.replaceChildren(...[
      soon.length && [h('h2', 'Coming back'), soon.map(b => item(b, { bin: stay(b), note: new Date(b.back).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) }))],
      [...by].map(([f, v]) => [(by.size > 1 || soon.length) && v.length && h('h2', f || 'Pages'), v.slice(0, 400).map(x => item(x, { bin: drop(x) }))]),
      !l.length && h('p.none', q ? 'Nothing you saved fits that.' : 'Nothing yet. Press the star beside a page’s address to keep it here.'),
    ].flat(3).filter(Boolean));
  });
}
export function past(data) {
  let turn = 0; const time = at => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return list('History', S.settings.remember ? 'A name, or any words you remember reading' : 'Find a page you’ve been to', async (q, out) => {
    const mine = ++turn, l = [...history.values()].reverse().filter(x => !q || fits(q, x)).slice(0, 300), kids = []; let d = '';
    for (const x of l) { const k = day(x.at); if (k !== d) kids.push(h('h2', d = k)); kids.push(item(x, { bin: () => { forget(y => y.u === x.u); ui.paint(true); }, note: time(x.at) })); }
    out.replaceChildren(...kids, l.length ? '' : h('p.none', q ? 'No page by that name.' : 'You haven’t been anywhere yet.'));
    if (q.length > 2 && S.settings.remember) { const got = (await recall(q)).slice(0, 12); if (mine === turn && got.length) { bird.act('peck', 700); out.prepend(h('h2', 'You read this'), ...got.map(p => item(p, { note: ago(p.at), deep: around(p.x, q, 220) }))); } }
    if (!q && !S.settings.remember && data?.ask) out.prepend(h('div.set', h('div', 'Remember what pages say, too?', h('small', 'Then you can find a page by any words that were on it. They’re kept on this computer. Pages with a password box, mail and banks are left out.')), h('button.btn.main', { onclick: () => { S.settings.remember = true; save('settings'); ui.paint(true); say('I’ll remember from now on.'); } }, 'Yes, remember')));
  });
}
const WHY = { FileNoSpace: 'The drive is full', FileMalicious: 'It looked dangerous, so it was stopped', FileBlockedByPolicy: 'It was blocked', NetworkFailed: 'The connection dropped', NetworkDisconnected: 'The connection dropped', UserCanceled: 'Stopped' };
export function downloads() {
  const row = d => {
    const going = d.state === 'InProgress', ok = d.state === 'Completed', open_ = () => ok && tell('dl', { what: 'open', path: d.path });
    return h('div.item', act(open_), icon(ok ? 'folder' : 'down'),
      h('div', h('b', d.name), h('small', going ? size(d.got) + (d.size ? ' of ' + size(d.size) : '') : ok ? [size(d.got), site(d.url || ''), ago(d.at)].filter(Boolean).join(' · ') : WHY[d.why] || 'Didn’t finish'), going && d.size > 0 && h('div.prog', h('i', { style: `width:${Math.round(d.got / d.size * 100)}%` }))),
      ok && small('open', 'Show in folder', () => tell('dl', { what: 'folder', path: d.path })),
      going ? small('stop', 'Stop', () => tell('dl', { what: 'stop', dl: d.id }), { style: 'opacity:1' }) : small('bin', 'Remove from this list (the file stays)', () => { S.downloads = S.downloads.filter(x => x !== d); save('downloads'); ui.paint(true); }));
  };
  return h('div.sheet', h('h1', 'Downloads'), S.downloads.length ? S.downloads.slice().reverse().map(row) : h('p.none', 'Nothing yet. When you download something, Nert carries it here.'));
}

// ── settings ──
const KEYS = [['Ctrl T', 'New tab'], ['Ctrl Shift N', 'New private tab'], ['Ctrl W', 'Close tab'], ['Ctrl Shift T', 'Open the last closed tab again'], ['Ctrl L', 'Type an address'], ['Ctrl Enter', 'Ask an AI what you’ve typed'], ['Ctrl Tab', 'Next tab'], ['Ctrl 1 to 8', 'That tab (9 is the last)'], ['Ctrl F', 'Find on the page'], ['Ctrl D', 'Save this page'], ['Ctrl Shift C', 'Copy a clean link'], ['Ctrl H', 'History'], ['Ctrl J', 'Downloads'], ['Ctrl Shift K', 'Passwords'], ['Alt N', 'Nert'], ['Ctrl Shift A', 'The Table: all your tabs'], ['Ctrl Shift Del', 'Delete browsing data'], ['Ctrl + − 0', 'Bigger, smaller, normal'], ['F11', 'Full screen'], ['F12', 'The page’s insides']];
export const LOOKS = [['auto', 'Same as the computer'], ['light', 'Light'], ['dark', 'Dark']];
/** Three cards for how careful to be. */
export const levels = (then = () => {}) => { const e = h('div.levels', { role: 'radiogroup', 'aria-label': 'How careful should I be?' }), draw = () => e.replaceChildren(...Object.entries(LEVELS).map(([k, [n, about]]) => h('button', { role: 'radio', 'aria-checked': String(level() === k), onclick: () => { setLevel(k); draw(); then(); } }, h('b', n), h('small', about)))); draw(); return e; };
export function settings(info, data) {
  const s = S.settings, set = (k, v) => { s[k] = v; save('settings'); }, line = (name, hint, ...c) => h('div.set', h('div', name, hint && h('small', hint)), ...c);
  const pick = (k, name, o, then) => h('select', { 'aria-label': name, onchange: e => { set(k, typeof s[k] === 'number' ? +e.target.value : e.target.value); then?.(); } }, o.map(([v, n]) => h('option', { value: v, selected: String(s[k]) === String(v) }, n)));
  const places = () => tell('dl.set', { ask: s.askWhere, folder: s.folder }), others = h('div.btns'); ask('others').then(l => others.replaceChildren(...(l.length ? l.map(b => h('button.btn', { onclick: () => bring(b) }, b)) : ['None found'])));
  const perms = Object.entries(S.perms).flatMap(([host, m]) => Object.entries(m).map(([k, v]) => [host, k, v])), win = info.os === 'windows', safe = (k, name, hint, off) => line(name, hint, flip(s[k], v => { set(k, v); tellSafety(true); ui.paint(true); }, name));
  const parts = [
    ['you', 'You and Nert', [line('Your name', 'Only used to say hello.', nameBox()), line('Colour', 'For Nert, and everything else.', plumage()), line('Light or dark', null, pick('look', 'Light or dark', LOOKS, () => ui.look())), line('The start page', 'Move things, take them off, add widgets, and change how it looks.', h('button.btn', { onclick: () => customise(true) }, 'Customise')), line('Logo', 'The number on it is the version you have.', logos()), line('Edges', 'Pixel gives everything chunky corners and letters.', pick('edges', 'Edges', [['smooth', 'Smooth'], ['pixel', 'Pixel']], () => ui.look())), line('Behind the start page', 'It goes dark when it does where you are.', pick('world', 'Behind the start page', [['daily', 'A different one each day'], ...Object.entries(WORLDS), ['plain', 'A plain colour']])), line('Let things move', 'The country, and Nert. Windows and Linux can have movement switched off for everything.', pick('move', 'Let things move', [['auto', 'Same as the computer'], ['always', 'Always'], ['never', 'Never']])), line('Go through the setup again', null, h('button.btn', { onclick: () => view('setup') }, 'Start it'))]],
    ['search', 'Looking things up', [line('Search with', null, pick('engine', 'Search with', Object.entries(ENGINES).map(([k, [n]]) => [k, n]))), line('Ask an AI with', 'Nerdium opens their page with your question in it. What they do with it is up to them.', pick('ai', 'Ask an AI with', Object.entries(ASKERS).map(([k, [n]]) => [k, n])))]],
    ['tabs', 'Tabs', [line('Where they go', null, pick('place', 'Where the tabs go', [['top', 'Along the top'], ['side', 'Down the side']], () => ui.paint())), line('When Nerdium opens', null, pick('start', 'When Nerdium opens', [['last', 'Carry on where I was'], ['fresh', 'Start fresh, keep pinned tabs']])), line('Let tabs sleep after', 'A sleeping tab uses no memory, and wakes where you left it. Tabs that are playing, private, or half filled in stay awake.', pick('nap', 'Let tabs sleep after', [[5, '5 minutes'], [15, '15 minutes'], [60, 'An hour'], [240, '4 hours'], [0, 'Never']])), line('Your usual browser', 'So links in other apps open here.', h('button.btn', { onclick: () => tell('default') }, 'Make it Nerdium')), line('Bring your saved pages from', null, others)]],
    ['accounts', 'Accounts', [line('Google and GitHub', 'Sign in once here, and use them to get into other sites.', h('button.btn', { onclick: () => view('accounts') }, 'Open')), line('Offer to use them', 'When a page has a “Sign in with Google” or GitHub button, Nert offers to press it.', flip(s.doors, v => set('doors', v), 'Offer to use them'))]],
    info.edition === 'chromium' && ['cloud', 'Cloud', [line('Nerdium Cloud', C.token ? `Signed in as ${C.user}.` : 'Your settings and saved pages on every computer, encrypted.', h('button.btn', { onclick: () => view('cloud') }, 'Open'))]],
    ['passwords', 'Passwords', K.state === 'off' ? [line('Not here', K.why || 'Passwords can’t be kept on this computer.', K.broken && h('button.btn', { onclick: () => view('passwords') }, 'Open'))] : [line('Offer to remember passwords', null, flip(s.keep, v => { set('keep', v); tellSafety(); }, 'Offer to remember passwords')), line('Fill them in without asking', 'Only where there’s one saved, and only on the very site it was saved for. Asking first is safer.', flip(s.fill, v => set('fill', v), 'Fill them in without asking')), lockRow(), line('All of them', K.count ? count(K.count, 'password') : null, h('button.btn', { onclick: () => view('passwords') }, 'Open'))]],
    ['safety', 'Safety', [h('div.set.tall', levels(() => ui.paint(true))), safe('https', 'Always use private connections', 'If a site only has the old, open kind, I’ll ask before going in.'), win && safe('smart', 'Warn about dangerous sites and downloads', 'Microsoft Defender SmartScreen checks addresses against its list of fakes.'), safe('guard', 'Keep ads and trackers out', s.allow.length ? 'Letting everything through on ' + s.allow.join(', ') + '.' : 'If a site doesn’t work with this on, click the padlock there to let it through.'), s.allow.length > 0 && line('Sites let through', s.allow.join(', '), h('button.btn', { onclick: () => { set('allow', []); tell('guard', guard()); ui.paint(true); } }, 'Guard them too')),
      win && line('Sites that follow you', 'The engine’s own blocking, on top of mine.', pick('track', 'Sites that follow you', [['basic', 'Block the worst'], ['balanced', 'Block most'], ['strict', 'Block nearly all']], () => tellSafety(true))),
      win && line('Look addresses up in private', 'So your internet provider can’t read which names you look up. It can still see which computers you connect to. Starts the next time Nerdium opens.', pick('dns', 'Look addresses up in private', [['auto', 'As Windows does'], ['cloudflare', 'Cloudflare'], ['quad9', 'Quad9 (blocks known bad sites)']])),
      perms.length > 0 && line('What sites may do', perms.map(([a, k, v]) => `${a} ${v ? 'may' : 'may not'} ${MAY[k] || k}`).join('. ') + '.', h('button.btn', { onclick: () => { S.perms = {}; save('perms'); ui.paint(true); } }, 'Ask again')),
      line('Remember the words on pages', 'Find a page by anything it said. Kept on this computer and never sent anywhere. Pages with a password box, mail and banks are left out.', flip(s.remember, v => set('remember', v), 'Remember the words on pages')), wiper()]],
    ['downloads', 'Downloads', [line('Put them in', s.folder || 'Your Downloads folder', s.folder && h('button.btn', { onclick: () => { set('folder', ''); places(); ui.paint(true); } }, 'Use Downloads'), h('button.btn', { onclick: async () => { const f = await ask('dl.pick'); if (f) { set('folder', f); places(); ui.paint(true); } } }, 'Choose…')), line('Ask me each time', null, flip(s.askWhere, v => { set('askWhere', v); places(); }, 'Ask me each time'))]],
    ['keys', 'Shortcuts', [h('div.keysgrid', KEYS.map(([k, n]) => [h('kbd', k), h('span', n)]))]],
    ['about', 'About', [h('div.about', logo(72), h('div', h('b', `Nerdium ${info.version}`), h('small', info.edition === 'chromium' ? `On its own Chromium, ${info.engine}` : 'Lite, on the engine your computer has'))), info.edition === 'chromium' && updater(), h('p', `Nerdium ${info.version}, showing pages with ${info.edition === 'chromium' ? 'Chromium' : win ? 'Microsoft WebView2' : 'WebKitGTK'} ${info.engine}. Everything it keeps is in plain files on this computer${K.state === 'off' && !win ? '' : ', except your passwords, which are encrypted'}.`)]],
  ].filter(Boolean);
  const e = h('div.settings', h('nav', { 'aria-label': 'Settings' }, h('h1', 'Settings'), parts.map(([id, n]) => h('button', { onclick: () => e.querySelector('#set-' + id).scrollIntoView({ behavior: 'smooth', block: 'start' }) }, n))), h('div.sheet', parts.map(([id, n, c]) => h('section', { id: 'set-' + id }, h('h2', n), c)))); if (data?.at) setTimeout(() => e.querySelector('#set-' + data.at)?.scrollIntoView()); return e;
}
/** Is there a newer one? It looks by itself every few hours; this is for when you can't wait. */
function updater() {
  const text = h('small', 'It looks for new versions by itself.'), b = h('button.btn', { onclick: async () => { b.disabled = true; text.textContent = 'Looking…'; try { const r = await ask('update.look'); text.textContent = !r?.newer ? 'You have the newest one.' : r.how === 'self' ? `${r.next} is on its way. I’ll say when it’s ready.` : `${r.next} is out. Close Nerdium and type: nerdium --update`; } catch { text.textContent = 'I couldn’t look just now. Try again in a while.'; } b.disabled = false; } }, 'Look now');
  return h('div.set', h('div', 'Updates', text), b);
}
function wiper() {

  const what = [['history', 'History and downloads list'], ['cookies', 'Cookies (signs you out everywhere)'], ['cache', 'Copies of pages kept to load faster'], ['forms', 'Filled-in forms'], ['pages', 'Words I remember for you']], picks = new Set(['history', 'cache']); let sure = false;
  const b = h('button.btn', { onclick: async () => {
    if (!picks.size) return; if (!sure) { sure = true; b.textContent = 'Sure? It can’t be undone'; setTimeout(() => { sure = false; b.textContent = 'Clear now'; }, 4000); return; }
    sure = false; b.textContent = 'Clear now'; await wipe(picks); say('Cleared.');
  } }, 'Clear now');
  return h('div.set', { id: 'set-clear' }, h('div', 'Delete browsing data', what.map(([k, n]) => h('label.tick', h('input', { type: 'checkbox', checked: picks.has(k), onchange: e => e.target.checked ? picks.add(k) : picks.delete(k) }), n))), b);
}
async function wipe(p) {
  if (p.has('history')) { forget(() => true); T.closed = []; S.downloads = S.downloads.filter(d => d.state === 'InProgress'); save('downloads'); }
  if (p.has('pages')) await ask('file.drop', { name: 'pages.jsonl' }).catch(() => {}); await ask('clear', { what: [...p] });
}
export async function bring(who) {
  let l; try { l = theirs(await ask('others.take', { who })); } catch { return say(`I couldn’t read ${who}’s saved pages.`); }
  const have = new Set(S.saved.map(x => plain(x.u))), add = l.filter(x => !have.has(plain(x.u)) && have.add(plain(x.u))); S.saved = [...add.reverse().map(x => ({ u: x.u, t: x.t, f: x.f || undefined, at: Date.now() })), ...S.saved]; save('saved');
  bird.act('carry', 1500); say(add.length ? `Brought ${count(add.length, 'saved page')} over from ${who}.` : `You already have everything from ${who}.`, add.length ? { 'Show me': () => view('saved') } : {});
}

// ── the clean view ──
export function reader(p) {
  const own = p.blocks.find(b => b.k === 'h1' && p.title.includes(b.x))?.x, title = own || p.title; // without the " - Name of the site"
  const kids = p.blocks.map(b => {
    if (b.x === title && /^h/.test(b.k)) return null;
    if (b.k === 'img') return p.private ? null : h('img', { src: b.src, alt: b.x, loading: 'lazy', referrerPolicy: 'no-referrer', onerror() { this.remove(); } });
    return h({ q: 'blockquote', h1: 'h2' }[b.k] || b.k, b.k === 'pre' ? {} : { 'data-say': true }, b.x);
  });
  const words = p.blocks.reduce((n, b) => n + (b.k === 'img' ? 0 : b.x.split(' ').length), 0);
  return h('article.reader', { lang: p.lang || null }, h('h1', { 'data-say': true }, title), h('div.meta', h('span', [site(p.url), p.by, `${Math.max(1, Math.round(words / 230))} min`].filter(Boolean).join(' · ')), voices().length > 0 && h('button.btn', { onclick: () => job('aloud') }, 'Read it to me'), h('button.btn', { onclick: () => { quiet(); view(null); } }, 'Back to the page')), ...kids);
}

// ── a page that didn't come ──
const OOPS = {
  HostNameNotResolved: s => ['There’s no such place', `Nothing answers to ${s}. Check the spelling, or look it up instead.`], Disconnected: () => ['You’re not online', 'Check the Wi-Fi or the cable, then try again.'],
  CannotConnect: s => ['It isn’t answering', `${s} is there, but it won’t talk right now.`], ServerUnreachable: s => ['Can’t get there', `${s} can’t be reached from here right now.`], Timeout: s => ['It’s taking too long', `${s} didn’t answer in time. It may be busy.`],
  ConnectionReset: s => ['The line went dead', `${s} hung up in the middle.`], ConnectionAborted: s => ['The line went dead', `${s} hung up in the middle.`], RedirectFailed: s => ['Going round in circles', `${s} keeps sending me somewhere else. Clearing cookies sometimes helps.`],
  NoHttps: s => ['This page isn’t private', `${s} doesn’t offer a private connection. Anyone on the way, like whoever runs the Wi-Fi, could read what you send or change what you see. Reading is usually fine. Don’t type anything you’d mind sharing.`],
  BadCertificate: s => ['This may not be the real ' + s, 'Its certificate, the thing that proves who a site is, isn’t right. Somebody could be in between, reading what you send.'],
  Crashed: () => ['This page fell over', 'Everything else is fine. Loading it again usually works.'],
};
export function oops(t) {
  const s = site(t.error.url) || t.error.url, [a, b] = (OOPS[t.error.why] || (x => ['That didn’t work', `${x} couldn’t be opened.`]))(s);
  return h('div.oops', h('h1', a), h('p', b), h('div.btns', h('button.btn.main', { onclick: () => reload(false, t) }, 'Try again'), t.error.why === 'HostNameNotResolved' && h('button.btn', { onclick: () => go(search(s, S.settings.engine)) }, 'Look it up'), t.error.why === 'NoHttps' && h('button.btn', { onclick: () => { const url = t.error.url; t.error = null; t.loading = true; tell('tab.plain', { id: t.id, url }); ui.paint(true); } }, 'Go in anyway'), t.error.why === 'BadCertificate' && h('button.btn', { onclick: () => { risky.add(new URL(t.error.url).host); const url = t.error.url; t.error = null; tell('tab.trust', { id: t.id, url }); } }, 'Go in anyway')));
}
