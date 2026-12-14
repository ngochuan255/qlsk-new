/* Real browser acceptance checks; API fixtures never write to the database. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright-core');
const root = path.resolve(__dirname, '../../../src/main/resources/static');
const output = path.resolve(__dirname, '../../../target/ascii-checks');
const event = { id: 1, title: 'Hội thảo Công nghệ & AI', categoryName: 'Công nghệ',
  location: 'Hội trường A', organizerName: 'EventHub', description: 'Kết nối và chia sẻ ý tưởng.',
  startTime: '2026-11-20T09:00:00', endTime: '2026-11-20T17:00:00',
  remainingSeats: 32, maxAttendees: 100, status: 'OPEN_FOR_REGISTRATION',
  statusText: 'Đang mở đăng ký', bannerUrl: '/fixture.svg', hasSeatMap: false, averageRating: 0, feedbackCount: 0 };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  fs.mkdirSync(output, { recursive: true });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/fixture.svg') return res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="632"><rect width="1200" height="632" fill="#c4b5fd"/><text x="80" y="300" font-size="64">EventHub</text></svg>');
    const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = process.env.EVENTHUB_BASE_URL || `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const errors = [];
  async function pageFor(options = {}) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, ...options });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => {
      window.asciiEvents = [];
      document.addEventListener('asciireveal', e => {
        const rect = e.target.getBoundingClientRect();
        window.asciiEvents.push({ active: e.detail.active, id: e.target.id, time: performance.now(), width: rect.width, height: rect.height });
      });
    });
    await page.route('**/api/categories', r => r.fulfill({ json: [] }));
    await page.route('**/api/events/public', async r => { await sleep(1200); await r.fulfill({ json: Array.from({ length: 6 }, (_, i) => ({ ...event, id: i + 1 })) }); });
    await page.route('**/api/events/public/1', async r => { await sleep(1200); await r.fulfill({ json: event }); });
    await page.route('**/api/feedbacks/event/1', r => r.fulfill({ json: [] }));
    await page.route('https://cdn.jsdelivr.net/npm/gsap@*/dist/*', r => r.fulfill({ path: require.resolve('gsap/dist/' + new URL(r.request().url()).pathname.split('/').pop()), contentType: 'text/javascript' }));
    return page;
  }
  try {
    const page = await pageFor();
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('#events-grid [data-ascii-skeleton]').first().waitFor();
    assert.equal(await page.locator('#events-grid').getAttribute('aria-busy'), 'true');
    await page.waitForFunction(() => document.querySelectorAll('#events-grid .event-card').length === 6);
    await page.waitForFunction(() => window.asciiEvents.some(e => e.id === 'hero-title' && e.active));
    await page.waitForFunction(() => window.asciiEvents.some(e => e.id === 'hero-title' && !e.active));
    const heroGeometry = await page.evaluate(() => window.asciiEvents.filter(e => e.id === 'hero-title'));
    assert.ok(Math.abs(heroGeometry[0].height - heroGeometry.at(-1).height) < 1, 'reveal must preserve hero height');
    assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), 'Khám phá sự kiện.\nKết nối trải nghiệm.');
    const featured = page.locator('.featured-scroll-reveal');
    const featuredTop = await featured.evaluate(el => el.getBoundingClientRect().top + scrollY);
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), featuredTop - 780);
    await sleep(650);
    const imageOpacity = Number(await featured.evaluate(el => getComputedStyle(el).opacity));
    assert.ok(imageOpacity > 0.05 && imageOpacity < 0.95, 'featured media gradually appears at the middle scroll position: ' + imageOpacity);
    await page.keyboard.press('Tab');
    await page.getByRole('button', { name: 'Sự kiện tiếp theo', exact: true }).focus();
    await sleep(100);
    assert.ok(Number(await featured.evaluate(el => getComputedStyle(el).opacity)) > 0.99, 'keyboard focus must keep the partially revealed region readable');
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), featuredTop - 520);
    await sleep(650);
    assert.ok(Number(await featured.evaluate(el => getComputedStyle(el).opacity)) > 0.99, 'featured media becomes fully visible');
    const heroRuns = await page.evaluate(() => window.asciiEvents.filter(e => e.id === 'hero-title').length);
    await page.getByLabel('Từ khóa', { exact: true }).fill('Công nghệ');
    await sleep(150);
    assert.equal(await page.evaluate(() => window.asciiEvents.filter(e => e.id === 'hero-title').length), heroRuns, 'typing must not replay the hero');
    const journeyTitle = page.locator('#journey-title');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await sleep(100);
    assert.ok(Number(await journeyTitle.evaluate(el => getComputedStyle(el).opacity)) < 0.05, 'below-fold text waits for scroll entry');
    const titleTop = await journeyTitle.evaluate(el => el.getBoundingClientRect().top + scrollY);
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), titleTop - 780);
    await sleep(650);
    const middleOpacity = Number(await journeyTitle.evaluate(el => getComputedStyle(el).opacity));
    assert.ok(middleOpacity > 0.15 && middleOpacity < 0.9, 'text gradually appears midway through the scroll range: ' + middleOpacity);
    await page.screenshot({ path: path.join(output, 'scroll-midpoint.png') });
    await page.evaluate(top => scrollTo({ top, behavior: 'instant' }), titleTop - 520);
    await sleep(650);
    assert.ok(Number(await journeyTitle.evaluate(el => getComputedStyle(el).opacity)) > 0.99, 'text becomes fully readable after scrolling into view');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await sleep(650);
    assert.ok(Number(await journeyTitle.evaluate(el => getComputedStyle(el).opacity)) > 0.99, 'revealed text stays visible when scrolling back');
    assert.equal(await page.locator('#keyword').evaluate(el => getComputedStyle(el).opacity), '1', 'form fields remain immediately usable');
    console.log('PASS scroll reveal start/middle/end and no hiding when scrolling back');
    await page.locator('#events-grid .event-card').last().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => window.asciiEvents.some(e => e.id === 'ascii-card-6' && e.active));
    await sleep(900);
    assert.ok(await page.locator('#events-grid a').last().isVisible());
    await page.screenshot({ path: path.join(output, 'cards.png') });
    console.log('PASS hero decode, ASCII loading, lazy cards, stable rerenders and links');
    for (const width of [320, 375, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'homepage overflow ' + width);
    }
    await page.close();

    const detail = await pageFor();
    await detail.goto(base + '/event-detail.html?id=1', { waitUntil: 'domcontentloaded' });
    await detail.locator('#event-header-container [data-ascii-skeleton]').first().waitFor();
    await detail.waitForFunction(() => document.getElementById('evt-title').textContent === 'Hội thảo Công nghệ & AI');
    await detail.locator('#evt-banner img').waitFor();
    await detail.waitForFunction(() => window.asciiEvents.some(e => e.id === 'evt-title' && e.active));
    await sleep(900);
    const bannerGeometry = await detail.evaluate(() => window.asciiEvents.filter(e => e.id === 'evt-banner'));
    assert.ok(bannerGeometry.length >= 2 && Math.abs(bannerGeometry[0].height - bannerGeometry.at(-1).height) < 1, 'reveal must preserve banner height');
    assert.equal(await detail.locator('#register-btn').isEnabled(), true);
    assert.equal(await detail.locator('#evt-desc').innerText(), event.description);
    const runs = await detail.evaluate(() => window.asciiEvents.length);
    await detail.evaluate(() => loadReviews());
    await sleep(150);
    assert.equal(await detail.evaluate(() => window.asciiEvents.length), runs, 'reviews must not replay event information');
    await detail.screenshot({ path: path.join(output, 'detail.png'), fullPage: true });
    for (const width of [320, 375, 768, 1024]) {
      await detail.setViewportSize({ width, height: 1000 });
      const overflow = await detail.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 10).map(e => ({ tag: e.tagName, id: e.id, cls: e.className, right: e.getBoundingClientRect().right })));
      assert.ok(await detail.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'detail overflow ' + width + ': ' + JSON.stringify(overflow));
    }
    await detail.close();
    console.log('PASS detail skeleton, title/banner reveal, registration access and review isolation');

    const reduced = await pageFor({ reducedMotion: 'reduce', viewport: { width: 375, height: 900 } });
    await reduced.goto(base, { waitUntil: 'networkidle' });
    await reduced.locator('#events-grid').scrollIntoViewIfNeeded();
    assert.equal(await reduced.locator('.ar-overlay canvas').count(), 0);
    assert.equal(await reduced.locator('[data-ascii-skeleton] canvas').count(), 0);
    assert.equal(await reduced.getByRole('heading', { level: 1 }).isVisible(), true);
    assert.equal(await reduced.locator('#journey-title').evaluate(el => getComputedStyle(el).opacity), '1');
    assert.equal(await reduced.locator('.event-scroll-reveal').first().evaluate(el => getComputedStyle(el).opacity), '1');
    await reduced.close();
    console.log('PASS reduced motion and responsive widths');

    const changing = await pageFor();
    await changing.goto(base + '/event-detail.html?id=1', { waitUntil: 'domcontentloaded' });
    await changing.locator('#event-header-container [data-ascii-skeleton]').first().waitFor();
    await changing.emulateMedia({ reducedMotion: 'reduce' });
    await sleep(100);
    assert.equal(await changing.locator('[data-ascii-skeleton] canvas').count(), 0, 'live preference changes stop loading animation');
    await changing.waitForFunction(() => document.getElementById('evt-title').textContent === 'Hội thảo Công nghệ & AI');
    assert.equal(await changing.locator('.ar-overlay canvas').count(), 0);
    assert.equal(await changing.locator('#register-btn').isEnabled(), true);
    await changing.close();
    console.log('PASS live reduced-motion changes stop detail skeletons and reveals');

    const slowImage = await pageFor();
    await slowImage.route('**/fixture.svg', async r => {
      await sleep(1800);
      await r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"><rect width="1200" height="400" fill="#c4b5fd"/></svg>' });
    });
    await slowImage.goto(base + '/event-detail.html?id=1', { waitUntil: 'domcontentloaded' });
    await slowImage.locator('#evt-banner img').waitFor({ state: 'attached' });
    await sleep(100);
    await slowImage.emulateMedia({ reducedMotion: 'reduce' });
    await slowImage.waitForFunction(() => document.querySelector('#evt-banner img')?.naturalWidth > 0);
    await sleep(250);
    assert.equal(await slowImage.locator('#evt-banner img').evaluate(el => getComputedStyle(el).opacity), '1', 'a slow decoded banner must remain visible after reduced-motion change');
    await slowImage.close();
    console.log('PASS slow banner remains visible when reduced motion changes during decode');
    assert.deepEqual(errors, []);
    console.log('PASS no browser JavaScript errors');
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
