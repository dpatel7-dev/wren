// What Nert can do for you. All of it happens on this computer, and none of it is made up: he reads, counts, tidies,
// carries things and remembers.
import { ask, tell } from './host.js';
import { S, save } from './store.js';
import { T, now, open, pick, close, arrange, put, sleep, changed, zapsFor, pathOf } from './tabs.js';
import { inPage, byHand, read, show, zap, unzap, hide, pop, darken } from './page.js';
import { gist, forage, spare, grouped, laters, site, family, count, size, plain } from './brain.js';
import { HOSTS } from './block.js';
import { h, $ } from './icons.js';
import { ui, menu, menuOpen, say, hush, panel, unpanel, view } from './ui.js';
import * as bird from './nert.js';

const feather = () => getComputedStyle(document.documentElement).getPropertyValue('--feather').trim();
const page = t => !!t?.url && t.awake && t.shown && !t.error;
const prose = blocks => blocks.filter(b => b.k !== 'img' && b.k !== 'pre');
const weigh = async () => (await ask('memory').catch(() => null))?.all || 0;

/** What the page says. Read once, then kept for a minute, or until the tab goes somewhere else. */
async function pageOf(t) {
  if (t.note?.url === t.url && Date.now() - t.note.at < 6e4) return t.note;
  bird.act('look'); try { return t.note = { ...await inPage(t.id, read), url: t.url, at: Date.now() }; } finally { bird.rest('look'); }
}

async function gistOf(t) {
  let p; try { p = await pageOf(t); } catch { return say('I couldn’t read this one.'); }
  const b = prose(p.blocks), words = b.reduce((n, x) => n + x.x.split(' ').length, 0); if (words < 60) return say('There isn’t much to read on this page.');
  const go = s => { if (ui.view) view(null); inPage(t.id, show, s, feather()).then(ok => { if (!ok) say('I can’t find where that was any more.'); }).catch(() => {}); };
  const bit = (x, cls = '') => h('button.bit' + cls, { onclick: () => go(x), title: 'Show me where' }, x);
  const heads = b.filter(x => /^h[23]$/.test(x.k) && x.x.length < 90).slice(0, 24);
  const rest = h('div', h('h2', 'The sentences that matter most'), gist(b, p.title).map(s => bit(s.x)), heads.length > 1 && [h('h2', 'What’s in it'), heads.map(x => bit(x.x, '.sub'))]);
  const found = h('div'), q = h('input.filter', { type: 'text', placeholder: 'Look for something here', 'aria-label': 'Looking for something on this page?', oninput: () => {
    const some = q.value.trim(), l = forage(b, some); rest.hidden = !!some;
    found.replaceChildren(...(some ? [h('h2', l.length ? 'Best fits' : 'Nothing here about that'), ...l.map(s => bit(s.x))] : []));
  } });
  panel('The gist', h('p.facts', `${words.toLocaleString()} words, about ${Math.max(1, Math.round(words / 230))} min to read. These are the page’s own words. Click one to see it there.`), q, found, rest); bird.act('happy', 1100);
}
async function clean(t) {
  let p; try { p = await pageOf(t); } catch { say('I couldn’t read this one.'); return false; }
  if (prose(p.blocks).length < 3) { say('There isn’t an article here to clean up.'); return false; }
  unpanel(); view('reader', { ...p, private: t.private }); return true;
}

// ── reading aloud ──
let talk = 0;
export const voices = () => 'speechSynthesis' in window ? speechSynthesis.getVoices() : [];
voices(); // the first time only starts looking for them
export function quiet() { talk++; if ('speechSynthesis' in window) speechSynthesis.cancel(); $('.reader .now')?.classList.remove('now'); }
async function aloud(t) {
  if (!voices().length) return say('This computer doesn’t have a voice I can use.');
  if (ui.view !== 'reader' && !await clean(t)) return;
  quiet(); const mine = talk, lang = (ui.data.lang || navigator.language).slice(0, 2), all = voices(), v = all.find(x => x.lang.slice(0, 2) === lang && x.localService) || all.find(x => x.localService);
  if (!v) return say('This computer doesn’t have a voice of its own, and I won’t send the page away to be read.');
  say('Reading it to you.', { Stop: quiet }, 0); const going = p => mine === talk && p.isConnected;
  for (const p of document.querySelectorAll('.reader [data-say]')) {
    if (!going(p)) break; $('.reader .now')?.classList.remove('now'); p.classList.add('now'); p.scrollIntoView({ block: 'center', behavior: 'smooth' });
    for (const s of p.textContent.match(/[^.!?]+[.!?]*\s*/g) || []) {
      if (!going(p)) break; await new Promise(done => { const u = new SpeechSynthesisUtterance(s); u.voice = v; u.lang = v.lang; u.onend = u.onerror = done; speechSynthesis.speak(u); });
    }
  }
  if (mine === talk) { quiet(); hush('say'); }
}

