/* Read-only checks against the packaged Spring Boot application and real public data. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium } = require('playwright-core');
const base = process.env.EVENTHUB_BASE_URL || 'http://127.0.0.1:8080';
const output = path.resolve(__dirname, '../../../target/ascii-checks');
const staticRoot = path.resolve(__dirname, '../../../src/main/resources/static');

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const context = await browser.newContext();
  const report = { base, assets: [], eventCount: 0, detail: null, errors: [] };
  try {
    for (const asset of ['/index.html', '/event-detail.html', '/js/vendor/react-bits/home-app.js', '/js/vendor/react-bits/home-app.css', '/js/vendor/react-bits/event-detail.js', '/js/vendor/react-bits/event-detail.css', '/js/vendor/react-bits/ASCII-REVEAL-LICENSE.txt']) {
      const response = await context.request.get(base + asset);
      assert.equal(response.status(), 200, asset);
      const bytes = await response.body();
      assert.equal(createHash('sha256').update(bytes).digest('hex'), createHash('sha256').update(fs.readFileSync(path.join(staticRoot, asset))).digest('hex'), 'served bytes must match source: ' + asset);
      report.assets.push(asset);
    }
    const response = await context.request.get(base + '/api/events/public');
    assert.equal(response.status(), 200);
    const events = await response.json();
    report.eventCount = events.length;
    const home = await context.newPage();
    home.on('pageerror', e => report.errors.push(e.message));
    await home.setViewportSize({ width: 1440, height: 1000 });
    await home.goto(base, { waitUntil: 'networkidle' });
    await home.waitForFunction(() => document.getElementById('events-grid')?.getAttribute('aria-busy') === 'false');
    const heading = home.locator('#journey-title');
    assert.ok(Number(await heading.evaluate(el => getComputedStyle(el).opacity)) < 0.05);
    const headingTop = await heading.evaluate(el => el.getBoundingClientRect().top + scrollY);
    await home.evaluate(top => scrollTo({ top, behavior: 'instant' }), headingTop - 780);
    await home.waitForTimeout(650);
    const middleOpacity = Number(await heading.evaluate(el => getComputedStyle(el).opacity));
    assert.ok(middleOpacity > 0.15 && middleOpacity < 0.9, 'live scroll midpoint: ' + middleOpacity);
    await home.screenshot({ path: path.join(output, 'live-scroll-midpoint.png') });
    await home.evaluate(top => scrollTo({ top, behavior: 'instant' }), headingTop - 520);
    await home.waitForTimeout(650);
    assert.ok(Number(await heading.evaluate(el => getComputedStyle(el).opacity)) > 0.99);
    report.scrollReveal = { middleOpacity, completed: true };
    await home.close();
    const event = events.find(e => e.bannerUrl) || events[0];
    if (event) {
      for (const width of [375, 1440]) {
        const page = await context.newPage();
        page.on('pageerror', e => report.errors.push(e.message));
        await page.setViewportSize({ width, height: 1000 });
        await page.goto(base + '/event-detail.html?id=' + encodeURIComponent(event.id), { waitUntil: 'networkidle' });
        await page.waitForFunction(title => document.getElementById('evt-title')?.textContent === title, event.title);
        await page.waitForTimeout(700);
        assert.equal(await page.locator('#evt-location').textContent(), event.location);
        assert.ok(await page.locator('#evt-banner img, #evt-banner .banner-fallback').count() === 1);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'detail overflow ' + width);
        if (await page.locator('#evt-banner img').count()) {
          assert.ok(await page.locator('#evt-banner img').evaluate(el => el.complete && el.naturalWidth > 0 && getComputedStyle(el).opacity === '1'));
        }
        await page.screenshot({ path: path.join(output, `live-detail-${width}.png`), fullPage: true });
        if (event.status === 'OPEN_FOR_REGISTRATION') {
          await page.locator('#register-btn').click();
          await page.waitForURL('**/login.html?redirect=**');
        }
        await page.close();
      }
      report.detail = { id: event.id, title: event.title, widths: [375, 1440] };
    }
    assert.deepEqual(report.errors, []);
    fs.writeFileSync(path.join(output, 'live-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
