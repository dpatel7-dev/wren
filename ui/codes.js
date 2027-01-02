// The authenticator: the six digits that prove it's you. Each account is an element, and its half-life is the seconds left.
// The secrets stay with the program behind (chromium/vault.js); this page only ever sees the digits.
import { ask, tell, on } from './host.js';
import { S } from './store.js';
import { T, now } from './tabs.js';
import { h, icon } from './icons.js';
import { ui, say, view, menu } from './ui.js';
import { K, refresh, unlocked, lockRow } from './keys.js';
import { symbol, hue } from './elements.js';
import { site, fits } from './brain.js';
import * as bird from './nert.js';

const split = c => c.length === 6 ? c.slice(0, 3) + ' ' + c.slice(3) : c.length === 8 ? c.slice(0, 4) + ' ' + c.slice(4) : c, fail = e => say(e.message.replace(/^\w/, c => c.toUpperCase()).replace(/\.?$/, '.'));
export const list = () => K.state === 'open' ? ask('codes.list').catch(() => []) : Promise.resolve([]);
/** One of them, as a tile that counts down. */
export function codeTile(c, edit) {
  const name = c.issuer || c.name || 'Code', digits = h('b', split(c.code)), ring = h('i.half'), e = h('div.code', { role: 'button', tabIndex: 0, title: `Copy the code for ${name}`, style: `--g:var(--c${hue(name.toLowerCase())})`, onclick: () => { tell('copy', { text: c.code }); say(`Copied the code for ${name}.`, {}, 2500); bird.act('happy', 700); }, onkeydown: ev => { if (ev.key === 'Enter' && ev.target === e) e.click(); } }, h('span.sym', symbol(name.toLowerCase().replace(/\s/g, ''))), h('div', h('span', name), digits, c.issuer && c.name && h('small', c.name)), ring, edit && h('button.ib', { title: 'More', 'aria-label': 'More about ' + name, onclick: ev => { ev.stopPropagation(); edit(c, ev.currentTarget); } }, icon('more', 16)));
  e.show = n => { digits.textContent = split(n.code); ring.style.setProperty('--p', n.left / n.period); ring.dataset.left = n.left; e.classList.toggle('low', n.left <= 5); c = n; }; e.show(c); return e;
}
/** Keep a set of tiles right, once a second, for as long as they're on the page. */
export function alive(box, edit, pick = l => l) { let have = []; const go = async () => { const l = pick(await list()); if (l.map(c => c.id + c.name + c.issuer).join() !== have.map(x => x.key).join()) { have = l.map(c => { const e = codeTile(c, edit); e.key = c.id + c.name + c.issuer; return e; }); box.replaceChildren(...have); } else l.forEach((c, i) => have[i].show(c)); return l; }; const t = setInterval(() => { if (!box.isConnected) clearInterval(t); else if (!document.hidden) go(); }, 1000); return go; }

