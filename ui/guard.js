// The card behind the padlock: what's going on between you and this site, and what you've let it do. Also the questions
// pages ask ("may I use your microphone?").
import { ask, tell, on } from './host.js';
import { S, save, forget } from './store.js';
import { T, now, risky } from './tabs.js';
import { pretty, site, count, lookalike } from './brain.js';
import { h, icon, $ } from './icons.js';
import { ui, say, hush, shape, view } from './ui.js';
import { guard, job } from './jobs.js';
import { K, here } from './keys.js';
import * as bird from './nert.js';

export const MAY = { Camera: 'use your camera', CameraMicrophone: 'use your camera and microphone', Microphone: 'use your microphone', Geolocation: 'know where you are', Notifications: 'show you notifications', ClipboardRead: 'read what you’ve copied', MultipleAutomaticDownloads: 'download several files', FileReadWrite: 'change files you opened with it', LocalFonts: 'see which fonts you have', MidiSystemExclusiveMessages: 'use your music gear', WindowManagement: 'see your screens', OtherSensors: 'use your sensors' };
const NAME = { Camera: 'Camera', CameraMicrophone: 'Camera and microphone', Microphone: 'Microphone', Geolocation: 'Where you are', Notifications: 'Notifications', ClipboardRead: 'Clipboard', MultipleAutomaticDownloads: 'Several downloads', FileReadWrite: 'Files', LocalFonts: 'Fonts', MidiSystemExclusiveMessages: 'Music gear', WindowManagement: 'Screens', OtherSensors: 'Sensors' };
const line = []; let asking = null;
on('tab.perm', m => { const h_ = site(m.url), had = S.perms[h_]?.[m.kind]; if (had !== undefined && !T.list.find(t => t.id === m.id)?.private) return tell('perm.answer', { perm: m.perm, yes: had }); line.push({ ...m, host: h_ }); next(); });
function next() {
  if (asking || !line.length) return; const m = asking = line.shift(), t = T.list.find(t => t.id === m.id), done = (yes, keep) => { if (asking !== m) return; asking = null; tell('perm.answer', { perm: m.perm, yes }); if (keep && t && !t.private) { (S.perms[m.host] ??= {})[m.kind] = yes; save('perms'); } setTimeout(next, 300); };
  bird.act('look', 2500); say(`${m.host} wants to ${MAY[m.kind] || 'do something special'}.`, { Allow: () => done(true, true), 'Just this once': () => done(true), 'Don’t allow': () => done(false, true) }, 0);
}

export function safeAs(t) {
  if (!t?.url) return null; const p = pretty(t.url); if (p.file) return ['folder', 'A file on this computer', 'ok']; if (risky.has(new URL(t.url).host)) return ['warn', 'Its certificate is wrong', 'bad']; if (lookalike(t.url, K.sites)) return ['warn', 'Looks like another site', 'bad'];
  return p.safe ? ['lock', 'Private connection', 'ok'] : ['open_lock', 'Not private', 'bad'];
}
export function card() {
  const e = $('#card'), t = now(); if (!e.hidden) return hush('card'); if (!t?.url || t.error) return; const s = site(t.url), [pic, words, how] = safeAs(t), like = lookalike(t.url, K.sites), free = S.settings.allow.includes(s), mine = S.perms[s] || {}, web = /^http/.test(t.url);
  const why = like ? (like === 'letters' ? 'It uses letters from another alphabet. That’s sometimes honest, and sometimes a trick.' : `You may have meant ${like}. This isn’t it.`) : how === 'ok' ? (web ? 'What you send here is scrambled on the way, so nobody in between can read it. That doesn’t say whether the site itself is honest.' : 'Nothing goes over the internet.') : pic === 'warn' ? 'Somebody could be pretending to be this site. Don’t type anything private.' : 'Anyone on the way, like whoever runs the Wi-Fi, can read what you send here.';
  const row = (pic_, name, note, ...c) => h('div.cardrow', icon(pic_, 16), h('div', name, note && h('small', note)), ...c), flip = (on_, f, label) => h('button.switch', { role: 'switch', 'aria-checked': String(!!on_), 'aria-label': label, onclick: ev => { const b = ev.currentTarget, v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(v)); f(v); } });
  let sure = false; const wipe = h('button.btn', { onclick: async () => { if (!sure) { sure = true; wipe.textContent = 'Sure? You’ll be signed out'; return; } hush('card'); await ask('site.forget', { id: t.id, host: s }).catch(() => {}); forget(x => site(x.u) === s); delete S.perms[s]; save('perms'); tell('tab.reload', { id: t.id }); say(`${s} doesn’t know you any more.`); } }, 'Forget this site');
  e.replaceChildren(h('header.' + how, icon(pic, 20), h('div', h('b', s || 'This file'), h('small', words))), h('p', why),
    ...(web ? [row('shield', S.settings.guard ? free ? 'Letting everything through' : ui.uncounted ? 'Keeping ads and trackers out' : t.blocked ? `${count(t.blocked, 'ad or tracker', 'ads and trackers')} kept out` : 'No ads or trackers here' : 'Ads and trackers are let in', 'If the site’s broken, turn this off', S.settings.guard && flip(!free, () => { hush('card'); job('guard'); }, 'Keep ads and trackers out here')),
      here(t).length > 0 && row('key', count(here(t).length, 'saved password'), here(t).map(u => u.user || 'No name').join(', ')),
      ...Object.entries(mine).map(([k, v]) => row('hand', NAME[k] || k, v ? 'Allowed' : 'Not allowed', flip(v, x => { S.perms[s][k] = x; save('perms'); }, NAME[k] || k))),
      h('div.btns', wipe, h('button.btn', { onclick: () => { hush('card'); view('settings', { at: 'safety' }); } }, 'Safety settings'))] : []).filter(Boolean));
  const a = $('#addr').getBoundingClientRect(); e.style.left = Math.max(10, Math.min(a.left, innerWidth - 350)) + 'px'; e.style.top = a.bottom + 6 + 'px'; e.hidden = false; shape();
}
addEventListener('pointerdown', e => { if (!$('#card').hidden && !e.target.closest('#card,#addr')) hush('card'); }, true);

/** What each level of care turns on. The words are what you're told; the rest is what the engine's told. */
export const LEVELS = {
  easy: ['Easy-going', 'Warns you about dangerous sites and downloads. Lets old, unencrypted sites load.', { https: false, smart: true, track: 'basic', guard: false }],
  balanced: ['Careful', 'Keeps ads and trackers out, uses private connections, and asks before opening a site that can’t.', { https: true, smart: true, track: 'balanced', guard: true }],
  strict: ['Very careful', 'All of that, and blocks nearly every tracker there is. A few sites may look broken until you let them through.', { https: true, smart: true, track: 'strict', guard: true }],
};
/** WebKit, on Linux, has no list of dangerous sites to check, and no stricter setting. Only say what's true there. */
export function onLinux() { LEVELS.easy[1] = 'Lets everything load: ads, trackers, and old, unencrypted sites.'; delete LEVELS.strict; }
export const level = () => Object.keys(LEVELS).find(k => Object.entries(LEVELS[k][2]).every(([n, v]) => S.settings[n] === v || !LEVELS.strict && n === 'track')) || 'own';
export const tellSafety = again => { const s = S.settings; tell('safety', { https: s.https, smart: s.smart, track: s.track, keep: s.keep }); tell('guard', guard(again)); };
export function setLevel(k) { Object.assign(S.settings, LEVELS[k][2]); save('settings'); tellSafety(true); }
