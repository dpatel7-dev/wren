// Tests for everything wren works out by itself (ui/brain.js). Runs in any page that can reach the ui folder.
(async () => {
  const B = await import(new URL('/brain.js', location.origin)); const bad = []; let n = 0;
  const is = (what, got, want) => { n++; const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) bad.push(`${what}\n    got  ${a}\n    want ${b}`); }, ok = (what, x) => is(what, !!x, true);

  // an address, or something to look up?
  for (const [t, u] of [['example.com', 'https://example.com/'], ['example.com/a b', null], ['http://example.com', 'http://example.com/'], ['localhost:3000/x', 'http://localhost:3000/x'], ['192.168.1.1', 'http://192.168.1.1/'], ['news.bbc.co.uk/sport?x=1', 'https://news.bbc.co.uk/sport?x=1'], ['how tall is everest', null], ['main.js', null], ['readme.md', null], ['example.md/page', 'https://example.md/page'], ['3.14', null], ['1.2.3.4.5', null], ['999.1.1.1', null], ['c++', null], ['me@example.com', null], ['javascript:alert(1)', null], ['data:text/html,x', null], ['  example.org  ', 'https://example.org/'], ['bücher.de', 'https://xn--bcher-kva.de/'], ['node.js tutorial', null], ['what?', null], ['e.g.', null], ['', null]]) is('address ' + t, B.address(t), u);
  is('look up', B.where('red pandas & co', 'duckduckgo'), 'https://duckduckgo.com/?q=red%20pandas%20%26%20co'); is('unknown engine', B.where('x y', 'nope'), 'https://www.google.com/search?q=x%20y');
  is('plain drops followers', B.plain('https://a.com/x?utm_source=mail&id=3&fbclid=9#part'), 'https://a.com/x?id=3'); is('plain keeps app addresses', B.plain('https://a.com/#/inbox'), 'https://a.com/#/inbox');
  is('family', ['https://news.bbc.co.uk/', 'https://en.wikipedia.org/', 'https://github.com/', 'http://127.0.0.1/'].map(B.family), ['bbc.co.uk', 'wikipedia.org', 'github.com', '127.0.0.1']); is('pretty', [B.pretty('https://www.a.com/b%20c').host, B.pretty('https://www.a.com/b%20c').rest, B.pretty('http://a.com/').safe], ['a.com', '/b c', false]);

  // which one did you mean?
  const day = 864e5, now = Date.now(), l = [{ u: 'https://github.com/', t: 'GitHub', n: 40, at: now }, { u: 'https://blog.example.com/github-tips', t: 'Tips for GitHub', n: 1, at: now - 90 * day }, { u: 'https://weather.com/', t: 'Weather', n: 5, at: now }];
  is('best first', l.map(x => [B.fits('git', x), x.t]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).map(x => x[1]), ['GitHub', 'Tips for GitHub']); is('every word counts', B.fits('github weather', l[0]), 0); ok('accents do not matter', B.fits('cafe', { u: 'https://x.fr/', t: 'Café de Paris', at: now }));

  // the gist
  const page = [{ k: 'h1', x: 'Red panda' }, { k: 'p', x: 'The red panda is a small mammal native to the eastern Himalayas and southwestern China. It has dense reddish-brown fur with a black belly and legs. Subscribe to our newsletter for more red panda news every single week.' }, { k: 'h2', x: 'Diet' }, { k: 'p', x: 'The red panda feeds mainly on bamboo, eating up to 1.5 kg of leaves a day. It was described by Dr. Hardwicke in 1821 at a meeting of the society.' }, { k: 'h2', x: 'Life expectancy' }, { k: 'p', x: 'In the wild they reach about 8 to 10 years. In captivity some red pandas have reached 23 years of age, according to zoo records.' }, { k: 'p', x: 'Weather that day was cloudy with a light wind over the hills and the valley below the village.' }, { k: 'p', x: 'The population of the red panda is falling because forests in the eastern Himalayas are being cleared for farms and roads.' }];
  const g = B.gist(page, 'Red panda', 3).map(s => s.x); is('three of them', g.length, 3); ok('starts with what it is', g[0].startsWith('The red panda is a small mammal')); ok('no adverts for itself', !g.some(x => /newsletter/.test(x))); ok('nothing beside the point', !g.some(x => /Weather/.test(x))); ok('all from the page', g.every(x => page.some(p => p.x.includes(x))));
  ok('Dr. is not the end of a sentence', B.sentences(page).some(s => /by Dr\. Hardwicke in 1821/.test(s.x))); ok('1.5 is not the end of one', B.sentences(page).some(s => /up to 1\.5 kg/.test(s.x)));
  ok('how long do they live', /years/.test(B.forage(page, 'how long do they live')[0]?.x)); ok('what do they eat', /bamboo/.test(B.forage(page, 'what do they eat')[0]?.x)); is('nothing to find', B.forage(page, 'spaceships'), []); is('nothing asked', B.forage(page, ''), []); is('empty page', B.gist([], 'x'), []);
  ok('around the words', B.around('x '.repeat(200) + 'the lemon pasta was lovely ' + 'y '.repeat(200), 'lemon').includes('lemon pasta'));

  // tidying
  const t = [{ id: 1, url: 'https://a.com/x', at: 1 }, { id: 2, url: 'https://b.com/', at: 2 }, { id: 3, url: 'https://a.com/x?utm_source=z', at: 3 }, { id: 4, url: '', at: 4 }, { id: 5, url: 'https://www.a.com/y', at: 5 }, { id: 6, url: 'https://c.com/', at: 6, pinned: true }, { id: 7, url: 'https://b.com/', at: 7, private: true }];
  is('the older copy and the empty one go', B.spare(t, 2).map(x => x.id).sort(), [1, 4]); is('never the one you are looking at', B.spare(t, 1).map(x => x.id).sort(), [3, 4]); is('together by site', B.grouped(t.filter(x => x.url)).map(x => x.id), [6, 1, 3, 5, 2, 7]);

  // when
  const d = (...a) => new Date(2026, ...a), L = x => B.laters(x).map(([n, w]) => [n, new Date(w).toString().slice(0, 21)]);
  is('a Wednesday lunchtime', L(d(3, 15, 12, 0)), [['In an hour', 'Wed Apr 15 2026 13:00'], ['This evening', 'Wed Apr 15 2026 19:00'], ['Tomorrow morning', 'Thu Apr 16 2026 09:00'], ['On Saturday', 'Sat Apr 18 2026 10:00'], ['Next Monday', 'Mon Apr 20 2026 09:00']]);
  is('a Sunday night', L(d(3, 19, 22, 0)).map(x => x[0]), ['In an hour', 'Tomorrow morning', 'On Saturday', 'Next Monday']); ok('all of them are later', B.laters(d(3, 20, 8, 0)).every(([, w]) => w > +d(3, 20, 8, 0)));
  is('sizes', [512, 2048, 3 * 1048576, 1.5 * 1073741824].map(B.size), ['512 B', '2 KB', '3 MB', '1.5 GB']); is('ago', [5e3, 12e4, 36e5, 7.2e6, 9e7, 3 * day].map(x => B.ago(now - x, now)), ['just now', '2 min ago', '1 hour ago', '2 hours ago', 'yesterday', '3 days ago']); is('counting', [B.count(1, 'tab'), B.count(3, 'tab')], ['1 tab', '3 tabs']);
  is('bookmarks from elsewhere', B.theirs(JSON.stringify({ roots: { bookmark_bar: { type: 'folder', name: 'Bar', children: [{ type: 'url', url: 'https://a.com/', name: 'A' }, { type: 'folder', name: 'Food', children: [{ type: 'url', url: 'https://b.com/', name: 'B' }, { type: 'url', url: 'javascript:x', name: 'no' }] }] } } })), [{ u: 'https://a.com/', t: 'A', f: '' }, { u: 'https://b.com/', t: 'B', f: 'Food' }]);
  return `${n - bad.length} of ${n} passed` + (bad.length ? '\n  ' + bad.join('\n  ') : '');
})()
