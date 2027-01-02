// Nerdium Cloud: your settings, saved pages and groups, the same on every computer. They're scrambled here, with a key made
// from your sync password, before they go anywhere. The server keeps a sealed box it can't open. Passwords and 2FA codes
// don't go at all.
import { ask, tell } from './host.js';
import { S, save } from './store.js';
import { h, icon } from './icons.js';
import { ui, say, view } from './ui.js';
import { ago } from './brain.js';
import * as bird from './nert.js';

export const C = { base: '', user: '', token: '', key: '', rev: 0, at: 0, google: false, known: false };
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), raw = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), text = new TextEncoder(), keep = () => tell('file.write', { name: 'sync.json', text: JSON.stringify({ base: C.base, user: C.user, token: C.token, key: C.key, rev: C.rev, at: C.at }) });
const talk = async (method, path, body) => { const r = await ask('net.cloud', { base: C.base, method, path, body, token: C.token }); if (r.status === 401 && C.token && path !== '/v1/login') { C.token = ''; keep(); } if (r.status >= 400 && r.status !== 409) throw new Error(r.body?.error || 'Nerdium Cloud didn’t answer properly'); return r; };
/** Two keys out of one password: one proves it's you to the server, the other opens the box. The server only ever gets the first. */
async function derive(pass, salt) { const k = await crypto.subtle.importKey('raw', text.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: raw(salt), iterations: 600000 }, k, 512)); return { auth: b64(b.slice(0, 32)), key: b64(b.slice(32)) }; }
const box = async (how, data) => { const k = await crypto.subtle.importKey('raw', raw(C.key), 'AES-GCM', false, [how]); if (how === 'encrypt') { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, text.encode(data))); const all = new Uint8Array(12 + c.length); all.set(iv); all.set(c, 12); let s = ''; for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192)); return btoa(s); } const a = raw(data); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, k, a.slice(12))); };
// what goes along, and what stays with this computer
const HERE = ['folder', 'askWhere', 'met', 'note'], mine = () => JSON.stringify({ v: 1, settings: Object.fromEntries(Object.entries(S.settings).filter(([k]) => !HERE.includes(k))), saved: S.saved, trips: S.trips, zaps: S.zaps });
let sent = '', busy = false;
function take(t) { const d = JSON.parse(t); for (const k of HERE) delete d.settings?.[k]; if (d.settings) Object.assign(S.settings, d.settings); for (const k of ['saved', 'trips', 'zaps']) if (d[k] && typeof d[k] === 'object') S[k] = d[k]; for (const k of ['settings', 'saved', 'trips', 'zaps']) save(k); ui.look(); ui.paint(true); }
/** Both lists of saved pages, without doubles: what two computers each had before they met. */
const both = (a, b) => { const seen = new Set(), out = []; for (const x of [...a, ...b]) if (!seen.has(x.u)) { seen.add(x.u); out.push(x); } return out; };
export async function sync(first) {
  if (!C.token || !C.key || busy) return; busy = true; try {
    const r = (await talk('GET', '/v1/data')).body; if (r.rev > C.rev && r.box) { const was = S.saved, trips = S.trips; take(await box('decrypt', r.box)); if (first) { S.saved = both(S.saved, was); S.trips = [...S.trips, ...trips.filter(t => !S.trips.some(x => x.at === t.at))]; save('saved'); save('trips'); } else sent = mine(); C.rev = r.rev; }
    const now = mine(); if (now !== sent) { const p = await talk('PUT', '/v1/data', { rev: C.rev, box: await box('encrypt', now) }); if (p.status === 409) { busy = false; C.rev = -1; return sync(true); } C.rev = p.body.rev; sent = now; } C.at = Date.now(); keep();
  } finally { busy = false; }
}
export async function begin() { try { Object.assign(C, JSON.parse(await ask('file.read', { name: 'sync.json' })) || {}); } catch { /* not signed in */ } if (!C.base) C.base = await ask('cloud.where').catch(() => '') || ''; C.known = true; if (C.token) sync().catch(() => {}); setInterval(() => sync().catch(() => {}), 6e4); }

