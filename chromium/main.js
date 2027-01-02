// Nerdium, on its own Chromium. The interface and everything Nerdium knows is in ui/, shared with Nerdium Lite. This side only
// does what a page can't: hold the window, hold the tabs, and read and write Nerdium's own few files. It answers the same
// questions as windows/Window.cs.
//
// Pages can't talk to Nerdium. They have no preload, no Node, and a sandbox each. Nerdium asks, in a world of its own that the
// page's scripts can't see, and treats whatever comes back as plain words.
const { app, BaseWindow, WebContentsView, session, ipcMain, protocol, net, dialog, shell, clipboard, nativeTheme, nativeImage, safeStorage, Menu } = require('electron');
const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), F = require('./files'), { Vault, siteOf } = require('./vault'), lite = require('./lite');

const TEST = process.env.NERDIUM_RUN, WIN = process.platform === 'win32', UI = [path.join(__dirname, 'ui'), path.join(__dirname, '..', 'ui')].find(d => fs.existsSync(path.join(d, 'index.html'))), VERSION = (() => { for (const d of [__dirname, path.join(__dirname, '..')]) try { return fs.readFileSync(path.join(d, 'VERSION'), 'utf8').trim(); } catch { /* the other one */ } return '0'; })();
const BARE = process.argv.includes('--bare') || !WIN && !process.argv.includes('--full') && process.env.NERDIUM_BARE !== '0', LOGIN = fs.readFileSync(path.join(UI, 'login.js'), 'utf8'), HERE = 'nerdium://ui/', WORLD = 7;