export function codes() {
  if (K.state === 'locked') { unlocked().then(ok => ok && view('codes')); return h('div'); }
  if (K.state === 'off') return h('div.sheet', h('h1', 'Authenticator'), h('p.none', K.why || 'Codes can’t be kept in this edition. They’re in the full Nerdium.'), K.bare && lockRow(true));
  const box = h('div.codes'), none = h('p.none', { hidden: true }, 'No codes yet. When a site offers “two-factor” or “an authenticator app”, it shows a square code. Open that page, come back here, and press Scan.'), form = h('div'), q = h('input.filter', { type: 'text', placeholder: 'Find a code', 'aria-label': 'Find a code', spellcheck: false, oninput: () => go() });
  const edit = (c, at) => menu(at, [['pen', 'Rename', () => naming(c)], ['bin', 'Delete', () => sure(c)]], { small: true }), go = async () => { const l = await alive_(); none.hidden = l.length > 0 || !!q.value; }, alive_ = alive(box, edit, l => l.filter(c => !q.value.trim() || fits(q.value, { t: c.issuer + ' ' + c.name, u: '' })));
  const sure = c => say(`Delete the code for ${c.issuer || c.name}? If that site still asks for it, you could be locked out. Turn it off there first.`, { 'Delete it': async () => { await ask('codes.drop', { code: c.id }); await refresh(); go(); say('Deleted.', { Undo: async () => { await ask('codes.undrop'); go(); } }); }, 'Keep it': () => {} }, 0);
  const naming = c => { const a = h('input', { type: 'text', value: c.issuer, placeholder: 'Site', 'aria-label': 'Site' }), b = h('input', { type: 'text', value: c.name, placeholder: 'Your name there', 'aria-label': 'Your name there' }); form.replaceChildren(h('div.addlogin', a, b, h('button.btn.main', { onclick: async () => { await ask('codes.name', { code: c.id, issuer: a.value.trim(), name: b.value.trim() }); form.replaceChildren(); go(); } }, 'Save'), h('button.btn', { onclick: () => form.replaceChildren() }, 'Cancel'))); a.focus(); };
  const take = async (text, name, issuer) => { const c = await ask('codes.add', { text, name, issuer }); await refresh(); form.replaceChildren(); await go(); bird.act('happy', 1200); say(`Added ${c.issuer || c.name || 'it'}. Type its first code into the site to finish.`); };
  const byHand = () => { const key = h('input', { type: 'text', placeholder: 'Setup key, like JBSW Y3DP …', 'aria-label': 'Setup key', autocomplete: 'off', spellcheck: false }), a = h('input', { type: 'text', placeholder: 'Site', 'aria-label': 'Site' }), b = h('input', { type: 'text', placeholder: 'Your name there', 'aria-label': 'Your name there' }), no = h('p.bad'); form.replaceChildren(h('div.addlogin', key, a, b, h('button.btn.main', { onclick: async () => { try { await take(key.value, b.value.trim(), a.value.trim()); } catch (e) { no.textContent = e.message; } } }, 'Add it'), h('button.btn', { onclick: () => form.replaceChildren() }, 'Cancel')), no); key.focus(); };
  const scan = async () => { const t = T.list.find(x => x.id === T.now && x.awake && x.shown) || [...T.list].filter(x => x.awake && x.shown).sort((x, y) => y.at - x.at)[0]; if (!t) return say('Open the page with the square code first, then press Scan.'); try { const text = await readQR(await ask('codes.shot', { id: t.id })); if (!text) return say('I can’t see a square code on that page. Scroll until all of it shows, then try again.', { 'Use a picture': file }); if (!/^otpauth/i.test(text)) return say('That square code is for something else.'); await take(text, '', ''); } catch (e) { fail(e); } };
  const file = () => { const i = h('input', { type: 'file', accept: 'image/*', onchange: async () => { const f = i.files[0]; if (!f) return; const u = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result); x.readAsDataURL(f); }); try { const text = await readQR(u); if (text) await take(text, '', ''); else say('I can’t find a square code in that picture.'); } catch (e) { fail(e); } } }); i.click(); };
  go(); return h('div.sheet.wide', h('div.headrow', h('h1', h('span.keyhole', icon('keyhole', 26)), 'Authenticator'), h('span', h('button.btn.main', { onclick: scan }, icon('scan', 16), 'Scan'), h('button.btn', { onclick: file }, 'From a picture'), h('button.btn', { onclick: byHand }, 'Type a key'))), form, q, box, none,
    h('h2', 'Good to know'), h('p.none', { style: 'margin-top:4px' }, 'The secrets behind these are encrypted with your passwords. Keep the backup codes each site gives you somewhere else, like on paper: if this computer breaks, they’re the way back in. For your most important account, a phone as well is safer than one computer alone.'));
}
/** Read a square code out of a picture. All of it happens here. */
async function readQR(url) {
  if (!window.jsQR) await new Promise((yes, no) => document.head.append(h('script', { src: 'lib/jsqr.js', onload: yes, onerror: no }))); const im = new Image(); await new Promise((yes, no) => { im.onload = yes; im.onerror = () => no(new Error('That picture won’t open')); im.src = url; });
  for (const k of [1, .5, 2]) { const c = document.createElement('canvas'), w = c.width = Math.min(4000, Math.round(im.width * k)), hh = c.height = Math.round(im.height * w / im.width), g = c.getContext('2d', { willReadFrequently: true }); if (!w || !hh) continue; g.imageSmoothingEnabled = k < 1; g.drawImage(im, 0, 0, w, hh); const r = window.jsQR(g.getImageData(0, 0, w, hh).data, w, hh); if (r?.data) return r.data; } return '';
}
/** A page is asking for one. Offer the right one, and never type it until told to. */
on('tab.code', async m => {
  const t = T.list.find(x => x.id === m.id); if (!t || t.id !== T.now || ui.view || t.coded === t.url || t.private) return; t.coded = t.url; const l = await list(), name = site(t.url).split('.').slice(-2)[0], mine = l.filter(c => { const s = (c.issuer + c.name).toLowerCase().replace(/[^a-z0-9]/g, ''); return name.length > 2 && s.includes(name.toLowerCase().replace(/[^a-z0-9]/g, '')); }); if (!mine.length) return;
  bird.act('look', 2000); say(mine.length === 1 ? `Fill in your code for ${mine[0].issuer || mine[0].name}?` : 'Which code shall I fill in?', Object.fromEntries(mine.slice(0, 3).map(c => [mine.length === 1 ? 'Fill it in' : c.name || c.issuer, async () => { try { if (!await ask('codes.fill', { id: t.id, code: c.id })) say('I couldn’t find where it goes.'); } catch (e) { fail(e); } }])), 20000);
});
