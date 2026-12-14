const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('C:/Users/Lenovo/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const base='http://127.0.0.1:18080',out=__dirname;
const rows=[],errors=[],timings=[];let fixture={};
const counts={};
const save=()=>fs.writeFileSync(path.join(out,'live-results.json'),JSON.stringify({base,database:'H2 isolated in memory',rows,errors,timings,fixture},null,2));
async function req(method,url,body,token){
 const start=performance.now();const r=await fetch(base+url,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 let data;try{data=await r.json();}catch{data=null;}return {status:r.status,data,ms:Math.round(performance.now()-start)};
}
async function check(group,title,steps,expected,fn,priority='P1'){
 const id=`TC-${group}-${String(counts[group]=(counts[group]||0)+1).padStart(3,'0')}`;
 const row={id,group,title,precondition:'Dữ liệu kiểm thử H2 riêng; tài khoản/đối tượng tạo trong phiên audit.',steps,expected,priority,layer:'HTTP',status:'PASS',actual:'Đạt các điều kiện khẳng định.',evidence:'live-results.json#'+id};
 try{const v=await fn();if(v!==undefined)row.actual=typeof v==='string'?v:JSON.stringify(v);}catch(e){row.status='FAIL';row.actual=e.message;}
 rows.push(row);save();return row;
}
async function call(group,title,method,url,body,token,expectedStatus,condition,expectedText,priority){
 let response;
 await check(group,title,`${method} ${url}${body?' với '+JSON.stringify(body):''}`,expectedText||`HTTP ${Array.isArray(expectedStatus)?expectedStatus.join('/'):expectedStatus}`,async()=>{
  response=await req(method,url,body,token);const allowed=[].concat(expectedStatus);
  assert.ok(allowed.includes(response.status),`HTTP thực tế ${response.status}; mong đợi ${allowed.join('/')}`);
  if(condition)condition(response.data);
  return `HTTP ${response.status}; ${response.ms} ms${response.data?.message?'; '+response.data.message:''}`;
 },priority);return response;
}
const future=(days,hour=8)=>{const d=new Date();d.setDate(d.getDate()+days);d.setHours(hour,0,0,0);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);};
async function main(){
 for(let i=0;i<40;i++){try{if((await fetch(base+'/api/categories')).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
 const adminLogin=await req('POST','/api/auth/login',{usernameOrEmail:'admin',password:'123456'});assert.equal(adminLogin.status,200);
 const admin=adminLogin.data.accessToken;
 async function makeUser(username,role='ROLE_ATTENDEE',fullName='Audit '+username){
  const a=await req('POST','/api/admin/users',{username,email:username+'@example.test',fullName,password:'Audit123456',role},admin);assert.equal(a.status,200);
  const l=await req('POST','/api/auth/login',{usernameOrEmail:username,password:'Audit123456'});assert.equal(l.status,200);return {...a.data,token:l.data.accessToken,password:'Audit123456'};
 }
 const org=await makeUser('audit_org','ROLE_ORGANIZER'),otherOrg=await makeUser('audit_other_org','ROLE_ORGANIZER'),a=await makeUser('audit_attendee'),b=await makeUser('audit_other_attendee');
 const category=await req('POST','/api/categories',{name:'Audit category',description:'Isolated fixture'},admin);assert.equal(category.status,200);const cat=category.data.id;
 fixture={categoryId:cat,organizerId:org.id,attendeeId:a.id};
 const creation=(extra={})=>({title:'Audit event',categoryId:cat,startTime:future(3),endTime:future(3,10),location:'Audit venue',maxAttendees:20,estimatedBudget:1000000,hasSeatMap:false,...extra});
 async function event(extra={},open=true){const e=await req('POST','/api/organizer/events',creation(extra),org.token);assert.equal(e.status,200);if(open)assert.equal((await req('PATCH',`/api/admin/events/${e.data.id}/approve`,null,admin)).status,200);return e.data;}
 const open=await event({title:'Audit main event',hasSeatMap:true,seatRows:2,seatCols:3}),draft=await event({title:'Audit hidden draft'},false);
 const seatList=(await req('GET',`/api/events/public/${open.id}/seats`)).data;
 fixture.eventId=open.id;fixture.draftId=draft.id;

 for(const [u,t] of [[a,'Người tham gia'],[org,'Ban tổ chức']])await call('KT01','Đăng nhập '+t,'POST','/api/auth/login',{usernameOrEmail:u.username,password:u.password},null,200,d=>assert.ok(d.accessToken));
 await call('KT01','Đăng nhập bằng email','POST','/api/auth/login',{usernameOrEmail:a.email,password:a.password},null,200);
 await call('KT01','Mật khẩu sai','POST','/api/auth/login',{usernameOrEmail:a.username,password:'wrong'},null,401);
 await call('KT01','Thiếu thông tin đăng nhập','POST','/api/auth/login',{},null,400);
 await call('KT01','JWT sai chữ ký','GET','/api/users/profile',null,'invalid.jwt.token',[401,403]);
 await call('KT09','Chưa đăng nhập không xem hồ sơ','GET','/api/users/profile',null,null,[401,403]);
 const regBase={username:'audit_newuser',email:'audit_newuser@example.test',password:'Audit123456',fullName:'Audit New User'};
 await call('KT02','Đăng ký hợp lệ và vai trò mặc định','POST','/api/auth/register',{...regBase,role:'ROLE_ADMIN'},null,200,d=>{assert.equal(d.role,'ROLE_ATTENDEE');assert.equal(d.password,undefined);});
 await call('KT02','Trùng username','POST','/api/auth/register',{...regBase,email:'different@example.test'},null,400);
 await call('KT02','Trùng email','POST','/api/auth/register',{...regBase,username:'audit_unique'},null,400);
 for(const [field,value,title] of [['username','ab','Username 2 ký tự'],['username','u'.repeat(51),'Username 51 ký tự'],['password','12345','Mật khẩu 5 ký tự'],['email','invalid','Email sai'],['fullName','   ','Họ tên trắng']])await call('KT02',title,'POST','/api/auth/register',{...regBase,username:'audit_boundary_'+field,email:'audit_boundary_'+field+'@example.test',[field]:value},null,400);
 await call('KT02','Biên username 3 và mật khẩu 6 ký tự','POST','/api/auth/register',{username:'bd3',email:'bd3@example.test',fullName:'Boundary',password:'123456'},null,200);
 await call('KT02','Biên username 50 ký tự','POST','/api/auth/register',{username:'u'.repeat(50),email:'bd50@example.test',fullName:'Boundary',password:'123456'},null,200);

 await call('KT04','Admin xem danh sách tài khoản','GET','/api/admin/users',null,admin,200,d=>assert.ok(Array.isArray(d)));
 await call('KT04','Người tham gia không xem tài khoản quản trị','GET','/api/admin/users',null,a.token,403);
 await call('KT04','BTC không thêm tài khoản qua API admin','POST','/api/admin/users',regBase,org.token,403);
 await call('KT04','Admin thêm email không hợp lệ phải bị từ chối','POST','/api/admin/users',{username:'audit_bad_email',email:'bad-email',password:'123456'},admin,400);
 await call('KT05','Admin sửa họ tên','PUT',`/api/admin/users/${b.id}`,{fullName:'Audit Updated'},admin,200,d=>assert.equal(d.fullName,'Audit Updated'));
 await call('KT05','Admin sửa email sai phải bị từ chối','PUT',`/api/admin/users/${b.id}`,{email:'bad-email'},admin,400);
 await call('KT06','Admin không tự khóa','PATCH',`/api/admin/users/${adminLogin.data.userId}/toggle-status`,null,admin,400);
 const lockUser=await makeUser('audit_lock');
 await call('KT06','Khóa tài khoản','PATCH',`/api/admin/users/${lockUser.id}/toggle-status`,null,admin,200,d=>assert.equal(d.isActive,false));
 await call('KT06','JWT đã cấp của tài khoản bị khóa phải bị chặn','GET','/api/users/profile',null,lockUser.token,[401,403],null,'Tài khoản đã khóa không tiếp tục dùng JWT cũ.','P0');
 await call('KT01','Tài khoản đã khóa không đăng nhập mới','POST','/api/auth/login',{usernameOrEmail:lockUser.username,password:lockUser.password},null,[400,401,403]);
 const roleUser=await makeUser('audit_role');
 await call('KT07','Admin đổi vai trò','PATCH',`/api/admin/users/${roleUser.id}/role`,{role:'ROLE_ORGANIZER'},admin,200,d=>assert.equal(d.role,'ROLE_ORGANIZER'));
 await call('KT07','Không nhận vai trò lạ','PATCH',`/api/admin/users/${roleUser.id}/role`,{role:'ROLE_UNKNOWN'},admin,400);
 await call('KT08','Xóa tài khoản chưa có lịch sử','DELETE',`/api/admin/users/${roleUser.id}`,null,admin,200);
 await call('KT08','Admin không tự xóa','DELETE',`/api/admin/users/${adminLogin.data.userId}`,null,admin,400);
 await call('KT09','Xem hồ sơ của mình','GET','/api/users/profile',null,a.token,200,d=>assert.equal(d.id,a.id));
 await call('KT09','Cập nhật họ tên và điện thoại','PUT','/api/users/profile',{fullName:'Audit Participant',phone:'0901234567'},a.token,200);
 await call('KT09','Điện thoại sai định dạng phải bị từ chối','PUT','/api/users/profile',{phone:'abc<test>'},a.token,400);
 await call('KT09','Đổi mật khẩu với mật khẩu cũ sai','PUT','/api/users/profile',{oldPassword:'wrong',newPassword:'Changed123456'},a.token,400);

 await call('KT35','Danh mục công khai','GET','/api/categories',null,null,200);
 await call('KT35','Người tham gia không thêm danh mục','POST','/api/categories',{name:'Denied'},a.token,403);
 await call('KT35','Tên danh mục trùng','POST','/api/categories',{name:'Audit category'},admin,400);
 await call('KT35','Tên danh mục toàn khoảng trắng','POST','/api/categories',{name:'   '},admin,400);
 await call('KT35','Sửa danh mục','PUT',`/api/categories/${cat}`,{name:'Audit category renamed',description:'Updated'},admin,200);
 await call('KT35','Danh mục có sự kiện không được xóa','DELETE',`/api/categories/${cat}`,null,admin,400);
 const removable=(await req('POST','/api/categories',{name:'Audit removable'},admin)).data;
 await call('KT35','Xóa danh mục chưa sử dụng','DELETE',`/api/categories/${removable.id}`,null,admin,200);
 await call('KT10','Người tham gia không tạo sự kiện','POST','/api/organizer/events',creation(),a.token,403);
 await call('KT10','Khách không tạo sự kiện','POST','/api/organizer/events',creation(),null,[401,403]);
 await call('KT10','Thiếu trường bắt buộc','POST','/api/organizer/events',{},org.token,400);
 for(const [extra,title] of [[{maxAttendees:0},'Sức chứa bằng 0'],[{endTime:future(2)},'Kết thúc trước bắt đầu'],[{endTime:future(3)},'Kết thúc bằng bắt đầu'],[{estimatedBudget:-1},'Ngân sách âm']])await call('KT10',title,'POST','/api/organizer/events',creation(extra),org.token,400);
 await call('KT13','Không phê duyệt lặp sự kiện đã duyệt','PATCH',`/api/admin/events/${open.id}/approve`,null,admin,400);
 await call('KT13','BTC không gọi API phê duyệt admin','PATCH',`/api/admin/events/${draft.id}/approve`,null,org.token,403);
 const bypass=await event({title:'Audit approval bypass'},false);
 await call('KT13','BTC không tự công bố khi chưa duyệt','PATCH',`/api/organizer/events/${bypass.id}/status`,{status:'OPEN_FOR_REGISTRATION'},org.token,400);
 const editable=await event({title:'Audit editable'},false);
 await call('KT11','BTC sửa sự kiện mình chưa có đăng ký','PUT',`/api/organizer/events/${editable.id}`,{title:'Audit edited'},org.token,200);
 await call('KT11','BTC khác không sửa sự kiện','PUT',`/api/organizer/events/${editable.id}`,{title:'Cross owner'},otherOrg.token,403);
 await call('KT11','Không sửa sức chứa qua biểu mẫu sửa','PUT',`/api/organizer/events/${editable.id}`,{maxAttendees:100},org.token,400);
 await call('KT11','Không sửa ngân sách thành âm','PUT',`/api/organizer/events/${editable.id}`,{estimatedBudget:-1},org.token,400);
 await call('KT12','BTC khác không xóa sự kiện','DELETE',`/api/organizer/events/${editable.id}`,null,otherOrg.token,403);
 await call('KT12','BTC xóa sự kiện mình chưa có đăng ký','DELETE',`/api/organizer/events/${editable.id}`,null,org.token,200);

 await call('KT17','Tìm tên không phân biệt hoa thường','GET',`/api/events/public?keyword=aUdIt%20mAiN&categoryId=${cat}`,null,null,200,d=>assert.ok(d.some(e=>e.id===open.id)));
 await call('KT17','Không tìm thấy sự kiện','GET','/api/events/public?keyword=NO_MATCH_934827',null,null,200,d=>assert.equal(d.length,0));
 await call('KT17','Tìm theo địa điểm','GET','/api/events/public?keyword=Audit%20venue',null,null,200,d=>assert.ok(d.some(e=>e.id===open.id)));
 await call('KT17','Lọc thời gian ngoài khoảng','GET',`/api/events/public?startDate=${future(20)}`,null,null,200,d=>assert.ok(!d.some(e=>e.id===open.id)));
 await call('KT17','Danh sách công khai không lộ bản nháp','GET','/api/events/public',null,null,200,d=>assert.ok(!d.some(e=>e.id===draft.id),'Bản nháp vẫn xuất hiện trong API công khai'));
 await call('KT18','Xem chi tiết sự kiện','GET',`/api/events/public/${open.id}`,null,null,200,d=>assert.equal(d.title,'Audit main event'));
 await call('KT18','Chi tiết không tồn tại','GET','/api/events/public/999999999',null,null,[400,404]);
 await call('KT18','Bản nháp không được xem công khai','GET',`/api/events/public/${draft.id}`,null,null,[400,403,404]);
 const cancelled=await event({title:'Audit cancelled'});await req('PATCH',`/api/organizer/events/${cancelled.id}/status`,{status:'CANCELLED'},org.token);
 await call('KT18','Chi tiết sự kiện hủy phải báo không khả dụng','GET',`/api/events/public/${cancelled.id}`,null,null,[400,404]);
 await call('KT21','Sơ đồ sinh đúng 2 x 3 ghế','GET',`/api/events/public/${open.id}/seats`,null,null,200,d=>{assert.equal(d.length,6);assert.equal(new Set(d.map(s=>s.seatCode)).size,6);});
 await call('KT19','Admin không đăng ký tham dự','POST','/api/registrations',{eventId:open.id},admin,400);
 await call('KT19','Chưa đăng nhập không đăng ký','POST','/api/registrations',{eventId:open.id},null,[401,403]);
 await call('KT19','Không đăng ký sự kiện nháp','POST','/api/registrations',{eventId:draft.id},a.token,400);
 const ta=await call('KT19','Đăng ký chọn ghế và tạo QR','POST','/api/registrations',{eventId:open.id,seatId:seatList[0].id},a.token,200,d=>{assert.equal(d.status,'CONFIRMED');assert.ok(d.qrCodeImageBase64.startsWith('data:image/png;base64,'));});
 assert.ok(ta.data.id);fixture.ticketId=ta.data.id;
 await call('KT19','Không đăng ký trùng','POST','/api/registrations',{eventId:open.id,seatId:seatList[1].id},a.token,400);
 await call('KT20','Không đặt ghế đã được đặt','POST','/api/registrations',{eventId:open.id,seatId:seatList[0].id},b.token,400);
 const otherSeats=await event({title:'Audit other seats',hasSeatMap:true,seatRows:1,seatCols:2});const fs2=(await req('GET',`/api/events/public/${otherSeats.id}/seats`)).data;
 await call('KT20','Không chọn ghế khác sự kiện','POST','/api/registrations',{eventId:open.id,seatId:fs2[0].id},b.token,400);
 await call('KT20','Sự kiện có sơ đồ phải chọn ghế','POST','/api/registrations',{eventId:otherSeats.id},b.token,400);
 await call('KT14','Chỉ thấy vé tài khoản đang đăng nhập','GET','/api/registrations/my-tickets',null,a.token,200,d=>assert.ok(d.every(t=>t.userId===a.id)));
 await call('KT23','BTC xem danh sách sự kiện mình','GET',`/api/organizer/events/${open.id}/registrations`,null,org.token,200,d=>assert.ok(d.some(t=>t.id===ta.data.id)));
 await call('KT23','BTC khác không xem danh sách đăng ký','GET',`/api/organizer/events/${open.id}/registrations`,null,otherOrg.token,403);
 await call('KT23','Admin xem danh sách đăng ký','GET',`/api/admin/events/${open.id}/registrations`,null,admin,200);
 await call('KT11','Có đăng ký thì chặn sửa','PUT',`/api/organizer/events/${open.id}`,{title:'Must stay unchanged'},org.token,400);
 await call('KT12','Có đăng ký thì chặn xóa','DELETE',`/api/organizer/events/${open.id}`,null,org.token,400);
 await call('KT15','Không hủy vé người khác','POST',`/api/registrations/${ta.data.id}/cancel`,null,b.token,400);
 await call('KT16','Người tham gia không gọi check-in BTC','POST','/api/organizer/check-in',{eventId:open.id,qrCodeToken:ta.data.qrCodeToken},a.token,403);
 await call('KT16','QR không tồn tại','POST','/api/organizer/check-in',{eventId:open.id,qrCodeToken:'NOT-EXISTS'},org.token,400);
 await call('KT16','QR rỗng','POST','/api/organizer/check-in',{eventId:open.id,qrCodeToken:'   '},org.token,400);
 await call('KT16','QR sai sự kiện','POST','/api/organizer/check-in',{eventId:otherSeats.id,qrCodeToken:ta.data.qrCodeToken},org.token,400);
 // Independent ticket for ownership test so a failure cannot invalidate the happy path below.
 const ownTest=await event({title:'Audit ownership'});const ownTicket=(await req('POST','/api/registrations',{eventId:ownTest.id},a.token)).data;
 await call('KT16','BTC khác không check-in sự kiện không sở hữu','POST','/api/organizer/check-in',{eventId:ownTest.id,qrCodeToken:ownTicket.qrCodeToken},otherOrg.token,403,null,'HTTP 403 và không tạo CheckIn.','P0');
 await call('KT16','Check-in QR đúng và trim token','POST','/api/organizer/check-in',{eventId:open.id,qrCodeToken:'  '+ta.data.qrCodeToken+'  '},org.token,200,d=>assert.equal(d.success,true));
 await call('KT16','QR chỉ dùng một lần','POST','/api/organizer/check-in',{eventId:open.id,qrCodeToken:ta.data.qrCodeToken},org.token,400);
 await call('KT15','Đã check-in thì không tự hủy vé','POST',`/api/registrations/${ta.data.id}/cancel`,null,a.token,400);
 const cancelEvent=await event({title:'Audit cancellation',hasSeatMap:true,seatRows:1,seatCols:1}),cs=(await req('GET',`/api/events/public/${cancelEvent.id}/seats`)).data[0];
 const cancelTicket=(await req('POST','/api/registrations',{eventId:cancelEvent.id,seatId:cs.id},a.token)).data;
 await call('KT22','Vé cuối cùng chuyển FULL','GET',`/api/events/public/${cancelEvent.id}`,null,null,200,d=>assert.equal(d.status,'FULL'));
 await call('KT15','Hủy vé trả ghế','POST',`/api/registrations/${cancelTicket.id}/cancel`,null,a.token,200);
 await call('KT22','Hủy vé mở lại một chỗ','GET',`/api/events/public/${cancelEvent.id}`,null,null,200,d=>{assert.equal(d.status,'OPEN_FOR_REGISTRATION');assert.equal(d.remainingSeats,1);});
 await call('KT14','Vé đã hủy không có ảnh QR','GET','/api/registrations/my-tickets',null,a.token,200,d=>assert.equal(d.find(t=>t.id===cancelTicket.id).qrCodeImageBase64,null));
 await call('KT16','QR của vé hủy bị từ chối','POST','/api/organizer/check-in',{eventId:cancelEvent.id,qrCodeToken:cancelTicket.qrCodeToken},org.token,400);
 await call('KT20','Ghế vừa hủy phải đặt lại được','POST','/api/registrations',{eventId:cancelEvent.id,seatId:cs.id},b.token,200);

 const expense={eventId:open.id,title:'Audit expense',amount:250000,expenseDate:'2026-11-07'};
 const ex=await call('KT30','Thêm khoản chi hợp lệ','POST','/api/organizer/expenses',expense,org.token,200);
 await call('KT30','Khoản chi âm bị từ chối','POST','/api/organizer/expenses',{...expense,amount:-1},org.token,400);
 await call('KT30','Khoản chi 0 bị từ chối','POST','/api/organizer/expenses',{...expense,amount:0},org.token,400);
 await call('KT30','Thiếu ngày chi bị từ chối','POST','/api/organizer/expenses',{eventId:open.id,title:'No date',amount:100},org.token,400);
 await call('KT30','BTC khác không thêm khoản chi','POST','/api/organizer/expenses',expense,otherOrg.token,403,null,'HTTP 403; không phát sinh chi trái quyền.','P0');
 await call('KT30','BTC khác không đọc khoản chi','GET',`/api/organizer/expenses/event/${open.id}`,null,otherOrg.token,403);
 await call('KT31','Tổng chi bằng tổng các khoản thực tế','GET',`/api/reports/event/${open.id}/financial`,null,org.token,200,d=>{
  const sum=d.expenses.reduce((s,e)=>s+e.amount,0);assert.equal(d.totalUsedBudget,sum);assert.equal(d.remainingBudget,d.estimatedBudget-sum);
 });
 for(const [kind,group] of [['attendance','KT32'],['feedback','KT33'],['financial','KT34']]){
  await call(group,'BTC xem báo cáo sự kiện mình','GET',`/api/reports/event/${open.id}/${kind}`,null,org.token,200);
  await call(group,'Người tham gia không xem báo cáo quản trị','GET',`/api/reports/event/${open.id}/${kind}`,null,a.token,403);
  await call(group,'BTC khác không đọc báo cáo','GET',`/api/reports/event/${open.id}/${kind}`,null,otherOrg.token,403,null,'HTTP 403.','P0');
 }
 await call('KT30','BTC khác không xóa khoản chi','DELETE',`/api/organizer/expenses/${ex.data.id}`,null,otherOrg.token,403,null,'HTTP 403 và giữ khoản chi.','P0');
 await call('KT28','Không đánh giá trước khi sự kiện kết thúc','POST','/api/feedbacks',{eventId:open.id,rating:5},a.token,400);
 for(const rating of [0,6])await call('KT28','Không nhận điểm '+rating,'POST','/api/feedbacks',{eventId:open.id,rating},a.token,400);
 await call('KT29','Xem đánh giá công khai','GET',`/api/feedbacks/event/${open.id}`,null,null,200,d=>assert.ok(Array.isArray(d)));

 for(const [title,hasSeatMap] of [['Tranh một ghế cuối',true],['Tranh suất không sơ đồ',false]]){
  const race=await event({title:'Audit race '+title,maxAttendees:1,hasSeatMap,seatRows:hasSeatMap?1:0,seatCols:hasSeatMap?1:0});const seat=hasSeatMap?(await req('GET',`/api/events/public/${race.id}/seats`)).data[0].id:null;
  await check('KT22',title,'Gửi song song 2 POST /api/registrations của hai người vào cùng suất.', 'Đúng một yêu cầu thành công; không vượt sức chứa.',async()=>{
   const rs=await Promise.all([a,b].map(u=>req('POST','/api/registrations',{eventId:race.id,...(seat?{seatId:seat}:{})},u.token)));
   assert.equal(rs.filter(r=>r.status===200).length,1);const d=(await req('GET',`/api/events/public/${race.id}`)).data;assert.equal(d.registeredAttendees,1);return 'HTTP '+rs.map(r=>r.status).join('/')+'; registeredAttendees=1';
  });
 }
 await check('KT16','Hai máy check-in đồng thời một QR','Gửi song song 2 POST check-in với cùng token.', 'Một lần thành công; báo cáo ghi một lượt.',async()=>{
  const e=await event({title:'Audit QR race'}),t=(await req('POST','/api/registrations',{eventId:e.id},a.token)).data;
  const rs=await Promise.all([1,2].map(()=>req('POST','/api/organizer/check-in',{eventId:e.id,qrCodeToken:t.qrCodeToken},org.token)));
  assert.equal(rs.filter(r=>r.status===200).length,1);const r=(await req('GET',`/api/reports/event/${e.id}/attendance`,null,org.token)).data;assert.equal(r.totalCheckedIn,1);return 'HTTP '+rs.map(r=>r.status).join('/')+'; totalCheckedIn=1';
 });

 // Short local samples are evidence of local latency only, not a load/SLA test.
 for(const [label,url] of [['Chi tiết',`/api/events/public/${open.id}`],['Sơ đồ ghế',`/api/events/public/${open.id}/seats`]]){
  const samples=[];for(let i=0;i<10;i++)samples.push((await req('GET',url)).ms);samples.sort((x,y)=>x-y);timings.push({label,samples,p50:samples[4],p95:samples[9],environment:'Local H2, sequential, warm service, n=10'});
 }

 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 async function ctx(user,token){const c=await browser.newContext({viewport:{width:1440,height:1000}});if(user)await c.addInitScript(({user,token})=>{localStorage.setItem('token',token);localStorage.setItem('user',JSON.stringify(user));},{user:{...user,token:undefined,password:undefined},token});return c;}
 async function ui(group,title,steps,expected,fn,priority='P1'){
  const row=await check(group,title,steps,expected,fn,priority);row.layer='Trình duyệt Chrome';save();
 }
 try{
  const anonymous=await browser.newContext();const loginPage=await anonymous.newPage();
  await ui('KT01','Đăng nhập qua biểu mẫu thật','Điền username/password rồi nhấn Đăng nhập.','Điều hướng đến trang sự kiện và lưu xác thực.',async()=>{
   await loginPage.goto(base+'/login.html');await loginPage.locator('#username').fill(a.username);await loginPage.locator('#password').fill(a.password);await loginPage.locator('#submit-btn').click();await loginPage.waitForURL(u=>!u.pathname.includes('login.html'));assert.ok(await loginPage.evaluate(()=>localStorage.getItem('token')));return loginPage.url();
  });
  await ui('KT03','Đăng xuất xóa token trên trình duyệt','Nhấn nút Đăng xuất.','Xóa token và chuyển về trang đăng nhập.',async()=>{
   await loginPage.locator('button[onclick="logout()"]').first().click();await loginPage.waitForURL('**/login.html');assert.equal(await loginPage.evaluate(()=>localStorage.getItem('token')),null);return 'Token/user đã xóa khỏi localStorage.';
  });
  await anonymous.close();
  const ac=await ctx(a,a.token),oc=await ctx(org,org.token),dc=await ctx({...adminLogin.data,id:adminLogin.data.userId,role:'ROLE_ADMIN'},admin);
  const pages=[...['/','/profile.html','/my-tickets.html','/registered-events.html',`/event-detail.html?id=${open.id}`].map(p=>[ac,p]),...['/organizer/index.html','/organizer/events.html','/organizer/event-list.html','/organizer/event-form.html','/organizer/checkin.html','/organizer/reports.html','/organizer/profile.html'].map(p=>[oc,p]),[dc,'/admin/index.html']];
  for(const [context,url] of pages){
   await ui('KT36','Trang chạy JavaScript '+url,'Mở trang đúng vai trò.','HTTP 200, không phát sinh pageerror.',async()=>{
    const page=await context.newPage(),localErrors=[];page.on('pageerror',e=>localErrors.push(e.message));const response=await page.goto(base+url,{waitUntil:'networkidle'});await page.waitForTimeout(250);assert.equal(response.status(),200);assert.deepEqual(localErrors,[]);if(url==='/registered-events.html'||url==='/organizer/checkin.html')await page.screenshot({path:path.join(out,url.includes('organizer')?'ui-checkin.png':'ui-registered-events.png'),fullPage:true});await page.close();return 'HTTP 200; pageerror=0';
   });
  }
  const page=await ac.newPage();await page.goto(base+'/registered-events.html',{waitUntil:'networkidle'});
  await ui('KT14','Bộ lọc danh sách và trạng thái rỗng','Nhập từ khóa không tồn tại vào ô tìm kiếm.','Bảng hiển thị thông báo không tìm thấy.',async()=>{
   await page.locator('#search-input').fill('NO_MATCH_827364');await page.waitForTimeout(250);assert.match(await page.locator('#events-table-body').innerText(),/không tìm thấy/i);await page.locator('#search-input').fill('');return 'Hiển thị trạng thái rỗng khi lọc.';
  });
  await ui('KT14','Mở và đóng mã QR','Nhấn Mã vé của vé còn hiệu lực, sau đó Đóng.','Hộp thoại hiện ảnh QR rồi đóng; danh sách giữ nguyên.',async()=>{
   const btn=page.locator(`button[onclick="viewQrModal(${ta.data.id})"]`);await btn.click();await page.locator('#qr-modal').waitFor({state:'visible'});assert.equal(await page.locator('#modal-ticket-container img').count(),1);await page.locator('#qr-modal button').last().click();await page.locator('#qr-modal').waitFor({state:'hidden'});return 'Mã QR hiển thị từ dữ liệu đã tải; đóng thành công.';
  });
  await ui('KT14','Vé hủy hiển thị không có QR','Mở mã vé của đăng ký CANCELLED.','Thông báo Vé Đã Hủy, không có ảnh QR.',async()=>{
   await page.locator(`button[onclick="viewQrModal(${cancelTicket.id})"]`).click();assert.match(await page.locator('#modal-ticket-container').innerText(),/vé đã hủy/i);assert.equal(await page.locator('#modal-ticket-container img').count(),0);await page.locator('#qr-modal button').last().click();return 'Vé Đã Hủy; img=0';
  });
  for(const [context,url,label] of [[ac,'/registered-events.html','Danh sách đã đăng ký'],[oc,'/organizer/checkin.html','Trạm check-in'],[dc,'/admin/index.html','Trang Admin']]){
   const mobile=await context.newPage();await mobile.setViewportSize({width:375,height:812});
   await ui('KT36','Màn hình 375px '+label,'Mở trang với viewport 375 x 812.','Không tràn ngang toàn trang.',async()=>{await mobile.goto(base+url,{waitUntil:'networkidle'});const v=await mobile.evaluate(()=>({innerWidth,scrollWidth:document.documentElement.scrollWidth}));assert.ok(v.scrollWidth<=v.innerWidth+1,JSON.stringify(v));await mobile.screenshot({path:path.join(out,'mobile-'+label.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z]/g,'')+'.png'),fullPage:true});return JSON.stringify(v);});await mobile.close();
  }
  const scan=await oc.newPage();await scan.goto(base+'/organizer/checkin.html',{waitUntil:'networkidle'});
  await ui('KT16','Bỏ qua token thủ công trống','Để ô token rỗng rồi nhấn Xác Nhận.','Không gửi POST check-in; hiển thị thông báo.',async()=>{let n=0;const listener=r=>{if(r.url().endsWith('/api/organizer/check-in')&&r.method()==='POST')n++;};scan.on('request',listener);await scan.locator('#manual-token').fill('');await scan.locator('button[onclick="checkInManual()"]').click();await scan.waitForTimeout(150);scan.off('request',listener);assert.equal(n,0);return 'Số POST check-in=0';});
  const uiEvent=await event({title:'Audit browser check-in'}),uiTicket=(await req('POST','/api/registrations',{eventId:uiEvent.id},b.token)).data;
  await scan.reload({waitUntil:'networkidle'});
  await ui('KT16','Nhập token thủ công check-in thành công','Chọn sự kiện, dán token và nhấn Xác Nhận.','Vùng kết quả tại cùng trang hiện thành công.',async()=>{
   await scan.locator('#event-select').selectOption(String(uiEvent.id));await scan.locator('#manual-token').fill(uiTicket.qrCodeToken);await scan.locator('button[onclick="checkInManual()"]').click();await scan.waitForFunction(()=>document.getElementById('result-title').textContent.includes('THÀNH CÔNG'));return await scan.locator('#result-title').innerText();
  });
  await ui('KT16','Quét lại QR đã check-in hiển thị lỗi','Chờ 2 giây rồi gửi lại cùng token.','Thông báo đã được check-in và không ghi thêm lượt.',async()=>{
   await scan.waitForTimeout(2100);await scan.locator('#manual-token').fill(uiTicket.qrCodeToken);await scan.locator('button[onclick="checkInManual()"]').click();await scan.waitForFunction(()=>document.getElementById('result-details').textContent.includes('ĐÃ ĐƯỢC CHECK-IN'));return await scan.locator('#result-details').innerText();
  });
  // A harmless marker proves cross-user script execution in the actual result panel.
  const x=await makeUser('audit_xss','ROLE_ATTENDEE','<svg onload="window.__auditXss=1"></svg>');const xe=await event({title:'Audit escaped attendee'});const xt=(await req('POST','/api/registrations',{eventId:xe.id},x.token)).data;
  await scan.reload({waitUntil:'networkidle'});
  await ui('KT36','Tên người tham dự phải được hiển thị dạng văn bản an toàn','Check-in vé có họ tên chứa SVG với marker vô hại.','Không chạy nội dung HTML do người dùng nhập.',async()=>{
   await scan.locator('#event-select').selectOption(String(xe.id));await scan.locator('#manual-token').fill(xt.qrCodeToken);await scan.locator('button[onclick="checkInManual()"]').click();await scan.waitForFunction(()=>document.getElementById('result-title').textContent.includes('THÀNH CÔNG'));await scan.waitForTimeout(150);const marker=await scan.evaluate(()=>window.__auditXss||0);assert.equal(marker,0,'window.__auditXss='+marker+' trên phiên Ban tổ chức');return 'Không thực thi marker';
  },'P0');
  await scan.close();await page.close();await ac.close();await oc.close();await dc.close();
 }finally{await browser.close();save();}
 console.log(JSON.stringify({total:rows.length,passed:rows.filter(x=>x.status==='PASS').length,failed:rows.filter(x=>x.status==='FAIL').length,timings},null,2));
}
main().catch(e=>{errors.push(e.stack);save();console.error(e);process.exitCode=1;});