F.begin(); app.setPath('userData', path.join(F.HOME, 'engine')); app.setName('Nerdium'); if (WIN) app.setAppUserModelId('dev.nerdium.browser');
{ // what Chromium is told before it starts: fewer background jobs, and private lookups if you chose them
  const s = (() => { try { return JSON.parse(F.read('settings.json')) || {}; } catch { return {}; } })(), dns = { cloudflare: 'https://cloudflare-dns.com/dns-query', quad9: 'https://dns.quad9.net/dns-query' }[s.dns];
  app.commandLine.appendSwitch('disable-background-networking'); app.commandLine.appendSwitch('disable-component-update'); app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess'); app.commandLine.appendSwitch('enable-smooth-scrolling');
  app.whenReady().then(() => { if (dns) app.configureHostResolver({ secureDnsMode: 'secure', secureDnsServers: [dns] }); });
}
protocol.registerSchemesAsPrivileged([{ scheme: 'nerdium', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const isPage = f => /\.(html?|xhtml|pdf|svg)$/i.test(f) && fs.existsSync(f);
/** Only web addresses, and pages or PDFs that are really on this computer. */
const addresses = args => args.flatMap(a => /^-/.test(a) ? [] : /^https?:\/\/./i.test(a) ? [a] : /^file:/i.test(a) ? (isPage(decodeURIComponent(new URL(a).pathname)) ? [a] : []) : isPage(a) && !a.endsWith('main.js') ? [pathToFileURL(path.resolve(a)).href] : []);

let win, ui, vault, active = null, full = false, shape = { cover: true }, paper = '#ffffff', keys = new Set(), inPage = false, secret = null, popups = 0, leaving = false, over = true;
let blocked = new Set(), allowed = new Set(), https = true, keep = true, perms = 0; const pages = new Map(), plain = new Set(), waiting = new Map(), names = new Map(), later = (ms, f) => setTimeout(f, ms);
const post = m => { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('on', m); };
const under = (host, set) => { for (;;) { if (set.has(host)) return true; const i = host.indexOf('.'); if (i < 0) return false; host = host.slice(i + 1); } };
const near = h => !h.includes('.') || h.includes(':') || /^[\d.]+$/.test(h) || /\.(localhost|test|local|internal|home\.arpa)$/i.test(h), host = u => { try { return new URL(u).hostname; } catch { return ''; } };
const results = u => /^https:\/\/(www\.google\.[a-z.]+\/(search|sorry)|duckduckgo\.com\/|www\.bing\.com\/search|search\.brave\.com\/|www\.ecosia\.org\/search|www\.startpage\.com\/)/.test(u);

// ── one tab that's awake ──
class Page {
  constructor(id, priv, options) {
    this.id = id; this.priv = priv; this.turn = 0; this.judged = 0; this.blocked = 0; this.asks = []; const ses = priv ? secretSession() : session.defaultSession;
    this.view = options?.webContents ? new WebContentsView({ webContents: options.webContents }) : new WebContentsView({ webPreferences: { ...(options?.webPreferences || {}), session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true, plugins: true, preload: undefined } });
    const c = this.c = this.view.webContents, say = (on, m = {}) => post({ ...m, on, id }); this.say = say; this.view.setBackgroundColor(paper); this.view.setVisible(false); win.contentView.addChildView(this.view, 0); pages.set(id, this); byContents.set(c.id, this);
    c.on('did-start-navigation', e => { if (!e.isMainFrame) return; if (e.isSameDocument) return; this.blocked = 0; this.failed = false; this.going = e.url; say('tab.start', { url: e.url }); });
    c.on('did-redirect-navigation', e => { if (e.isMainFrame) say('tab.start', { url: e.url, again: true }); });
    c.on('did-navigate', () => { this.turn++; this.failed = false; this.raised = null; this.where(); say('tab.shown'); this.signs(this.turn, 900, true); this.watch(this.turn); });
    c.on('did-navigate-in-page', (e, u, main) => { if (main) { this.where(); this.signs(this.turn, 900); } });
    c.on('dom-ready', () => say('tab.dom')); c.on('did-stop-loading', () => { if (!this.failed && c.getURL()) { this.where(); say('tab.done', { ok: true, status: 200, url: c.getURL() }); } });
    c.on('did-fail-load', (e, code, what, url, main) => { if (main) this.oops(code, url); });
    c.on('certificate-error', (e, url, err, cert, done, main) => { const h = host(url); if (trusted.has(h)) { e.preventDefault(); done(true); } else done(false); });
    c.on('page-title-updated', (e, t) => say('tab.title', { title: t })); c.on('page-favicon-updated', (e, l) => this.icon(l)); c.on('audio-state-changed', () => this.sound()); c.on('update-target-url', (e, u) => say('tab.hover', { text: u }));
    c.on('enter-html-full-screen', () => setFull(true)); c.on('leave-html-full-screen', () => setFull(false)); c.on('render-process-gone', () => say('tab.crash')); c.on('destroyed', () => { byContents.delete(c.id); if (pages.get(id) === this) say('tab.bye'); });
    c.on('found-in-page', (e, r) => say('tab.found', { n: r.matches, at: r.activeMatchOrdinal })); c.on('focus', () => { inPage = true; }); c.on('zoom-changed', (e, d) => this.zoom(c.getZoomFactor() * (d === 'in' ? 1.1 : 1 / 1.1)));
    c.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && key(k)) e.preventDefault(); }); c.on('context-menu', (e, m) => this.menu(m)); c.on('will-prevent-unload', e => e.preventDefault());
    c.on('will-navigate', e => { if (e.url.startsWith('nerdium:')) e.preventDefault(); });
    c.setWindowOpenHandler(({ url, disposition }) => {
      if (!/^(https?:|about:blank|blob:|$)/.test(url)) return { action: 'deny' }; const behind = disposition === 'background-tab';
      return { action: 'allow', outlivesOpener: true, createWindow: o => { const nid = `p${++popups}-${Date.now().toString(36)}`; post({ on: 'tab.opened', id: nid, from: id, behind, private: priv, url }); return new Page(nid, priv, o).c; } };
    });
  }
  where() { const h = this.c.navigationHistory; this.say('tab.url', { url: this.c.getURL(), back: h.canGoBack(), fwd: h.canGoForward() }); }
  sound() { this.say('tab.sound', { playing: this.c.isCurrentlyAudible(), muted: this.c.isAudioMuted() }); }
  zoom(z) { this.c.setZoomFactor(Math.max(.25, Math.min(5, z))); this.say('tab.zoom', { zoom: this.c.getZoomFactor() }); }
  go(url) { if (/^(https?|file|about|view-source|blob|data):/i.test(url)) this.c.loadURL(url).catch(() => {}); }
  oops(code, url) {
    if (code === -3) { if (!this.raised) this.say('tab.done', { ok: false, why: 'OperationCanceled', url }); return; } this.failed = true;
    if (this.raised && url.startsWith('https') && code !== -105 && code !== -106) return this.noHttps();
    const why = { '-105': 'HostNameNotResolved', '-106': 'Disconnected', '-102': 'CannotConnect', '-118': 'Timeout', '-7': 'Timeout', '-101': 'ConnectionReset', '-100': 'ConnectionReset', '-109': 'ServerUnreachable', '-310': 'RedirectFailed' }[code] || (code <= -200 && code > -220 ? 'BadCertificate' : 'Unknown'); this.raised = null;
    this.say('tab.shown', { error: true }); this.say('tab.done', { ok: false, why, url });
  }
  noHttps() { const url = this.raised; this.raised = null; if (url) { this.c.stop(); this.say('tab.nohttps', { url }); } }
  async icon(l) {
    try { const u = l.find(x => /^(https?|data):/.test(x)); if (!u) return; if (u.startsWith('data:')) return u.length < 2e4 && this.say('tab.icon', { icon: u }); const r = await this.c.session.fetch(u), type = (r.headers.get('content-type') || '').split(';')[0], b = Buffer.from(await r.arrayBuffer()); if (!r.ok || !b.length || b.length > 4e5) return;
      const im = nativeImage.createFromBuffer(b); if (!im.isEmpty()) this.say('tab.icon', { icon: (im.getSize().width > 32 ? im.resize({ width: 32, height: 32, quality: 'best' }) : im).toDataURL() }); else if (/svg|icon|png|gif|webp/.test(type) && b.length < 3e4) this.say('tab.icon', { icon: `data:${type};base64,${b.toString('base64')}` }); } catch { /* it keeps its letter */ }
  }
  /** Ask the page something, in Nerdium's own world. */
  async eval(code, hand = false) { for (let i = 0; ; i++) { const at = Date.now(); try { return await this.c.executeJavaScriptInIsolatedWorld(WORLD, [{ code }], hand); } catch (e) { if (hand || i === 3 || Date.now() - at > 400 || this.c.isDestroyed()) throw new Error(e?.message || 'the page said no'); } await new Promise(r => later(150, r)); } }
  // ── signing in ── (ui/login.js is the half that runs in the page)
  login(call) { return this.eval(`(() => {${LOGIN}\nreturn ${call}; })()`); }
  trusted() { try { const u = new URL(this.c.getURL()); return u.protocol === 'https:' || u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) ? siteOf(u.href) : null; } catch { return null; } }
  async signs(mine, wait, again) {
    await new Promise(r => later(wait, r)); if (mine !== this.turn || this.c.isDestroyed() || results(this.c.getURL())) return; const s = this.trusted(); if (!s) return;
    try { const l = await this.login('look()'); if (!l || mine !== this.turn) return; const have = vault.for(s); if (l.has || l.name && have.length) this.say('tab.login', { users: have.map(x => ({ id: x.id, user: x.user })), fresh: l.fresh }); else if (l.code) this.say('tab.code'); else if (again) this.signs(mine, 1700); } catch { /* the page went somewhere else */ }
  }
  async watch(mine) {
    if (this.priv || results(this.c.getURL())) return; await new Promise(r => later(400, r));
    try {
      while (mine === this.turn && !this.c.isDestroyed() && keep && this.trusted()) {
        const g = await this.login('watch()'); if (!g) return; const s = siteOf(g.host); if (!s) return; let user = (g.user || '').trim(); const was = names.get(s);
        if (!g.pass) { if (user) names.set(s, [Date.now(), user]); } else { if (!user && was && Date.now() - was[0] < 6e5) user = was[1]; this.judge(s, user, g.pass, this.c.getURL(), 0, ++this.judged); } await new Promise(r => later(600, r));
      }
    } catch { /* the page went somewhere else */ }
  }
  /** Did it work? If there's still a password box in the same place after a while, it probably didn't, and it isn't worth keeping. */
  async judge(s, user, pass, at, tries, mine) {
    await new Promise(r => later(1500, r)); if (this.c.isDestroyed() || !keep || mine !== this.judged) return; let still = false; const a = new URL(at), b = (() => { try { return new URL(this.c.getURL()); } catch { return a; } })(); if (a.host === b.host && a.pathname === b.pathname) try { still = (await this.login('look()'))?.has; } catch { /* moving on, then */ }
    if (still) { if (tries < 5) this.judge(s, user, pass, at, tries + 1, mine); return; } if (mine !== this.judged) return; const ask = vault.offer(s, user, pass); if (ask) post({ ...ask, on: 'vault.ask', id: this.id });
  }
  fillIn(l) { if (this.trusted() !== l.site) throw new Error(`That password is for ${l.site}, and this isn’t it`); return this.login(`fill(${JSON.stringify(l.site)},${JSON.stringify(l.user)},${JSON.stringify(l.pass)})`); }
  menu(m) {
    const t = [], add = (label, click, more = {}) => t.push({ label, click, ...more }), line = () => t.length && t.at(-1).type !== 'separator' && t.push({ type: 'separator' }), cut = (s, n = 28) => s.length > n ? s.slice(0, n - 1) + '…' : s, e = m.editFlags;
    if (/^https?:/.test(m.linkURL)) { add('Open in a new tab', () => this.say('menu.open', { url: m.linkURL })); if (!this.priv) add('Open in a private tab', () => this.say('menu.open', { url: m.linkURL, private: true })); add('Copy the link', () => clipboard.writeText(m.linkURL)); line(); }
    if (m.mediaType === 'image') { add('Save the picture', () => this.c.downloadURL(m.srcURL)); add('Copy the picture', () => this.c.copyImageAt(m.x, m.y)); line(); }
    if (m.misspelledWord) { for (const w of m.dictionarySuggestions.slice(0, 4)) add(w, () => this.c.replaceMisspelling(w)); line(); }
    if (m.isEditable) { add('Undo', () => this.c.undo(), { enabled: e.canUndo }); add('Cut', () => this.c.cut(), { enabled: e.canCut }); add('Copy', () => this.c.copy(), { enabled: e.canCopy }); add('Paste', () => this.c.paste(), { enabled: e.canPaste }); } else if (m.selectionText.trim()) { add('Copy', () => this.c.copy()); add(`Look up “${cut(m.selectionText.trim().replace(/\s+/g, ' '))}”`, () => this.say('menu.search', { text: m.selectionText })); }
    if (!t.length) { const h = this.c.navigationHistory; add('Back', () => h.goBack(), { enabled: h.canGoBack() }); add('Forward', () => h.goForward(), { enabled: h.canGoForward() }); add('Load again', () => this.c.reload()); line(); if (!BARE) { add('The gist', () => this.say('menu.job', { job: 'gist' })); add('Remove something from this page', () => this.say('menu.job', { job: 'zap' })); } add('Print…', () => this.c.print()); } line(); add('Inspect', () => this.c.inspectElement(m.x, m.y)); Menu.buildFromTemplate(t).popup({ window: win });
  }
  close() { pages.delete(this.id); this.turn++; for (const k of this.asks) { waiting.get(k)?.(false); waiting.delete(k); } win.contentView.removeChildView(this.view); if (!this.c.isDestroyed()) this.c.close(); }
}
const byContents = new Map(), trusted = new Set();
function secretSession() { if (!secret) { secret = session.fromPartition('private-' + Date.now()); careful(secret); } return secret; }

