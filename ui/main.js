// Puts it all together: draws the tabs and the bar, listens to the keyboard, and decides where Nert sits.
import { connect, ask, tell, on } from './host.js';
import { S, load, save, flush, trim } from './store.js';
import * as tabs from './tabs.js';
import { T, now, open, pick, close, canBack, canFwd, changed } from './tabs.js';
import { pretty, site, size, count, where, askAI, asked, sorry, search } from './brain.js';
import { h, icon, $, face } from './icons.js';
import { box } from './box.js';
import { ui, covered, shape, reshape, view, menu, hush, menuOpen, say, place, unpanel, bar } from './ui.js';
import { jobs, job, guard, land, later, timer, stopTimer, onTick } from './jobs.js';
import { drawTabs, onNew } from './strip.js';
import { table } from './table.js';
import { mainMenu } from './mainmenu.js';
import { codes } from './codes.js';
import { cloud, begin as beginCloud } from './cloud.js';
import { draw as drawLogo, setVersion, logo } from './logo.js';
import { isEditing, customise } from './home.js';
import { paintSky, country } from './sky.js';
import { accounts, offer, know } from './accounts.js';
import { passwords, refresh, here, keyMenu, K } from './keys.js';
import { card, safeAs, tellSafety, onLinux } from './guard.js';
import { setup } from './wizard.js';
import * as views from './views.js';
import * as bird from './nert.js';

let info = {}, dark = false, drawn = '', memory = null, focused = true, max = false;
const btn = (pic, title, run, more = {}) => h('button.ib' + (more.on ? '.on' : ''), { title, 'aria-label': title, onclick: run, disabled: !!more.off }, icon(pic), more.n && h('b', more.n));
document.body.append(bird.el);

// ── the look ──
ui.look = () => {
  const l = S.settings.look, d = l === 'dark' || (l === 'auto' && dark), r = document.documentElement; r.toggleAttribute('data-dark', d); r.dataset.feathers = S.settings.feathers; r.dataset.edges = S.settings.edges; paintSky(); wear();
  const c = getComputedStyle(r), hex = v => c.getPropertyValue(v).trim().replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3'); tell('paint', { look: l, dark: d, paper: hex('--paper'), edge: hex('--edge') }); $('.country')?.paint();
};

/** The same logo in the corner, on the window, and in the taskbar. */
let worn = ''; function wear() { const k = S.settings.logo + S.settings.feathers + info.version; if (k === worn) return; worn = k; setVersion(info.version || '0'); $('#brand').replaceChildren(logo(24)); if (info.edition === 'chromium') tell('look.icon', { icon: drawLogo(64).toDataURL() }); }
$('#brand').onclick = () => view('settings', { at: 'about' });
on('update', m => say(`Nerdium ${m.version} is ready.`, { 'Restart now': () => { tabs.keep(); flush().catch(() => {}).then(() => tell('update.now')); }, 'When I close it': () => {} }, 0));

// ── drawing ──
let due = 0; const soon = () => { if (!due) due = requestAnimationFrame(() => { due = 0; draw(); }); };
function draw() { const t = now(); document.body.classList.toggle('home', !!ui.view && ui.view === 'setup' || atHome(t)); drawTabs(); drawBar(t); drawView(t); sit(); shape(); }
ui.paint = again => { if (again) drawn = ''; draw(); };
const atHome = t => !ui.view && !!t && (!t.url || (t.fromHome && !t.shown && !t.error));

