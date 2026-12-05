// Sketchbook page turning (desktop, >1200px). Small screens keep normal scrolling.
// Pages are stacked sheets (.page). Pages before the current one are "turned" (flipped up over
// the top binding). Nav links, wheel, keyboard and history all go through goTo().
(function () {
  const book = document.getElementById('book');
  if (!book) return;
  const pages = Array.from(book.querySelectorAll('.page'));
  const faces = pages.map((p) => p.querySelector('.page-face'));
  const links = Array.from(document.querySelectorAll('#desktopNav .navLinks a'));
  const status = document.getElementById('pageStatus');
  const desktop = window.matchMedia('(min-width: 1201px)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const FLIP_MS = () => (reduced.matches ? 260 : 950);
  const STAGGER_MS = 200;
  let current = 0;
  let busy = false;
  let queued = null;

  function pageFromHash(hash) {
    const id = decodeURIComponent((hash || '').replace(/^#/, ''));
    if (!id) return 0;
    const el = document.getElementById(id);
    const page = el && el.closest('.page');
    return page ? pages.indexOf(page) : -1;
  }
  function hashFor(i) {
    if (i === 0) return '#hero';
    const sec = pages[i].querySelector('section[id]');
    return '#' + (sec ? sec.id : pages[i].dataset.page);
  }
  // scroll offset that brings el into view below the sticky punched-hole band (offsetTop works while the sheet is flipped)
  function revealTop(face, el) {
    let y = 0;
    for (let n = el; n && n !== face; n = n.offsetParent) y += n.offsetTop;
    const band = parseFloat(getComputedStyle(face, '::before').height) || 0;
    return Math.max(0, y - band - 16);
  }
  function layout() {
    pages.forEach((p, i) => {
      const turned = i < current;
      p.classList.toggle('is-turned', turned);
      p.style.zIndex = turned ? 100 + i : pages.length - i;
      if (i === current) p.removeAttribute('inert'); else p.setAttribute('inert', '');
      p.setAttribute('aria-hidden', i === current ? 'false' : 'true');
    });
    links.forEach((a) => {
      if (pageFromHash(a.getAttribute('href')) === current) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }
  function enable() {
    pages.forEach((p) => { p.classList.remove('is-turned'); p.style.zIndex = ''; p.removeAttribute('inert'); p.removeAttribute('aria-hidden'); });
    links.forEach((a) => a.removeAttribute('aria-current'));
    if (desktop.matches) layout();
  }

  function goTo(target, opts) {
    opts = opts || {};
    if (!desktop.matches || target < 0 || target >= pages.length) return;
    if (busy) { queued = { target, opts }; return; }
    if (target === current) {
      if (opts.focus) faces[current].focus({ preventScroll: true });
      return;
    }
    const from = current;
    const forward = target > from;
    const steps = Math.abs(target - from);
    busy = true;
    faces[target].scrollTop = 0;
    if (opts.reveal) faces[target].scrollTop = revealTop(faces[target], opts.reveal);
    current = target;
    // inert / z-order switch right away; the CSS transition animates the flip
    pages.forEach((p, i) => {
      if (i === current) p.removeAttribute('inert'); else p.setAttribute('inert', '');
      p.setAttribute('aria-hidden', i === current ? 'false' : 'true');
      if (!forward && i >= current && i < from) p.style.zIndex = 100 + i; // pages coming back land on top
    });
    const order = [];
    if (forward) for (let i = from; i < target; i++) order.push(i);
    else for (let i = from - 1; i >= target; i--) order.push(i);
    order.forEach((idx, n) => {
      setTimeout(() => {
        const p = pages[idx];
        p.classList.add('is-flipping');
        p.classList.toggle('is-turned', forward);
        p.style.zIndex = forward ? 100 + idx : pages.length - idx;
        setTimeout(() => p.classList.remove('is-flipping'), FLIP_MS());
      }, n * (reduced.matches ? 0 : STAGGER_MS));
    });
    layoutLinks();
    faces[current].focus({ preventScroll: true });
    if (status) status.textContent = 'Page ' + (current + 1) + ' of ' + pages.length + ': ' + pages[current].dataset.title;
    if (opts.push !== false) {
      const h = hashFor(current);
      if (location.hash !== h) history.pushState({ page: current }, '', h);
    }
    setTimeout(() => {
      busy = false;
      // a sheet coming back is hidden until its turn starts, so focus again once it lands
      if (document.activeElement !== faces[current] && !faces[current].contains(document.activeElement)) faces[current].focus({ preventScroll: true });
      if (queued) { const q = queued; queued = null; goTo(q.target, q.opts); }
    }, FLIP_MS() + (steps - 1) * (reduced.matches ? 0 : STAGGER_MS) + 60);
  }
  function layoutLinks() {
    links.forEach((a) => {
      if (pageFromHash(a.getAttribute('href')) === current) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  // nav links (and any other in-page #links)
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || !desktop.matches) return;
    const i = pageFromHash(a.getAttribute('href'));
    if (i < 0) return;
    e.preventDefault();
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    const el = document.getElementById(id);
    goTo(i, { focus: true, reveal: el && el.closest('section[id]') !== el ? el : null });
  });
  function onHistory() {
    const i = pageFromHash(location.hash);
    if (i >= 0) goTo(i, { push: false });
  }
  window.addEventListener('popstate', onHistory);
  window.addEventListener('hashchange', onHistory);

  // scrolling within a long page, then past its edge to turn
  function edge(dir) {
    const f = faces[current];
    if (dir > 0) return f.scrollTop + f.clientHeight >= f.scrollHeight - 2;
    return f.scrollTop <= 0;
  }
  function blocked(e) {
    return !desktop.matches || document.querySelector('dialog[open]') ||
      (document.getElementById('gameLayer') && getComputedStyle(document.getElementById('gameLayer')).display !== 'none') ||
      document.getElementById('preloader');
  }
  let lastWheel = 0, gestureEdge = false, acc = 0, lockUntil = 0;
  window.addEventListener('wheel', (e) => {
    if (blocked(e) || e.ctrlKey) return;
    const f = faces[current];
    if (!f.contains(e.target) && e.target !== book) return;
    const now = performance.now();
    const dir = Math.sign(e.deltaY);
    if (!dir) return;
    const fresh = now - lastWheel > 160;
    lastWheel = now;
    if (fresh) { gestureEdge = edge(dir); acc = 0; }
    if (!edge(dir)) return; // let the page scroll
    e.preventDefault();
    if (now < lockUntil || busy || !gestureEdge) return;
    acc += Math.abs(e.deltaY);
    if (acc >= 50) {
      acc = 0;
      lockUntil = now + FLIP_MS() + 400;
      goTo(current + dir);
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (blocked(e) || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t !== document.body && t !== document.documentElement && t !== faces[current] && t !== book) return;
    const f = faces[current];
    const page = f.clientHeight * 0.85;
    let dy = 0;
    switch (e.key) {
      case 'ArrowDown': dy = 60; break;
      case 'ArrowUp': dy = -60; break;
      case 'PageDown': dy = page; break;
      case 'PageUp': dy = -page; break;
      case ' ': dy = e.shiftKey ? -page : page; break;
      case 'Home': f.scrollTo({ top: 0 }); e.preventDefault(); return;
      case 'End': f.scrollTo({ top: f.scrollHeight }); e.preventDefault(); return;
      default: return;
    }
    e.preventDefault();
    if (busy) return; // ignore key repeat while a sheet is turning
    const dir = Math.sign(dy);
    if (edge(dir)) { if (!busy && performance.now() > lockUntil) goTo(current + dir); return; }
    f.scrollBy({ top: dy, behavior: reduced.matches ? 'auto' : 'smooth' });
  });

  // initial page from a deep link
  const startHash = window.__initialHash || location.hash;
  const start = pageFromHash(startHash);
  if (start > 0 && desktop.matches) current = start;
  enable();
  // script.js strips the hash on load; put the current page's hash back
  window.addEventListener('load', () => {
    if (!desktop.matches) return;
    setTimeout(() => {
      const h = hashFor(current);
      if (current > 0 && location.hash !== h) history.replaceState({ page: current }, '', h);
    }, 0);
  });
  desktop.addEventListener('change', enable);
  window.__book = { goTo, get current() { return current; } };
})();