// ── being careful: the same rules for every page ──
function careful(ses) {
  // it says what it is: Chromium, by its version, and Nerdium
  ses.setUserAgent(ses.getUserAgent().replace(/ (Electron|nerdium)\/\S+/gi, '') + ` Nerdium/${VERSION}`);
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, done) => {
    const p = byContents.get(d.webContentsId), h = host(d.url); if (!p) return done({});
    if (d.resourceType === 'mainFrame') {
      if (https && d.url.startsWith('http:') && !near(h) && !plain.has(h)) { if (p.raised && host(p.raised) === h && Date.now() - p.raisedAt < 15000) { later(1, () => p.noHttps()); return done({ cancel: true }); } p.raised = d.url; p.raisedAt = Date.now(); const mine = d.url; later(6000, () => { if (p.raised === mine && !p.c.isDestroyed()) p.noHttps(); }); return done({ redirectURL: 'https' + d.url.slice(4) }); } return done({});
    }
    if (blocked.size && under(h, blocked)) { const at = host(p.c.getURL()); if (!under(at, allowed) && !under(at, blocked)) { p.blocked++; if (!p.telling) { p.telling = true; later(400, () => { p.telling = false; p.say('tab.blocked', { n: p.blocked }); }); } return done({ cancel: true }); } } done({});
  });
  const KIND = { media: null, geolocation: 'Geolocation', notifications: 'Notifications', 'clipboard-read': 'ClipboardRead', midiSysex: 'MidiSystemExclusiveMessages', 'window-management': 'WindowManagement' }, quietly = ['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'storage-access', 'top-level-storage-access'];
  ses.setPermissionRequestHandler((c, what, done, d) => { const p = byContents.get(c?.id); if (!p) return done(false); if (quietly.includes(what)) return done(true); const t = d.mediaTypes || [], kind = what === 'media' ? t.includes('video') ? t.includes('audio') ? 'CameraMicrophone' : 'Camera' : 'Microphone' : KIND[what]; if (!kind) return done(false); const k = 'm' + ++perms; waiting.set(k, done); p.asks.push(k); p.say('tab.perm', { perm: k, kind, url: d.requestingUrl || c.getURL() }); });
  ses.setPermissionCheckHandler((c, what) => quietly.includes(what)); ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (e, item, c) => fetchIt(item, byContents.get(c?.id)));
}
// ── things Nerdium is fetching ──
const dl = { all: new Map(), n: 0, run: Date.now().toString(36), ask: false, folder: '' };
function fetchIt(item, p) {
  const id = `${dl.run}-${++dl.n}`, name = path.basename(item.getFilename().replace(/[\/\\\0]/g, '_')) || 'download', dir = TEST ? path.join(F.HOME, 'downloads') : dl.folder && fs.existsSync(dl.folder) ? dl.folder : app.getPath('downloads'); fs.mkdirSync(dir, { recursive: true });
  let to = path.join(dir, name); const x = path.parse(name); for (let i = 1; fs.existsSync(to); i++) to = path.join(dir, `${x.name} (${i})${x.ext}`); if (dl.ask && !TEST) { const r = dialog.showSaveDialogSync(win, { defaultPath: to }); if (!r) return item.cancel(); to = r; } item.setSavePath(to); dl.all.set(id, item); let told = 0;
  const tell = (state, why) => post({ on: 'dl', dl: id, tab: p?.id, name: path.basename(to), path: to, url: p?.priv ? null : item.getURL(), private: !!p?.priv, got: item.getReceivedBytes(), size: item.getTotalBytes(), state, why }); tell('InProgress');
  item.on('updated', () => { if (Date.now() - told > 400) { told = Date.now(); tell('InProgress'); } }); item.once('done', (e, s) => { dl.all.delete(id); tell(s === 'completed' ? 'Completed' : 'Interrupted', s === 'cancelled' ? 'UserCanceled' : s === 'completed' ? null : 'NetworkFailed'); });
}