const goBack = () => ui.view ? view(null) : tabs.back(), to = n => () => view(ui.view === n ? null : n);
const ROOMS = { saved: ['star', 'Saved'], history: ['clock', 'History'], downloads: ['down', 'Downloads'], settings: ['gear', 'Settings'], passwords: ['key', 'Passwords'], accounts: ['person', 'Accounts'], table: ['table', 'The Table'], codes: ['keyhole', 'Authenticator'], cloud: ['cloud', 'Nerdium Cloud'] };
function drawBar(t) {
  const room = ROOMS[ui.view], p = t?.url && !room ? pretty(t.url) : null, kept = t?.url && S.saved.some(s => s.u === t.url), zoomed = t && Math.abs(t.zoom - 1) > .01, home = atHome(t), q = t?.url && asked(t.url), safe = safeAs(t), keys = here(t);
  $('#steer').replaceChildren(btn('back', 'Back (Alt ←)', goBack, { off: !canBack(t) && !ui.view }), btn('fwd', 'Forward (Alt →)', () => tabs.forward(), { off: !canFwd(t) }), t?.loading ? btn('stop', 'Stop (Esc)', () => tell('tab.stop', { id: t.id })) : btn('reload', 'Load again (Ctrl R)', () => tabs.reload(), { off: !t?.url }), btn('home', 'Start page', () => newTab()));
  $('#addr').replaceChildren(...(p ? [h('span.safe.' + (safe[2]), { role: 'button', title: safe[1], onclick: e => { e.stopPropagation(); card(); } }, icon(t.private ? 'mask' : safe[0], 16), safe[2] === 'bad' && h('small', safe[1])), h('span.words', q ? [h('b', q), h('i', p.host)] : [h('b', p.host), p.rest]), zoomed && h('small', Math.round(t.zoom * 100) + '%')].filter(Boolean) : [icon(room?.[0] || 'find', 16), h('span.words', room ? h('b', room[1]) : 'Look something up, or type an address')]));
  $('#addr').title = p ? t.url : '';
  $('#pagetools').replaceChildren(...[!home && !ui.view && (keys.length || t?.signs) && btn('key', keys.length ? 'Sign in here' : 'Passwords', e => menu(e.currentTarget, keyMenu(t), { small: true }), { on: keys.length > 0 }), !home && !room && btn('star', kept ? 'Saved (Ctrl D to remove)' : 'Save this page (Ctrl D)', star, { on: kept, off: !t?.url }), !home && !room && btn('gist', 'The gist', () => $('#panel').hidden ? job('gist') : unpanel(), { off: !t?.shown || !!t.error || !!ui.view, on: !$('#panel').hidden }), clockChip(), fetching(), info.edition === 'chromium' && btn('keyhole', 'Authenticator (Alt K)', to('codes'), { on: ui.view === 'codes' }), btn('more', 'Menu', e => menuOpen() ? hush('menu') : mainMenu(e.currentTarget, { newTab, finder, memory }))].filter(Boolean));
  const wins = [['min', 'Minimise', 'win.min'], [max ? 'unmax' : 'max', max ? 'Restore' : 'Maximise', 'win.max'], ['x', 'Close', 'win.close']]; $('#wincontrols').replaceChildren(...wins.map(([i, n, w]) => h('button', { title: n, 'aria-label': n, tabIndex: -1, onclick: () => tell(w) }, icon(i))));
  tell('win.title', { title: t?.title && !t.private ? t.title + ' - Nerdium' : 'Nerdium' });
}
/** How long is left on the timer, if there's one going. */
function clockChip() { const c = timer(); return c && h('button.chip', { title: 'Your timer. Click to stop it.', onclick: () => stopTimer() }, icon('timer', 15), c); }
ui.jobs = () => ui.bare ? null : jobs(); onTick(() => soon());
function fetching() {
  const l = S.downloads.filter(d => d.state === 'InProgress'); if (!l.length) return null; const sum = k => l.reduce((a, d) => a + d[k], 0); return btn('down', 'Downloads', to('downloads'), { on: true, n: l.every(d => d.size) ? Math.floor(sum('got') / sum('size') * 100) + '%' : size(sum('got')) });
}
const PARTS = { window: 'The window', Interface: 'The interface', Renderer: 'Pages', Browser: 'The engine', Gpu: 'Drawing', Utility: 'Network and helpers' };
function drawView(t) {
  if (t && !t.url) t.fromHome = true; else if (t?.shown) t.fromHome = false;
  const home = !ui.view && t && (!t.url || (t.fromHome && !t.error)), key = ui.view ? ui.view + (ui.data?.url || '') : t?.error ? 'oops' + t.id + t.error.why + t.error.url : home ? 'home' + t.id + t.private : '';
  if (key === drawn && ui.view !== 'downloads') return; const v = $('#view'), y = key === drawn ? v.scrollTop : 0; drawn = key;
  const draw_ = { saved: views.saved, history: views.past, downloads: views.downloads, settings: d => views.settings(info, d), reader: views.reader, passwords, accounts, table, codes, cloud, setup }[ui.view];
  v.replaceChildren(draw_ ? draw_(ui.data) : t?.error ? views.oops(t) : home ? views.start(t) : ''); v.scrollTop = y; const e = v.firstElementChild;
  $('.country')?.paint(); if (home && !isEditing()) $('input.ask')?.focus(); v.classList.remove('came'); if (key) { void v.offsetWidth; v.classList.add('came'); }
}
/** He sits by the address, or on the box on the start page. A screen can have a better place for him. */
const seat = () => { const r = $('#seat').getBoundingClientRect(); return { x: r.left + 22, y: r.bottom - 5, k: 2 }; };
function onBox() { const f = $('#view .askbar .field'); if (!f || innerHeight < 420) return null; const r = f.getBoundingClientRect(); return r.top > bar() + 40 ? { x: r.right - 74, y: r.top + 1, k: innerWidth > 900 ? 4 : 3 } : null; }
function sit(at_once) { bird.settle($('#view').firstElementChild?.seat?.() || (!ui.view && onBox()) || seat(), at_once === true); }
ui.seat = () => sit(); onNew(() => newTab()); $('#view').addEventListener('scroll', () => sit(true), { passive: true });

