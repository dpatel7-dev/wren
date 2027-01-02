// Your passwords, as far as the interface goes: names of sites and people, never the passwords themselves. Those stay with
// the program behind (windows/Vault.cs), locked up. It only hands one over when you ask to see it, after Windows has
// checked it's you.
import { ask, tell, on } from './host.js';
import { S, save } from './store.js';
import { T, now, open } from './tabs.js';
import { h, icon, face, $ } from './icons.js';
import { ui, say, view, hush } from './ui.js';
import { count, site, strong, lookalike, ago, fits } from './brain.js';
import * as bird from './nert.js';

export const K = { state: 'off', lock: 'windows', count: 0, sites: [], hello: false };
export async function refresh() { try { Object.assign(K, await ask('vault.state')); } catch { K.state = 'off'; } }
const NO = '••••••••••';
const fail = e => { if (!/cancel/i.test(e.message)) say(e.message.replace(/^\w/, c => c.toUpperCase()) + '.'); };

// ── beside the address ──
/** What's saved for the page you're on. */
export const here = t => t?.logins || [];
/** One thing the two editions don't share: Lite has no codes. */
on('tab.login', m => { // there's a place to sign in on this page
  const t = T.list.find(x => x.id === m.id); if (!t) return; t.logins = m.users; t.signs = { fresh: m.fresh }; if (t.id === T.now) ui.paint(); if (t.id !== T.now || ui.view || t.offered === t.url) return;
  const like = lookalike(t.url, K.sites); if (like) { t.offered = t.url; bird.act('look', 4000); return say(like === 'letters' ? `Careful: this address uses letters from another alphabet, which is a way to fake a name.` : `Careful: this is ${site(t.url)}, not ${like}. Don’t type your password unless you’re sure.`, { 'Take me out of here': () => tell('tab.back', { id: t.id }), 'I’m sure': () => {} }, 0); }
  if (m.fresh && !m.users.length) { t.offered = t.url; say('New here? I can make up a strong password and remember it.', { 'Make one': () => suggest(t) }, 12000); }
  else if (m.users.length) { t.offered = t.url; if (S.settings.fill && m.users.length === 1 && K.state === 'open') return fill(t, m.users[0], true); say(m.users.length === 1 ? `Sign in to ${site(t.url)} as ${m.users[0].user || 'you'}?` : `I know ${m.users.length} ways to sign in here.`, Object.fromEntries(m.users.slice(0, 3).map(u => [m.users.length === 1 ? 'Fill it in' : u.user || 'No name', () => fill(t, u)])), 14000); }
});
export async function fill(t, u, quiet) { try { if (!await unlocked()) return; const ok = await ask('vault.fill', { id: t.id, login: u.id }); if (!ok) say('I couldn’t find where it goes on this page.'); else { bird.act('happy', 900); if (!quiet) tell('focus', { page: true }); } } catch (e) { fail(e); } }
async function suggest(t) { try { if (!await unlocked()) return; await ask('vault.use', { id: t.id, pass: strong(18) }); bird.act('happy', 900); say('Done. I’ll ask to keep it once you’ve signed up.'); tell('focus', { page: true }); } catch (e) { fail(e); } }
on('vault.ask', m => { // you just signed in somewhere
  bird.act('look', 3000); say(m.kind === 'new' ? `Remember your password for ${m.site}${m.user ? `, ${m.user}` : ''}?` : `Your password for ${m.site} changed. Keep the new one?`, { [m.kind === 'new' ? 'Remember it' : 'Keep it']: async () => { try { if (!await unlocked()) return; await ask('vault.keep', { ask: m.ask }); await refresh(); bird.act('peck', 900); say('Got it. It’s locked away.', {}, 3000); } catch (e) { fail(e); } }, 'Not now': () => tell('vault.forget', { ask: m.ask }), ...(m.kind === 'new' ? { 'Never here': () => tell('vault.never', { ask: m.ask }) } : {}) }, 30000);
});
export const keyMenu = t => { const l = here(t); return [
  ...l.map(u => ['key', u.user || 'No name', () => fill(t, u), { hint: 'Fill it in' }]), t?.signs && ['dice', 'Make a strong password', () => suggest(t)], l.length || t?.signs ? '-' : null, ['key', 'All my passwords', () => view('passwords')]]; };

