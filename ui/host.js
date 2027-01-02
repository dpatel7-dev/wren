// The way to the outside: the small program that holds the window and the tabs (windows/ or linux/).
//   tell('tab.close', { id })        do this
//   await ask('memory')              do this, and tell me what came of it
//   on('tab.title', m => ...)        this happened
const E = window.nerdiumHost, W = window.chrome?.webview, K = window.webkit?.messageHandlers?.nerdium;
const waiting = new Map(), ears = {}; let count = 0;

const send = m => E ? E.send(JSON.stringify(m)) : W ? W.postMessage(JSON.stringify(m)) : K.postMessage(JSON.stringify(m));
function hear(m) {
  if (m.re === undefined) { for (const f of ears[m.on] || []) f(m); return; }
  const w = waiting.get(m.re); waiting.delete(m.re); if (w) m.err ? w[1](new Error(m.err)) : w[0](m.ok);
}
export const on = (name, f) => { (ears[name] ??= []).push(f); };
export const tell = (what, m = {}) => { send({ ...m, do: what }); };
export const ask = (what, m = {}) => new Promise((yes, no) => { const n = ++count; waiting.set(n, [yes, no]); send({ ...m, do: what, n }); });

export async function connect() {
  if (E) E.hear(hear); else if (W) W.addEventListener('message', e => hear(e.data));
  else if (K) window.nerdiumHear = hear;
  else throw document.body.textContent = "This is the inside of Nerdium, the browser. It needs its program around it: see README.md.";
  return ask('hello');
}