// ── a page on its way ──
let creep = 0, off = 0; const lit = $('#lit'), load_ = p => { lit.style.width = p * 100 + '%'; };
function begin() {
  clearInterval(creep); clearTimeout(off); let p = .08; off = setTimeout(() => { lit.classList.remove('gone'); load_(p); lit.classList.add('on'); creep = setInterval(() => { p += (.9 - p) * .14; load_(p); if (p > .89) clearInterval(creep); }, 260); }, 140);
}
function end(ok) { clearInterval(creep); clearTimeout(off); if (!lit.classList.contains('on')) return; if (ok) load_(1); lit.classList.add('gone'); setTimeout(() => { if (lit.classList.contains('gone')) { lit.classList.remove('on', 'gone'); load_(0); } }, 320); }

const toPage = () => { if ($('#drop').hidden && fb.hidden && !covered()) tell('focus', { page: true }); };
changed((what, t) => {
  const here = t && t.id === T.now;
  if (what === 'now') { ui.view = null; hush('card'); hush('findbar'); hush('hover'); if (t.loading) begin(); else end(false); toPage(); weigh(1500); }
  if (what === 'load') t.logins = t.signs = null; if (what === 'load' && here) begin();
  if (what === 'shown' && here) { draw(); toPage(); }
  if (what === 'done') { if (here) end(!t.error); weigh(1200); }
  if (what === 'slept') weigh(200);
  if (what === 'url' && here) doubted(t); if (what === 'done' && !t.error) offer(t);
  soon();
});

/** Google sometimes stops to check you're a person. That's between you and Google, but you don't have to wait for it. */
function doubted(t) {
  const q = sorry(t.url); if (q === null || t.doubted === t.url) return; t.doubted = t.url; const duck = () => tabs.go(search(q, 'duckduckgo'), t);
  say('Google wants to check you’re a person before it answers. You can do that, or look somewhere else.', { ...(q ? { 'Ask DuckDuckGo': duck, 'Always use DuckDuckGo': () => { S.settings.engine = 'duckduckgo'; save('settings'); duck(); } } : {}), 'I’ll do it': () => {} }, 0);
}

