// Google and GitHub, the two keys that open a lot of other doors. You sign in on their own pages, once, and the engine keeps
// you signed in like any browser does. Nerdium never sees the password, holds no key of theirs, and only asks whether you're in.
import { ask } from './host.js';
import { S, save } from './store.js';
import { T, now, open } from './tabs.js';
import { site } from './brain.js';
import { inPage, byHand, doors } from './page.js';
import { h, icon } from './icons.js';
import { ui, say } from './ui.js';
import * as bird from './nert.js';

const WHO = { google: ['Google', 'https://accounts.google.com/ServiceLogin', 'https://myaccount.google.com/', 'https://accounts.google.com/Logout'], github: ['GitHub', 'https://github.com/login', 'https://github.com/settings/profile', 'https://github.com/logout'] };
export const A = { google: false, github: false };
/** Which of them are you signed in to? Yes or no is all that comes back. */
export async function know() { try { Object.assign(A, await ask('accounts')); } catch { /* it can't say, so: no */ } return A; }

const go = url => { ui.view = null; open({ url }); ui.paint(); };
export function accounts() {
  const list = h('div'), draw = () => list.replaceChildren(...Object.entries(WHO).map(([k, [name, enter, mine, leave]]) => h('div.door', h('span.face.letter', name[0]), h('div', h('b', name), h('small', A[k] ? 'You’re signed in.' : 'Not signed in.')),
    A[k] ? [h('button.btn', { onclick: () => go(mine) }, 'Your account'), h('button.btn', { onclick: () => go(leave) }, 'Sign out')] : h('button.btn.main', { onclick: () => go(enter) }, 'Sign in'))));
  draw(); know().then(draw);
  return h('div.sheet', h('h1', 'Accounts'), h('p.none', { style: 'margin-top:0' }, 'Sign in here once. After that, when another site has a “Sign in with Google” or “with GitHub” button, Nert offers to press it for you.'), list,
    h('h2', 'What Nerdium knows'), h('p.none', { style: 'margin-top:4px' }, 'Only whether you’re signed in. You type your password on Google’s or GitHub’s own page, and Nerdium isn’t given a key to your account.'));
}

/** On a page for signing in, with a door you have the key to: offer to open it. Nothing is pressed until you say so. */
export async function offer(t) {
  if (!S.settings.doors || t.private || !/^https:/.test(t.url) || t.door === t.url || /(^|\.)(google|github)\.[a-z.]+$/.test(site(t.url)) || S.settings.nodoor.includes(site(t.url))) return;
  const url = t.url, here = () => t.awake && t.url === url && t.id === T.now && !ui.view; for (const wait of [700, 2200]) {
    await new Promise(r => setTimeout(r, wait)); if (!here() || t.offered === url || t.door === url) return; let l = []; try { l = await inPage(t.id, doors); } catch { return; }
    if (!l?.length || !here()) continue; await know(); const mine = l.filter(k => A[k]); if (!mine.length || !here()) return; t.door = url; bird.act('look', 2000);
    return say(`Sign in to ${site(url)} with ${mine.map(k => WHO[k][0]).join(' or ')}?`, { ...Object.fromEntries(mine.map(k => [`Use ${WHO[k][0]}`, async () => { try { if (await byHand(t.id, doors, k)) return bird.act('happy', 900); } catch { /* the page went somewhere else */ } say('That button’s gone. Try it on the page.'); }])), 'Not here': () => { S.settings.nodoor.push(site(url)); save('settings'); } }, 14000);
  }
}
