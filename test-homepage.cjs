/* Behavioral browser checks for the React homepage. Public API fixtures do not modify the DB. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE_PATH||'./frontend/home-effects/node_modules/playwright-core');
const root=path.join(__dirname,'src/main/resources/static'),output=path.join(__dirname,'target/homepage-checks');
const event={id:1,title:'Hội thảo Công nghệ & AI thế hệ mới',categoryId:1,categoryName:'Công nghệ & AI',startTime:'2026-11-20T09:00:00',location:'Hội trường A, Hà Nội',remainingSeats:32,maxAttendees:150,averageRating:4.8,feedbackCount:12,status:'OPEN_FOR_REGISTRATION',bannerUrl:'/uploads/test-poster.svg'};
const categories=[{id:1,name:'Công nghệ & AI'},{id:2,name:'Văn hóa & Nghệ thuật'}];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));let passed=0;
async function check(name,run){if(process.env.HOMEPAGE_CHECK_FILTER&&!name.includes(process.env.HOMEPAGE_CHECK_FILTER))return;await run();passed++;console.log('PASS '+name);}
async function main(){
 fs.mkdirSync(output,{recursive:true});
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/uploads/test-poster.svg'){res.writeHead(200,{'Content-Type':'image/svg+xml'}).end('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="632"><rect width="1200" height="632" fill="#ddd6fe"/><circle cx="900" cy="100" r="300" fill="#a78bfa"/><text x="90" y="340" fill="#211536" font-size="70">EventHub / Experience</text></svg>');return;}
  const filename=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
  if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||fs.statSync(filename).isDirectory()){res.writeHead(404).end();return;}
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2'};
  res.writeHead(200,{'Content-Type':mime[path.extname(filename)]||'application/octet-stream'});fs.createReadStream(filename).pipe(res);
 });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const errors=[];const base=`http://127.0.0.1:${server.address().port}`;
 async function pageFor(events=[event],options={}){
  const {setup,user,blockBundle,...settings}=options;const page=await browser.newPage({viewport:{width:1440,height:1000},...settings});page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  if(user)await page.addInitScript(user=>{localStorage.setItem('user',JSON.stringify(user));localStorage.setItem('token','fixture-token');},user);
  await page.route('**/api/categories',route=>route.fulfill({json:categories}));await page.route('**/api/events/public**',route=>route.fulfill({json:events}));
  if(blockBundle)await page.route('**/js/vendor/react-bits/home-app.js*',route=>route.abort());if(setup)await setup(page);
  await page.goto(base,{waitUntil:'networkidle'});return page;
 }
 try{
  await check('redesigned homepage centers hero and unifies the bento journey',async()=>{
   const page=await pageFor();assert.equal(await page.getByRole('heading',{name:'Từ khám phá đến gặp gỡ.',exact:true}).count(),1);
   const heading=page.getByRole('heading',{level:1});assert.equal(await heading.count(),1);assert.ok(await heading.evaluate(el=>Math.abs((el.getBoundingClientRect().left+el.getBoundingClientRect().right)/2-innerWidth/2)<4));
   assert.equal(await page.locator('#events-grid .event-card').count(),1);assert.equal(await page.locator('.magic-bento__card').count(),3);
   await delay(800);await page.screenshot({path:path.join(output,'desktop-hero.png')});await page.locator('#how-it-works').scrollIntoViewIfNeeded();await delay(700);await page.screenshot({path:path.join(output,'bento.png')});await page.close();
  });
  await check('responsive layout keeps original posters and all text readable',async()=>{
   const page=await pageFor([{...event,title:event.title+' — Kết nối cộng đồng sáng tạo và những trải nghiệm mới dành cho bạn'}]);
   for(const width of [320,375,768,1024,1440]){await page.setViewportSize({width,height:1000});await delay(250);const overflow=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left< -1);}).slice(0,12).map(el=>({tag:el.tagName,cls:el.className,width:el.getBoundingClientRect().width,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right})));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`overflow ${width}: ${JSON.stringify(overflow)}`);assert.equal(await page.locator('.hero-aurora canvas').count(),width<768?0:1);assert.equal(await page.locator('#events-grid img').evaluate(el=>getComputedStyle(el).objectFit),'contain');}
   await page.setViewportSize({width:375,height:1000});await page.screenshot({path:path.join(output,'mobile.png'),fullPage:true});
   await page.setViewportSize({width:320,height:900});
   assert.ok(await page.locator('.featured-event').first().evaluate(el=>el.scrollHeight<=el.clientHeight+1),'long featured content must not be clipped');
   await page.evaluate(()=>document.documentElement.style.fontSize='125%');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.close();
  });
  await check('featured carousel ranks statuses and supports arrows and keyboard',async()=>{
   const events=[{...event,id:9,status:'COMPLETED'},...Array.from({length:8},(_,i)=>({...event,id:i+2,title:'Sự kiện '+(i+2),status:i===0?'FULL':i===1?'ONGOING':'OPEN_FOR_REGISTRATION'}))];
   const page=await pageFor(events);assert.equal(await page.locator('.carousel-slide').count(),6);assert.ok((await page.locator('.featured-caption').textContent()).includes('Sự kiện 4'));
   await page.getByRole('button',{name:'Sự kiện tiếp theo',exact:true}).click();await delay(650);assert.ok((await page.locator('.featured-caption').textContent()).includes('Sự kiện 5'));
   await page.locator('.carousel-container').focus();await page.keyboard.press('ArrowRight');await delay(650);assert.ok((await page.locator('.featured-caption').textContent()).includes('Sự kiện 6'));await page.close();
  });
  await check('empty and single featured states avoid unnecessary controls',async()=>{
   for(const events of [[],[event],[{...event,status:'COMPLETED'}]]){const page=await pageFor(events);assert.equal(await page.locator('.carousel-slide').count(),events.length&&events[0].status!=='COMPLETED'?1:0);assert.equal(await page.getByRole('button',{name:'Sự kiện tiếp theo',exact:true}).count(),0);if(!events.length)await page.getByText('Chưa có sự kiện phù hợp',{exact:true}).waitFor();await page.close();}
  });
  await check('combined filters encode values and preserve featured events',async()=>{
   let query;const page=await pageFor([event],{setup:async page=>{await page.route('**/api/events/public**',route=>{const url=new URL(route.request().url());if(url.search){query=url.searchParams;return route.fulfill({json:[{...event,id:22,title:'Kết quả đã lọc'}]});}return route.fulfill({json:[event]});});}});
   await page.getByLabel('Từ khóa',{exact:true}).fill('AI & thiết kế');await page.getByLabel('Danh mục',{exact:true}).selectOption('1');await page.getByLabel('Trạng thái',{exact:true}).selectOption('OPEN_FOR_REGISTRATION');await page.getByRole('button',{name:'Tìm kiếm',exact:true}).click();await page.locator('#events-grid').getByText('Kết quả đã lọc',{exact:true}).waitFor();
   assert.equal(query.get('keyword'),'AI & thiết kế');assert.equal(query.get('categoryId'),'1');assert.equal(query.get('status'),'OPEN_FOR_REGISTRATION');assert.ok((await page.locator('#featured-section').textContent()).includes(event.title));assert.equal(await page.locator('.filter-chip').count(),3);
   await page.getByRole('button',{name:'Xóa bộ lọc',exact:true}).click();await page.locator('#events-grid').getByText(event.title,{exact:true}).waitFor();await page.close();
  });
  await check('stale responses cannot overwrite newer results',async()=>{
   const page=await pageFor([event],{setup:async page=>{await page.route('**/api/events/public**',async route=>{const keyword=new URL(route.request().url()).searchParams.get('keyword');if(keyword==='old')await delay(700);await route.fulfill({json:[{...event,title:keyword||event.title}]});});}});
   await page.getByLabel('Từ khóa',{exact:true}).fill('old');await page.getByRole('button',{name:'Tìm kiếm',exact:true}).click();await page.getByLabel('Từ khóa',{exact:true}).fill('new');await page.getByRole('button',{name:'Tìm kiếm',exact:true}).click();await page.locator('#events-grid').getByText('new',{exact:true}).waitFor();await delay(750);assert.equal(await page.locator('#events-grid h3').textContent(),'new');await page.close();
  });
  await check('category and event errors can retry independently',async()=>{
   let categoryFail=true,eventFail=true;const page=await pageFor([event],{setup:async page=>{await page.route('**/api/categories',route=>categoryFail?route.fulfill({status:503,json:{message:'offline'}}):route.fulfill({json:categories}));await page.route('**/api/events/public**',route=>eventFail?route.fulfill({status:503,json:{message:'offline'}}):route.fulfill({json:[event]}));}});
   await page.getByText('Chưa thể tải sự kiện',{exact:true}).waitFor();eventFail=false;await page.getByRole('button',{name:'Thử lại sự kiện',exact:true}).click();await page.locator('#events-grid h3').waitFor();assert.ok(await page.getByRole('button',{name:'Thử lại danh mục',exact:true}).isVisible());categoryFail=false;await page.getByRole('button',{name:'Thử lại danh mục',exact:true}).click();await page.waitForFunction(()=>document.getElementById('category-select').options.length===3);await page.close();
  });
  await check('untrusted text URLs and broken posters remain safe',async()=>{
   const hostile='<img src=x onerror="window.injected=1">';const page=await pageFor([{...event,title:hostile,bannerUrl:'javascript:alert(1)'}]);assert.equal(await page.locator('#events-grid h3').textContent(),hostile);assert.equal(await page.locator('#events-grid img').count(),0);assert.equal(await page.evaluate(()=>window.injected),undefined);assert.equal(await page.locator('#events-grid a').getAttribute('href'),'/event-detail.html?id=1');await page.close();const broken=await pageFor([{...event,bannerUrl:'/missing-image.png'}]);await broken.locator('#events-grid .image-fallback').waitFor();await broken.close();
  });
  await check('account menus preserve role routes and escape long names',async()=>{
   for(const [role,target] of [['ADMIN','/admin/index.html'],['ROLE_ORGANIZER','/organizer/index.html'],['ATTENDEE','/my-tickets.html']]){const page=await pageFor([event],{user:{role,fullName:'Tên tài khoản rất dài <script>test</script>'}});assert.ok(await page.locator('.header-account a').evaluateAll((links,target)=>links.some(link=>link.getAttribute('href')===target),target));assert.equal(await page.locator('.header-account script').count(),0);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.close();}
  });
  await check('mobile menu traps focus closes with Escape and restores opener',async()=>{
   const page=await pageFor([event],{viewport:{width:375,height:900},hasTouch:true,isMobile:true});const opener=page.getByRole('button',{name:'Mở menu điều hướng',exact:true});await opener.click();const dialog=page.getByRole('dialog');await dialog.waitFor();const focusable=dialog.locator('a,button');await focusable.last().focus();await page.keyboard.press('Tab');assert.ok(await focusable.first().evaluate(el=>el===document.activeElement));await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);assert.ok(await opener.evaluate(el=>el===document.activeElement));await opener.click();await dialog.getByRole('link',{name:'Khám phá',exact:true}).click();assert.equal(await dialog.count(),0);assert.equal(await page.evaluate(()=>document.activeElement.id),'discover');assert.notEqual(await page.evaluate(()=>getComputedStyle(document.body).overflow),'hidden');await page.close();
  });
  await check('reduced motion including live changes keeps all headings readable',async()=>{
   const page=await pageFor([event],{reducedMotion:'reduce'});assert.equal(await page.locator('.hero-aurora canvas').count(),0);assert.ok(await page.getByRole('heading',{level:1}).isVisible());await page.emulateMedia({reducedMotion:'no-preference'});await page.locator('.hero-aurora canvas').waitFor({state:'attached'});await page.emulateMedia({reducedMotion:'reduce'});await delay(250);assert.equal(await page.locator('.hero-aurora canvas').count(),0);for(const selector of ['#events','#how-it-works','#final-cta']){await page.locator(selector).scrollIntoViewIfNeeded();assert.ok(await page.locator(selector).getByRole('heading').first().isVisible());}await page.close();
  });
  await check('missing bundle leaves useful server HTML fallback',async()=>{
   const page=await pageFor([],{blockBundle:true});assert.ok(await page.getByRole('heading',{level:1}).isVisible());assert.ok(await page.getByRole('link',{name:'Đăng nhập',exact:true}).isVisible());assert.ok(await page.getByText('Tải lại trang',{exact:true}).isVisible());await page.close();
  });
  await check('mobile navigation covers the viewport instead of only the filtered header',async()=>{
   const page=await pageFor([event],{viewport:{width:375,height:900}});await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).click();
   const box=await page.getByRole('dialog').boundingBox();assert.ok(box.height>=895&&box.y<=1,'dialog must span the viewport: '+JSON.stringify(box));
   await page.screenshot({path:path.join(output,'mobile-menu.png')});await page.close();
  });
  await check('authenticated intermediate widths always offer section navigation',async()=>{
   const page=await pageFor([event],{user:{role:'ATTENDEE',fullName:'Tài khoản đang đăng nhập'}});
   for(const width of [1101,1150,1199,1200]){await page.setViewportSize({width,height:900});await delay(100);const nav=await page.locator('.site-header nav a[href="#discover"]:visible').count();assert.ok(nav>0||await page.getByRole('button',{name:'Mở menu điều hướng',exact:true}).isVisible(),'missing navigation at '+width);}
   await page.close();
  });
  await check('early filtering does not discard the original featured response',async()=>{
   const page=await pageFor([event],{setup:async page=>{await page.route('**/api/events/public**',async route=>{const keyword=new URL(route.request().url()).searchParams.get('keyword');if(!keyword)await delay(1600);await route.fulfill({json:keyword?[{...event,id:2,title:'Kết quả nhanh'}]:[event]});});}});
   // networkidle waits for requests, so start a fresh navigation without waiting for the API.
   await page.goto(base,{waitUntil:'domcontentloaded'});await page.getByLabel('Từ khóa',{exact:true}).fill('nhanh');await page.getByRole('button',{name:'Tìm kiếm',exact:true}).click();
   await page.locator('#events-grid').getByText('Kết quả nhanh',{exact:true}).waitFor();await delay(1800);
   assert.equal(await page.locator('.featured-caption h3').textContent(),event.title);assert.equal(await page.locator('#events-grid h3').textContent(),'Kết quả nhanh');await page.close();
  });
  await check('live reduced motion makes navigation indicator settle immediately',async()=>{
   const page=await pageFor();await page.emulateMedia({reducedMotion:'reduce'});await delay(120);
   const samples=await page.locator('.eventhub-nav').evaluate(async nav=>{
    const link=nav.querySelector('a[href="#how-it-works"]');link.click();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const dot=nav.querySelector('.pill-nav__dot');const first=dot.style.transform;
    await new Promise(resolve=>setTimeout(resolve,120));return [first,dot.style.transform];
   });assert.equal(samples[0],samples[1],'indicator continued spring motion after reduced motion enabled');await page.close();
  });
  await check('mouse drag changes carousel without opening event links',async()=>{
   const page=await pageFor([event,{...event,id:2,title:'Sự kiện thứ hai'},{...event,id:3,title:'Sự kiện thứ ba'}]);
   const viewport=page.locator('.carousel-viewport');await viewport.scrollIntoViewIfNeeded();const box=await viewport.boundingBox();
   await page.mouse.move(box.x+box.width*.75,box.y+80);await page.mouse.down();await page.mouse.move(box.x+box.width*.25,box.y+80,{steps:16});await page.mouse.up();await delay(700);
   assert.equal(await page.locator('.carousel-slide[data-current="true"]').getAttribute('aria-label'),'2 of 3');assert.equal(new URL(page.url()).pathname,'/');await page.close();
  });
  await check('touch carousel permits both horizontal swipes and vertical page scrolling',async()=>{
   const page=await pageFor([event,{...event,id:2,title:'Sự kiện thứ hai'}],{viewport:{width:375,height:900},hasTouch:true,isMobile:true});
   const viewport=page.locator('.carousel-viewport');await viewport.scrollIntoViewIfNeeded();const box=await viewport.boundingBox();const y=box.y+Math.min(100,box.height/2);const cdp=await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:300,y}]});for(let x=280;x>=60;x-=20){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});await delay(20);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(700);
   assert.equal(await page.locator('.carousel-slide[data-current="true"]').getAttribute('aria-label'),'2 of 2');const before=await page.evaluate(()=>scrollY);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:180,y:600}]});for(let y=580;y>=200;y-=30){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:180,y}]});await delay(20);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(300);assert.ok(await page.evaluate(()=>scrollY)>before+20);await cdp.detach();await page.close();
  });
  await check('repeated filtering does not accumulate global animation listeners',async()=>{
   const page=await pageFor([event],{setup:async page=>{await page.addInitScript(()=>{
    const tracked=new Set(['resize','scroll','pointermove','pointerdown','pointerup','pointercancel','visibilitychange','keydown']);const records=[];
    const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener=function(type,listener,options){const capture=typeof options==='boolean'?options:!!options?.capture;if((this===window||this===document)&&tracked.has(type)&&!records.some(r=>r.target===this&&r.type===type&&r.listener===listener&&r.capture===capture))records.push({target:this,type,listener,capture});return add.call(this,type,listener,options);};
    EventTarget.prototype.removeEventListener=function(type,listener,options){const capture=typeof options==='boolean'?options:!!options?.capture;const index=records.findIndex(r=>r.target===this&&r.type===type&&r.listener===listener&&r.capture===capture);if(index>=0)records.splice(index,1);return remove.call(this,type,listener,options);};
    window.homeListenerCount=()=>records.length;
   });}});
   await page.locator('#final-cta').scrollIntoViewIfNeeded();await delay(700);const initial=await page.evaluate(()=>homeListenerCount());
   for(let i=0;i<4;i++){await page.getByLabel('Từ khóa',{exact:true}).fill('query '+i);await page.getByRole('button',{name:'Tìm kiếm',exact:true}).click();await page.waitForFunction(()=>document.getElementById('events-grid').getAttribute('aria-busy')==='false');await delay(150);}
   await delay(600);assert.ok(await page.evaluate(()=>homeListenerCount())<=initial,'global listener count grew after filtering');await page.close();
  });
  assert.deepEqual(errors,[],'uncaught browser errors');console.log(`Homepage checks: ${passed} passed; no uncaught browser errors.`);
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
