// Runs inside pages, in a world of its own that the page's scripts can't see, and only for signing in: it notices when
// there's a place to sign in, what you typed when you sent it, and puts a saved name and password in when you ask.
// The program behind reads this file and adds one line to the end, such as "return look();". Nothing here is shared with
// the interface, and the interface never sees what comes back.
const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.disabled && !e.readOnly;
const all = s => { const out = [], walk = r => { out.push(...r.querySelectorAll(s)); for (const e of r.querySelectorAll('*')) if (e.shadowRoot) walk(e.shadowRoot); }; walk(document); return out; };
const secrets = () => all('input[type=password]').filter(e => seen(e) && !/^cc-|one-time-code/.test(e.autocomplete || '') && !/\b(cvv|cvc|otp|pin)\b/i.test(e.name + ' ' + e.id));
const NAMEY = /user|login|log_in|e-?mail|account|identifier|\bid\b|phone/i;
/** The box for your name: the last one before the password that looks like it, or the only one that says what it is. */
function who(pass) {
  const l = all('input').filter(e => /^(text|email|tel|)$/.test(e.getAttribute('type') || '') && seen(e) && !/search|q$/i.test(e.name || '')), said = e => /username|email/.test(e.autocomplete || ''), like = e => e.type === 'email' || NAMEY.test([e.name, e.id, e.placeholder, e.getAttribute('aria-label')].join(' '));
  if (pass) { const near = l.filter(e => (!pass.form || !e.form || e.form === pass.form) && e.compareDocumentPosition(pass) & 4); return near.findLast(said) || near.findLast(like) || near.at(-1) || null; }
  return l.find(said) || l.find(like) || null;
}
const fresh = p => p.some(e => /new-password/.test(e.autocomplete || '')) || (p.length >= 2 && !p.some(e => /current-password/.test(e.autocomplete || ''))) || (p.length === 1 && /sign-?up|register|join|create/i.test(location.pathname + (p[0].form?.action || '') + (p[0].form?.id || '')));
/** Where a page wants the six digits: one box, or a row of little ones. */
function spot() { const l = all('input').filter(e => seen(e) && /^(text|tel|number|password|)$/.test(e.getAttribute('type') || '')), one = l.find(e => e.autocomplete === 'one-time-code' || /\b(otp|totp|mfa|2fa|two.?factor|one.?time|auth(entication|enticator)?.?code|verification.?code|security.?code|passcode)\b/i.test([e.name, e.id, e.placeholder, e.getAttribute('aria-label')].join(' ').replace(/[_-]/g, ' '))); if (one && !(one.maxLength === 1)) return [one]; const small = l.filter(e => e.maxLength === 1); return small.length >= 6 && small.length <= 8 ? small : null; }
function code(digits) { const s = spot(); if (!s) return false; if (s.length === 1) put(s[0], digits); else s.forEach((e, i) => put(e, digits[i] || '')); return true; }
function look() { const p = secrets(); return { code: !!spot(), has: p.length > 0, fresh: p.length > 0 && fresh(p), name: !p.length && !!who(null), host: location.hostname }; }
function put(e, v) { e.focus(); e.value = v; for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true, composed: true })); }
/** Only on the site it was saved for, checked again here, right before it's typed. */
function fill(host, user, pass) {
  if (location.hostname.replace(/^www\./, '') !== host) return false; const p = secrets(), at = p.find(e => /current-password/.test(e.autocomplete || '')) || p[0], n = who(at); if (n && user && n.value !== user) put(n, user); if (at) put(at, pass); return !!(at || n);
}
function use(host, pass) { if (location.hostname.replace(/^www\./, '') !== host) return false; const p = secrets(), l = p.filter(e => /new-password/.test(e.autocomplete || '')), to = l.length ? l : p; for (const e of to) put(e, pass); return to.length > 0; }
/** What's typed right now. */
function grab() {
  const p = secrets().filter(e => e.value), n = who(p[0]) || all('input[autocomplete~=username],input[type=hidden][name*=user],input[type=hidden][name*=email]')[0]; if (!p.length) { const m = who(null); return m?.value ? { user: m.value, pass: '', host: location.hostname } : null; }
  const vals = p.map(e => e.value), twice = vals.find((v, i) => vals.indexOf(v) !== i), made = p.find(e => /new-password/.test(e.autocomplete || '')); return { user: n?.value || '', pass: made?.value || twice || vals[0], host: location.hostname, fresh: fresh(p) };
}
/** Waits until you send something, then says what it was. One at a time. */
function watch() {
  return new Promise(done => {
    const end = v => { for (const k of ['submit', 'click', 'keydown']) removeEventListener(k, on, true); removeEventListener('pagehide', leave, true); done(v); }, tell = () => { const g = grab(); if (g) end(g); };
    const on = e => {
      if (!e.isTrusted && e.type !== 'submit') return; if (e.type === 'submit') return tell(); const t = e.composedPath()[0];
      if (e.type === 'keydown') { if (e.key === 'Enter' && t.localName === 'input' && (t.type === 'password' || t === who(null))) tell(); return; }
      const b = t.closest?.('button,input[type=submit],input[type=button],[role=button],a'); if (b && !/show|hide|forgot|eye|reveal|google|apple|facebook/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.innerText || b.value || ''))) tell();
    };
    const leave = () => { const g = grab(); if (g?.pass) end(g); }; for (const k of ['submit', 'click', 'keydown']) addEventListener(k, on, true); addEventListener('pagehide', leave, true);
    if (globalThis.nerdiumWatching) globalThis.nerdiumWatching(null); globalThis.nerdiumWatching = end;
  });
}
