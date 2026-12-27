// The little that moves on this page: the sky keeps the real time, the wire lights up as you go down it, Miles flies along
// ahead of you, and the lines to paste get a Copy button. Without it, the page still says everything it has to say.
(() => {
  const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
  const sky = () => { const d = new Date(), h = d.getHours() + d.getMinutes() / 60, winter = [11, 0, 1].includes(d.getMonth()); root.dataset.sky = h < 6 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h >= 17.5 ? 'dusk' : 'day'; root.toggleAttribute('data-snow', winter); };
  root.classList.add('js'); sky(); setInterval(sky, 60000);

  addEventListener('DOMContentLoaded', () => {
    const $$ = (s, e = document) => [...e.querySelectorAll(s)], miles = document.getElementById('miles');

    // the time it is, in words, since the sky goes by it
    const clock = document.querySelector('.clock'), tell = () => { clock.textContent = { night: 'It’s night where you are, so it’s night here too.', dawn: 'The sun’s coming up where you are, so it is here too.', dusk: 'The sun’s going down where you are, so it is here too.', day: 'It’s daytime where you are, so it is here too.' }[root.dataset.sky]; }; tell(); clock.hidden = false; setInterval(tell, 60000);

    // the wire: each stretch lights up as it passes the middle of the window, in the direction it runs
    const legs = $$('.leg').map(e => ({ e, lit: e.querySelector('.wire.lit'), left: e.classList.contains('r2l') })).filter(l => l.lit);
    let due = 0;
    const draw = () => {
      due = 0; const eye = innerHeight * .62;
      for (const l of legs) { const r = l.e.getBoundingClientRect(), p = Math.max(0, Math.min(1, (eye - r.top) / Math.min(r.height, innerHeight * .8))) * 100; l.lit.style.clipPath = l.left ? `inset(0 0 0 ${100 - p}%)` : `inset(0 ${100 - p}% 0 0)`; }
      hop();
    };
    const soon = () => { if (!due) due = requestAnimationFrame(draw); };
    addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon);

    // Miles sits on the wire of whichever part you're reading
    let on = null;
    function hop() {
      const l = [...legs].reverse().find(l => l.e.getBoundingClientRect().top < innerHeight * .5) || legs[0]; if (l === on) return;
      const first = !on; on = l; const way = l.e.querySelector('.way'); miles.classList.toggle('left', l.left);
      const sit = () => { way.append(miles); miles.classList.remove('off'); };
      if (first || still.matches) return sit(); miles.classList.add('off'); setTimeout(() => { if (on === l) sit(); }, 180);
    }
    draw();

    // the jobs: the first one is shown to begin with
    const first = document.getElementById('j-gist'); if (first && !document.querySelector('input[name=job]:checked')) first.checked = true;

    // Copy buttons
    for (const line of $$('.line-to-copy')) {
      const b = document.createElement('button'), code = line.querySelector('code'); b.type = 'button'; b.textContent = 'Copy'; b.setAttribute('aria-live', 'polite');
      b.onclick = async () => { try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied'; } catch { getSelection().selectAllChildren(code); b.textContent = 'Press Ctrl C'; } setTimeout(() => { b.textContent = 'Copy'; }, 2500); };
      line.append(b);
    }
  });
})();
