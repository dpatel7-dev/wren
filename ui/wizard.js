// The first time: five short steps, each with a tile of its own. Every step can be skipped, and everything in it is in
// Settings too.
import { ask, tell } from './host.js';
import { S, save } from './store.js';
import { ENGINES, ASKERS, count } from './brain.js';
import { h, icon, $ } from './icons.js';
import { ui, view, say, bar } from './ui.js';
import { country } from './sky.js';
import { plumage, nameBox, levels, flip, bring, LOOKS } from './views.js';
import { bring as bringKeys, K } from './keys.js';
import * as bird from './nert.js';

let at = 0;
const line = (name, hint, ...c) => h('div.set', h('div', name, hint && h('small', hint)), ...c);
const cards = (k, all, notes) => { const e = h('div.pickone', { role: 'radiogroup' }), draw = () => e.replaceChildren(...Object.entries(all).map(([id, [n]]) => h('button', { role: 'radio', 'aria-checked': String(S.settings[k] === id), onclick: () => { S.settings[k] = id; save('settings'); draw(); } }, n))); draw(); return e; };

const STEPS = [
  ['Hello. I’m Nert.', 'I look after Nerdium. Click me whenever you want something done: a summary, a timer, tidier tabs.', () => [
    line('What should I call you?', 'Only used to say hello.', nameBox()), line('Pick a colour', null, plumage()),
    line('Light or dark?', null, h('select', { 'aria-label': 'Light or dark', onchange: e => { S.settings.look = e.target.value; save('settings'); ui.look(); } }, LOOKS.map(([v, n]) => h('option', { value: v, selected: S.settings.look === v }, n))))]],
  ['Bring your things', 'If you’ve used another browser, I can carry some of it over. Nothing changes over there.', () => {
    const others = h('div.btns', 'Looking…'); ask('others').then(l => others.replaceChildren(...(l.length ? l.map(b => h('button.btn', { onclick: async e => { const c = e.currentTarget; await bring(b); c.replaceChildren(icon('check', 16), b); c.disabled = true; } }, b)) : ['No other browser found'])));
    const mine = h('div'); ask('vault.lite').then(yes => yes && mine.replaceChildren(line('Nerdium Lite', 'Your settings came along already. Bring its passwords too?', h('button.btn', { onclick: async e => { const c = e.currentTarget; try { const n = await ask('vault.lite', { go: true }); c.replaceChildren(icon('check', 16), `${n} brought`); c.disabled = true; } catch (x) { say(x.message); } } }, 'Bring them')))).catch(() => {});
    return [mine, line('Your saved pages', 'Bookmarks, as the others call them.', others), K.state === 'off' ? null : line('Your passwords', 'In Chrome: Settings, Google Password Manager, Settings, Export passwords. In Edge: Settings, Passwords, the three dots, Export. Then choose the file it made. They’re encrypted as soon as they get here.', h('button.btn', { onclick: () => bringKeys() }, 'Choose the file…'))]; }],
  ['Looking things up', 'Type anything at the top or on the start page. There are two ways to look: a search, or a question for an AI.', () => [h('h3', 'Search with'), cards('engine', ENGINES), h('h3', 'Ask an AI with'), cards('ai', ASKERS), h('p.fine', 'The AIs are other companies’ websites. I open them with your question filled in; I don’t send them anything else.')]],
  ['How careful should I be?', 'You can let a single site through at any time by clicking its padlock.', () => [levels(), line('Remember the words on pages I read', 'So you can find a page by anything it said. Kept on this computer, and never sent anywhere.', flip(S.settings.remember, v => { S.settings.remember = v; save('settings'); }, 'Remember the words on pages'))]],
  ['Keep me within reach', 'So you can find me again tomorrow.', () => [reach()]],
];
/** On the desktop, in the taskbar, and as the usual browser. Windows only lets you do the last two yourself. */
function reach() {
  const e = h('div'); const draw = async () => {
    const r = await ask('reach').catch(() => ({})), done = t => h('span.done', icon('check', 16), t); if (r.os === 'linux') { e.replaceChildren(line('Your usual browser', 'So links in other apps open here.', h('button.btn', { onclick: () => tell('default') }, 'Make it Nerdium')), h('p.fine', 'To keep me in your dock, right-click my picture there while I’m open.')); return; }
    e.replaceChildren(line('On your desktop', 'A shortcut you can double-click.', r.desktop ? done('It’s there') : h('button.btn', { onclick: async () => { try { await ask('reach.desktop'); bird.act('happy', 900); } catch (x) { say(x.message); } draw(); } }, 'Put it there')),
      h('div.set', h('div', 'In your taskbar', h('small', r.taskbar ? 'Pinned.' : 'Windows only lets you do this one yourself. It takes two clicks:'), !r.taskbar && h('ol.how', h('li', 'Find my picture in the bar at the bottom of the screen, and right-click it.'), h('li', 'Choose “Pin to taskbar”.'))), r.taskbar ? done('It’s there') : h('div.pinpic', { 'aria-hidden': 'true' }, h('span', icon('pin', 14), 'Pin to taskbar'), h('i'))),
      line('Your usual browser', 'So links in other apps open here. Windows shows a page: press “Set default” on it.', r.usual ? done('It is') : h('button.btn', { onclick: () => tell('default') }, 'Open that page')));
    ui.seat();
  }; draw(); const t = setInterval(() => { if (!e.isConnected) clearInterval(t); else if (document.hasFocus()) draw(); }, 4000); return e;
}
const finish = () => { S.settings.met = true; save('settings'); at = 0; view(null); say(`All set${S.settings.name ? ', ' + S.settings.name : ''}. Do you use Google or GitHub? Sign in once, and other sites get quicker too.`, { 'Show me': () => view('accounts'), 'Maybe later': () => {} }, 15000); };
const TILES = [['Hi', 'Hello'], ['Br', 'Bring'], ['Se', 'Search'], ['Sa', 'Safety'], ['Re', 'Reach']];
export function setup() {
  const body = h('div.step'), e = h('div.setup', country(), body); e.seat = () => { const r = body.getBoundingClientRect(); return innerHeight > 560 && r.top > bar() + 44 ? { x: r.right - 90, y: r.top + 1, k: 4 } : null; };
  const go = n => { at = Math.max(0, Math.min(STEPS.length - 1, n)); draw(); ui.seat(); if (n) bird.act('happy', 700); };
  const draw = () => { const [title, text, inside] = STEPS[at]; body.replaceChildren(h('div.steps', { role: 'status', 'aria-label': `Step ${at + 1} of ${STEPS.length}` }, TILES.map(([s, n], i) => h('button.tile' + (i === at ? '.now' : i < at ? '.did' : ''), { style: `--g:var(--c${i})`, 'aria-label': n, onclick: () => go(i) }, h('i', i + 1), h('b', s), h('span', n)))), h('h1', title), text ? h('p.say', text) : '', h('div.inside', inside()), h('div.feet', at > 0 ? h('button.btn', { onclick: () => go(at - 1) }, 'Back') : h('button.btn.quiet', { onclick: finish }, 'Skip the setup'), h('span'), h('button.btn.main', { onclick: () => at === STEPS.length - 1 ? finish() : go(at + 1) }, at === STEPS.length - 1 ? 'Start browsing' : 'Next'))); if (at === 0) setTimeout(() => body.querySelector('input')?.focus(), 400); };
  draw(); return e;
}
