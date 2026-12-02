# Implementation Plan: Sketchbook redesign

Repo facts (read, not assumed): static site, no package.json, no build, no tests, no lint. Files: `index.html` (1112 lines, inline CSS for game layer + 5 inline scripts), `styles.css` (1692), `mobilestyles.css` (406), `mediaqueries.css` (11), `script.js` (208), `game.js` (ES module, Three.js 0.160 via importmap from unpkg; do not touch). Assets use absolute paths (`/assets/...`), so serve from the repo root. Breakpoint for mobile vs desktop is **1200px** (`#desktopHero`/`#desktopNav`/`.skill-rail-wrap` hide, `#mobileHero`/`#hamburgerNav`/`.walker-divider` show). Single-page, anchors `#about #deployments #contact`. Branch `ps-03` has uncommitted user WIP in game.js, index.html, mobilestyles.css, script.js, styles.css, .vscode/settings.json.

"Build/tests pass today" = nothing to run. Verification is: serve + headless Chrome screenshots + console errors (commands in Verification below).

## Design decisions

**Concept.** One sketchbook, page by page. Each section is a "page" of paper with a mono folio ("02 / who i am") and hairline rules. No cards, no pills, no gradients, no glow.

**Page structure.** Keep the single `index.html` and anchors. Reason: the game launcher (`#gameToggle`, `#mobileGameToggle`), walker scripts, contact dialog and Formspree script all depend on one document; routes would require rewiring them for no gain. "Broken up" is done visually: each section is a full-width page with large vertical padding, folio, hairline top rule, alternating layouts.

**Palette (tokens in `:root`, replace `--bg/--text/--muted/--line/--accent`).**
- `--paper #f1ebdd`, `--paper-2 #e8e0cf` (alt page tint)
- `--ink #1d1b18` (text), `--graphite #57524a` (secondary text, 6.9:1 on paper), `--rule rgba(29,27,24,.18)`
- `--accent #b3402a` (vermilion, one accent: signature, `clicks.`, focus ring, active tech item). Contrast on paper ≈ 4.9:1, use for text ≥ 18px or underlined text only; focus ring is 2px.
- Paper grain: SVG feTurbulence data-URI on `body::before` at ~5% opacity (no new binary). The game overlay (`#gameLayer`, `#desktopLegend`, `#exitBtn`) stays dark and is not restyled.

**Type.** Headings and display: Fraunces (italic for page titles). Body: Inter (already loaded, keep). Labels, folios, legend, tech strip: IBM Plex Mono. Signature only: Caveat. One Google Fonts `<link>` in index.html (replace the existing Inter-only link), remove the Doto/Jersey `@import` at styles.css:2 once nothing uses them (Jersey is used by `.label` at styles.css:128, which is the preloader; restyle to Plex Mono).

**Hero (desktop >1200px).** Paper background. Centre-right: `<figure class="sketch-portrait">` with the 3D sketch face and a caption "fig. 1, self-portrait". Left, vertically centred: a **legend** (`<dl class="legend">`) in mono small text with swatches: a solid ink square + `CODER` + "code that <button id=gameToggle>clicks.</button>"; a hatched square + `CREATOR` + "designs that captivate." Bottom-right of the figure: signature "Dnaya Wilson" in Caveat, accent colour, with a hand-drawn SVG underline stroke. Semantic `<h1>` = "Dnaya Wilson, Creative Developer" (visually small, Fraunces). `#gameToggle` keeps its id and text node behaviour (the inline script replaces its innerHTML with typed "DRIVES..." and appends a `#particleCanvas`); restyle it as accent underlined text, hide the green particle canvas (`#particleCanvas{display:none}`), do not edit the script.

**Hero (mobile ≤1200px).** `#mobileHero` loses the green Courier typing title and the `PastelMe2.png` background. Stack: small "Dnaya Wilson" Fraunces title, "Creative Developer" mono, the same `.sketch-portrait` (second instance), legend below, signature. `#mobileGameToggle` keeps id and click handler; present it as the CODER legend entry (`CREATOR === CODER` copy becomes the legend; the CODER word remains the button).

