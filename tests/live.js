// Drives the real thing: opens pages, closes them, puts them to sleep, and checks what came of it. Runs inside wren's
// own interface (tests/run.ps1 starts one off the screen, with a folder of its own).
(async () => {
  const [{ T, ...tabs }, { S, history }, { ask, tell, on }, P, J, { ui, view }] = await Promise.all(['tabs', 'store', 'host', 'page', 'jobs', 'ui'].map(f => import(new URL(`/${f}.js`, location.origin))));
  const bad = [], log = []; let n = 0; const wait = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
  const until = async (f, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(40)) { const v = await f(); if (v) return v; } return null; }, ok = (what, x) => { n++; if (!x) bad.push(what); }, now = tabs.now, ready = t => until(() => t.shown && !t.loading), said = re => until(() => !$('#say').hidden && re.test($('#say').innerText), 5000);
  const press = async (menu, re) => { if (menu) $('.bird').click(); await wait(80); const b = [...document.querySelectorAll('#menu button')].find(b => re.test(b.innerText)); if (b) b.click(); return !!b; };
  const A = 'https://example.com/', W = 'https://en.wikipedia.org/wiki/Red_panda', W2 = 'https://en.wikipedia.org/wiki/Bamboo'; S.settings.met = true; S.settings.remember = true; view(null);

  tabs.go(A); const a = now(); ok('a page opens', await ready(a)); ok('with its title', await until(() => a.title === 'Example Domain')); ok('and you can see it', $('#view').childElementCount === 0 && !ui.view); ok('it is in history', await until(() => history.has(A)));
  const w = tabs.open({ url: W, behind: true }); ok('another opens behind', await ready(w) && T.now === a.id); tabs.pick(w.id); ok('and comes to the front', T.now === w.id && await until(() => $('.tag.on')?.dataset.id === w.id));
  tabs.go(W2); ok('it goes on to the next page', await until(() => w.url === W2 && w.shown && !w.loading)); ok('back is possible', await until(() => w.back)); tabs.back(); ok('back works', await until(() => w.url === W && !w.loading)); ok('forward is possible', await until(() => w.fwd)); await wait(400); await ready(w); tabs.forward(); ok('forward works', await until(() => w.url === W2 && !w.loading)); await wait(400); await ready(w);

  const d = $('#findbar input'); (await import(new URL('/ui.js', location.origin))); dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true })); d.value = 'bamboo'; d.oninput(); ok('finds words on the page', await until(() => /^\d+ of [1-9]\d+$/.test($('#findbar small').textContent))); dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); ok('and stops', $('#findbar').hidden);
  tabs.zoom(1); ok('gets bigger', await until(() => Math.abs(w.zoom - 1.1) < .01)); tabs.zoom(0);

  // asleep and awake again
  await P.inPage(w.id, P.scroll, 1500); await until(async () => (await P.inPage(w.id, P.probe)).y > 1400); tabs.pick(a.id); const before = (await ask('memory')).all; ok('goes to sleep', await tabs.sleep(w) && !w.awake); await wait(900); const after = (await ask('memory')).all; log.push(`sleeping gave back ${Math.round((before - after) / 1048576)} MB`); ok('which gives memory back', after < before);
  ok('remembers the way back', w.past.at(-1) === W && w.y > 1400); tabs.pick(w.id); ok('wakes up', await ready(w)); ok('where you left it', await until(async () => (await P.inPage(w.id, P.probe)).y > 1400)); tabs.back(); ok('and back still works', await until(() => w.url === W && !w.loading));

  // what Miles can do
  ok('has a menu', await press(true, /Bird.s-eye/)); ok('gets the gist', await until(() => document.querySelectorAll('#panel .bit').length > 5)); const first = $('#panel .bit')?.innerText || ''; ok('which says what it is', /mammal|panda/i.test(first)); ok('and shows you where', await P.inPage(w.id, P.show, first, '#0f857e'));
  await until(() => $('#menu').hidden); ok('cleans a page up', await press(true, /Clear skies/) && await until(() => ui.view === 'reader' && document.querySelectorAll('.reader p').length > 5)); view(null);
  const dup = tabs.open({ url: W, behind: true }), dup2 = tabs.open({ url: A, behind: true }); await ready(dup); const had = T.list.length; ok('tidies', await press(true, /Line up/) && await said(/Closed 2 spare/) && T.list.length === had - 2); [...document.querySelectorAll('#say button')].find(b => b.innerText === 'Undo').click(); ok('and takes it back', T.list.length === had); for (const t of [dup, dup2]) tabs.close(t.id);
  tabs.pick(w.id); await wait(150); ok('sends a page off', await press(true, /Send it off/) && await press(false, /In an hour/) && S.away.length === 1 && !T.list.includes(w)); S.away[0].back = Date.now() - 1; J.land(); ok('and it flies back', S.away.length === 0 && T.list.some(t => t.url === W));

  // files
  await P.inPage((tabs.pick(a.id), a.id), () => { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob(['hello from a test'])); l.download = 'wren-test.txt'; document.body.append(l); l.click(); }); const got = await until(() => S.downloads.find(x => /wren-test/.test(x.name) && x.state === 'Completed')); ok('fetches a file', got); ok('and says so', await said(/Got wren-test/)); log.push('downloaded ' + got?.path);

  // private, wrong turns, closing
  const p = tabs.open({ url: 'https://example.org/', private: true }); ok('a private tab opens', await ready(p)); await wait(900); ok('and leaves nothing behind', !history.has('https://example.org/') && !S.session.list.some(t => t.url.includes('example.org')) && !tabs.now().sound); tabs.close(p.id); ok('not even to open again', !T.closed.some(t => t.url.includes('example.org')));
  tabs.open({ url: 'https://no-such-place.invalid/' }); ok('says so when there is no such place', await until(() => /no such place/.test($('.oops')?.innerText || ''))); const here = T.now; tabs.close(here); ok('closing goes somewhere', T.now && T.now !== here); ok('and can be undone', tabs.reopen()?.url === 'https://no-such-place.invalid/'); tabs.close(T.now);
  dispatchEvent(new KeyboardEvent('keydown', { key: 't', ctrlKey: true })); ok('a new tab is the start page', await until(() => $('input.ask') && $('#view .scene') && $('#miles'))); for (const v of ['saved', 'history', 'downloads', 'settings']) { view(v); ok(v + ' opens', $('#view h1') && $('#view').innerText.length > 20); } view(null);
  await ask('file.append', { name: 'pages.jsonl', text: JSON.stringify({ u: W, t: 'Red panda', at: Date.now(), x: 'The red panda eats bamboo in the misty forest' }) + '\n' }); const i = $('input.ask'); i.value = 'misty bamboo'; i.oninput({}); ok('finds what you read by its words', await until(() => /misty forest/.test($('.hits').innerText))); let no = false; try { await ask('file.read', { name: '../../secret.json' }); } catch { no = true; } ok('can only reach its own files', no);
  let shut = false; try { await ask('tab.eval', { id: 'nope', code: '1' }); } catch { shut = true; } ok('a tab that is not there is an error, not a crash', shut); const m = await ask('memory'); log.push(`now ${Math.round(m.all / 1048576)} MB with ${T.list.filter(t => t.awake).length} awake`);
  return `${n - bad.length} of ${n} passed` + (bad.length ? '\n  not so: ' + bad.join('\n  not so: ') : '') + '\n  (' + log.join('; ') + ')';
})()