// ── taking things off a page ──
let taking = null;
/** Known by where it is, not by what it's called: a position, or a code a program made up. */
const byPlace = s => /:nth-of-type/.test(s) || /^#[\w-]{1,5}\b/.test(s);
const stopTaking = () => { if (taking) inPage(taking.id, unzap).catch(() => {}); };
async function take(t) {
  if (taking) return stopTaking();
  if (ui.view) view(null); taking = t; bird.act('look'); say('Click anything you want gone. Press Esc when you’re done.', { Done: stopTaking }, 0); tell('focus', { page: true });
  let gone = []; try { gone = await inPage(t.id, zap, feather()); } catch { /* the page went somewhere else */ }
  taking = null; bird.rest('look'); hush('say'); if (!gone?.length) return;
  const s = site(t.url), was = S.zaps[s] || []; bird.act('peck', 900); inPage(t.id, hide, [...zapsFor(t), ...gone]).catch(() => {});
  if (!t.private) { S.zaps[s] = [...was, ...gone.filter(g => !was.some(w => w.s === g)).map(g => byPlace(g) ? { s: g, p: pathOf(t.url) } : { s: g })]; save('zaps'); }
  say(`Removed ${count(gone.length, 'thing')}.${t.private ? '' : ` I’ll keep ${gone.length === 1 ? 'it' : 'them'} off ${gone.some(byPlace) ? 'this page' : s}.`}`, { Undo: () => putBack(t, was) });
}
function putBack(t, only = []) { const s = site(t.url); if (only.length) S.zaps[s] = only; else delete S.zaps[s]; save('zaps'); tell('tab.reload', { id: t.id }); say('Put back.'); }

// ── later ──
export const later = (t, at = bird.el) => menu(at, ['Close it now, and open it again…', ...laters().map(([name, when]) => ['clock', name, () => sendOff(t, when, name)])], { small: true });
function sendOff(t, back, name) {
  const b = { u: t.url, t: t.title || t.url, i: t.icon, at: Date.now(), back }; S.away.push(b); save('away'); bird.act('happy', 1300); close(t.id);
  say(`Put away. It’ll be back ${name[0].toLowerCase() + name.slice(1)}.`, { Undo: () => { S.away = S.away.filter(x => x !== b); save('away'); open({ url: b.u }); } });
}
/** Anything due? */
export function land() {
  const due = S.away.filter(b => b.back <= Date.now()); if (!due.length) return; S.away = S.away.filter(b => b.back > Date.now()); save('away');
  let t; for (const b of due) { t = open({ url: b.u, behind: true }); t.title = b.t; t.icon = b.i; }
  bird.act('peck', 1200); say(due.length === 1 ? `Back, like you asked: ${due[0].t.slice(0, 60)}` : `${due.length} pages are back, like you asked.`, { 'Show me': () => { ui.view = null; pick(t.id); } }, 20000);
}

