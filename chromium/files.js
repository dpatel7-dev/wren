// Nerdium's own files. All in one folder, all readable text, and nowhere else. (Passwords are another matter: vault.js.)
const fs = require('fs'), path = require('path'), os = require('os');

const local = process.platform === 'win32' ? process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local') : process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
const HOME = path.resolve(process.env.NERDIUM_HOME || path.join(local, 'nerdium-chromium')), DATA = path.join(HOME, 'data');
/** The first time, settings and saved pages come over from Nerdium Lite, if it's here. Its passwords can't: only Lite has the key. */
function begin() {
  if (fs.existsSync(DATA)) return; fs.mkdirSync(DATA, { recursive: true, mode: 0o700 }); if (process.env.NERDIUM_HOME) return; const lite = path.join(local, 'nerdium', 'data');
  for (const f of ['settings', 'saved', 'trips', 'zaps', 'perms']) try { fs.copyFileSync(path.join(lite, f + '.json'), path.join(DATA, f + '.json')); } catch { /* it isn't there */ } try { fs.copyFileSync(path.join(lite, 'history.jsonl'), path.join(DATA, 'history.jsonl')); } catch { /* same */ }
}
/** The interface asks for files by name. Only these shapes of name exist, so it can't reach anything else. */
function at(name) { if (typeof name !== 'string' || !/^(?!vault|cloud)[a-z]{1,20}\.jsonl?$/.test(name)) throw new Error('not one of Nerdium’s files'); return path.join(DATA, name); }
const read = name => { const p = at(name); for (const f of [p, p + '.old']) if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8'); return null; };
/** Written beside the old one and then swapped, so a power cut can't leave half a file. */
function put(p, text) { fs.writeFileSync(p + '.new', text ?? '', { mode: 0o600 }); if (fs.existsSync(p)) fs.copyFileSync(p, p + '.old'); fs.renameSync(p + '.new', p); }
const drop = name => { for (const f of [at(name), at(name) + '.old']) fs.rmSync(f, { force: true }); };
function grep(name, words, most = 40) {
  const p = at(name), w = (words || []).filter(x => typeof x === 'string').map(x => x.toLowerCase()); if (!w.length || !fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').split('\n').filter(l => { const low = l.toLowerCase(); return l && w.every(x => low.includes(x)); }).slice(-most);
}
const conf = process.platform === 'win32' ? local : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
const OTHERS = process.platform === 'win32' ? { Chrome: 'Google/Chrome/User Data', Edge: 'Microsoft/Edge/User Data', Brave: 'BraveSoftware/Brave-Browser/User Data', Vivaldi: 'Vivaldi/User Data' } : { Chrome: 'google-chrome', Chromium: 'chromium', Edge: 'microsoft-edge', Brave: 'BraveSoftware/Brave-Browser', Vivaldi: 'vivaldi' };
const theirs = who => OTHERS[who] && ['Default', 'Profile 1', 'Profile 2'].map(d => path.join(conf, OTHERS[who], d, 'Bookmarks')).find(f => fs.existsSync(f));
const LITE = path.join(local, 'nerdium', 'data', 'vault.json');
module.exports = { LITE, HOME, DATA, begin, read, write: (n, t) => put(at(n), t), put, append: (n, t) => fs.appendFileSync(at(n), t, { mode: 0o600 }), drop, grep, others: () => Object.keys(OTHERS).filter(theirs), theirBookmarks: who => { const f = theirs(who); return f ? fs.readFileSync(f, 'utf8') : null; } };
