//MOBILE NAV HAMBURGER ICON OPEN/CLOSE LOGIC
// Ensure page starts at top on load (prevents scroll restoration to footer)
// FORCE TOP ON REFRESH (desktop + mobile + Safari)
(function () {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  // Remember a deep link (#about etc.) for the sketchbook page turner before it is cleared
  window.__initialHash = location.hash;
  const forceTop = () => {
    // Clear hash so anchors can't pull you back down on reload
    if (location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
    }

    // Aggressive top (covers Safari + quirky cases)
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  };

  // Run early + multiple lifecycle events
  forceTop();
  window.addEventListener('DOMContentLoaded', forceTop, { once: true });
  window.addEventListener('load', forceTop);

  // Expose for the preloader to call at the right time
  window.__forceTop = forceTop;
})();


// ---- MOBILE HAMBURGER MENU ----
// The menu is open when .hamburgerMenu has the class "open". CSS does the rest:
// it shows the list and swaps the DwInk dashes icon for the DwInk "x".
function setMenuOpen(isOpen) {
  const menu = document.querySelector('.hamburgerMenu');
  const icon = document.querySelector('.hamburgerIcon');
  if (!menu || !icon) return;
  menu.classList.toggle('open', isOpen);
  icon.classList.toggle('open', isOpen);
  // tell screen readers whether the menu is open
  icon.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  icon.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  // the stick woman does "ta-da" while the menu is open (see updateNavWoman below)
  menuIsOpen = isOpen;
  updateNavWoman();
}
function toggleMenu() {
  const menu = document.querySelector('.hamburgerMenu');
  setMenuOpen(!menu.classList.contains('open'));
}

// ---- STICK WOMAN (mobile) ----
// One pose per page, in page order: cover, Who I Am, What I Build, What's Next.
// "none" hides her in the header on What's Next, because there she walks in and bows instead.
const PAGE_POSES = ['wave', 'hips', 'blocks', 'none'];
let openPage = 0;          // which page is showing (pages.js tells us)
let menuIsOpen = false;    // is the hamburger menu open?

function updateNavWoman() {
  const woman = document.querySelector('.navWoman');
  if (!woman) return;
  // menu open always wins: she does "ta-da"
  woman.dataset.pose = menuIsOpen ? 'tada' : (PAGE_POSES[openPage] || 'wave');
}

// Restart the bow animation: take the class off, force the browser to notice, put it back.
function playBow() {
  const bow = document.querySelector('.bowWoman');
  if (!bow) return;
  bow.classList.remove('is-on');
  void bow.offsetWidth; // "reflow" trick: makes the animation start over from the beginning
  bow.classList.add('is-on');
}

// pages.js fires "pagechange" every time a page opens
document.addEventListener('pagechange', (e) => {
  openPage = e.detail.page;
  updateNavWoman();
  if (openPage === 3) playBow(); // 3 = What's Next, every time it opens
});
// Close the menu when: a link inside it is tapped (pages.js then flips to that page),
// the user taps anywhere outside it, or presses Escape.
document.addEventListener('click', (e) => {
  const menu = document.querySelector('.hamburgerMenu');
  if (!menu || !menu.classList.contains('open')) return;
  const tappedLink = e.target.closest('#mobileMenu a');
  const tappedOutside = !menu.contains(e.target);
  if (tappedLink || tappedOutside) setMenuOpen(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setMenuOpen(false);
});
//LOADING SCREEN LOGIC
(() => {
    const overlay = document.getElementById('preloader');
    const percentEl = document.getElementById('percent');
    const fillEl = document.querySelector('.battery-fill');
    const dots = document.getElementById('dots');
  
    // Configuration
    const TOTAL_TIME = 10_000; // 60 seconds
    const START_TIME = performance.now();
    const EASE = t => 1 - Math.pow(1 - t, 3); // easeOutCubic
  
    function animate() {
      const elapsed = performance.now() - START_TIME;
      const progress = Math.min(1, elapsed / TOTAL_TIME);
      const eased = EASE(progress);
  
      const percent = Math.round(eased * 100);
      fillEl.style.setProperty('--progress', percent);
      percentEl.textContent = percent + '%';
  
      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        // Fully loaded — fade out
        setTimeout(() => {
          overlay.classList.add('hidden');
          setTimeout(() => {
            overlay.remove();
            // a #contact link opens straight to What's Next, so her bow played behind
            // the loading screen. Play it again now that people can see it.
            if (openPage === 3) playBow();
            const mobileTitle = document.querySelector('.mobileTitle');
            if (mobileTitle) {
              mobileTitle.style.animation = 'none';
              mobileTitle.offsetWidth; // reflow
              mobileTitle.style.animation = '';
            }
          }, 800);
        }, 400);
      }
    }
    requestAnimationFrame(animate);
  
    // Animated dots
    setInterval(() => {
      dots.textContent = dots.textContent.length < 3 ? dots.textContent + '.' : '.';
    }, 400);
  })();


  //DEPLOYMENT SCROLL LOGIC
  const cards = document.querySelectorAll('.t-card');

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.style.opacity = 1;
      entry.target.style.transform = "translateY(0)";
    }
  });
}, { threshold: 0.2 });

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
cards.forEach(card => {
  if (reduceMotion) return;
  card.style.opacity = 0;
  card.style.transform = "translateY(40px)";
  observer.observe(card);
});

