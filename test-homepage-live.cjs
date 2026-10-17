/* Read-only verification of the packaged React homepage and real public event data. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'./frontend/home-effects/node_modules/playwright-core');
const base=process.env.EVENTHUB_BASE_URL||'http://127.0.0.1:8080',output=path.join(__dirname,'target/homepage-checks');
(async()=>{
 fs.mkdirSync(output,{recursive:true});const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const report={base,checks:[],errors:[]};
 try{
  const context=await browser.newContext();const response=await context.request.get(base+'/api/events/public');assert.equal(response.status(),200);const events=await response.json();
  for(const asset of ['/css/home.css','/js/vendor/react-bits/home-app.js','/js/vendor/react-bits/home-app.css','/js/vendor/react-bits/LICENSE.txt','/css/fonts/plus-jakarta-vietnamese-variable.woff2'])assert.equal((await context.request.get(base+asset)).status(),200,asset);
  for(const width of [320,375,768,1024,1440]){
   const page=await browser.newPage({viewport:{width,height:1000},hasTouch:width<768,isMobile:width<768});page.on('pageerror',error=>report.errors.push(error.message));
   const result=await page.goto(base,{waitUntil:'networkidle'});assert.equal(result.status(),200);assert.match(result.headers()['content-type'],/charset=UTF-8/i);
   await page.waitForFunction(()=>document.getElementById('events-grid')?.getAttribute('aria-busy')==='false');
   assert.equal(await page.locator('#events-grid .event-card').count(),events.length);assert.equal(await page.locator('.hero-aurora canvas').count(),width<768?0:1);
   assert.equal(await page.getByRole('heading',{name:'Khám phá sự kiện. Kết nối trải nghiệm.',exact:true}).count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
   const cards=await page.locator('#events-grid').textContent();for(const event of events)assert.ok(cards.includes(event.title),'event title preserved '+event.id);
   for(const image of await page.locator('#events-grid img').all())assert.equal(await image.evaluate(el=>getComputedStyle(el).objectFit),'contain');
   if(width===1440)await page.screenshot({path:path.join(output,'live-desktop-hero.png')});
   for(const selector of ['#discover','#events','#how-it-works','#final-cta']){await page.locator(selector).scrollIntoViewIfNeeded();await page.waitForTimeout(650);}
   if(width===1440){await page.locator('#how-it-works').scrollIntoViewIfNeeded();await page.waitForTimeout(650);await page.screenshot({path:path.join(output,'live-bento.png')});}
   await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.waitForTimeout(350);
   if(width===375||width===1440)await page.screenshot({path:path.join(output,`live-${width===375?'mobile':'desktop'}.png`),fullPage:true});
   report.checks.push({width,eventCount:events.length,passed:true});await page.close();
  }
  const reduced=await browser.newPage({reducedMotion:'reduce'});await reduced.goto(base,{waitUntil:'networkidle'});assert.equal(await reduced.locator('.hero-aurora canvas').count(),0);await reduced.close();
  assert.deepEqual(report.errors,[]);fs.writeFileSync(path.join(output,'live-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
