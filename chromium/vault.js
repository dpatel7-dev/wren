// Your passwords and your 2FA codes, locked up in one file. Sealed with AES-256-GCM, so a changed file is noticed instead of
// believed. The key is random. Your computer's own keychain keeps it (DPAPI on Windows), or your main password does (scrypt).
// The interface is only told names and sites, and the six digits of the moment: never a password unless you ask, and never
// the secret behind a code.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { promisify } = require('util');
const scrypt = promisify(crypto.scrypt), COST = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, b64 = b => Buffer.from(b).toString('base64'), raw = s => Buffer.from(s, 'base64');
const seal = (text, key) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv), body = Buffer.concat([c.update(text), c.final()]); return b64(Buffer.concat([iv, c.getAuthTag(), body])); };
const unseal = (s, key) => { const b = raw(s); if (b.length < 28) throw new Error('too short'); const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); };
const siteOf = s => { try { const u = new URL(/:\/\//.test(s) ? s : 'https://' + String(s).trim()); return /^https?:$/.test(u.protocol) && u.hostname ? u.hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '') : null; } catch { return null; } };

// ── one-time codes (RFC 6238) ──
const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(s) { let bits = 0, v = 0; const out = []; for (const c of s.toUpperCase().replace(/[\s=-]/g, '')) { const i = A32.indexOf(c); if (i < 0) throw new Error('That isn’t a setup key. They’re made of letters, and the numbers 2 to 7'); v = v << 5 | i; bits += 5; if (bits >= 8) { bits -= 8; out.push(v >> bits & 255); v &= (1 << bits) - 1; } } return Buffer.from(out); }
function code(c, now = Date.now()) {
  const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / c.period))); const h = crypto.createHmac(c.hash, base32(c.secret)).update(n).digest(), o = h.at(-1) & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** c.digits).padStart(c.digits, '0');
}
/** An otpauth:// address, as a QR code holds it, or a bare setup key. */
function parse(text, name = '', issuer = '') {
  text = String(text || '').trim(); let c = { secret: text.replace(/[\s-]/g, '').toUpperCase(), name, issuer, digits: 6, period: 30, hash: 'sha1' };
  if (/^otpauth:/i.test(text)) {
    const u = new URL(text); if (!/^otpauth:\/\/totp\//i.test(text)) throw new Error('That’s a kind of code I can’t make'); const q = u.searchParams, label = decodeURIComponent(text.split('?')[0].replace(/^otpauth:\/\/totp\//i, '')), [a, b] = label.includes(':') ? [label.slice(0, label.indexOf(':')), label.slice(label.indexOf(':') + 1)] : ['', label];
    c = { secret: (q.get('secret') || '').replace(/[\s-]/g, '').toUpperCase(), name: name || b.trim(), issuer: issuer || q.get('issuer') || a.trim(), digits: +(q.get('digits') || 6), period: +(q.get('period') || 30), hash: (q.get('algorithm') || 'sha1').toLowerCase().replace('-', '') };
  }
  if (![6, 7, 8].includes(c.digits) || !(c.period >= 10 && c.period <= 300) || !['sha1', 'sha256', 'sha512'].includes(c.hash)) throw new Error('That’s a kind of code I can’t make'); if (base32(c.secret).length < 5) throw new Error('That setup key is too short. Check that you have all of it');
  c.name = c.name.slice(0, 80); c.issuer = c.issuer.slice(0, 60); return c;
}

class Vault {
  constructor(dir, keychain) { this.file = path.join(dir, 'vault.json'); this.chain = keychain; this.asks = new Map(); this.n = 0; this.load(); }
  load() {
    this.key = null; this.why = null; this.box = { logins: [], codes: [], never: [] }; this.head = { lock: 'keychain' };
    try {
      if (!fs.existsSync(this.file)) { if (this.chain.ok()) this.key = crypto.randomBytes(32); else { this.bare = true; this.why = 'This computer has no keychain to keep the key in, so choose a main password first.'; } return; }
      this.head = JSON.parse(fs.readFileSync(this.file, 'utf8')); if (this.head.lock !== 'password') { this.key = raw(this.chain.open(raw(this.head.key))); this.fill(); }
    } catch { this.key = null; this.broken = true; this.why = 'The file with your passwords can’t be opened. That happens when it was made by another account or on another computer, or when it’s damaged. Nothing has been deleted.'; }
  }
  fill() { this.box = { logins: [], codes: [], never: [], ...JSON.parse(unseal(this.head.data, this.key)) }; }
  save() {
    this.need(); if (this.head.lock !== 'password') this.head.key = b64(this.chain.seal(b64(this.key))); this.head.v = 2; this.head.data = seal(JSON.stringify(this.box), this.key);
    fs.writeFileSync(this.file + '.new', JSON.stringify(this.head), { mode: 0o600 }); if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.old'); fs.renameSync(this.file + '.new', this.file);
  }
  need() { if (this.why) throw new Error(this.why); if (!this.key) throw new Error('your passwords are locked'); }
  state() { return { state: this.why ? 'off' : this.key ? 'open' : 'locked', lock: this.head.lock === 'password' ? 'password' : 'windows', count: this.box.logins.length, codes: this.box.codes.length, sites: [...new Set(this.box.logins.map(l => l.site))], hello: false, why: this.why, broken: !!this.broken, bare: !!this.bare }; }
  fresh() { if (!this.broken) return; const to = this.file + '.unreadable-' + Date.now(); fs.renameSync(this.file, to); fs.rmSync(this.file + '.old', { force: true }); this.broken = false; this.load(); }
  lock() { if (this.head.lock !== 'password') return; this.key = null; this.box = { logins: [], codes: [], never: [] }; this.dropped = null; }
  async unlock(pass) {
    if (this.why) throw new Error(this.why); if (this.head.lock !== 'password' || this.key) return; const k = await scrypt(String(pass || '').normalize('NFKC'), raw(this.head.salt), 32, COST);
    try { this.key = unseal(this.head.key, k); } catch { throw new Error('That isn’t it. Try again.'); } try { this.fill(); } catch { this.key = null; throw new Error('That’s right, but the file is damaged.'); }
  }
  /** Set a main password, or take it off with an empty one. The key is made new, so an old copy of the file is no way around it. */
  async password(pass) {
    if (this.bare && pass?.length >= 10) { this.bare = false; this.why = null; this.key = crypto.randomBytes(32); } this.need(); if (pass && pass.length < 10) throw new Error('At least ten letters, please'); if (!pass && !this.chain.ok()) throw new Error('This computer has no keychain, so the main password has to stay'); const was = [this.head, this.key]; const key = crypto.randomBytes(32), head = { lock: pass ? 'password' : 'keychain' };
    if (pass) { const salt = crypto.randomBytes(16); head.salt = b64(salt); head.key = seal(key, await scrypt(pass.normalize('NFKC'), salt, 32, COST)); }
    this.need(); [this.head, this.key] = [head, key]; try { this.save(); } catch (e) { [this.head, this.key] = was; throw e; } fs.rmSync(this.file + '.old', { force: true });
  }
  // ── passwords ──
  list() { this.need(); const n = {}; for (const l of this.box.logins) n[l.pass] = (n[l.pass] || 0) + 1; return this.box.logins.map(l => ({ id: l.id, site: l.site, user: l.user, at: l.at, weak: weak(l), again: n[l.pass] > 1, leaked: !!l.leaked })).sort((a, b) => a.site.localeCompare(b.site) || a.user.localeCompare(b.user)); }
  get(id) { this.need(); const l = this.box.logins.find(x => x.id === id); if (!l) throw new Error('That one isn’t here any more'); return l; }
  for(site) { return this.key && site ? this.box.logins.filter(l => l.site === site).sort((a, b) => b.at - a.at) : []; }
  used(l) { l.at = Date.now(); try { this.save(); } catch { /* only the order they're offered in */ } }
  put(id, where, user, pass) {
    this.need(); const site = siteOf(where); user ||= ''; if (!site || !/^(localhost|[\w-]+(\.[\w-]+)+|\[[0-9a-f:]+\])$/.test(site)) throw new Error('That doesn’t look like a site. Something like example.com');
    let l = id ? this.get(id) : this.box.logins.find(x => x.site === site && x.user.toLowerCase() === user.toLowerCase()); if (!pass && !l) throw new Error('There’s no password to keep'); if (!l) this.box.logins.push(l = { id: crypto.randomBytes(6).toString('hex') });
    l.site = site; l.user = user; if (pass && pass !== l.pass) { l.pass = pass; l.leaked = false; } l.at = Date.now(); this.save();
  }
  drop(id) { const l = this.get(id); this.box.logins = this.box.logins.filter(x => x !== l); this.dropped = l; this.save(); }
  undrop() { this.need(); if (this.dropped) { this.box.logins.push(this.dropped); this.dropped = null; this.save(); } }
  offer(site, user, pass) {
    if (this.why || this.box.never.includes(site)) return null; const mine = this.for(site), same = mine.find(l => l.user.toLowerCase() === user.toLowerCase()) || (!user && mine.length === 1 ? mine[0] : null); if (same?.pass === pass || !user && mine.some(l => l.pass === pass)) { if (same) this.used(same); return null; }
    for (const [k, a] of this.asks) if (a.site === site || Date.now() - a.at > 6e5) this.asks.delete(k); const ask = 'a' + ++this.n; this.asks.set(ask, { id: same?.id, site, user: same ? same.user : user, pass, at: Date.now() }); return { ask, kind: same ? 'changed' : 'new', site, user: same ? same.user : user };
  }
  keep(ask) { this.need(); const l = this.asks.get(ask); if (!l) throw new Error('That was too long ago. Sign in again and I’ll ask once more'); this.put(this.box.logins.some(x => x.id === l.id) ? l.id : null, l.site, l.user, l.pass); this.asks.delete(ask); }
  forget(ask) { this.asks.delete(ask); }
  never(ask) { const l = this.asks.get(ask); this.asks.delete(ask); if (l && this.key) { this.box.never.push(l.site); this.save(); } }
  import(file) {
    this.need(); const rows = csv(fs.readFileSync(file, 'utf8')); if (rows.length < 2) throw new Error('There’s nothing in that file I can read'); const top = rows[0].map(c => c.trim().replace(/^\uFEFF/, '').toLowerCase()), at = (...n) => top.findIndex(c => n.includes(c)), u = at('url', 'website', 'login_uri', 'hostname'), n = at('username', 'login_username', 'user', 'login', 'email'), p = at('password', 'login_password');
    if (u < 0 || p < 0) throw new Error('That doesn’t look like a file of passwords. It should start with a line that says url, username, password'); let added = 0, same = 0;
    for (const r of rows.slice(1, 20001)) { const site = siteOf(r[u] || ''), pass = r[p], user = r[n] || ''; if (!site || !pass || /^android:/.test(r[u])) continue; if (this.box.logins.some(l => l.site === site && l.user.toLowerCase() === user.toLowerCase())) { same++; continue; } this.box.logins.push({ id: crypto.randomBytes(6).toString('hex'), site, user, pass, at: Date.now() }); added++; }
    if (added) this.save(); this.from = file; return { added, same, name: path.basename(file) };
  }
  /** Logins from somewhere else of ours: the ones that aren't here yet. */
  take(l) { this.need(); let n = 0; for (const x of l) { const site = siteOf(x.site || ''), user = String(x.user || ''); if (!site || !x.pass || this.box.logins.some(y => y.site === site && y.user.toLowerCase() === user.toLowerCase())) continue; this.box.logins.push({ id: crypto.randomBytes(6).toString('hex'), site, user, pass: String(x.pass), at: x.at || Date.now() }); n++; } if (n) this.save(); return n; }
  shred() { const f = this.from; this.from = null; if (f && fs.existsSync(f)) { fs.writeFileSync(f, Buffer.alloc(fs.statSync(f).size)); fs.rmSync(f); } }
  /** It hears five letters of a scrambled code, which hundreds of passwords share. The matching happens here. */
  async leaks(get) {
    this.need(); const sum = l => crypto.createHash('sha1').update(l.pass).digest('hex').toUpperCase(), lists = {};
    for (const five of new Set(this.box.logins.map(l => sum(l).slice(0, 5)))) { const r = await get('https://api.pwnedpasswords.com/range/' + five).catch(() => null); if (!r) throw new Error('I couldn’t reach haveibeenpwned.com. Try again in a while'); lists[five] = new Set(r.split('\n').map(x => x.trim().split(':')).filter(x => x[1] && x[1] !== '0').map(x => x[0])); }
    this.need(); for (const l of this.box.logins) { const s = sum(l); if (lists[s.slice(0, 5)]) l.leaked = lists[s.slice(0, 5)].has(s.slice(5)); } this.save(); return this.box.logins.filter(l => l.leaked).length;
  }
  // ── codes ──
  codes(now = Date.now()) { this.need(); return this.box.codes.map(c => ({ id: c.id, name: c.name, issuer: c.issuer, code: code(c, now), period: c.period, left: c.period - Math.floor(now / 1000) % c.period })); }
  addCode(text, name, issuer) { this.need(); const c = parse(text, name, issuer); if (this.box.codes.some(x => x.secret === c.secret)) throw new Error('You have that one already'); c.id = crypto.randomBytes(6).toString('hex'); this.box.codes.push(c); this.save(); return { id: c.id, name: c.name, issuer: c.issuer }; }
  nameCode(id, name, issuer) { this.need(); const c = this.box.codes.find(x => x.id === id); if (c) { c.name = String(name || '').slice(0, 80); c.issuer = String(issuer || '').slice(0, 60); this.save(); } }
  dropCode(id) { this.need(); const c = this.box.codes.find(x => x.id === id); this.box.codes = this.box.codes.filter(x => x !== c); this.droppedCode = c; this.save(); }
  undropCode() { this.need(); if (this.droppedCode) { this.box.codes.push(this.droppedCode); this.droppedCode = null; this.save(); } }
}
const weak = ({ pass: p, user }) => { const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(p)).length, low = p.toLowerCase(); return p.length < 8 || p.length < 12 && kinds < 3 || new Set(p).size < 5 || /password|qwerty|12345|letmein|iloveyou|abc123/.test(low) || user.length > 3 && low.includes(user.toLowerCase().split('@')[0]); };
function csv(s) { const rows = []; let row = [], b = '', q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { b += '"'; i++; } else q = false; } else b += c; } else if (c === '"' && !b) q = true; else if (c === ',') { row.push(b); b = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(b); b = ''; if (row.length > 1 || row[0]) rows.push(row); row = []; } else b += c; } if (b || row.length) { row.push(b); rows.push(row); } return rows; }
module.exports = { Vault, siteOf, code, parse, base32 };