//NAV MODE BUTTON LOGIC
// TODO: set to true when the Blender 3D portrait is ready and the #modeToggle button is restored in index.html.
// While false the site always loads in Creator Mode (data-mode "dev"), ignoring any saved dw_mode.
window.DW_DEV_MODE_ENABLED = false;
(() => {
  const toggle = document.getElementById("modeToggle");
  const root = document.documentElement;

  function setMode(mode) {
    root.setAttribute("data-mode", mode);
    localStorage.setItem("dw_mode", mode);

    if (toggle) {
      const isCreator = mode === "creator";
      toggle.setAttribute("aria-pressed", String(isCreator));
      toggle.textContent = isCreator ? "Creator Mode" : "Developer Mode";
    }
  }

  // Load saved preference
  const saved = window.DW_DEV_MODE_ENABLED ? localStorage.getItem("dw_mode") : null;
  setMode(saved === "creator" ? "creator" : "dev");

  // Toggle on click
  if (toggle) {
    toggle.addEventListener("click", () => {
      const current = root.getAttribute("data-mode") || "dev";
      setMode(current === "creator" ? "dev" : "creator");

      // Reset walker to start position
      const walker = document.getElementById('walker');
      if (walker) {
        const legLeft = walker.querySelector('.leg-left');
        const legRight = walker.querySelector('.leg-right');
        const armLeft = walker.querySelector('.arm-left');
        const armRight = walker.querySelector('.arm-right');
        const handbag = walker.querySelector('#handbag');
        const walkerBody = walker.querySelector('#walkerBody');
        const walkerHead = walker.querySelector('#walkerHead');

        legLeft.setAttribute('x1', '32'); legLeft.setAttribute('y1', '34'); legLeft.setAttribute('x2', '28'); legLeft.setAttribute('y2', '50');
        legRight.setAttribute('x1', '32'); legRight.setAttribute('y1', '34'); legRight.setAttribute('x2', '36'); legRight.setAttribute('y2', '50');
        armLeft.setAttribute('x1', '32'); armLeft.setAttribute('y1', '20'); armLeft.setAttribute('x2', '22'); armLeft.setAttribute('y2', '30');
        armRight.setAttribute('x1', '32'); armRight.setAttribute('y1', '20'); armRight.setAttribute('x2', '42'); armRight.setAttribute('y2', '30');
        handbag.style.transform = '';
        walkerBody.style.transform = '';
        walkerHead.style.transform = '';
        if (window.restWalker) window.restWalker();
      }
    });
  }
})();

//ABOUT LOGIC
// Scroll reveal for About cards
document.querySelectorAll("#about .card").forEach((el) => {
  if (reduceMotion) return;
  el.style.opacity = 0;
  el.style.transform = "translateY(18px)";
});

const aboutObs = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting) {
      e.target.style.opacity = 1;
      e.target.style.transform = "translateY(0)";
      e.target.style.transition = "opacity .6s ease, transform .6s ease";
      aboutObs.unobserve(e.target);
    }
  });
}, { threshold: 0.2 });

if (!reduceMotion) document.querySelectorAll("#about .card").forEach((el) => aboutObs.observe(el));