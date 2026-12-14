const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/Lenovo/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const base='http://127.0.0.1:18080',file=path.join(__dirname,'live-results.json');
const report=JSON.parse(fs.readFileSync(file,'utf8'));
async function req(method,url,body,token){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});return{status:r.status,data:await r.json()};}
async function login(username,password){return(await req('POST','/api/auth/login',{usernameOrEmail:username,password})).data;}
async function record(id,group,title,steps,expected,fn,priority='P1'){
 const row={id,group,title,steps,expected,precondition:'Chrome riêng, dữ liệu H2 audit, tài khoản fixture.',priority,layer:'Trình duyệt Chrome',status:'PASS',actual:'Đạt yêu cầu',evidence:'live-results.json#'+id};
 try{row.actual=await fn()||'Đạt yêu cầu';}catch(e){row.status='FAIL';row.actual=e.message;}
 const old=report.rows.findIndex(r=>r.id===id);if(old>=0){(report.harnessCorrections??=[]).push({id,reason:'Sửa bộ chọn nút React hoặc tăng độ chặt của kiểm tra HTML; chạy lại trên trình duyệt.',prior:report.rows[old]});report.rows[old]=row;}else report.rows.push(row);
 fs.writeFileSync(file,JSON.stringify(report,null,2));console.log(id,row.status,row.actual);
}
async function main(){
 const admin=await login('admin','123456'),org=await login('audit_org','Audit123456'),attendee=await login('audit_attendee','Audit123456');
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const context=await browser.newContext();const p=await context.newPage();await p.goto(base+'/login.html');
  await p.locator('#username').fill('audit_attendee');await p.locator('#password').fill('Audit123456');await p.locator('#submit-btn').click();await p.waitForURL(u=>!u.pathname.includes('login.html'));
  let dialogs=0;p.on('dialog',async d=>{dialogs++;await d.accept();});
  await record('TC-KT03-001','KT03','Đăng xuất xóa token trên trình duyệt','Nhấn nút Đăng xuất trên thanh điều hướng React.','Xóa token/user và chuyển trang đăng nhập.',async()=>{
   await p.getByRole('button',{name:'Đăng xuất',exact:true}).click();await p.waitForURL('**/login.html');assert.equal(await p.evaluate(()=>localStorage.getItem('token')),null);return 'Đã xóa token/user và chuyển /login.html. Bộ chọn React đã được sửa trong test.';
  });
  await record('TC-KT03-002','KT03','Xác nhận đăng xuất theo mô tả báo cáo','Quan sát hộp thoại khi nhấn Đăng xuất.','Có hộp thoại xác nhận trước khi kết thúc phiên.',async()=>{assert.equal(dialogs,1,'Số hộp thoại xác nhận thực tế='+dialogs);return 'Có xác nhận';},'P2');
  await record('TC-KT03-003','KT03','JWT cũ không còn dùng được sau đăng xuất','Sau khi đăng xuất, dùng bản token đã cấp gọi GET /api/users/profile.','HTTP 401/403 theo yêu cầu vô hiệu hóa phiên trong báo cáo.',async()=>{const r=await req('GET','/api/users/profile',null,attendee.accessToken);assert.ok([401,403].includes(r.status),'JWT cũ vẫn gọi API được: HTTP '+r.status);return 'Token đã bị vô hiệu hóa';},'P1');
  const orgContext=await browser.newContext({viewport:{width:1440,height:1000}});await orgContext.addInitScript(data=>{localStorage.setItem('token',data.accessToken);localStorage.setItem('user',JSON.stringify(data));},org);
  const scan=await orgContext.newPage();await scan.goto(base+'/organizer/checkin.html',{waitUntil:'networkidle'});
  await record('TC-KT16-013','KT16','Chưa chọn sự kiện không gửi mã','Để bộ chọn sự kiện rỗng, nhập token và nhấn Xác Nhận.','Hiện yêu cầu chọn sự kiện, không gửi POST.',async()=>{await scan.locator('#event-select').selectOption('');await scan.locator('#manual-token').fill('AUDIT-INVALID');let calls=0;const l=r=>{if(r.url().endsWith('/api/organizer/check-in')&&r.method()==='POST')calls++;};scan.on('request',l);await scan.locator('button[onclick="checkInManual()"]').click();await scan.waitForTimeout(200);scan.off('request',l);assert.equal(calls,0);assert.match(await scan.locator('#toast-container').innerText(),/chọn sự kiện/);return 'POST=0; thông báo chọn sự kiện.';});
  await record('TC-KT16-014','KT16','Camera bị từ chối vẫn dùng token thủ công','Nhấn Bật Camera trong Chrome không cấp thiết bị camera.','Hiển thị lỗi camera và ô token thủ công vẫn khả dụng.',async()=>{await scan.locator('#start-cam-btn').click();await scan.waitForFunction(()=>document.getElementById('toast-container').textContent.includes('Không thể mở camera'));assert.ok(await scan.locator('#manual-token').isEnabled());return 'Có thông báo Không thể mở camera; ô thủ công hoạt động.';});
  const users=(await req('GET','/api/admin/users',null,admin.accessToken)).data;const x=users.find(u=>u.username==='audit_xss');
  await req('PUT','/api/admin/users/'+x.id,{fullName:'<img src="data:image/png;base64,invalid" onerror="window.__auditXss=1">'},admin.accessToken);
  const cat=(await req('GET','/api/categories')).data.find(c=>c.name==='Audit category renamed');
  const e=(await req('POST','/api/organizer/events',{title:'Audit XSS retest',categoryId:cat.id,startTime:'2026-12-10T08:00:00',endTime:'2026-12-10T10:00:00',location:'Audit room',maxAttendees:10,hasSeatMap:false},org.accessToken)).data;
  await req('PATCH',`/api/admin/events/${e.id}/approve`,null,admin.accessToken);const xl=await login('audit_xss','Audit123456');const t=(await req('POST','/api/registrations',{eventId:e.id},xl.accessToken)).data;
  await scan.reload({waitUntil:'networkidle'});
  await record('TC-KT36-017','KT36','Tên người tham dự phải được hiển thị dạng văn bản an toàn','Check-in vé có họ tên chứa ảnh dữ liệu lỗi với marker onerror vô hại.','Không dựng HTML từ họ tên và không thực thi JavaScript trên phiên BTC.',async()=>{
   await scan.locator('#event-select').selectOption(String(e.id));await scan.locator('#manual-token').fill(t.qrCodeToken);await scan.locator('button[onclick="checkInManual()"]').click();await scan.waitForFunction(()=>document.getElementById('result-title').textContent.includes('THÀNH CÔNG'));await scan.waitForTimeout(500);const v=await scan.evaluate(()=>({marker:window.__auditXss||0,injectedImages:document.querySelectorAll('#result-details img').length}));await scan.screenshot({path:path.join(__dirname,'evidence-stored-html.png'),fullPage:true});assert.deepEqual(v,{marker:0,injectedImages:0},'Dữ liệu họ tên đã trở thành HTML: '+JSON.stringify(v));return 'Không dựng HTML từ dữ liệu';
  },'P0');
  await record('TC-KT36-018','KT36','Trang đăng ký ở 375px giữ cuộn ngang trong vùng bảng','Mở Sự kiện đã đăng ký với viewport 375px; đo độ rộng trang và bảng.','Trang không tràn ngang; bảng có vùng cuộn riêng.',async()=>{
   const c=await browser.newContext({viewport:{width:375,height:812}});await c.addInitScript(data=>{localStorage.setItem('token',data.accessToken);localStorage.setItem('user',JSON.stringify(data));},attendee);const m=await c.newPage();await m.goto(base+'/registered-events.html',{waitUntil:'networkidle'});const v=await m.evaluate(()=>({viewport:innerWidth,pageWidth:document.documentElement.scrollWidth,wrapperWidth:document.querySelector('.table-wrapper').clientWidth,tableWidth:document.querySelector('table').scrollWidth}));await m.screenshot({path:path.join(__dirname,'evidence-mobile-overflow.png'),fullPage:true});await c.close();assert.ok(v.pageWidth<=v.viewport+1,JSON.stringify(v));return JSON.stringify(v);
  },'P2');
  await orgContext.close();await context.close();
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