// ── doing things ──
function newTab(priv = false) { ui.view = null; const blank = T.list.find(x => !x.url && !x.awake && x.private === priv); if (blank) pick(blank.id); else open({ private: priv }); drawn = ''; draw(); tell('focus', { page: false }); }
function star() {
  const t = now(); if (!t?.url) return; const i = S.saved.findIndex(s => s.u === t.url);
  if (i >= 0) S.saved.splice(i, 1); else S.saved.push({ u: t.url, t: t.title || t.url, i: t.icon, at: Date.now() }); save('saved'); soon();
}
function edit() {
  tell('focus', { page: false }); const home = !ui.view && $('input.ask'); if (home) { home.focus(); home.select(); return; }
  hush('menu'); const d = $('#drop'), a = $('#addr').getBoundingClientRect(), input = h('input', { type: 'text', spellcheck: false, autocomplete: 'off', 'aria-label': 'Search or address' }), hits = h('div.hits');
  d.replaceChildren(input, hits); d.style.left = a.left - 1 + 'px'; d.style.top = a.top - 3 + 'px'; d.style.width = Math.max(a.width + 2, Math.min(560, innerWidth - a.left - 12)) + 'px'; d.hidden = false;
  const b = box(input, hits, { grow: shape, empty: true, done: back => { hush('drop'); if (back) toPage(); } }); b.think(); input.value = now()?.url || ''; input.focus(); input.select(); shape();
}
$('#addr').onclick = edit;

// find on the page
const fb = $('#findbar'), fi = h('input', { type: 'text', placeholder: 'Find on this page', spellcheck: false, 'aria-label': 'Find on this page' }), fn = h('small'); let looking = '', typing;
const look = back => { clearTimeout(typing); const again = looking === fi.value; looking = fi.value; if (!looking) fn.textContent = ''; tell('tab.find', { id: T.now, text: looking, again, back }); };
fi.oninput = () => { clearTimeout(typing); typing = setTimeout(look, 120); }; fi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); look(e.shiftKey); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); unfind(); } };
fb.append(fi, fn, btn('up', 'Before (Shift Enter)', () => look(true)), btn('dn', 'Next (Enter)', () => look(false)), btn('stop', 'Close (Esc)', () => unfind()));
function finder() { if (covered()) return; tell('focus', { page: false }); fb.hidden = false; const room = innerWidth - ($('#panel').hidden ? 0 : $('#panel').offsetWidth); fb.style.width = Math.min(330, room - 24) + 'px'; fb.style.right = ($('#panel').hidden ? 0 : $('#panel').offsetWidth) + 18 + 'px'; fb.style.top = bar() + 8 + 'px'; fi.focus(); fi.select(); looking = ''; if (fi.value) look(); shape(); }
function unfind() { if (fb.hidden) return; hush('findbar'); tell('tab.find', { id: T.now, text: '' }); looking = ''; toPage(); }
const again = back => fb.hidden ? finder() : look(back);
on('tab.found', m => { if (m.id === T.now) fn.textContent = m.n ? `${Math.max(1, m.at)} of ${m.n}` : fi.value ? 'None' : ''; });