// ── tidying ──
function tidy() {
  const before = T.list.slice(), extra = spare(before, T.now), kept = before.filter(t => !extra.includes(t)), neat = grouped(kept), moved = neat.some((t, i) => t !== kept[i]);
  bird.act('happy', 1100); if (!extra.length && !moved) return say('Nothing to do. They’re lined up already.');
  const was = new Map(neat.map(t => [t, t.trip])), mate = new Map(); for (const t of extra) close(t.id, true);
  for (const t of neat) if (!t.pinned && t.url && neat.filter(x => x.trip === t.trip).length === 1) { const f = family(t.url) + t.private; if (mate.has(f)) t.trip = mate.get(f); else mate.set(f, t.trip); } arrange(neat);
  say([extra.length && `Closed ${count(extra.length, 'spare tab')}.`, moved && 'Put each site’s tabs together.'].filter(Boolean).join(' '), { Undo: () => { for (const [t, trip] of was) t.trip = trip; const have = new Set(T.list); put(before.map(t => have.has(t) ? t : Object.assign(t, { awake: false, loading: false, resting: false, shown: false }))); } }, 9000);
}
async function napAll() {
  const before = await weigh(); let n = 0; for (const t of T.list.filter(t => t.awake && t.id !== T.now)) if (await sleep(t)) n++;
  if (!n) return say('The others have to stay up: they’re playing, private, or half filled in.');
  bird.act('roost', 2600); setTimeout(async () => {
    const back = Math.max(0, before - await weigh()); if (back > 1e6) { S.count.back += back; save('count'); }
    say(`${count(n, 'tab is', 'tabs are')} asleep.${back > 5e6 ? ` That’s ${size(back)} back.` : ''}`);
  }, 1300);
}

// ── keeping ads and trackers out ──
export const guard = again => ({ hosts: S.settings.guard ? HOSTS : [], allow: S.settings.allow, again });
function guardHere(t) {
  const s = site(t.url), off = S.settings.allow.includes(s); S.settings.allow = off ? S.settings.allow.filter(x => x !== s) : [...S.settings.allow, s]; save('settings');
  tell('guard', guard()); tell('tab.reload', { id: t.id }); say(off ? `Watching over ${s} again.` : `I’ll let everything through on ${s}.`);
}

/** The address without the bits that follow you around. */
function clean_link(t) { if (!t?.url) return; const u = plain(t.url); tell('copy', { text: u }); bird.act('carry', 1200); say(u.length < t.url.length ? 'Copied, without the tracking bits.' : 'Copied.', {}, 3000); }
async function popOut(t) {
  let r; try { r = await byHand(t.id, pop); } catch { r = 'cannot'; }
  if (r === 'none') say('I can’t see a video on this page. Start it playing, then ask me again.'); else if (r === 'cannot') say('This video won’t come out of its page.'); else if (r === 'out') { bird.act('happy', 900); say('There. Ask me again to put it back.', {}, 4000); }
}

/** Dark for bright pages, remembered for the site. */
function dark(t) {
  const s = site(t.url), on = !S.settings.darks.includes(s); S.settings.darks = on ? [...S.settings.darks, s] : S.settings.darks.filter(x => x !== s); save('settings'); inPage(t.id, darken, on).catch(() => {});
  say(on ? `Lights down on ${s}. I’ll remember.` : `Lights up on ${s}.`, {}, 3500);
}
/** Google's translator, with this page in it. That tells Google the address, so it only happens when you ask. */
export function translate(t) { open({ url: `https://translate.google.com/translate?sl=auto&tl=${(navigator.language || 'en').slice(0, 2)}&u=${encodeURIComponent(t.url)}`, from: t }); }

// ── a timer, for getting on with something ──
let until = 0, ticking = 0, tick = () => {}; export const onTick = f => { tick = f; };
export const timer = () => { if (!until) return ''; const s = Math.max(0, Math.ceil((until - Date.now()) / 1000)); return s >= 60 ? Math.ceil(s / 60) + ' min' : s + ' s'; };
export function stopTimer(quietly) { clearInterval(ticking); until = 0; tick(); if (!quietly) say('Stopped.', {}, 2000); }
export function startTimer(min) {
  until = Date.now() + min * 6e4; clearInterval(ticking); ticking = setInterval(() => { if (Date.now() >= until) { stopTimer(true); bird.act('happy', 2500); say(`That’s ${min} minutes. Stretch?`, { 'Another 5': () => startTimer(5), Done: () => {} }, 0); } else tick(); }, 1000); tick(); bird.act('look', 1200); say(`${min} minutes, starting now.`, {}, 2500);
}

