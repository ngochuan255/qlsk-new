# EventHub React homepage

The homepage is a single React app served by the existing Spring Boot application.
It uses the free React Bits components PillNav, Aurora, BlurText, StarBorder,
Carousel, SpotlightCard, AnimatedContent, MagicBento and ScrollReveal.

## Build

```powershell
cd D:\QLSK\frontend\home-effects
npm ci
npm run build
```

The build emits `home-app.js`, `home-app.css` and license files into the existing
Spring Boot static asset folder. These generated files ship with the source;
Node is not needed to run the packaged JAR. Rebuild and restart Spring Boot to deploy.

```powershell
cd D:\QLSK
node test-frontend.cjs
node test-homepage.cjs
node test-homepage-live.cjs # requires the packaged app running on port 8080
```

## Compatibility

`/api/categories`, `/api/events/public` and their existing filter parameters are
unchanged. Shared `api.js` and `auth.js` retain the token/user and role-route
contracts. Legacy homepage DOM controllers and global GSAP are not loaded.
The rest of the application is unchanged. A static HTML fallback remains if
the app bundle cannot load; normal API failures have independent retry controls.

## Motion and layout

All sections share local Vietnamese-capable Plus Jakarta fonts and white/lavender
tokens. Original event posters are displayed with `object-fit: contain`.
The slider controls images; its active caption grows naturally below it to avoid
clipping long event names. It never autoplays and supports arrows, keyboard and swipes.
Aurora is omitted below 768px and with reduced motion, uses dpr=1 and stops
offscreen/in hidden tabs. Live motion preference changes are observed.

## Upstream sources and local adaptations

Official registry URLs are recorded in `react-bits/registry-sources.json`.
The upstream license is retained and copied into the served files.

- BlurText uses a span to provide valid markup inside the existing h1.
- StarBorder accepts an external active state for keyboard focus and exposes a
  decorative canvas class for visibility styling.
- Carousel labels are Vietnamese; inactive slides are inert/hidden to assistive
  technology; zero-peek mode omits the upstream edge bleed to prevent mobile overflow.

All other React Bits source remains unmodified. GSAP is bundled once via the
React Bits components, which own their scoped animation cleanup.
