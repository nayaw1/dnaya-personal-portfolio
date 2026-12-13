// Sketchbook page turning. Runs on desktop (>1200px) AND on mobile, where the same sheets
// become a "mini notebook" (styles in mobilebook.css).
// Pages are stacked sheets (.page). Pages before the current one are "turned" (flipped up over
// the top binding). Nav links, wheel, keyboard, touch swipes and history all go through goTo().
(function () {
  const book = document.getElementById('book');
  if (!book) return;
  const pages = Array.from(book.querySelectorAll('.page'));
  const faces = pages.map((p) => p.querySelector('.page-face'));
  // desktop nav links + the mobile hamburger menu links (both get aria-current on the open page)
  const links = Array.from(document.querySelectorAll('#desktopNav .navLinks a, #mobileMenu a'));
  const status = document.getElementById('pageStatus');
  // "Is the flip-book on?" It used to be desktop only ('(min-width: 1201px)').
  // Now it's on for every screen size, so the query is 'all'. To turn the mobile
  // notebook off again, put '(min-width: 1201px)' back here.
  const bookMode = window.matchMedia('all');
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
    if (bookMode.matches) layout();
  }

  function goTo(target, opts) {
    opts = opts || {};
    if (!bookMode.matches || target < 0 || target >= pages.length) return;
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
    announcePage();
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
  // Tell the rest of the site which page is open now (script.js uses this to
  // change the stick woman's pose). Listen with:
  //   document.addEventListener('pagechange', (e) => e.detail.page)
  function announcePage() {
    document.dispatchEvent(new CustomEvent('pagechange', { detail: { page: current } }));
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
    if (!a || !bookMode.matches) return;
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
    return !bookMode.matches || document.querySelector('dialog[open]') ||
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

  // ---- touch: swipe up / down to turn pages (the mobile mini notebook) ----
  // How it works:
  //  1. touchstart: remember where the finger went down, and whether the page was
  //     ALREADY scrolled to its top or bottom edge at that moment.
  //  2. touchend: measure how far the finger moved.
  //  3. A long enough swipe UP that started at the bottom edge  -> next page.
  //     A long enough swipe DOWN that started at the top edge   -> previous page.
  // Requiring the swipe to START at the edge means a swipe that is only scrolling
  // the page won't also flip it the moment it hits the end.
  const SWIPE_MIN_PX = 60; // how far the finger has to travel to count as a swipe
  let touchStartX = 0;
  let touchStartY = null; // null = no swipe we care about is in progress
  let startedAtTop = false;
  let startedAtBottom = false;
  book.addEventListener('touchstart', (e) => {
    if (blocked(e) || e.touches.length !== 1) { touchStartY = null; return; }
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    startedAtTop = edge(-1);
    startedAtBottom = edge(1);
  }, { passive: true });
  book.addEventListener('touchend', (e) => {
    if (touchStartY === null || busy) return;
    const touch = e.changedTouches[0];
    const movedUp = touchStartY - touch.clientY;   // positive = finger moved up the screen
    const movedSideways = touch.clientX - touchStartX;
    touchStartY = null;
    if (Math.abs(movedSideways) > Math.abs(movedUp)) return; // mostly sideways: not a page turn
    if (movedUp > SWIPE_MIN_PX && startedAtBottom) goTo(current + 1);
    else if (movedUp < -SWIPE_MIN_PX && startedAtTop) goTo(current - 1);
  });
  book.addEventListener('touchcancel', () => { touchStartY = null; });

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

  // Which page to open first.
  // - A link like yoursite.com/#contact opens straight to that page.
  // - But a REFRESH always goes back to the cover (page 0), on every screen size.
  //   The browser tells us how the page was loaded: 'reload' means the user hit refresh.
  const navEntry = performance.getEntriesByType('navigation')[0];
  const isRefresh = navEntry && navEntry.type === 'reload';
  const startHash = isRefresh ? '' : (window.__initialHash || location.hash);
  const start = pageFromHash(startHash);
  if (start > 0 && bookMode.matches) current = start;
  enable();
  announcePage();
  // script.js strips the hash on load; put the current page's hash back
  window.addEventListener('load', () => {
    if (!bookMode.matches) return;
    setTimeout(() => {
      const h = hashFor(current);
      if (current > 0 && location.hash !== h) history.replaceState({ page: current }, '', h);
    }, 0);
  });
  bookMode.addEventListener('change', enable);
  window.__book = { goTo, get current() { return current; } };
})();
