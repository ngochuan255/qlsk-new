const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=path.join(__dirname,'live-results.json'),report=JSON.parse(fs.readFileSync(file,'utf8')),base='http://127.0.0.1:18080';
async function req(method,url,data,token){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,data:await r.json()};}
async function login(u,p){return(await req('POST','/api/auth/login',{usernameOrEmail:u,password:p})).data;}
async function record(id,group,title,steps,expected,fn,bug=''){
 const r={id,group,title,steps,expected,precondition:'Dữ liệu H2 độc lập; sự kiện audit mới và các tài khoản fixture.',layer:'HTTP',priority:'P1',status:'PASS',actual:'',bug,evidence:'live-results.json#'+id};
 try{r.actual=await fn();}catch(e){r.status='FAIL';r.actual=e.message;}
 const i=report.rows.findIndex(x=>x.id===id);if(i>=0){report.harnessCorrections.push({id,reason:'Dùng email sai riêng biệt để không nhầm lỗi unique với validation.',prior:report.rows[i]});report.rows[i]=r;}else report.rows.push(r);
 fs.writeFileSync(file,JSON.stringify(report,null,2));console.log(id,r.status,r.actual);
}
(async()=>{
 const admin=await login('admin','123456'),org=await login('audit_org','Audit123456');
 const users=(await req('GET','/api/admin/users',null,admin.accessToken)).data;const b=users.find(x=>x.username==='audit_other_attendee');
 await req('PUT','/api/admin/users/'+b.id,{email:'audit_restored_b@example.test'},admin.accessToken);
 await record('TC-KT05-002','KT05','Admin sửa email sai phải bị từ chối','Từ email hợp lệ, PUT email=unique-invalid-email-audit, không trùng tài khoản khác.','HTTP 400 do validation email.',async()=>{const r=await req('PUT','/api/admin/users/'+b.id,{email:'unique-invalid-email-audit'},admin.accessToken);assert.equal(r.status,400,'HTTP thực tế '+r.status+' cho email sai riêng biệt');return 'HTTP 400';},'B20');
 const cat=(await req('GET','/api/categories')).data.find(x=>x.name==='Audit category renamed');
 const e=(await req('POST','/api/organizer/events',{title:'Audit attendance list',categoryId:cat.id,startTime:'2026-12-11T08:00:00',endTime:'2026-12-11T10:00:00',location:'Audit room',maxAttendees:10,hasSeatMap:false},org.accessToken)).data;
 assert.equal((await req('PATCH',`/api/admin/events/${e.id}/approve`,null,admin.accessToken)).status,200);
 await req('POST','/api/auth/register',{username:'audit_attendance_3',fullName:'Audit Third',email:'audit_attendance_3@example.test',password:'Audit123456'});
 const tokens=await Promise.all(['audit_attendee','audit_other_attendee','audit_attendance_3'].map(u=>login(u,'Audit123456')));
 for(const [i,u] of tokens.entries()){const t=await req('POST','/api/registrations',{eventId:e.id},u.accessToken);assert.equal(t.status,200);if(i<2)assert.equal((await req('POST','/api/organizer/check-in',{eventId:e.id,qrCodeToken:t.data.qrCodeToken},org.accessToken)).status,200);}
 await record('TC-KT27-001','KT27','Theo dõi đúng hai đã và một chưa điểm danh','BTC GET danh sách đăng ký của sự kiện có ba vé, hai CheckIn.','Danh sách ba người: hai isCheckedIn=true, một false; có thời gian cho hai lượt.',async()=>{const r=await req('GET',`/api/organizer/events/${e.id}/registrations`,null,org.accessToken);assert.equal(r.status,200);assert.equal(r.data.length,3);assert.equal(r.data.filter(x=>x.isCheckedIn===true).length,2);assert.equal(r.data.filter(x=>x.isCheckedIn===false).length,1);assert.ok(r.data.filter(x=>x.isCheckedIn).every(x=>x.checkInTime));return 'HTTP 200; tổng 3, đã điểm danh 2, chưa điểm danh 1.';});
 await record('TC-KT32-004','KT32','Tỷ lệ tham dự 2 trên 3 làm tròn đúng','BTC GET attendance report của cùng sự kiện.','totalRegistered=3; totalCheckedIn=2; totalAbsent=1; attendanceRate=66.7.',async()=>{const r=await req('GET',`/api/reports/event/${e.id}/attendance`,null,org.accessToken);assert.equal(r.status,200);assert.equal(r.data.totalRegistered,3);assert.equal(r.data.totalCheckedIn,2);assert.equal(r.data.totalAbsent,1);assert.equal(r.data.attendanceRate,66.7);return 'Đăng ký=3, có mặt=2, vắng=1, tỷ lệ=66.7%.';});
})().catch(e=>{console.error(e);process.exitCode=1;});