**3D face effect (new `sketch-portrait.js`, ES module, uses the existing importmap `three`).**
- Source art: `assets/DnayaInPastel.png` (1200x1600, face region roughly x 370..690, y 700..1185, on navy `#0d1323`; image has padding outside the navy band). Use for both desktop and mobile instances. Do not delete other assets.
- A subdivided `PlaneGeometry` (e.g. 120x150 desktop, 60x75 mobile) with a `ShaderMaterial`. Texture UVs crop to the face region.
- Fragment shader: luminance to graphite ink; two-angle crosshatch gated by darkness; paper colour elsewhere; navy background removed by a colour mask (blue dominance `b - r` plus luminance, feathered) intersected with a soft elliptical crop so hair is kept and navy never shows. The right-half stipple stays as natural stipple. Normal-based light from `dFdx/dFdy` of height gives shaded relief.
- Vertex shader: height = smoothed luminance * small + elliptical dome so the face has a real depth profile.
- Motion: pointer yaw ±8°, pitch ±5° lerped, plus slow idle sway (~12 s period). Pause when offscreen (IntersectionObserver), tab hidden, or game active (`#gameLayer` display != none).
- Degradation: (1) HTML ships with a plain `<img>` fallback inside the figure (alt text "Self-portrait, half photograph and half stippled drawing"). The CSS version of the sketch look: `filter: grayscale(1) contrast(1.15)`, `mix-blend-mode: multiply` on paper, feathered `mask-image` radial gradient, optional CSS `perspective` tilt on pointer. The canvas replaces it only after WebGL init and texture load succeed. (2) `prefers-reduced-motion: reduce`: render one still frame at a fixed 4° yaw, no loop, no pointer listeners. (3) Coarse pointer / ≤1200px: lower segments, `devicePixelRatio` cap 1.5, no pointer tilt, gentle idle sway only if motion is allowed.

**Developer Mode button.** Keep id `#modeToggle`, label swap ("Developer Mode" / "Creator Mode"), `aria-pressed`, `localStorage dw_mode`, and the walker reset in script.js. Restyle: small mono, 1px ink border, square corners, paper bg, invert on hover. Visible effect of `data-mode="creator"`: paper gets a faint graph-paper grid (blueprint notes layer) and the tech strip shows its item numbers. Behaviour is otherwise unchanged. Note this as a change in the summary (previous effect was a blue border colour).

**Stick figures and tech strip.** Keep `#walker` (desktop strip), `.wd-walker` x3 (mobile dividers) and all their scripts. Restyle only: CSS `stroke:var(--ink)` / `fill` overrides on the SVGs (their `stroke="white"` presentation attributes lose to CSS), thinner line, pencil feel. Strip `.skill-rail-wrap`: no tint, hairline top/bottom (1px `--rule`), mono labels 13px in `--graphite`, `.skill-item.active` ink + 1px accent underline. Divider skills `.wd-skill` same. Labels stay HTML, CSS, JavaScript, TypeScript, Angular, Three.js, Motion. Keep markup order.

**Who I Am.** Page 02. Fraunces italic title in ink (no gradient). Two columns: left Experience as a hairline timeline (ink dots), right Skills as plain-text rows (`Languages` label in mono, items inline separated by "·" via CSS; the existing `<span>` tags stay, only styled) and Education. "DESIGN. DEVELOP. DELIVER." in mono small caps, graphite.

