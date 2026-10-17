# Homepage React Bits effects

These React islands enhance the existing Spring Boot homepage. Event loading, search,
authentication and navigation continue to use the existing HTML and JavaScript.

From this directory:

```powershell
npm ci
npm run build
```

The build writes self-contained assets to
`src/main/resources/static/js/vendor/react-bits/`. Commit the assets with the source;
the Spring Boot JAR does not require Node at runtime. Rebuild and restart the JAR to
serve changes at port 8080.

Official registry snapshots are recorded in `react-bits/registry-sources.json`.
The upstream license is preserved in `react-bits/LICENSE` and copied into the served assets.
Local adaptations: BlurText uses a span so it is valid inside the existing h1;
StarBorder accepts an external active state for the existing link's pointer/keyboard
interaction, and exposes its decorative canvas class for scoped visibility styles.

Aurora is omitted for reduced motion, uses a capped pixel ratio and stops offscreen
through the component's IntersectionObserver. Preferences are observed live.
The original heading remains available if the optional script fails to load.

Browser regression checks from the repository root:

```powershell
$env:PLAYWRIGHT_MODULE_PATH = 'D:/QLSK/frontend/home-effects/node_modules/playwright-core'
node test-homepage.cjs
node test-homepage-live.cjs
```
