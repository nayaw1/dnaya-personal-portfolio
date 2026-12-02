# Sketchbook redesign: summary

Branch `ps-03`, local commits only (not pushed).

## Design decisions

- **Concept.** The site reads as one artist's sketchbook. Each section is a "page" with a mono folio (`02 / who i am`), a hairline top rule, a large Fraunces italic title, and generous vertical spacing. There are no cards, pills, gradients, glow or pixel font on the main pages.
- **Page structure.** Still a single `index.html` with anchors `#about`, `#deployments`, `#contact`. The game launcher, walker scripts, contact dialog and Formspree script all depend on one document, so the pages are separated visually instead of becoming separate routes.
- **Palette** (`:root` in `styles.css`): paper `#f1ebdd`, alt page tint `#e8e0cf` (used behind What's Next), ink `#1d1b18`, graphite `#57524a` (secondary text, about 6.9:1 on paper and 5.9:1 on the alt tint), rule `rgba(29,27,24,.18)`, one vermilion accent `#b3402a` (signature, `clicks.`, focus ring, hover states). Paper grain is an SVG noise layer on `body::before`.
- **Type.** Fraunces for headings and titles (italic for page titles), Inter for body text, IBM Plex Mono for labels, folios, the legend, the tech strip and links, and Caveat only for the signature. The Doto/Jersey pixel fonts were removed.
- **Hero.** The face is shown as a graphite sketch on paper (`sketch-portrait.js`, Three.js shader with crosshatching, depth displacement, pointer tilt and idle sway). CODER and CREATOR are a legend (`<dl class="legend">`) with ink and hatched swatches. The taglines are unchanged. "Dnaya Wilson" is signed in Caveat with a hand-drawn underline.
- **How the 3D effect degrades.** The HTML ships a plain `<img>` with a CSS sketch treatment (grayscale, contrast, multiply blend, feathered mask). A WebGL canvas replaces it only after init and texture load succeed. With `prefers-reduced-motion` a single still frame is rendered. Coarse pointers and widths up to 1200px get fewer segments, a DPR cap of 1.5 and no pointer tilt. Rendering pauses when the portrait is offscreen, the tab is hidden, or the game is open.
- **Who I Am.** The experience timeline is a hairline ink line with ink dots. Skills are plain inline text separated by `·`; the `<span>`s are kept. Experience tags are a mono `A / B / C` line. `DESIGN. DEVELOP. DELIVER.` is set as a mono tagline.
- **What I Build.** The four boxes are now four alternating "plates". Each plate is a taped, slightly rotated figure next to a text column: Fraunces title, mono year, description, a mono tech line, and underlined text links with an arrow.
- **What's Next.** The box, gradient and glow are gone. It has a large Fraunces italic heading, LinkedIn and GitHub as underlined mono links with ink icons, and an outlined `Connect →` button that inverts on hover. The contact dialog uses paper and ink: square corners, underlined inputs, an outlined Cancel button and a solid ink Send button.
- **Footer.** Mono text on a hairline rule. The copy is unchanged.
- **Stick figure and tech strip.** The markup and scripts are unchanged. The SVGs are restyled to ink strokes with CSS. The strip is mono labels between hairlines, and the active item is shown in ink with an accent underline.
- **Preloader.** Restyled as an ink-outline battery with a hatched fill. The 10-second timer is unchanged. **Recommendation:** shorten it to about 2–3 s or skip it on repeat visits, because 10 s is a long wait before any content appears.
- **Mobile has no menu.** The hamburger markup was already commented out before the redesign and stays that way. Navigation on mobile is scrolling only. Consider adding a small mono menu later.

## Files changed

- `index.html`: font link; new hero markup (desktop and mobile); `sketch-portrait.js` module tag; folios on the three section titles; the project cards rewritten as `article.plate` with `figure.plate-figure`.
- `styles.css`: tokens, fonts, grain, focus and reduced-motion rules, nav, Developer Mode, preloader, hero, strip and walkers (FEAT-001); section titles, Who I Am, plates, contact, dialog/form/buttons, footer, and `@media (max-width:1200px)` rules for the inner pages (FEAT-002). A legacy duplicate `.section-title{display:flex}` rule and the white `h2` rule were removed.
- `mobilestyles.css`, `mediaqueries.css`: mobile hero rewrite and nav background tokens (FEAT-001).
- `script.js`: the `.t-card` and `#about .card` reveal observers no longer hide elements under `prefers-reduced-motion: reduce`.
- `sketch-portrait.js` (new): the 3D sketch portrait.
- `assets/placeholders/plate-placeholder.svg` (new): a pencil-hatch placeholder labelled "PLACEHOLDER: replace with project art".
- Not touched: `game.js`, `index-old.html`, existing assets, `.vscode/settings.json`.

## Placeholders to replace

Each placeholder is an `<img data-placeholder="replace-me">` in `index.html` inside `#deployments`, with a `<!-- TODO: ... -->` comment above it. To swap one, add the image under `assets/`, change the `src`, update the `alt`, and remove `data-placeholder`.

| Plate | Project | Current src | Suggested replacement |
|---|---|---|---|
| plate 01 | Interactive Portfolio | `/assets/placeholders/plate-placeholder.svg` | screenshot or sketch of this site |
| plate 03 | 3D Car Racing Game | `/assets/placeholders/plate-placeholder.svg` | game screenshot, e.g. `assets/plate-racing-game.png` |
| plate 04 | Cloud Calculator | `/assets/placeholders/plate-placeholder.svg` | calculator screenshot, e.g. `assets/plate-cloud-calculator.png` |

Plate 02 (Digital Illustration) already uses `/assets/DnayaInPastel.png`. It is cropped to the face with `object-view-box` in Chromium; other browsers show the full image with `object-fit: cover`.

## Behaviour changes

- **Developer Mode:** the toggle, label swap, `aria-pressed`, `localStorage dw_mode` and the walker reset are unchanged. The visible effect is different: it used to switch to a blue border colour, and now it shows a faint graph-paper grid and numbers on the tech strip items.
- **Hero game launcher:** `clicks.` (desktop `#gameToggle`) and the mobile CODER button (`#mobileGameToggle`) still launch the game. The green particle canvas from the typing effect is hidden.
- **Reduced motion:** the scroll-reveal elements show their final state immediately, CSS animations and transitions are turned off, and the portrait renders one still frame.
- **Content and links:** unchanged. The project and contact hrefs are the same, and the Play Game `onclick` is identical. The GitHub link still uses its original icon, which looks like the GitLab logo; consider swapping it for the GitHub mark.

## Screenshots

These are in `screenshots/`:

- `hero-desktop.png`, `who-i-am-desktop.png`, `what-i-build-desktop.png`, `whats-next-desktop.png`, `dialog-desktop.png`, and the full-page `full-desktop.png` (1440 wide)
- `hero-mobile.png`, `who-i-am-mobile.png`, `what-i-build-mobile.png`, `whats-next-mobile.png`, and the full-page `full-mobile.png` (390-wide iframe in a 500-wide window, because headless Chrome will not make a window narrower than about 500px)
- From FEAT-001: `strip-desktop.png`, `strip-mobile.png`, `nowebgl.png` (CSS fallback), `reduced.png` (still frame)

### How they were captured

The screenshots were taken from temporary copies of the page, which have since been deleted. In those copies:

- the preloader was hidden and its timer shortened;
- section shots shifted the body with `translateY`, because the page script clears the URL hash;
- a wrapper page put the site in a 390px iframe.

The real pages were not changed for screenshots.
## Review fixes (iteration 2)
- **Fallback now reads as a drawing.** The CSS fallback runs the image through an SVG `#pencilTone` filter (grayscale, 4-level posterize) and overlays a graphite hatch, so both halves look drawn. The Digital Illustration plate uses the same filter, the hero crop and an elliptical mask, so the navy backdrop no longer shows on the paper page.
- **WebGL path verified.** Captured with SwiftShader and a real-time wait (`--timeout=12000`, no virtual time): `hero-desktop-webgl.png` shows the crosshatched, depth-shaded head with the stipple half. `hero-mobile.png` is the same via a 390px iframe. Virtual-time captures never finish the texture load, so they show the fallback.
- **Evidence recaptured** with the preloader hidden on a temporary copy: `hero-desktop.png`, `nowebgl.png` (WebGL disabled), `reduced.png` (reduced motion), `hero-mobile.png`, `what-i-build-desktop.png`, `plates-desktop.png`. `hero-desktop-live.png` (a preloader frame) was removed.
- **Click-through run on the real page** (scripted clicks in headless Chrome, preloader hidden): Developer Mode label Developer Mode to Creator Mode with `aria-pressed=true` and `data-mode=creator`; `#openContact` opens `#contactDialog`; `#gameToggle` types "DRIVES..." and `#gameLayer` becomes `display:block`. No uncaught errors or 404s in stderr.
- Note: `object-view-box` is Chromium-only; other browsers show the full plate image, still sketch-filtered.
