# EventHub homepage redesign ledger

Authority: user-approved full React homepage plan, white/lavender, free React Bits, existing data/routes.
Base: e0a6b29; branch codex/eventhub-homepage-local.

1. Browser behavior contract: red confirmed against old page; expanded regression suite in place.
2. Full React layout and API/session compatibility: implemented; 12 initial browser scenarios passed.
3. Responsive motion, fallback and regression checks: implemented; mobile overflow and long-caption regression fixed; touch and repeated-filter listener checks passed.
4. Fresh review, packaged deployment and live verification: complete. Four review findings were reproduced RED and fixed; full suite passed 19/19. Static validation passed (31 JS blocks, 118 references). Frontend build and clean Maven package succeeded. Packaged Chrome checks passed at 320/375/768/1024/1440px, all seven real events, zero uncaught JS errors. Served HTML/CSS/JS bytes matched source assets; original event titles, image URLs, start times and locations matched the pre-deploy baseline. Spring Boot remains running on port 8080.
Final review: four issues reproduced with failing browser checks, then fixed: portal menu to body for full viewport geometry, align header collapse at 1199px, seed featured data before stale catalogue guard, remount PillNav on reduced-motion change.
Final review boundaries: backend authorization and real-device/screen-reader testing remain outside this homepage task; preserve the existing contracts and verify the packaged browser behavior here.

Pre-flight: esbuild emits local assets consumed by Spring Boot. Stop loading legacy DOM controllers when React owns the page.
Ruling: continue in the user's existing task branch/workspace, which contains the approved earlier effects and the running project.
Ruling: use this small ledger for the chat-supplied plan; no generated PLAN_FILE or per-task commits were requested.
Ruling: keep the active featured caption outside the fixed-aspect image slider. A 320px regression proved that long event names clipped inside a fixed-height slide; natural caption height preserves all event text.