const nth = n => { const l = T.list.filter(x => x.url || x.id === T.now), t = n === 9 ? l.at(-1) : l[n - 1]; if (t) { ui.view = null; pick(t.id); } };
const KEYS = {
  'ctrl+t': () => newTab(), 'ctrl+shift+n': () => newTab(true), 'ctrl+w': () => close(T.now), 'ctrl+f4': () => close(T.now), 'ctrl+shift+t': () => tabs.reopen() || say('Nothing left to open again.'), 'ctrl+l': edit, 'alt+d': edit, 'f6': edit, 'ctrl+e': edit,
  'ctrl+f': finder, 'f3': () => again(false), 'shift+f3': () => again(true), 'ctrl+g': () => again(false), 'ctrl+shift+g': () => again(true),
  'ctrl+tab': () => tabs.step(1), 'ctrl+shift+tab': () => tabs.step(-1), 'ctrl+pagedown': () => tabs.step(1), 'ctrl+pageup': () => tabs.step(-1), 'ctrl+r': () => tabs.reload(), 'f5': () => tabs.reload(), 'ctrl+shift+r': () => tabs.reload(true), 'ctrl+f5': () => tabs.reload(true),
  'ctrl+d': star, 'ctrl+shift+c': () => job('link'), 'ctrl+h': () => view(ui.view === 'history' ? null : 'history'), 'ctrl+j': () => view(ui.view === 'downloads' ? null : 'downloads'), 'ctrl+shift+k': () => view(ui.view === 'passwords' ? null : 'passwords'), 'ctrl+,': () => view('settings'), 'alt+n': () => { tell('focus', { page: false }); jobs(); }, 'alt+k': () => view(ui.view === 'codes' ? null : 'codes'), 'ctrl+shift+a': () => view(ui.view === 'table' ? null : 'table'), 'ctrl+shift+delete': () => view('settings', { at: 'clear' }),
  'ctrl+=': () => tabs.zoom(1), 'ctrl+shift+=': () => tabs.zoom(1), 'ctrl+-': () => tabs.zoom(-1), 'ctrl+0': () => tabs.zoom(0), 'f11': () => tell('win.full'), 'ctrl+p': () => { if (now()?.shown) tell('tab.print', { id: T.now }); }, 'escape': esc,
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ['ctrl+' + n, () => nth(n)])),
};
function esc() { const t = now(); if (menuOpen()) hush('menu'); else if (!$('#card').hidden) hush('card'); else if (!fb.hidden) unfind(); else if (t?.loading) tell('tab.stop', { id: t.id }); else if (isEditing()) customise(false); else if (ui.view) view(null); }
on('key', m => KEYS[m.key]?.());
addEventListener('keydown', e => {
  const k = e.key === 'Tab' ? 'tab' : e.key === '+' ? '=' : /^Digit\d$/.test(e.code) ? e.code[5] : e.key.toLowerCase(), c = (e.ctrlKey || e.metaKey ? 'ctrl+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '') + k;
  const f = c === 'alt+arrowleft' ? goBack : c === 'alt+arrowright' ? () => tabs.forward() : c === 'f12' && now()?.awake ? () => tell('tab.tools', { id: T.now }) : KEYS[c]; if (f) { e.preventDefault(); f(); }
});
addEventListener('mouseup', e => { if (e.button === 3) goBack(); else if (e.button === 4) tabs.forward(); });
addEventListener('contextmenu', e => {
  e.preventDefault(); const i = e.target.closest('input[type=text]'); if (!i) return; const does = c => () => { i.focus(); document.execCommand(c); };
  menu({ x: e.clientX, y: e.clientY }, [['cut', 'Cut', does('cut'), { key: 'Ctrl X' }], ['copy', 'Copy', does('copy'), { key: 'Ctrl C' }], ['paste', 'Paste', does('paste'), { key: 'Ctrl V' }]], { small: true });
});

// ── the window ──
const top = e => e.clientY < 5 && !max && !e.target.closest('button');
addEventListener('mousedown', e => { if (e.button || e.target.closest('button,input,select,.tab,#nert')) return; if (top(e)) tell('win.size'); else if (e.target.closest('.drag')) tell(e.detail === 2 ? 'win.max' : 'win.drag'); });
addEventListener('mousemove', e => { document.body.style.cursor = top(e) ? 'ns-resize' : ''; });
addEventListener('resize', () => { hush('menu'); hush('drop'); hush('hover'); hush('card'); $('.country')?.paint(); drawTabs(); sit(true); place(); soon(); });
addEventListener('blur', () => { hush('drop'); hush('menu'); hush('card'); });
on('win', m => { max = m.max; soon(); }); on('look', m => { dark = m.dark; ui.look(); }); on('full', reshape);
on('focus', m => { focused = m.yes; document.body.classList.toggle('away', !m.yes); if (m.yes) { weigh(400); $('.country')?.wake(); } });
on('open', m => { for (const u of m.urls) open({ url: u }); });
let sure = 0; on('bye', m => { if (m.fetching && Date.now() > sure) { sure = Date.now() + 9000; say('I’m still carrying something. Close anyway?', { 'Close anyway': leave }, 9000); } else leave(); });
async function leave() { const t = now(); if (t) t.at = Date.now(); tabs.keep(); await flush().catch(() => {}); tell('win.quit'); }
bird.el.onclick = () => jobs(); bird.el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jobs(); } };