// ── unlocking ──
let waiting = null;
/** True when they can be used; asks for the main password first if there is one. */
export async function unlocked() {
  if (K.state === 'open') return true; if (K.state !== 'locked') { say('Passwords can’t be kept on this computer yet. Settings, Passwords says why.'); return false; }
  view('passwords'); return new Promise(done => { waiting?.(false); waiting = done; }).then(ok => { if (ok) view(null); return ok; });
}
function door() {
  const i = h('input.filter', { type: 'password', placeholder: 'Your main password', 'aria-label': 'Your main password', autocomplete: 'off' }), no = h('p.bad'), b = h('button.btn.main', { onclick: go }, 'Unlock');
  async function go() { if (!i.value) return; b.disabled = true; no.textContent = ''; try { await ask('vault.unlock', { pass: i.value }); i.value = ''; await refresh(); const w = waiting; waiting = null; if (w) w(true); else ui.paint(true); } catch (e) { no.textContent = e.message; i.select(); } b.disabled = false; }
  i.onkeydown = e => { if (e.key === 'Enter') go(); }; setTimeout(() => i.focus(), 30); return h('div.sheet.narrow', h('h1', 'Locked'), h('p.none', 'Your passwords are locked with your main password. Nobody can get it back for you, not even Nerdium.'), i, no, b);
}