// ── shape ── Pages sit above the interface. When a menu opens, the interface comes to the front, see-through where the page is.
function arrange() {
  if (!win) return; const [w, h] = win.getContentSize(), s = shape; ui.setBounds({ x: 0, y: 0, width: w, height: h }); ui.setVisible(!full);
  const r = full ? { x: 0, y: 0, width: w, height: h } : { x: Math.round(s.l || 0), y: Math.round(s.t || 0), width: Math.max(1, Math.round(w - (s.l || 0) - (s.r || 0))), height: Math.max(1, Math.round(h - (s.t || 0) - (s.b || 0))) };
  const front = !full && (s.cover || (s.pops || []).length > 0); for (const p of pages.values()) { const on = p === active; if (on) p.view.setBounds(r); p.view.setVisible(on && !(s.cover && !full)); }
  if (front !== over) { over = front; win.contentView.addChildView(ui, front ? undefined : 0); }
}
function setFull(on) { if (on === full) return; full = on; win.setFullScreen(on); arrange(); post({ on: 'full', full: on }); if (active) active.c.focus(); }
function key(k) {
  const n = { Tab: 'tab', Escape: 'escape', ' ': 'space', '+': '=', PageUp: 'pageup', PageDown: 'pagedown', Delete: 'delete' }[k.key] || k.key.toLowerCase(), combo = (k.control || k.meta ? 'ctrl+' : '') + (k.alt ? 'alt+' : '') + (k.shift && k.key !== '+' ? 'shift+' : '') + n;
  if (n === 'escape') { if (full && !active?.c.isDestroyed()) { setFull(false); return true; } if (keys.has('escape')) post({ on: 'key', key: 'escape' }); return false; }
  if (combo === 'alt+arrowleft') { active?.c.navigationHistory.goBack(); return true; } if (combo === 'alt+arrowright') { active?.c.navigationHistory.goForward(); return true; } if (combo === 'f12') { active?.c.toggleDevTools(); return true; } if (!keys.has(combo)) return false; post({ on: 'key', key: combo }); return true;
}
const get = m => { const p = pages.get(m.id); if (!p || p.c.isDestroyed()) throw new Error('that tab is asleep'); return p; };
const web = async (url, o = {}) => { const r = await net.fetch(url, { ...o, headers: { 'User-Agent': 'Nerdium', ...(o.headers || {}) } }); if (!r.ok) throw Object.assign(new Error('it said ' + r.status), { status: r.status }); return r.text(); };

