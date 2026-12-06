# Sketchbook redesign: review (ps-03 vs 9353452), iteration 2

Whole-site restyle into a paper and ink sketchbook: legend-style CODER/CREATOR, a Caveat signature, a crosshatch portrait, and taped "plate" project pages. Content, hrefs, ids and scripts are preserved. The last commit (4005926) fixes the evidence and fallback problems raised in iteration 1.

Watch for: (1) the CSS fallback portrait is darker and heavier than the WebGL one, with a smoky oval vignette (confirmed, non-blocking); (2) `reduced.png` is nearly byte-identical to `nowebgl.png` and `hero-desktop.png`, so it probably shows the fallback and not the WebGL still frame the summary describes (likely).

**Verdict**: APPROVED

## High-level view
Decision 1 is met. Paper palette, Fraunces italic titles, mono folios, hairline rules and taped plates give the inner pages a consistent sketchbook feel, with no cards, pills, gradients or pixel font. The plates screenshot shows the restraint holds.

Decision 2 is met on the WebGL path. The captured head is crosshatched with depth shading on cream paper, and it reads as a graphite drawing. The fallback (no WebGL) is now posterized with a hatch overlay and sits on paper in an oval mask. The plate no longer shows a navy rectangle. The fallback is heavier and more smudgy than the WebGL version but still reads as a drawing.

Decision 3 is met. CODER and CREATOR are small mono labels with an ink swatch and a hatched swatch. The taglines are in serif beneath them, and the signature is in vermilion Caveat with an underline. The hero no longer has loud pixel headings.

Constraints: the game launcher, Developer Mode, Formspree script and contact dialog are untouched in logic. The prior review's unverified interactions are now covered by a scripted click-through on the real page (mode toggle, dialog, game launch), recorded in the summary and in commit 4005926. No assets were removed. Focus-visible outlines and reduced-motion rules are in place. Placeholders are documented in summary.md.

<details>
<summary>Issues (4)</summary>

1. **Fallback portrait weight (confirmed, non-blocking)**: the no-WebGL face has a dark smoky vignette and flat gray planes. Lighten the mask edge and the mid-gray posterize level if you want it closer to the WebGL look.
2. **Reduced-motion evidence (likely)**: `reduced.png` is about the same size as `nowebgl.png`, so it is probably the fallback image. Confirm the WebGL still frame renders under `prefers-reduced-motion`, or update the summary to say the fallback is shown.
3. **Placeholders (confirmed)**: plates 01, 03 and 04 still use the hatched placeholder SVG. Replace them with real project art, as listed in summary.md.
4. **Chromium-only crop (confirmed)**: the Digital Illustration plate uses `object-view-box`. Other browsers show the uncropped image. Add a fallback crop if Safari and Firefox matter.

</details>

<details>
<summary>Details</summary>

### Portrait: WebGL crosshatch versus CSS fallback
The WebGL capture shows the head hatched against paper with a clean silhouette. The fallback applies an SVG posterize filter plus a graphite hatch overlay inside an elliptical feathered mask. The mask edge produces a dark smudge around the face and the posterized planes are flat. It is acceptable as a degraded mode but is the weakest-looking state, and it is also what users see on devices where WebGL fails or before the texture loads. The half-photo, half-stipple split comes from the source artwork `DnayaInPastel.png` and is preserved on purpose.

### Evidence quality
The recaptured screenshots now show the hero instead of the preloader, which resolves the earlier issue. Mobile shots are a 390px iframe in a 500px window. That is an acknowledged limitation, and the hero-mobile frame shows the portrait, signature area and CODER legend stacking without overflow.

</details>

<details>
<summary>File map</summary>

index.html: hero markup, plates. styles.css: tokens, all sections. mobilestyles.css and mediaqueries.css: mobile hero. script.js: reduced-motion reveal fix. sketch-portrait.js: new WebGL portrait. assets/placeholders/plate-placeholder.svg: new. Full diff: `git diff 9353452..ps-03`.

</details>