**What I Build.** Page 03. Replace the 2x2 boxes with four "plates" in one column, image left/right alternating. Each plate: `<figure>` framed like a taped sketch (1px ink border, two small tape corners via pseudo-elements, 1deg rotation max), caption "plate 01"; text side: Fraunces title, year in mono, description, tech as one mono line "JavaScript / Three.js / CSS / UI/UX", links as underlined text with arrow ("View", "Play game"). Link targets, `onclick` for PLAY GAME, and copy stay unchanged. Images: Digital Illustration uses existing `assets/DnayaInPastel.png` (object-fit cover, object-position on the face). Interactive Portfolio, 3D Car Racing Game and Cloud Calculator use `assets/placeholders/plate-placeholder.svg` (new file, pencil-hatch box with the text "PLACEHOLDER: replace with project art") and each `<img>` has `data-placeholder="replace-me"` and an HTML comment naming the file to swap.

**What's Next.** Page 04. No box, no gradient button. Large Fraunces italic "Ready to create something amazing?", paragraph, LinkedIn and GitHub as underlined text links with ink icons, `#openContact` "Connect →" as 1px ink outlined button that inverts on hover. Dialog `#contactDialog` restyled to paper/ink; form logic and Formspree script untouched. Footer: mono, hairline top rule, copyright text unchanged.

**Preloader.** Restyle only (paper bg, ink outline battery, graphite fill, no gloss/reflection). The 10 s timer stays (content/behaviour unchanged); flag in the summary that it is long and recommend shortening.

**Nav.** Paper bar with hairline bottom. `DW` becomes an italic Fraunces monogram. Links mono, lowercase via CSS only (copy unchanged), underline on hover/focus. Add `a:focus-visible, button:focus-visible {outline:2px solid var(--accent); outline-offset:3px}` globally. Mobile has no menu today (hamburger markup is commented out): leave as is and note it.

**Motion.** Slow only: 400-600 ms fades on scroll reveal (existing IntersectionObservers set inline opacity/transform; keep). Wrap all CSS animations and transitions in `@media (prefers-reduced-motion: reduce)` overrides (`animation:none; transition:none`), and make the scroll-reveal observers set final state immediately when reduced motion is on (edit script.js reveal blocks, minimal).

**Constraints honoured.** No assets removed. Content, links, Formspree, game launch and Developer Mode logic unchanged. Legacy CSS gets overridden by editing/removing the old rules in place, not by `!important` stacking; where mobilestyles.css uses `!important` for hero, delete those hero rules.

## Items (ordered; each leaves the site working)

- [ ] 0. Checkpoint existing WIP so the redesign diff is clean. `git add game.js index.html mobilestyles.css script.js styles.css && git commit -m "chore: checkpoint in-progress game and mobile fixes"`. Leave `.vscode/settings.json` unstaged and untouched.
      Verify: `git status --short` shows only `.vscode/settings.json`.

- [ ] 1. FEAT-001 (foundation, chrome, hero). Tokens, fonts, paper grain, global focus + reduced-motion rules, nav, Developer Mode button, preloader restyle, tech strip + walkers restyle, new hero markup (legend, signature, figure with img fallback) in both `#desktopHero` and `#mobileHero`, `sketch-portrait.js` with fallbacks, mobile hero CSS rewrite. Files: `index.html`, `styles.css`, `mobilestyles.css`, `mediaqueries.css`, `sketch-portrait.js` (new). Commit as 2-3 logical commits (`feat: sketchbook foundation and nav`, `feat: sketch portrait hero`).
      Verify: serve and screenshot hero at 1440x900 and 390x844; no console errors; `#gameToggle` click types "DRIVES..." and opens the game; Developer Mode toggles label.

- [ ] 2. FEAT-002 (inner pages, polish, evidence). Who I Am, What I Build plates + placeholder SVG, What's Next, dialog, footer, script.js reveal tweak. Then screenshots and summary. Files: `index.html`, `styles.css`, `mobilestyles.css`, `script.js`, `assets/placeholders/plate-placeholder.svg` (new), `.agents/tasks/sketchbook-redesign/screenshots/*.png`, `.agents/tasks/sketchbook-redesign/summary.md`. Commit: `feat: sketchbook inner pages`, `docs: redesign summary and screenshots`.
      Verify: screenshots for hero, who-i-am, what-i-build, whats-next at desktop and mobile; links check; summary.md lists decisions, files, placeholders.