/** Everything the interface can ask for. If it isn't in this list, it can't be done. */
const DO = {
  hello: () => ({ os: WIN ? 'windows' : 'linux', edition: 'chromium', bare: BARE, layered: true, version: VERSION, dark: nativeTheme.shouldUseDarkColors, urls: addresses(process.argv.slice(1)), max: win.isMaximized(), engine: process.versions.chrome }),
  'file.read': m => F.read(m.name), 'file.write': m => F.write(m.name, m.text), 'file.append': m => F.append(m.name, m.text), 'file.drop': m => F.drop(m.name), 'file.grep': m => F.grep(m.name, m.words),
  keys: m => { keys = new Set(m.keys); }, guard: m => { blocked = new Set(m.hosts); allowed = new Set(m.allow); }, safety: m => { https = !!m.https; keep = !!m.keep; }, 'perm.answer': m => { waiting.get(m.perm)?.(!!m.yes); waiting.delete(m.perm); },
  'site.forget': async m => { const s = get(m).c.session, h = String(m.host || ''); if (!h) return; for (const c of await s.cookies.get({})) { const d = c.domain.replace(/^\./, ''); if (d === h || d.endsWith('.' + h) || h.endsWith('.' + d)) await s.cookies.remove(`http${c.secure ? 's' : ''}://${d}${c.path}`, c.name); } for (const o of ['https://' + h, 'https://www.' + h, 'http://' + h]) await s.clearStorageData({ origin: o }); },
  accounts: async () => { const c = session.defaultSession.cookies, has = async (url, name, v) => (await c.get({ url, name })).some(x => !v || x.value === v); return { google: await has('https://accounts.google.com/', 'SID'), github: await has('https://github.com/', 'logged_in', 'yes') }; },
  'vault.state': () => vault.state(), 'vault.list': () => vault.list(), 'vault.see': m => vault.get(m.login).pass, 'vault.copy': m => secretCopy(vault.get(m.login).pass), 'vault.fill': async m => { const l = vault.get(m.login), ok = await get(m).fillIn(l); if (ok) vault.used(l); return ok; }, 'vault.use': m => { const p = get(m), s = p.trusted(); if (!s) throw new Error('Not on a page without a private connection'); return p.login(`use(${JSON.stringify(s)},${JSON.stringify(String(m.pass || ''))})`); },
  'vault.keep': m => vault.keep(m.ask), 'vault.forget': m => vault.forget(m.ask), 'vault.never': m => vault.never(m.ask), 'vault.put': m => vault.put(m.login, m.site, m.user, m.pass), 'vault.drop': m => vault.drop(m.login), 'vault.undrop': () => vault.undrop(), 'vault.lock': () => vault.lock(), 'vault.unlock': m => vault.unlock(m.pass), 'vault.password': m => vault.password(m.pass), 'vault.fresh': () => vault.fresh(), 'vault.shred': () => vault.shred(), 'vault.leaks': () => vault.leaks(web),
  'vault.lite': m => { const there = WIN && !TEST && fs.existsSync(F.LITE); return m.go && there ? vault.take(lite.open(F.LITE)) : there; },
  'vault.import': async () => { const r = await dialog.showOpenDialog(win, { title: 'Choose the file of passwords', filters: [{ name: 'Passwords from a browser', extensions: ['csv'] }] }); return r.canceled ? null : vault.import(r.filePaths[0]); },
  'codes.list': () => vault.codes(), 'codes.add': m => vault.addCode(m.text, m.name, m.issuer), 'codes.name': m => vault.nameCode(m.code, m.name, m.issuer), 'codes.drop': m => vault.dropCode(m.code), 'codes.undrop': () => vault.undropCode(),
  'codes.fill': m => { const p = get(m), c = vault.codes().find(x => x.id === m.code); if (!p.trusted()) throw new Error('Not on a page without a private connection'); if (!c) throw new Error('That one isn’t here any more'); return p.login(`code(${JSON.stringify(c.code)})`); }, 'codes.shot': async m => (await get(m).c.capturePage()).toDataURL(),
  reach: () => ({ os: WIN ? 'windows' : 'linux', desktop: WIN && fs.existsSync(path.join(app.getPath('desktop'), 'Nerdium.lnk')), taskbar: false, usual: app.isDefaultProtocolClient('https') }), 'reach.desktop': () => { if (WIN) shell.writeShortcutLink(path.join(app.getPath('desktop'), 'Nerdium.lnk'), { target: process.execPath, appUserModelId: 'dev.nerdium.browser' }); },
  'look.icon': m => { const im = nativeImage.createFromDataURL(String(m.icon)); if (!im.isEmpty()) win.setIcon(im); }, paint: m => { paper = m.paper || paper; nativeTheme.themeSource = { dark: 'dark', light: 'light' }[m.look] || 'system'; for (const p of pages.values()) p.view.setBackgroundColor(paper); win.setBackgroundColor(paper); }, layout: m => { shape = m; arrange(); },
  'tab.new': m => { const p = new Page(m.id, !!m.private); if (m.url) p.go(m.url); }, 'tab.show': m => { active = m.id ? get(m) : null; arrange(); }, 'tab.close': m => { const p = pages.get(m.id); if (!p) return false; if (active === p) active = null; p.close(); if (![...pages.values()].some(x => x.priv)) { secret?.clearStorageData(); secret = null; } return true; },
  'tab.go': m => get(m).go(m.url), 'tab.plain': m => { plain.add(host(m.url)); const p = get(m); p.raised = null; p.go(m.url); }, 'tab.trust': m => { trusted.add(host(m.url)); get(m).go(m.url); }, 'tab.back': m => get(m).c.navigationHistory.goBack(), 'tab.fwd': m => get(m).c.navigationHistory.goForward(), 'tab.reload': m => m.hard ? get(m).c.reloadIgnoringCache() : get(m).c.reload(), 'tab.stop': m => get(m).c.stop(),
  'tab.zoom': m => get(m).zoom(+m.zoom || 1), 'tab.mute': m => { const p = get(m); p.c.setAudioMuted(!!m.yes); p.sound(); }, 'tab.find': m => { const c = get(m).c; if (!m.text) c.stopFindInPage('clearSelection'); else c.findInPage(m.text, { forward: !m.back, findNext: !m.again }); }, 'tab.eval': m => get(m).eval(m.code, !!m.hand), 'tab.rest': () => true,
  'tab.past': m => { const h = get(m).c.navigationHistory; return { entries: h.getAllEntries(), currentIndex: h.getActiveIndex() }; }, 'tab.print': m => get(m).c.print(), 'tab.tools': m => get(m).c.openDevTools(), focus: m => { inPage = !!(m.page && active); (inPage ? active.c : ui.webContents).focus(); },
  'win.min': () => win.minimize(), 'win.max': () => win.isMaximized() ? win.unmaximize() : win.maximize(), 'win.close': () => win.close(), 'win.quit': () => { leaving = true; win.close(); }, 'win.full': m => { if (active || m.off) setFull(!m.off && !full); }, 'win.drag': () => {}, 'win.size': () => {}, 'win.title': m => win.setTitle(m.title || 'Nerdium'),
  'dl.set': m => { dl.ask = !!m.ask; dl.folder = m.folder || ''; }, 'dl.pick': async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] }); return r.canceled ? null : r.filePaths[0]; }, dl: m => { if (m.what === 'stop') dl.all.get(m.dl)?.cancel(); else if (m.path && fs.existsSync(m.path)) m.what === 'folder' ? shell.showItemInFolder(m.path) : shell.openPath(m.path); },
  memory: () => { let all = 0; const kinds = {}; for (const p of app.getAppMetrics()) { const b = (WIN ? p.memory.privateBytes : p.memory.workingSetSize) * 1024; all += b; kinds[p.type] = (kinds[p.type] || 0) + b; } return { all, tabs: {}, kinds }; },
  clear: async m => { const s = session.defaultSession, w = m.what || []; if (w.includes('cookies')) await s.clearStorageData(); if (w.includes('cache')) await s.clearCache(); }, others: () => F.others(), 'others.take': m => F.theirBookmarks(m.who), default: () => { for (const x of ['http', 'https']) app.setAsDefaultProtocolClient(x); if (WIN) shell.openExternal('ms-settings:defaultapps'); }, copy: m => { if (m.text) clipboard.writeText(String(m.text)); },
  'cloud.where': async () => (await web('https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/cloud/address.txt')).trim().replace(/^(?!https:).*$/s, ''), outside: m => { if (/^https:\/\//.test(m.url)) shell.openExternal(m.url); }, 'net.cloud': m => cloud(m), 'update.look': () => updates(true), 'update.now': () => { leaving = true; updater?.quitAndInstall(true, true); },
};
function secretCopy(text) { clipboard.writeText(text); later(40000, () => { if (clipboard.readText() === text) clipboard.clear(); }); return true; }
/** The interface can't reach the internet by itself. This is its one way to Nerdium Cloud, and to nowhere else. */
async function cloud(m) { const u = new URL(String(m.path), String(m.base)); if (u.origin !== new URL(m.base).origin || u.protocol !== 'https:' && !near(u.hostname) || !u.pathname.startsWith('/v1/')) throw new Error('that isn’t Nerdium Cloud'); const r = await net.fetch(u.href, { method: m.method || 'GET', headers: { 'Content-Type': 'application/json', ...(m.token ? { Authorization: 'Bearer ' + m.token } : {}) }, body: m.body ? JSON.stringify(m.body) : undefined }), t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch { /* not ours, then */ } return { status: r.status, body: j }; }

// ── keeping up to date ── (Windows: the installer's own way, checked against the sum that's published with it. Linux: get.sh)
let updater = null;
async function updates(asked) {
  if (!WIN || !app.isPackaged) { if (!asked) return null; const now = (await web('https://raw.githubusercontent.com/dpatel7-dev/nerdium/main/VERSION')).trim(); return { now: VERSION, next: now, newer: newer(now, VERSION), how: WIN ? 'none' : 'line' }; }
  if (!updater) { updater = require('electron-updater').autoUpdater; updater.autoDownload = true; updater.on('update-downloaded', i => post({ on: 'update', version: i.version })); updater.on('error', () => {}); } const r = await updater.checkForUpdates(); return { now: VERSION, next: r?.updateInfo?.version, newer: !!r?.isUpdateAvailable, how: 'self' };
}
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

// ── off we go ──
if (!process.env.NERDIUM_HOME && !app.requestSingleInstanceLock()) app.quit(); else {
  app.on('second-instance', (e, args) => { if (win.isMinimized()) win.restore(); win.focus(); const urls = addresses(args.slice(1)); if (urls.length) post({ on: 'open', urls }); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
    const own = session.fromPartition('nerdium-ui'); own.protocol.handle('nerdium', r => { const f = path.normalize(path.join(UI, decodeURIComponent(new URL(r.url).pathname))); if (!f.startsWith(UI + path.sep) || !fs.existsSync(f)) return new Response('', { status: 404 }); return new Response(fs.readFileSync(f), { headers: { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' } }); }); own.setPermissionRequestHandler((c, w, done) => done(false));
    careful(session.defaultSession); const chain = TEST ? { ok: () => true, seal: s => Buffer.from(s), open: b => b.toString() } : { ok: () => safeStorage.isEncryptionAvailable() && (WIN || safeStorage.getSelectedStorageBackend() !== 'basic_text'), seal: s => safeStorage.encryptString(s), open: b => safeStorage.decryptString(b) }; vault = new Vault(F.DATA, chain);
    const at = (() => { try { return JSON.parse(F.read('window.json')) || {}; } catch { return {}; } })(); win = new BaseWindow({ width: at.w || 1280, height: at.h || 860, ...(at.x === undefined ? {} : { x: at.x, y: at.y }), minWidth: 520, minHeight: 400, frame: false, title: 'Nerdium', backgroundColor: '#9fcbe6', icon: path.join(__dirname, 'build', 'icon.ico'), show: !TEST || true }); if (at.max) win.maximize();
    ui = new WebContentsView({ webPreferences: { session: own, preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true, backgroundThrottling: true } }); ui.setBackgroundColor('#00000000'); win.contentView.addChildView(ui); const c = ui.webContents;
    c.on('will-navigate', e => { if (!e.url.startsWith(HERE)) e.preventDefault(); }); c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('focus', () => { inPage = false; }); c.on('render-process-gone', () => { for (const p of [...pages.values()]) p.close(); active = null; c.reload(); });
    ipcMain.on('do', async (e, text) => { if (e.sender !== c || !e.senderFrame?.url.startsWith(HERE)) return; const m = JSON.parse(text); try { const f = Object.hasOwn(DO, m.do) && DO[m.do]; if (!f) throw new Error('Nerdium doesn’t know how to ' + m.do); const ok = await f(m); if (m.n !== undefined) post({ re: m.n, ok: ok ?? null }); } catch (x) { if (m.n !== undefined) post({ re: m.n, err: x.message || 'it didn’t work' }); } });
    for (const ev of ['resize', 'maximize', 'unmaximize', 'restore']) win.on(ev, () => { arrange(); post({ on: 'win', max: win.isMaximized(), min: win.isMinimized() }); }); win.on('leave-full-screen', () => setFull(false)); win.on('focus', () => { post({ on: 'focus', yes: true }); later(1, () => (inPage && active && !active.c.isDestroyed() ? active.c : c).focus()); }); win.on('blur', () => post({ on: 'focus', yes: false })); nativeTheme.on('updated', () => post({ on: 'look', dark: nativeTheme.shouldUseDarkColors }));
    win.on('close', e => { if (!leaving && !c.isCrashed()) { e.preventDefault(); post({ on: 'bye', fetching: dl.all.size > 0 }); return; } const b = win.getNormalBounds(); try { F.write('window.json', JSON.stringify({ x: b.x, y: b.y, w: b.width, h: b.height, max: win.isMaximized() })); } catch { /* next time */ } }); win.on('closed', () => app.quit());
    c.loadURL(HERE + 'index.html'); arrange(); later(20000, () => updates().catch(() => {})); setInterval(() => updates().catch(() => {}), 6 * 36e5);
    if (TEST) { c.on('console-message', e => { if (e.level === 'error') console.log('  ui:', e.message); }); later(3000, async () => { let t; try { t = await c.executeJavaScript(fs.readFileSync(TEST, 'utf8'), true); } catch (e) { t = 'broke: ' + (e.stack || e); } console.log('  ' + t); if (process.env.NERDIUM_OUT) fs.writeFileSync(process.env.NERDIUM_OUT, t); app.exit(/^(\d+) of \1 passed/.test(t) ? 0 : 1); }); }
  });
}
