const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/Lenovo/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const out=path.resolve(__dirname,'../../outputs/01a148a9-0bd4-7490-8079-557f75db4355'),data=JSON.parse(fs.readFileSync(path.join(__dirname,'audit-data.json'),'utf8'));
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'}),p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(pathToFileURL(path.join(out,'Ket_qua_ra_soat_QLSK.html')).href);
  assert.equal(await p.locator('.case').count(),data.cases.length);assert.equal(await p.locator('.issue').count(),data.bugs.length);
  assert.equal(await p.evaluate(()=>window.__auditXss||0),0);
  await p.screenshot({path:path.join(__dirname,'report-desktop.png')});
  await p.locator('#status').selectOption('FAIL');assert.equal(await p.locator('.case').count(),data.totals.FAIL);
  await p.locator('#status').selectOption('');await p.locator('#group').selectOption('KT14');assert.equal(await p.locator('.case').count(),data.cases.filter(c=>c.group==='KT14').length);
  await p.locator('#group').selectOption('');await p.locator('#query').fill('UC16');assert.equal(await p.locator('.case').count(),data.cases.filter(c=>c.group==='KT16').length);
  await p.locator('#query').fill('');await p.locator('#B07 > summary').click();await p.locator('#B07 .testlinks button').first().click();assert.equal(await p.locator('.case').count(),1);assert.ok(await p.locator('.case').evaluate(el=>el.open));
  await p.locator('#query').fill('');await p.locator('#status').selectOption('FAIL');await p.locator('#group').selectOption('KT16');await p.locator('#testcases').scrollIntoViewIfNeeded();await p.screenshot({path:path.join(__dirname,'report-testcases.png')});
  await p.setViewportSize({width:375,height:812});await p.evaluate(()=>scrollTo(0,0));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.screenshot({path:path.join(__dirname,'report-mobile.png')});
  for(const a of await p.locator('.downloads a').all()){const url=new URL(await a.getAttribute('href'),pathToFileURL(path.join(out,'Ket_qua_ra_soat_QLSK.html')));assert.ok(fs.existsSync(require('node:url').fileURLToPath(url)));}
  assert.deepEqual(errors,[]);
  const verification={htmlCases:data.cases.length,issues:data.bugs.length,failFilter:data.totals.FAIL,uc14Filter:true,uc16Search:true,caseDrilldown:true,mobileOverflow:false,unsafeDataExecution:false,pageErrors:errors,downloadTargetsExist:true};
  fs.writeFileSync(path.join(__dirname,'report-verification.json'),JSON.stringify(verification,null,2));console.log(JSON.stringify(verification,null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