## Verification (no build/tests/lint exist)

```
cd /Users/dnayawilson/Documents/GitHub/dnaya-personal-portfolio
python3 -m http.server 8765 >/tmp/dw-server.log 2>&1 &     # serve from repo root
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CH" --headless=new --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader \
  --hide-scrollbars --window-size=1440,900 --virtual-time-budget=16000 \
  --screenshot=.agents/tasks/sketchbook-redesign/screenshots/hero-desktop.png http://127.0.0.1:8765/index.html
```
The preloader runs 10 s, so the virtual time budget must be ≥ 15000. Full-page captures: use a tall window (e.g. 1440x4600 desktop, 390x6500 mobile). Console errors: add `--enable-logging=stderr --v=0` and read stderr for "Uncaught"/"404". Stop the server at the end (`kill %1` or by pid). Also test fallback: capture once with `--disable-gpu --disable-webgl` and once with `--force-prefers-reduced-motion`; hero must still show a sketch face.

## Digest

| File | Block to change | Covered by | Verified |
|---|---|---|---|
| `index.html` | `<head>` fonts link (line 13) and inline `<style>` is game-only, leave; `#desktopNav` (83-97) incl. `#modeToggle`; `#desktopHero`/`#hero` (114-127) with `.heroText` x2, `#gameToggle`; `#mobileHero` (129-139) with `#mobileGameToggle`; skill rail (158-215); `#about` (215-323), `#deployments` (348-427), `#contact` (452-490), `<footer>` (535); add `<script type="module" src="sketch-portrait.js">` after the importmap (line ~574) | screenshots + console | file read; uncommitted WIP is user's |
| `styles.css` | line 2 `@import` Doto/Jersey; `.label` 128 (Jersey); `nav`/`a` 124-175; `.mode-toggle` 177-193; mode vars 197-240; `:root`/`body` 288-320; `#hero`/`.heroText`/`.heroTitle`/`.heroP`/`@keyframes gradientShift` 322-412; `#desktopHero` 415; skill rail/walker 424-560; sections 693-1300 (`.section-title`, `.skills-grid`, `.skill-tags`, `.resume-*`, `.projects-grid`, `.project-*`, `.contact-*`, `.cta-button`); `#about/#deployments/#contact` backgrounds 1262-1290; preloader 5-112 | screenshots | read |
| `mobilestyles.css` | `#hamburgerNav` bg (hard-coded navy, `!important`); `@media (max-width:1200px)` block from line ~106: `#mobileHero` bg `PastelMe2.png` (156), `.mobileHeader`, `.mobileTitle` (green Courier typing), `.mobileSubtitle`, `.mobileP`; `.walker-divider`, `.mobile-rail`, `.mobile-marquee` | screenshots at 390 and 1024 widths | read |
| `mediaqueries.css` | `#hamburgerNav` bg `#111D41` inside `max-width:1200px`; change to token | screenshots | read |
| `script.js` | reveal observers for `.t-card` and `#about .card` set inline opacity/transform; mode toggle block (keep logic); preloader (keep timer) | manual: toggle, scroll | read |
| `sketch-portrait.js` (new) | export none; auto-init on `.sketch-portrait` figures | screenshots with/without WebGL/reduced motion | Three 0.160 importmap exists in index.html |
| `assets/placeholders/plate-placeholder.svg` (new) | hatch placeholder | screenshot | n/a |

Not touched: `game.js`, `index-old.html`, existing images, `CHANGELOG.md` (append one line under the newest section is acceptable).
Verified today: no package.json, no npx/node, no tests or lint; python3 (no PIL/numpy) and Google Chrome exist for serving and headless screenshots.
