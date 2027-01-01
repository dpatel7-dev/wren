// Small pieces that run inside a web page, in a world of their own that the page's scripts can't see. Each has to
// stand on its own, because only its text goes over. Whatever comes back is only ever used as words, never as HTML.
import { ask } from './host.js';

/** The same, as if you had clicked the page yourself. Only for when you did click something. */
export const byHand = (id, f, ...args) => ask('tab.eval', { id, hand: true, code: `(${f})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})` });
export const inPage = (id, f, ...args) => ask('tab.eval', { id, code: `(${f})(${args.map(a => JSON.stringify(a) ?? 'undefined').join(',')})` });

/** The article, without what's around it. */
export function read() {
  const junk = 'nav,aside,footer,form,button,script,style,noscript,svg,iframe,template,select,[hidden],[aria-hidden="true"],[role=navigation],[role=complementary],[role=banner],[role=dialog],[role=menu],.mw-editsection,.reference,.navbox,.infobox,.reflist,.hatnote,.toc';
  const clean = e => (e.innerText || '').replace(/\u00ad/g, '').replace(/\s+/g, ' ').trim();
  let root = null; const score = new Map();
  for (const p of document.querySelectorAll('p')) { if (p.closest(junk)) continue; const n = p.textContent.trim().length; if (n < 60) continue; let e = p.parentElement; for (const w of [1, .6, .35]) { if (!e || e === document.body) break; score.set(e, (score.get(e) || 0) + n * w); e = e.parentElement; } }
  for (const [e, s] of score) if (!root || s > score.get(root)) root = e;
  const main = document.querySelector('article,main,[role=main]'); if (main && (!root || (main.contains(root) && main.textContent.length < root.textContent.length * 2.5))) root = main;
  root ||= document.body; const blocks = []; let size = 0;
  for (const e of root.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre,img')) {
    if (size > 2e5 || blocks.length > 1200) break; if (e.closest(junk)) continue;
    const k = e.localName;
    if (k === 'img') { const src = e.currentSrc || e.src; if (/^https:/.test(src) && e.naturalWidth > 260 && e.naturalHeight > 120 && e.getClientRects().length) blocks.push({ k: 'img', src, x: e.alt || '' }); continue; }
    if (!e.getClientRects().length || (/^(li|blockquote)$/.test(k) && e.querySelector('p,li'))) continue;
    const x = k === 'pre' ? e.innerText.trim() : clean(e); if (!x) continue;
    if (/^(p|li)$/.test(k)) { let linked = 0; for (const a of e.querySelectorAll('a')) linked += a.textContent.length; if (linked > x.length * .7 && x.length < 200) continue; }
    size += x.length; blocks.push({ k: k === 'blockquote' ? 'q' : k, x });
  }
  const meta = n => document.querySelector(`meta[property="${n}"],meta[name="${n}"]`)?.content?.trim() || '';
  return { title: meta('og:title') || document.title, by: meta('author').slice(0, 80), lang: document.documentElement.lang, blocks, url: location.href, secret: !!document.querySelector('input[type=password],input[autocomplete^=cc-]') };
}

/** Is something half written here? And how far down were you? */
export function probe() {
  const typed = [...document.querySelectorAll('input,textarea')].some(e => e.getClientRects().length && !/^(hidden|checkbox|radio|submit|button|range|color|search)$/.test(e.type) && e.value && e.value !== e.defaultValue && e.value.length > 2)
    || [...document.querySelectorAll('[contenteditable=""],[contenteditable=true]')].some(e => e.innerText.trim().length > 2 && e.contains(getSelection()?.anchorNode));
  return { typed, y: Math.round(scrollY) };
}
/** Back to where you were. A page that's still arranging itself can slip away again, so hold on for three seconds, or until you move. */
export function scroll(y) {
  let n = 0, yours = false; const mine = () => { yours = true; }, each = ['wheel', 'keydown', 'pointerdown', 'touchstart']; for (const k of each) addEventListener(k, mine, { capture: true, passive: true });
  const go = () => { if (!yours && Math.abs(scrollY - y) > 5) scrollTo(0, y); if (!yours && n++ < 12) setTimeout(go, 250); else for (const k of each) removeEventListener(k, mine, true); }; go();
}

