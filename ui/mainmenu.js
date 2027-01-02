// The menu behind the three dots: the big buttons, what's yours, and what you can do to the page.
import { h, icon, $ } from './icons.js';
import { S } from './store.js';
import { T, now } from './tabs.js';
import * as tabs from './tabs.js';
import { size, count, site } from './brain.js';
import { ui, view, hush, popup } from './ui.js';
import { A } from './accounts.js';
import { K } from './keys.js';
import { customise } from './home.js';
import { askAI } from './brain.js';
import { translate } from './jobs.js';
import { tell } from './host.js';

/** do: { newTab, finder, memory } come from main.js, which owns them. */
export function mainMenu(at, { newTab, finder, memory }) {
  const t = now(), page = !!t?.shown && !t.error && !ui.view, run = f => () => { hush('menu'); f(); };
  const big = (pic, name, f) => h('button', { role: 'menuitem', onclick: run(f) }, icon(pic, 20), name);
  const row = (pic, name, f, { key, note, more } = {}) => h('button.row', { role: 'menuitem', onclick: run(f) }, icon(pic), h('span', name), note && h('em', note), key ? h('kbd', key) : more && icon('fwd', 15));
  const level = h('output', Math.round((t?.zoom || 1) * 100) + '%'), zoom = d => () => { tabs.zoom(d); level.textContent = Math.round((now()?.zoom || 1) * 100) + '%'; }, round = (pic, name, f, off) => h('button.round', { title: name, 'aria-label': name, disabled: !!off, onclick: f }, icon(pic, 17));
  const who = [A.google && 'Google', A.github && 'GitHub'].filter(Boolean), name = S.settings.name.trim();
  popup(at, 'big',
    h('div.three', big('plus', 'New tab', () => newTab()), big('mask', 'Private tab', () => newTab(true)), big('table', 'The Table', () => view('table'))),
    h('h2', 'Your Nerdium'),
    h('div.card', h('button.row.me', { role: 'menuitem', onclick: run(() => view('accounts')) }, h('span.avatar', (name || 'N')[0].toUpperCase()), h('span', name || 'Your accounts'), h('em', who.length ? 'In to ' + who.join(' and ') : 'Sign in'), icon('fwd', 15))),
    h('div.card', row('key', 'Passwords', () => view('passwords'), { note: K.state === 'open' && K.count ? String(K.count) : '', more: true }), K.codes !== undefined && row('keyhole', 'Authenticator', () => view('codes'), { note: K.codes ? String(K.codes) : '', key: 'Alt K' }), row('clock', 'History', () => view('history'), { key: 'Ctrl H' }), row('down', 'Downloads', () => view('downloads'), { key: 'Ctrl J' }), row('star', 'Saved pages', () => view('saved'), { note: S.saved.length ? String(S.saved.length) : '', more: true }),
      T.closed.length > 0 && row('reload', 'Open the last closed tab', () => tabs.reopen(), { key: 'Ctrl Shift T' }), row('bin', 'Delete browsing data', () => view('settings', { at: 'clear' }), { key: 'Ctrl Shift Del' })),
    h('h2', 'Tools'),
    h('div.card.zoom', icon('find'), h('span', 'Zoom'), round('min', 'Smaller', zoom(-1), !t?.awake), level, round('plus', 'Bigger', zoom(1), !t?.awake), h('i'), round('full', 'Full screen', run(() => tell('win.full')), !page)),
    h('div.card', page && row('find', 'Find on this page', finder, { key: 'Ctrl F' }), page && row('print', 'Print', () => tell('tab.print', { id: T.now }), { key: 'Ctrl P' }), page && /^https?:/.test(t.url) && !t.private && row('globe', 'Translate with Google', () => translate(t)), row('ask', 'Ask an AI', () => { ui.view = null; tabs.open({ url: askAI('', S.settings.ai) }); }), !ui.bare && row('tune', 'Customise the start page', () => customise(true)), K.codes !== undefined && row('cloud', 'Nerdium Cloud', () => view('cloud'), { more: true }), !ui.bare && row('nert', 'What can Nert do?', () => ui.jobs(), { key: 'Alt N' })),
    memory && h('p', `Using ${size(memory.all)}. ${count(T.list.filter(x => x.url && !x.awake).length, 'tab')} asleep.`),
    h('footer', h('button', { role: 'menuitem', onclick: run(() => tell('win.close')) }, icon('exit'), 'Exit'), h('button', { role: 'menuitem', onclick: run(() => view('settings')) }, icon('gear'), 'Settings'), h('button', { role: 'menuitem', onclick: run(() => view('settings', { at: 'keys' })) }, icon('help'), 'Help')));
}
