# EventHub React homepage

The homepage is a single React app served by the existing Spring Boot application.
It uses the free React Bits components PillNav, Silk,
Carousel, SpotlightCard, AnimatedContent, MagicBento and ScrollReveal.

## Build

```powershell
cd D:\QLSK\frontend\home-effects
npm ci
npm run typecheck
npm run lint
npm run build
npm test
```

The build emits `home-app.js`, `home-app.css`, `event-detail.js`, `event-detail.css` and license files into the existing
Spring Boot static asset folder. These generated files ship with the source;
Node is not needed to run the packaged JAR. Rebuild and restart Spring Boot to deploy.

```powershell
cd D:\QLSK
node test-frontend.cjs
node test-homepage.cjs
node test-homepage-live.cjs # requires the packaged app running on port 8080
node frontend/home-effects/test/ascii-live.cjs # real public detail data and served asset hashes
```

## Compatibility

`/api/categories`, `/api/events/public` and their existing filter parameters are
unchanged. Shared `api.js` and `auth.js` retain the token/user and role-route
contracts. Legacy homepage DOM controllers and global GSAP are not loaded.
Event detail keeps its existing DOM controller, registration and seat-picker logic;
its small animation bundle uses the framework-independent `ascii-reveal/core` entry.
A static HTML fallback remains if
the app bundle cannot load; normal API failures have independent retry controls.

## Motion and layout

All sections share local Vietnamese-capable Plus Jakarta fonts. The hero uses a purple Silk background with light text; event sections use white/lavender tokens. Original event posters are displayed with `object-fit: contain`.
The slider controls images; its active caption grows naturally below it to avoid
clipping long event names. It never autoplays and supports arrows, keyboard and swipes.
Silk runs on desktop (dpr=1) and mobile (dpr=0.8, no bloom or pointer interaction), and stops offscreen/in hidden tabs. Reduced motion uses a static purple gradient; live preference changes are observed. The Silk source is vendored from React Bits (`src/content/Backgrounds/Silk`) under the existing license.

## ASCII reveal

Scroll entrances use the existing GSAP ScrollTrigger through `ScrollEntrance.tsx`.
Headings, copy, featured media, event cards and journey cards fade from opacity 0
to 1 and move up 28px as they travel from 92% to 64% of viewport height, with
0.75s smoothing. Each entrance settles once and stays readable on reverse scroll.
The shared layout observer refreshes trigger positions after API/slider/font
layout changes. Search form controls are outside these effects; reduced motion
and keyboard focus reveal content immediately. GSAP and ASCII use separate DOM
layers so the canvas stays aligned with its content.

`ascii-reveal` 0.3.0 is installed from GitHub, pinned to commit
`7339882106c2a3b771c44670344b448f5c5a674a`. The npm registry returned E404 at integration time.
Its React 17+ peer range includes this app's React 19. The separate Next.js scaffold
in `QLSK/apps/web` is not the EventHub UI and is not changed.

- `src/animations/AsciiRevealWrapper.tsx` waits for fonts and viewport entry, then
  reveals once. Hero uses `decode` / `cinematic`; card and carousel images use
  `dither` / `fast`. Cards stagger by 0 / 70 / 140 ms per row, with
  `data-ascii="surface"` on cards and `data-ascii="fade"` on detail links.
- `AsciiLoading.tsx` uses deterministic `AsciiSkeleton` patterns for pending event
  lists. The results counter uses the wrapper's `loading` transition. Existing
  `useHomepageData` requests, race protection, errors and retries are unchanged.
- Event detail shows ASCII skeletons before the existing API resolves. Title,
  metadata, description and reserved-aspect banner use core controllers; review
  refreshes and registration updates do not replay them. Missing/invalid/broken
  banners get a safe placeholder in the same space. Registration, seats and
  review inputs are outside the controllers.
- Live reduced-motion changes destroy reveal controllers and stop skeleton
  animation. The library also finishes slow frames with its fallback. The new
  reveal regions replace overlapping entrance animations.

The browser suite at `test/ascii-reveal.cjs` covers delayed data, scroll entry,
stable rerenders, detail controls, widths 320–1440px, and reduced-motion changes.
It also checks hero/banner geometry and slow image decoding during motion changes.
Screenshots are written to `target/ascii-checks`. Production checks use
`node test-homepage-live.cjs` after packaging and starting Spring Boot.
TypeScript/lint scripts cover the new animation components and detail controller;
the legacy JSX homepage is checked by the production bundler and browser suites.

Cross-origin images without CORS headers use the library's neutral glyph texture;
the original image still appears. No server-rendering or hydration path is added.

Integration files: `src/animations/AsciiRevealWrapper.tsx`, `AsciiLoading.tsx`, `ScrollEntrance.tsx`,
`ascii.css`, `src/event-detail.ts`, `src/assets.d.ts`, `src/homepage.jsx`,
`build.mjs`, `package.json`/lockfile, `tsconfig.json`, `eslint.config.mjs`,
`test/ascii-reveal.cjs` and `test/ascii-live.cjs`. Spring Boot entry pages are
`src/main/resources/static/index.html` and `event-detail.html`; generated bundles,
styles and licenses stay in `static/js/vendor/react-bits`.

Validation: TypeScript, scoped ESLint, production bundle and Maven package passed.
The existing homepage browser suite passed 19/19; packaged homepage checks covered
all 7 real events at 320/375/768/1024/1440px. Real detail checks covered 375/1440px
and exact hashes for seven served pages/assets. No uncaught browser errors.
Maven packaging used `-DskipTests`; the backend test suite, actual registration
POSTs, real devices and screen readers were not exercised by this frontend task.

## Upstream sources and local adaptations

Official registry URLs are recorded in `react-bits/registry-sources.json`.
The upstream license is retained and copied into the served files.

- The unused BlurText source remains vendored; the Hero now uses ASCII decode.
- StarBorder accepts an external active state for keyboard focus and exposes a
  decorative canvas class for visibility styling.
- Carousel labels are Vietnamese; inactive slides are inert/hidden to assistive
  technology; zero-peek mode omits the upstream edge bleed to prevent mobile overflow.

All other React Bits source remains unmodified. GSAP is bundled once via the
React Bits components, which own their scoped animation cleanup.

## Homepage controls

`src/HoverControl.jsx` shares the PillNav circular fill and rolling label motion across actions, account links, search, retry/reset, event links, mobile menu controls and carousel arrows. Carousel indicators use the same fill without duplicating their progress refs. The second visual label is hidden from assistive technology. Keyboard focus and touch presses receive the same colors; reduced motion switches immediately. Purple controls sit on light sections, pale lavender controls on the Silk hero, and logout uses a muted rose palette.