/** Go to this sentence and light it up for a moment. */
export function show(text, colour) {
  const want = text.replace(/\s+/g, ' ').trim().toLowerCase(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), at = []; let all = '', gap = true;
  while (walk.nextNode()) {
    const n = walk.currentNode, p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA)$/.test(p.tagName) || p.closest('.reference,sup.reference')) continue;
    for (let i = 0; i < n.data.length; i++) { let c = n.data[i]; if (c === '\u00ad') continue; if (/\s/.test(c)) { if (gap) continue; c = ' '; gap = true; } else gap = false; for (const l of c.toLowerCase()) { all += l; at.push([n, i]); } }
  }
  let i = all.indexOf(want), len = want.length; if (i < 0) { len = Math.min(50, len); i = all.indexOf(want.slice(0, len)); } if (i < 0) return false;
  const r = document.createRange(); r.setStart(...at[i]); const end = at[i + len - 1]; r.setEnd(end[0], end[1] + 1);
  const e = r.startContainer.parentElement; for (let d = e; d; d = d.parentElement) if (d.localName === 'details') d.open = true;
  e.scrollIntoView({ block: 'center' });
  setTimeout(() => {
    const box = document.createElement('div'); box.style.cssText = 'all:initial;position:absolute;left:0;top:0;z-index:2147483647;pointer-events:none;transition:opacity .6s';
    for (const q of r.getClientRects()) { const m = document.createElement('div'); m.style.cssText = `position:absolute;left:${q.left + scrollX - 2}px;top:${q.top + scrollY - 1}px;width:${q.width + 4}px;height:${q.height + 2}px;background:${colour};opacity:.28;border-radius:3px`; box.append(m); }
    document.documentElement.append(box); setTimeout(() => { box.style.opacity = 0; }, 2600); setTimeout(() => box.remove(), 3300);
  }, 60);
  return true;
}

/** Hide what Nert was asked to take away. */
export function hide(list) {
  let s = document.getElementById('nerdium-hid'); if (!s) { s = document.createElement('style'); s.id = 'nerdium-hid'; (document.head || document.documentElement).append(s); }
  s.textContent = list.length ? list.join(',') + '{display:none!important}' : '';
}
/** Point at something, click, and it's gone. Ends with Esc, and tells which things went. */
export function zap(colour) {
  return new Promise(done => {
    const box = document.createElement('div'); box.style.cssText = `all:initial;position:fixed;z-index:2147483647;pointer-events:none;background:${colour};opacity:.22;border-radius:4px;transition:all 60ms;display:none`; document.documentElement.append(box);
    let on = null; const gone = [];
    const name = e => {
      const steady = c => /^[a-z][\w-]{2,40}$/i.test(c) && !/\d{3,}|^(css|sc|jsx)-|__[a-z0-9]{5,}$/i.test(c), one = s => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
      if (e.id && steady(e.id) && one('#' + CSS.escape(e.id))) return '#' + CSS.escape(e.id);
      let path = ''; for (let x = e, i = 0; x && x !== document.body && x !== document.documentElement && i < 6; x = x.parentElement, i++) {
        if (x.id && steady(x.id)) { path = '#' + CSS.escape(x.id) + (path && '>' + path); break; }
        const c = [...x.classList].filter(steady).slice(0, 2).map(c => '.' + CSS.escape(c)).join(''), same = x.parentElement ? [...x.parentElement.children].filter(y => y.localName === x.localName) : [];
        path = x.localName + c + (same.length > 1 && !(c && one(x.localName + c)) ? `:nth-of-type(${same.indexOf(x) + 1})` : '') + (path && '>' + path); if (one(path)) break;
      }
      return path;
    };
    const move = e => { const t = document.elementFromPoint(e.clientX, e.clientY); on = t && t !== document.documentElement && t !== document.body ? t : null; if (!on) { box.style.display = 'none'; return; } const r = on.getBoundingClientRect(); Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); };
    const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
    const click = e => { stop(e); if (e.type !== 'click' || !on) return; const s = name(on); if (!s) return; gone.push(s); on.style.setProperty('display', 'none', 'important'); on = null; box.style.display = 'none'; document.documentElement.dataset.nerdiumZapped = gone.length; };
    const key = e => { if (e.key === 'Escape') { stop(e); end(); } };
    const each = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'auxclick'];
    const end = () => { box.remove(); for (const k of each) removeEventListener(k, click, true); removeEventListener('mousemove', move, true); removeEventListener('keydown', key, true); removeEventListener('nerdium-stop', end, true); delete document.documentElement.dataset.nerdiumZapped; done(gone); };
    for (const k of each) addEventListener(k, click, true); addEventListener('mousemove', move, true); addEventListener('keydown', key, true); addEventListener('nerdium-stop', end, true);
  });
}
export function unzap() { dispatchEvent(new Event('nerdium-stop')); }