export function cloud() {
  const e = h('div.sheet'), no = h('p.bad'), put = (...x) => e.replaceChildren(h('h1', 'Nerdium Cloud'), ...x), draw = () => C.token && C.key ? inside() : C.token ? half() : outside();
  const busy_ = (b, f) => async () => { b.disabled = true; no.textContent = ''; try { await f(); } catch (x) { no.textContent = x.message; } b.disabled = false; };
  function outside() {
    if (!C.base) return put(h('p.none', 'Your settings, saved pages and groups on every computer. It isn’t switched on yet: it needs its server first. If you have the address of one, put it here.'), address());
    const u = h('input.filter', { type: 'text', placeholder: 'A name for you', 'aria-label': 'Name', autocomplete: 'off', spellcheck: false }), p = h('input.filter', { type: 'password', placeholder: 'Sync password (12 letters or more)', 'aria-label': 'Sync password', autocomplete: 'off' });
    const enter = make => async () => { const name = u.value.trim().toLowerCase(); if (!/^[a-z0-9_.-]{3,30}$/.test(name)) throw new Error('A name is 3 to 30 letters or numbers'); if (p.value.length < 12) throw new Error('At least twelve letters. A few words in a row works well'); let salt; if (make) salt = b64(crypto.getRandomValues(new Uint8Array(16))); else salt = (await talk('POST', '/v1/salt', { user: name })).body.salt; const k = await derive(p.value, salt), r = await talk('POST', make ? '/v1/signup' : '/v1/login', { user: name, auth: k.auth, salt, device: device() }); Object.assign(C, { user: name, token: r.body.token, key: k.key, rev: 0 }); p.value = ''; keep(); await sync(true); bird.act('happy', 1200); draw(); };
    const a = h('button.btn.main', 'Sign in'), b = h('button.btn', 'Make an account'), g = h('button.btn.google', { onclick: () => google(g) }, 'Continue with Google'); a.onclick = busy_(a, enter(false)); b.onclick = busy_(b, enter(true)); p.onkeydown = ev => { if (ev.key === 'Enter') a.click(); };
    put(h('p.none', { style: 'margin-top:0' }, 'Your settings, saved pages and groups on every computer. They’re encrypted before they leave, so the server can’t read them. Passwords and 2FA codes stay here.'), g, h('p.or', 'or'), u, p, no, h('div.btns', a, b), h('p.fine', 'Nobody can reset a sync password, because nobody else has it. If you forget it, delete the account from the dashboard and start again; what’s on your computers stays.'), h('details', h('summary', 'Use a different server'), address()));
    talk('GET', '/v1/hello').then(r => { g.hidden = e.querySelector('.or').hidden = !r.body.google; }).catch(() => { g.hidden = true; no.textContent = 'Nerdium Cloud isn’t answering right now.'; });
  }
  /** On Google's own page, in your usual browser, the way Google wants apps to do it. Then back here. */
  async function google(g) { g.disabled = true; no.textContent = ''; try { const s = (await talk('POST', '/v1/link', { device: device() })).body; tell('outside', { url: s.url }); say(`Your other browser has opened. Check that it shows ${s.code}, and sign in there.`, {}, 0); for (let i = 0; i < 150; i++) { await new Promise(r => setTimeout(r, 2000)); if (!e.isConnected) return; const r = (await talk('POST', '/v1/link/poll', { secret: s.secret })).body; if (r.token) { Object.assign(C, { user: r.user, token: r.token, key: '', rev: 0 }); keep(); say('You’re in.', {}, 2500); return draw(); } } throw new Error('That took too long. Try again'); } catch (x) { no.textContent = x.message; } g.disabled = false; }
  /** Signed in with Google, but the box still needs its own password: Google isn't given that one. */
  async function half() {
    let has; try { has = (await talk('GET', '/v1/me')).body; } catch (x) { return C.token ? put(h('p.bad', x.message)) : outside(); } const p = h('input.filter', { type: 'password', placeholder: 'Sync password (12 letters or more)', 'aria-label': 'Sync password' }), b = h('button.btn.main', has.sealed ? 'Open it' : 'Set it'); b.onclick = busy_(b, async () => { if (p.value.length < 12) throw new Error('At least twelve letters'); const salt = has.salt || b64(crypto.getRandomValues(new Uint8Array(16))); C.key = (await derive(p.value, salt)).key; if (has.sealed) { try { await box('decrypt', (await talk('GET', '/v1/data')).body.box); } catch { C.key = ''; throw new Error('That isn’t it. Try again'); } } else await talk('POST', '/v1/salt/set', { salt }); C.rev = 0; keep(); await sync(true); draw(); });
    put(h('p.none', { style: 'margin-top:0' }, has.sealed ? 'One more thing: the sync password you chose. It opens your things, and Google doesn’t have it.' : 'Now choose a sync password. It’s what your things are locked with, so that neither Google nor the server can read them.'), p, no, b);
  }
  function inside() {
    const info = h('small', C.at ? 'Last synced ' + ago(C.at) : 'Not synced yet'), b = h('button.btn.main', icon('reload', 16), 'Sync now'), list = h('div', h('p.none', 'Looking…')); b.onclick = busy_(b, async () => { await sync(); info.textContent = 'Last synced just now'; });
    put(h('div.door', h('span.avatar', C.user[0]?.toUpperCase()), h('div', h('b', C.user), info), b), no, h('h2', 'Your computers'), list, h('div.btns', h('button.btn', { onclick: () => ui.visit(dashboard()) }, 'Open the dashboard'), h('button.btn', { onclick: async () => { await talk('POST', '/v1/logout').catch(() => {}); Object.assign(C, { token: '', key: '', rev: 0, user: '' }); sent = ''; keep(); draw(); } }, 'Sign out here')));
    talk('GET', '/v1/devices').then(r => list.replaceChildren(...r.body.devices.map(d => h('div.set', h('div', d.name, h('small', d.here ? 'This one' : 'Seen ' + ago(d.seen * 1000))), !d.here && h('button.btn', { onclick: async () => { await talk('DELETE', '/v1/devices/' + d.id); draw(); } }, 'Sign it out'))))).catch(x => { list.replaceChildren(h('p.none', x.message)); });
  }
  const address = () => { const i = h('input.filter', { type: 'text', placeholder: 'https://cloud.example.com', value: C.base, 'aria-label': 'Address of the server', spellcheck: false }); return h('div.addlogin', i, h('button.btn', { onclick: () => { try { const u = new URL(i.value.trim()); if (u.protocol !== 'https:' && !/^(localhost|127\.)/.test(u.hostname)) throw 0; C.base = u.origin; keep(); draw(); } catch { say('That should start with https://'); } } }, 'Use it')); };
  draw(); return e;
}
export const dashboard = () => C.base.replace('://cloud.', '://dashboard.'), device = () => `Nerdium on ${/Windows/.test(navigator.userAgent) ? 'Windows' : 'Linux'}`;