// ── the page with all of them ──
export function passwords() {
  if (K.state === 'locked') return door();
  if (K.state === 'off') return h('div.sheet', h('h1', 'Passwords'), h('p.none', K.why || 'Passwords can’t be kept on this computer.'), K.bare && lockRow(true), K.broken && h('button.btn', { onclick: async () => { try { await ask('vault.fresh'); await refresh(); ui.paint(true); say('Started a new one. The old file is still there, set aside.'); } catch (e) { fail(e); } } }, 'Start a new one'));
  const out = h('div'), q = h('input.filter', { type: 'text', placeholder: 'Find a site or a name', 'aria-label': 'Find a site or a name', spellcheck: false, oninput: () => draw() }), health = h('div'); let all = [];
  const draw = () => {
    const l = all.filter(x => !q.value.trim() || fits(q.value, { t: x.user + ' ' + x.site, u: 'https://' + x.site }));
    out.replaceChildren(...(l.length ? l.map(row) : [h('p.none', all.length ? 'Nothing fits that.' : 'Nothing here yet. Sign in somewhere and I’ll offer to remember it, or bring them over from Chrome below.')]));
  };
  const load = async () => { all = await ask('vault.list').catch(e => { fail(e); return []; }); draw(); checkup(); };
  const checkup = () => { const bad = [['leaked', 'has', 'have', 'turned up in a leak. Change those first.'], ['again', 'is', 'are', 'used in more than one place.'], ['weak', 'is', 'are', 'easy to guess.']].map(([k, one, many, end]) => [k, all.filter(x => x[k]).length, one, many, end]).filter(x => x[1]);
    health.replaceChildren(...bad.map(([k, n, one, many, end]) => h('p.health.' + k, icon('warn', 16), `${n} ${n === 1 ? one : many} ${end}`))); };
  const row = x => {
    const secret = h('code', NO); let seen = 0;
    const peek = async () => { if (seen) { clearTimeout(seen); seen = 0; secret.textContent = NO; return; } try { secret.textContent = await ask('vault.see', { login: x.id }); seen = setTimeout(() => { seen = 0; secret.textContent = NO; }, 20000); } catch (e) { fail(e); } };
    const small = (pic, title, f) => h('button.ib', { title, 'aria-label': title, onclick: f }, icon(pic, 16));
    return h('div.item.login', { 'data-site': x.site }, face({ icon: S.saved.find(s => site(s.u) === x.site)?.i }, x.site), h('div', h('b', x.site), h('small', x.user || 'No name', x.leaked ? h('i.flag', 'Leaked') : x.again ? h('i.flag', 'Used elsewhere') : x.weak ? h('i.flag', 'Weak') : '')), secret,
      small('eye', 'Show it for a moment', peek), small('copy', 'Copy it (cleared after 40 seconds)', async () => { try { await ask('vault.copy', { login: x.id }); say('Copied. I’ll wipe it from the clipboard in 40 seconds.', {}, 4000); } catch (e) { fail(e); } }), small('open', 'Open ' + x.site, () => { ui.view = null; open({ url: `https://${x.site}/` }); }),
      small('pen', 'Change', () => edit(x)), small('bin', 'Forget', async () => { await ask('vault.drop', { login: x.id }); await refresh(); load(); say(`Forgot the one for ${x.site}.`, { Undo: async () => { await ask('vault.undrop'); await refresh(); load(); } }); }));
  };
  const form = h('div'); const edit = x => {
    const s = h('input', { type: 'text', placeholder: 'example.com', value: x?.site || '', 'aria-label': 'Site', spellcheck: false }), u = h('input', { type: 'text', placeholder: 'Name or email', value: x?.user || '', 'aria-label': 'Name or email', spellcheck: false }), p = h('input', { type: 'text', placeholder: x ? 'Leave empty to keep it' : 'Password', 'aria-label': 'Password', autocomplete: 'off', spellcheck: false });
    const no = h('p.bad'), done = async () => { try { await ask('vault.put', { login: x?.id, site: s.value, user: u.value.trim(), pass: p.value }); p.value = ''; form.replaceChildren(); await refresh(); load(); } catch (e) { no.textContent = e.message; } };
    form.replaceChildren(h('div.addlogin', s, u, p, h('button.btn', { title: 'Make one up', onclick: () => { p.value = strong(18); } }, 'Make one'), h('button.btn.main', { onclick: done }, x ? 'Change it' : 'Add it'), h('button.btn', { onclick: () => form.replaceChildren() }, 'Cancel')), no); (x ? p : s).focus();
  };
  load(); setTimeout(() => q.isConnected && q.focus());
  return h('div.sheet', h('div.headrow', h('h1', 'Passwords'), h('span', K.lock === 'password' && h('button.btn', { onclick: async () => { await ask('vault.lock'); await refresh(); ui.paint(true); } }, icon('lock', 16), 'Lock now'), h('button.btn.main', { onclick: () => edit() }, icon('plus', 16), 'Add one'))), form, health, q, out,
    h('h2', 'Look after them'),
    h('div.set', h('div', 'Check them for leaks', h('small', 'Asks haveibeenpwned.com whether any of them are in a known leak. It only sends the first five letters of a scrambled code for each, never a password or a site.')), h('button.btn', { onclick: async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Checking…'; try { const n = await ask('vault.leaks'); await load(); say(n ? `${count(n, 'password has', 'passwords have')} leaked somewhere. They’re marked.` : 'None of them are in a known leak.'); } catch (x) { fail(x); } b.disabled = false; b.textContent = 'Check now'; } }, 'Check now')),
    lite(load),
    h('div.set', h('div', 'Bring them from another browser', h('small', 'In Chrome: Settings, Google Password Manager, Settings, Export passwords. In Edge: Settings, Passwords, the three dots, Export. Then choose the file it made.')), h('button.btn', { onclick: () => bring(load) }, 'Choose the file…')), lockRow());
}
/** If Lite is on this PC too, its passwords can come straight across. */
function lite(then) { const e = h('div'); if (K.codes !== undefined) ask('vault.lite').then(yes => { if (yes) e.replaceChildren(h('div.set', h('div', 'Bring them from Nerdium Lite', h('small', 'It’s on this PC. Windows unlocks them for you, and Lite keeps its own.')), h('button.btn.main', { onclick: async () => { try { const n = await ask('vault.lite', { go: true }); await refresh(); then(); say(n ? `Brought ${count(n, 'password')} from Lite.` : 'They’re all here already.'); } catch (x) { fail(x); } } }, 'Bring them'))); }).catch(() => {}); return e; }
/** After bringing them over, the file they came in is the only place they're readable. Offer to be rid of it. */
export async function bring(done = () => {}) {
  try {
    if (!await unlocked()) return; const r = await ask('vault.import'); if (!r) return; await refresh(); done(); bird.act('carry', 1500);
    say(`Brought ${count(r.added, 'password')}${r.same ? ` (${r.same} I had already)` : ''}. The file “${r.name}” still has them where anyone can read them.`, { 'Delete that file': async () => { await ask('vault.shred'); say('Deleted for good.'); }, 'Keep it': () => {} }, 0);
  } catch (e) { fail(e); }
}
export function lockRow(first) {
  if (K.state !== 'open' && !first) return null; const e = h('div'), on_ = K.lock === 'password';
  const show = () => { const a = h('input', { type: 'password', placeholder: 'A main password (10 letters or more)', 'aria-label': 'Main password', autocomplete: 'off' }), b = h('input', { type: 'password', placeholder: 'The same again', 'aria-label': 'The same again', autocomplete: 'off' }), no = h('p.bad');
    e.replaceChildren(h('div.addlogin', a, b, h('button.btn.main', { onclick: async () => { if (a.value.length < 10) { no.textContent = 'At least ten letters. A few words in a row works well.'; return; } if (a.value !== b.value) { no.textContent = 'Those two aren’t the same.'; return; } try { await ask('vault.password', { pass: a.value }); a.value = b.value = ''; await refresh(); ui.paint(true); say('Done. I’ll ask for it once each time Nerdium opens. If you forget it, the passwords are gone for good.', {}, 12000); } catch (x) { fail(x); } } }, 'Set it'), h('button.btn', { onclick: () => e.replaceChildren() }, 'Cancel')), no); a.focus(); };
  if (first) { setTimeout(show); return e; }
  return h('div', h('div.set', h('div', 'A main password', h('small', on_ ? 'On. They’re locked with a password only you know.' : `They’re encrypted for your ${K.os || 'Windows'} account, so another person’s account can’t open them. Programs you run yourself could. A main password keeps those out too.`)), on_ ? h('button.btn', { onclick: async () => { try { await ask('vault.password', { pass: '' }); await refresh(); ui.paint(true); } catch (x) { fail(x); } } }, 'Turn it off') : h('button.btn', { onclick: show }, 'Set one')), e);
}