/** Close the empty gaps where ads would have been: the ad's own place, and whatever box was only there to hold it. */
export function fold() {
  const slots = '[id^="div-gpt-ad"],[id^="google_ads_"],ins.adsbygoogle,[data-ad-slot],[data-google-query-id],[id^="taboola-"],.OUTBRAIN,amp-ad,[id^="ad-slot"],[class^="ad-slot"],[class*=" ad-slot"],.dfp-ad,.m-ad,[id^="mntl-"][class*="ad-"]';
  const bare = e => !(e.innerText || '').replace(/advertis\w*|sponsored|ad(?!\w)/gi, '').trim() && !e.querySelector('img,video,canvas,input,textarea,button,audio,iframe[src]:not([src="about:blank"])');
  const once = () => { for (let e of document.querySelectorAll(slots)) { if (e.offsetHeight > 0 && !bare(e)) continue; while (e.parentElement && e.parentElement !== document.body && !/^(main|article|body)$/i.test(e.parentElement.tagName) && bare(e.parentElement)) e = e.parentElement; e.style.setProperty('display', 'none', 'important'); } };
  once(); for (const ms of [900, 2600, 6000]) setTimeout(once, ms);
}

/** Is there a "Sign in with Google" or "with GitHub" on this page, and is this a page for signing in? knock: press that one. */
export function doors(knock) {
  const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.disabled, found = {};
  const place = /(^|[\/_-])(log-?in|sign-?in|sign-?up|auth|register|join|session|sso)([\/_.-]|$)/i.test(location.pathname) || !!document.querySelector('input[type=password]'); if (!place) return [];
  for (const e of document.querySelectorAll('a,button,[role=button],input[type=submit]')) {
    if (!seen(e)) continue; const says = [e.innerText, e.value, e.getAttribute('aria-label'), e.title, e.querySelector('img')?.alt].find(x => x?.trim())?.trim().replace(/\s+/g, ' ') || '', to = e.href || e.form?.action || ''; if (says.length > 60) continue;
    for (const [who, name, way] of [['google', /\bgoogle\b/i, /accounts\.google\.com\/(o\/oauth2|signin\/oauth)|\/(auth|oauth|login|connect|social)[\w\/-]*\/google/i], ['github', /\bgithub\b/i, /github\.com\/login\/oauth|\/(auth|oauth|login|connect|social)[\w\/-]*\/github/i]])
      if (!found[who] && (way.test(to) || name.test(says) && (/\b(sign|log|continue|join|register|connect|use)\b/i.test(says) || says.toLowerCase() === who))) found[who] = e;
  }
  if (knock) { found[knock]?.click(); return !!found[knock]; } return Object.keys(found);
}
/** The biggest video on the page, in a little window that stays on top. Again, and it goes back. */
export async function pop() {
  if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return 'back'; }
  const size = v => v.clientWidth * v.clientHeight * (v.paused ? 1 : 9), v = [...document.querySelectorAll('video')].filter(v => v.readyState > 0 && size(v) > 0).sort((a, b) => size(b) - size(a))[0]; if (!v) return 'none';
  if (!document.pictureInPictureEnabled || !v.requestPictureInPicture) return 'cannot'; v.disablePictureInPicture = false; await v.requestPictureInPicture(); return 'out';
}
/** Turn a bright page dark, and its pictures back the right way round. */
export function darken(on) {
  let s = document.getElementById('nerdium-dark'); if (!on) { s?.remove(); return; } if (s) return; s = document.createElement('style'); s.id = 'nerdium-dark';
  s.textContent = 'html{filter:invert(.92) hue-rotate(180deg)!important;background:#fff!important}img,video,picture,canvas,iframe,embed,object,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}picture img{filter:none!important}'; (document.head || document.documentElement).append(s);
}