export const JOBS = [
  { id: 'gist', name: 'The gist', hint: 'The sentences that matter, and a way to look for the rest', icon: 'gist', words: 'summary summarize summarise tldr short key points outline ask', when: page, run: gistOf },
  { id: 'clean', name: 'Plain view', hint: 'Just the words and pictures, none of the clutter', icon: 'book', words: 'clean up reader reading mode article', when: page, run: clean },
  { id: 'aloud', name: 'Read it to me', hint: 'Out loud, in your computer’s own voice', icon: 'voice', words: 'aloud speak listen voice', when: page, run: aloud },
  { id: 'dark', name: 'Darken this site', hint: 'Turns a bright page dark. Again, and it goes back', icon: 'moon', words: 'dark mode night invert bright', when: page, run: dark },
  { id: 'zap', name: 'Remove something', hint: 'Click anything on the page, and it stays gone', icon: 'zap', words: 'take hide zap block element banner popup annoying', when: page, run: take },
  { id: 'pop', name: 'Pop the video out', hint: 'In a little window that stays on top', icon: 'film', words: 'picture in picture pip float watch', when: page, run: popOut },
  { id: 'translate', name: 'Translate it', hint: 'Opens the page in Google Translate', icon: 'globe', words: 'language english', when: t => page(t) && !t.private && /^https?:/.test(t.url), run: translate },
  { id: 'link', name: 'Copy a clean link', hint: 'The address, without the bits that follow you around', icon: 'link', words: 'address url share', when: t => !!t?.url, run: clean_link },
  { id: 'later', name: 'Bring it back later', hint: 'Closes this page now, and opens it again when you say', icon: 'clock', words: 'snooze remind tomorrow', when: t => !!t?.url && !t.private, run: t => later(t) },
  { id: 'timer', name: 'Start a timer', hint: 'For getting on with something', icon: 'timer', words: 'focus pomodoro minutes countdown', run: () => menu(bird.el, ['How long?', ...[5, 15, 25, 50].map(m => ['timer', m + ' minutes', () => startTimer(m)])], { small: true }) },
  { id: 'tidy', name: 'Sort my tabs', hint: 'Closes double and empty ones, and groups each site’s together', icon: 'broom', words: 'tidy clean close duplicate group organise organize', run: tidy },
  { id: 'nap', name: 'Put other tabs to sleep', hint: 'Gives back the memory they were using', icon: 'nap', words: 'sleep memory ram free slow suspend hibernate', when: () => T.list.some(t => t.awake && t.id !== T.now), run: napAll },
  { id: 'find', name: 'Find something I read', hint: 'By any words that were on the page', icon: 'find', words: 'recall remember search history where was', run: () => view('history', { ask: true }) },
];
export const job = id => id === 'guard' ? guardHere(now()) : JOBS.find(j => j.id === id)?.run(now());

/** Click him (or press Alt + N) and this opens. */
export function jobs() {
  if (menuOpen()) return hush('menu');
  const t = now(), here = page(t) && !ui.view, s = t?.url ? site(t.url) : '', zaps = here && zapsFor(t).length, free = S.settings.allow.includes(s);
  const row = j => [j.icon, j.name, () => j.run(t), { title: j.hint }], fits = JOBS.filter(j => !j.when || j.when(t)), own = /^(later|link|translate)$/, mine = here ? fits.filter(j => j.when === page || own.test(j.id)) : [], rest = fits.filter(j => j.when !== page && !own.test(j.id));
  menu(bird.el, [
    ...mine.map(row),
    here && zaps && ['reload', `Put back what I removed (${zaps})`, () => putBack(t)],
    here && S.settings.guard && ['shield', free ? 'Watch over this site again' : ui.uncounted ? 'Keeping ads and trackers out' : t.blocked ? `Kept out ${count(t.blocked, 'ad or tracker', 'ads and trackers')}` : 'No ads or trackers here', () => guardHere(t), { title: free ? 'It’s letting everything through now' : 'Site not working? Click to let everything through' }],
    here && '-', ...rest.map(row),
  ]);
}

changed((what, t) => {
  const p = $('#panel');
  if (!p.hidden && ((what === 'now' && p.dataset.tab !== t.id) || (what === 'url' && t.id === T.now && t.note?.url !== t.url))) unpanel();
  if (what === 'slept') { S.count.back += t.back; save('count'); if (t.back > 2e7) { bird.act('roost', 2400); say(`${count(t.n, 'tab is', 'tabs are')} asleep. That’s ${size(t.back)} back.`, {}, 4000); } }
  if (what === 'load' && t.id === T.now && ui.view === 'reader') { quiet(); view(null); }
});