// ── what pages ask for ──
on('menu.open', m => open({ url: m.url, behind: !m.private, private: m.private || !!now()?.private, from: now() })); on('menu.job', m => job(m.job));
on('menu.search', m => open({ url: where(m.text, S.settings.engine), private: !!now()?.private, from: now() }));
let hov; on('tab.hover', m => {
  clearTimeout(hov); hov = setTimeout(() => { if (!m.text || covered()) return hush('hover'); const e = $('#hover'); e.textContent = m.text.replace(/^https?:\/\/(www\.)?/, '').slice(0, 160); e.hidden = false; e.style.left = 8 + 'px'; e.style.bottom = '8px'; shape(); }, m.text ? 90 : 120);
});
on('tab.popup', m => { const t = now(); if (t?.id !== m.id || Date.now() - (t.popped || 0) < 8000) return; t.popped = Date.now(); say(`${site(t.url)} tried to open another page.`, { 'Let it': () => open({ url: m.url, from: t }) }); });

on('dl', m => {
  let d = S.downloads.find(x => x.id === m.dl); const t = T.list.find(x => x.id === m.tab), was = d?.state;
  if (!d) { d = { id: m.dl, at: Date.now() }; S.downloads.push(d); if (S.downloads.length > 200) S.downloads.shift(); if (t) { setTimeout(() => emptied(t), 900); } bird.act('carry'); say(`Carrying ${m.name}`, {}, 2500); }
  Object.assign(d, { name: m.name, path: m.path, url: m.url, got: m.got, size: m.size, state: m.state, why: m.why }); if (t) t.fetching = m.state === 'InProgress';
  if (m.state !== 'InProgress' && was !== m.state) {
    if (!S.downloads.some(x => x.state === 'InProgress')) bird.rest('carry'); if (m.private) S.downloads = S.downloads.filter(x => x !== d);
    if (m.state === 'Completed') { bird.act('happy', 1100); say(`Got ${m.name}`, { Open: () => tell('dl', { what: 'open', path: m.path }), 'Show in folder': () => tell('dl', { what: 'folder', path: m.path }) }, 9000); }
    else if (m.why !== 'UserCanceled') say(`I dropped ${m.name}. The connection may have gone.`, m.url ? { 'Try again': () => open({ url: m.url, behind: true }) } : {});
  }
  save('downloads', 2000); soon();
});
/** A link that turned out to be a file leaves an empty tab behind. */
function emptied(t) {
  if (t.shown || !T.list.includes(t)) return; if (t.from && T.list.length > 1) return close(t.id, false); tell('tab.close', { id: t.id }); Object.assign(t, { awake: false, loading: false, error: null, url: '', title: '', icon: null }); end(false); drawn = ''; draw();
}

// ── every so often ──
let weighing; function weigh(ms) { clearTimeout(weighing); weighing = setTimeout(async () => { if (!focused) return; memory = await ask('memory').catch(() => memory); }, ms); }
setInterval(() => { if (paintSky()) { ui.look(); if ($('.country')) ui.paint(true); } tabs.tend(); land(); if (focused) weigh(0); }, 30000);

// ── off we go ──
info = await connect(); dark = info.dark; max = info.max; ui.uncounted = info.uncounted; ui.layered = !!info.layered; ui.bare = !!info.bare; document.documentElement.toggleAttribute('data-layered', ui.layered); document.documentElement.toggleAttribute('data-bare', ui.bare); document.documentElement.dataset.os = info.os; if (info.os === 'linux') onLinux(); await load();
for (const d of S.downloads) if (d.state === 'InProgress') { d.state = 'Interrupted'; d.why = 'NetworkDisconnected'; }
know(); await refresh(); K.os = info.os === 'windows' ? 'Windows' : 'Linux'; ui.look(); tell('keys', { keys: Object.keys(KEYS) }); tellSafety(); tell('dl.set', { ask: S.settings.askWhere, folder: S.settings.folder });
tabs.restore(info.urls || []); if (ui.bare) S.settings.met = true; if (!S.settings.met && !info.urls?.length) ui.view = 'setup'; draw(); requestAnimationFrame(() => sit(true)); tell('focus', { page: !covered() }); weigh(1500); setTimeout(() => { land(); trim(); }, 4000); document.body.classList.add('up'); if (info.edition === 'chromium') beginCloud();
