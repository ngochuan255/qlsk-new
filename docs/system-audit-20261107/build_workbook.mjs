import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';

const work=path.dirname(fileURLToPath(import.meta.url));
const data=JSON.parse(await fs.readFile(path.join(work,'audit-data.json'),'utf8'));
const output=path.resolve(work,'../../outputs/01a148a9-0bd4-7490-8079-557f75db4355');
await fs.mkdir(output,{recursive:true});
const wb=Workbook.create();
const names=['Tong_quan','Use_case','Test_cases','Loi','Cai_tien','Doi_chieu_BC','Bang_chung'];
const sheets=Object.fromEntries(names.map(name=>[name,wb.worksheets.add(name)]));
const blue='#23466B',ink='#172B43',light='#EAF0F7';
function col(n){let r='';while(n){n--;r=String.fromCharCode(65+n%26)+r;n=Math.floor(n/26);}return r;}
function setup(name,title,widths){
 const s=sheets[name];s.showGridLines=false;
 s.getRange(`A1:${col(widths.length)}4`).format.font={name:'Arial',size:11,color:ink};
 s.getRange('A2').values=[[title]];s.getRange('A2').format.font={name:'Arial',size:16,bold:true,color:ink};
 s.getRange(`A2:${col(widths.length)}2`).format.rowHeightPx=34;
 widths.forEach((w,i)=>{s.getRange(`${col(i+1)}1:${col(i+1)}1000`).format.columnWidthPx=w;});
 s.getRange(`A4:${col(widths.length)}4`).format.borders={bottom:{style:'thin',color:'#CAD5E2'}};
 return s;
}
function table(name,title,headers,rows,widths){
 const s=setup(name,title,widths),last=rows.length+5,end=col(headers.length);
 s.getRange(`A5:${end}${last}`).values=[headers,...rows];
 const t=s.tables.add(`A5:${end}${last}`,true,name+'Table');t.style='TableStyleMedium2';t.showFilterButton=true;
 const r=s.getRange(`A5:${end}${last}`);r.format.font={name:'Arial',size:11,color:ink};r.format.verticalAlignment='top';r.format.wrapText=true;
 const h=s.getRange(`A5:${end}5`);h.format.fill=blue;h.format.font={name:'Arial',size:11,bold:true,color:'#FFFFFF'};h.format.horizontalAlignment='center';h.format.verticalAlignment='center';h.format.rowHeightPx=40;
 rows.forEach((row,i)=>{
  const lines=Math.max(...row.map((v,j)=>Math.max(1,...String(v??'').split('\n').map(line=>Math.ceil(line.length/Math.max(7,Math.floor((widths[j]-14)/6.4)))))));
  s.getRange(`A${i+6}:${end}${i+6}`).format.rowHeightPx=Math.max(42,lines*17+15);
 });
 s.freezePanes.freezeRows(5);
 return s;
}

const last=data.cases.length+5;
const test=table('Test_cases','Test case toàn bộ use case QLSK',
 ['Mã TC','Nhóm UC','Kịch bản','Ưu tiên','Tiền điều kiện','Các bước và dữ liệu','Kết quả mong đợi','Kết quả thực tế','Kết quả','Cấp kiểm thử','Mã vấn đề','Bằng chứng'],
 data.cases.map(c=>[c.id,c.group,c.title,c.priority,c.precondition,c.steps,c.expected,c.actual,c.status,c.layer,c.bug,c.evidence]),
 [130,82,300,72,350,440,350,400,110,190,95,420]);
test.freezePanes.freezeColumns(3);
test.getRange(`I6:I${last}`).dataValidation={rule:{type:'list',values:['PASS','FAIL','BLOCKED','NOT RUN']}};
for(const [status,fill,color] of [['FAIL','#FDE7E7','#9D2020'],['BLOCKED','#FFF0D0','#805200'],['NOT RUN','#FFF8D9','#6C5900']])test.getRange(`I6:I${last}`).conditionalFormats.addCustom(`$I6="${status}"`,{fill,font:{color,bold:true}});
test.getRange(`D6:D${last}`).conditionalFormats.addCustom('$D6="P0"',{fill:'#FDE7E7',font:{color:'#9D2020',bold:true}});

const uc=table('Use_case','Độ bao phủ use case và yêu cầu báo cáo',
 ['Nhóm UC','Tên use case hoặc chức năng','Yêu cầu','Actor','Hiện trạng','Tổng TC','PASS','FAIL','NOT RUN','BLOCKED','Vấn đề','Vị trí trong báo cáo'],
 data.catalog.map(c=>[c.id,c.title,c.requirements,c.actor,c.implementation,null,null,null,null,null,c.issues,c.source]),
 [85,330,150,160,230,90,85,85,100,100,180,350]);
uc.freezePanes.freezeColumns(2);
for(let i=0;i<data.catalog.length;i++){
 const r=i+6;uc.getRange(`F${r}:J${r}`).formulas=[[
  `=COUNTIFS(Test_cases!$B$6:$B$${last},A${r})`,
  ...['PASS','FAIL','NOT RUN','BLOCKED'].map(status=>`=COUNTIFS(Test_cases!$B$6:$B$${last},A${r},Test_cases!$I$6:$I$${last},"${status}")`)
 ]];
}
uc.getRange(`F6:J${data.catalog.length+5}`).setNumberFormat('0');
uc.getRange(`H6:H${data.catalog.length+5}`).conditionalFormats.add('cellIs',{operator:'greaterThan',formula:0,format:{fill:'#FDE7E7',font:{color:'#9D2020',bold:true}}});

const defects=table('Loi','Lỗi hệ thống đã tái hiện',
 ['Mã lỗi','Ưu tiên','Lỗi','Nhóm UC','Mong đợi','Quan sát thực tế','Cách tái hiện','Hướng sửa và kiểm tra lại','Vị trí mã nguồn','Test case liên quan'],
 data.bugs.map(b=>[b.id,b.priority,b.title,b.groups,b.expected,b.actual,b.steps,b.fix,b.source,b.testcases.join(', ')]),
 [80,76,340,150,330,420,420,470,430,340]);
defects.freezePanes.freezeColumns(3);
defects.getRange(`B6:B${data.bugs.length+5}`).conditionalFormats.addCustom('$B6="P0"',{fill:'#FDE7E7',font:{color:'#9D2020',bold:true}});

const changes=[...data.gaps.map(x=>[x.id,'Chưa triển khai',x.priority,x.title,x.groups,x.actual,x.action,x.source]),...data.improvements.map(x=>[x.id,'Cải tiến đề xuất',x.priority,x.title,x.groups,x.actual,x.action,'Rà soát mã nguồn và kết quả kiểm thử'])];
table('Cai_tien','Phần còn thiếu và đề xuất cải tiến',
 ['Mã','Loại','Ưu tiên','Nội dung','Nhóm UC','Căn cứ hoặc giới hạn','Hành động đề xuất','Nguồn'],changes,
 [80,170,80,330,170,450,500,320]);
table('Doi_chieu_BC','Điểm cần đồng bộ trong báo cáo mẫu',
 ['Mã','Vấn đề tài liệu','Vị trí','Quan sát','Nội dung cần sửa'],
 data.document_issues.map(x=>[x.id,x.title,x.location,x.actual,x.action]),
 [75,370,360,510,510]);

const evidenceRows=data.runs.map(x=>['JUnit H2',x.suite,x.tests,x.tests-x.failures-x.errors-x.skipped,x.failures+x.errors,x.skipped,x.failures?'Có assertion không đạt':'Đạt',x.evidence]);
const livePass=data.cases.filter(c=>['HTTP','Trình duyệt Chrome'].includes(c.layer)&&c.status==='PASS').length;
const liveFail=data.cases.filter(c=>['HTTP','Trình duyệt Chrome'].includes(c.layer)&&c.status==='FAIL').length;
evidenceRows.push(['HTTP và Chrome','Kiểm thử localhost H2 riêng',livePass+liveFail,livePass,liveFail,0,'Ghi kết quả từng case','live-results.json']);
evidenceRows.push(['Static frontend','Cú pháp JavaScript và tham chiếu',32,null,0,0,'32 khối JS; 118 tham chiếu nội bộ; 0 lỗi','frontend-static.log']);
evidenceRows.push(['DOM mô phỏng','Khóa sửa xóa sự kiện',8,8,0,0,'8/8; không thay thế trình duyệt','frontend-mutations.log']);
evidenceRows.push(['DOM mô phỏng','Tạo sự kiện và payload sức chứa',6,6,0,0,'6/6; không thay thế trình duyệt','frontend-capacity.log']);
evidenceRows.push(['Frontend','TypeScript typecheck',1,1,0,0,'Exit 0','frontend-typecheck.log']);
evidenceRows.push(['Frontend','ESLint',1,1,0,0,'Exit 0','frontend-lint.log']);
evidenceRows.push(['Frontend','ASCII và reduced motion',7,7,0,0,'Các nhóm assertion đều PASS','frontend-ascii-test.log']);
evidenceRows.push(['Build','Maven package với skipTests',1,1,0,0,'Đóng gói JAR thành công; không đồng nghĩa toàn bộ test đạt','package.log']);
const smoke=JSON.parse((await fs.readFile(path.join(work,'local-smoke-results.json'),'utf8')).replace(/^\uFEFF/,''));
evidenceRows.push(['HTTP smoke','Trang tài nguyên và API cục bộ',smoke.Total,smoke.Total-smoke.Failed,smoke.Failed,0,'Đọc tài nguyên/API và xác thực; H2 riêng; không phải kiểm thử nghiệp vụ đầy đủ','local-smoke-results.json']);
for(const t of data.timings)evidenceRows.push(['Latency local',t.label,10,null,null,0,`p50=${t.p50}ms, p95 quan sát=${t.p95}ms; H2, tuần tự, dịch vụ ấm; chưa phải SLA/tải`, 'live-results.json timings']);
const ev=table('Bang_chung','Nguồn kiểm thử môi trường và giới hạn',
 ['Cấp','Phép kiểm tra','Số ca hoặc mẫu','Đạt','Không đạt','Bỏ qua','Kết luận','Tệp bằng chứng'],evidenceRows,
 [160,340,125,80,100,90,610,410]);
ev.getRange(`C6:F${evidenceRows.length+5}`).format.horizontalAlignment='center';
const er=evidenceRows.length+8;
const notes=[
 ['Báo cáo nguồn',data.scope.reference],
 ['SHA256 nguồn',data.scope.reference_sha256],
 ['Bằng chứng gốc','docs/system-audit-20261107 trong dự án; các đường dẫn tệp phía trên tính từ thư mục này.'],
 ['Môi trường',data.scope.runtime],
 ['Giới hạn',data.scope.limitations],
 ['Mã nhóm',data.scope.id_policy],
 ['Đọc kết quả','PASS: đạt assertion đã chạy. FAIL: không đạt tiêu chí. BLOCKED: chưa thể chạy vì thiếu module/quy tắc. NOT RUN: có testcase nhưng chưa thực thi.'],
 ['Phân biệt lỗi','68 assertion không đạt quy về 26 lỗi hệ thống, 1 khác biệt tài liệu D02 và 1 tiêu chí an toàn đề xuất I01. Không phải 68 lỗi riêng.'],
 ['Bảo toàn','Đã đối chiếu hash toàn bộ source trước/sau; không sửa mã ứng dụng hoặc báo cáo nguồn. Không kiểm thử ghi lên MySQL hiện có.'],
 ['Độ bao phủ','Mỗi tầng có thể kiểm tra lại cùng nghiệp vụ. Số ca không đồng nghĩa số use case hoặc độ bao phủ dòng lệnh.'],
 ['Ngày kiểm thử',new Date('2026-11-07T00:00:00Z')],
];
notes.forEach(([a,b],i)=>{ev.getRange(`A${er+i}:B${er+i}`).values=[[a,b]];ev.getRange(`A${er+i}:B${er+i}`).format.font={name:'Arial',size:11,color:ink};ev.getRange(`B${er+i}`).format.columnWidthPx=340;ev.getRange(`A${er+i}:B${er+i}`).format.wrapText=true;ev.getRange(`A${er+i}:B${er+i}`).format.rowHeightPx=typeof b==='string'?Math.max(34,Math.ceil(b.length/46)*17+12):34;});
ev.getRange(`B${er+10}`).setNumberFormat('dd/mm/yyyy');

const summary=setup('Tong_quan','Kết quả rà soát và kiểm thử QLSK',[305,130,330,570]);summary.tabColor=blue;
summary.getRange('A3:D3').values=[['Ngày rà soát',new Date('2026-11-07T00:00:00Z'),'Kết luận','Ưu tiên sửa các lỗi P0 trước khi nghiệm thu.']];summary.getRange('B3').setNumberFormat('dd/mm/yyyy');
summary.getRange('A5:D5').values=[['Chỉ tiêu','Giá trị','Phạm vi','Lưu ý khi đọc']];
const metricRows=[
 ['Tổng test case',null,'37 nhóm; 27 yêu cầu chức năng','KT14 tương ứng UC14; KT16 tương ứng UC16.'],
 ['Đã thực thi',null,'MockMvc/JPA, HTTP và Chrome','Một nghiệp vụ có thể có nhiều ca ở các tầng khác nhau.'],
 ['PASS',null,'Đạt điều kiện của ca đã chạy','Kết quả trong môi trường thử, không khẳng định toàn hệ thống không lỗi.'],
 ['FAIL',null,'Không đạt tiêu chí kiểm thử','Gồm 66 ca thuộc 26 lỗi, một khác biệt D02 và một đề xuất an toàn I01.'],
 ['BLOCKED',null,'Thiếu module hoặc chưa có chính sách','Thông báo, công việc, chọn ghế sau đăng ký và inactivity timeout.'],
 ['NOT RUN',null,'Testcase đã viết, chưa chạy','MySQL thực, tải lớn, thiết bị/camera thật và các ca bổ sung.'],
 ['Tỷ lệ đạt trong ca đã chạy',null,'PASS chia cho PASS + FAIL','Không đưa BLOCKED hoặc NOT RUN vào mẫu số.'],
 ['Lỗi hệ thống đã tái hiện',data.bugs.length,'Lỗi đã gom theo nguyên nhân','Mở sheet Loi để xem bằng chứng và cách tái hiện.'],
 ['Lỗi ưu tiên P0',data.bugs.filter(x=>x.priority==='P0').length,'Bảo mật, quyền và tài khoản','Chưa có sửa lỗi ứng dụng trong đợt rà soát này.'],
 ['Khoảng trống chức năng',data.gaps.length,'Yêu cầu chưa được triển khai đủ','Tách riêng khỏi lỗi đã chạy và cải tiến đề xuất.'],
];
summary.getRange('A6:D15').values=metricRows;
summary.getRange('B6').formulas=[[`=COUNTA(Test_cases!$A$6:$A$${last})`]];
summary.getRange('B7').formulas=[['=SUM(B8:B9)']];
for(const [r,status] of [[8,'PASS'],[9,'FAIL'],[10,'BLOCKED'],[11,'NOT RUN']])summary.getRange(`B${r}`).formulas=[[`=COUNTIFS(Test_cases!$I$6:$I$${last},"${status}")`]];
summary.getRange('B12').formulas=[['=IF(B7=0,"n.a.",B8/B7)']];summary.getRange('B12').setNumberFormat('0.0%');
summary.getRange('A18').values=[['Các lỗi cần xử lý trước']];summary.getRange('A18').format.font={name:'Arial',size:13,bold:true,color:ink};
summary.getRange('A19:D19').values=[['Mã lỗi','Nhóm UC','Vấn đề','Hành động']];
summary.getRange('A20:D24').values=data.bugs.filter(b=>b.priority==='P0').map(b=>[b.id,b.groups,b.title,b.fix]);
summary.getRange('A27:D29').values=[
 ['Môi trường','H2 riêng','Chrome headless; cổng 18080','MySQL hiện có được giữ nguyên. Source và báo cáo nguồn không bị sửa.'],
 ['Chưa xác minh','MySQL thật','Tải lớn và camera vật lý','Các ca liên quan đã được ghi NOT RUN; số liệu latency cục bộ không chứng minh SLA.'],
 ['Cách sử dụng','Lọc Test_cases','Đối chiếu Use_case và Loi','Mở tệp báo cáo HTML đi kèm để đọc kết luận và tìm kiếm nhanh các testcase.'],
];
summary.getRange('A5:D29').format.font={name:'Arial',size:11,color:ink};summary.getRange('A5:D29').format.wrapText=true;summary.getRange('A5:D29').format.verticalAlignment='center';
for(const r of [5,19]){summary.getRange(`A${r}:D${r}`).format.fill=blue;summary.getRange(`A${r}:D${r}`).format.font={name:'Arial',size:11,bold:true,color:'#FFFFFF'};summary.getRange(`A${r}:D${r}`).format.rowHeightPx=34;}
summary.getRange('A6:D15').format.rowHeightPx=60;summary.getRange('A20:D24').format.rowHeightPx=110;summary.getRange('A27:D29').format.rowHeightPx=75;
summary.getRange('B3').format.horizontalAlignment='center';summary.getRange('B6:B15').format.horizontalAlignment='center';summary.getRange('B9').conditionalFormats.add('cellIs',{operator:'greaterThan',formula:0,format:{fill:'#FDE7E7',font:{color:'#9D2020',bold:true}}});

// A temporary status edit proves that counts/coverage follow the editable testcase status.
wb.recalculate();
const original=test.getRange('I6').values[0][0],oldPass=Number(summary.getRange('B8').values[0][0]),oldFail=Number(summary.getRange('B9').values[0][0]);
const replacement=original==='PASS'?'FAIL':'PASS';test.getRange('I6').values=[[replacement]];wb.recalculate();
if(Number(summary.getRange('B8').values[0][0])!==oldPass+(replacement==='PASS'?1:-1))throw new Error('Summary did not recalculate after status change');
if(Number(summary.getRange('B9').values[0][0])!==oldFail+(replacement==='FAIL'?1:-1))throw new Error('Failure count did not recalculate');
test.getRange('I6').values=[[original]];wb.recalculate();
const expected=[data.cases.length,data.totals.PASS+data.totals.FAIL,data.totals.PASS,data.totals.FAIL,data.totals.BLOCKED,data.totals['NOT RUN']];
const actual=summary.getRange('B6:B11').values.map(r=>Number(r[0]));
if(JSON.stringify(expected)!==JSON.stringify(actual))throw new Error('Summary reconciliation '+JSON.stringify({expected,actual}));
console.log((await wb.inspect({kind:'table',range:'Tong_quan!A5:D15',include:'values,formulas',tableMaxRows:11,tableMaxCols:4,maxChars:3500})).ndjson);
console.log((await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:30},summary:'Formula error scan',maxChars:1000})).ndjson);
await fs.mkdir(path.join(work,'workbook-previews'),{recursive:true});
const previews=[['Tong_quan','A2:D15'],['Use_case','A5:L11'],['Test_cases','A5:I9'],['Test_cases','G5:L9'],['Loi','A5:F9'],['Loi','G5:J9'],['Cai_tien','A5:H8'],['Doi_chieu_BC','A5:E8'],['Bang_chung','A5:H11']];
for(let i=0;i<previews.length;i++){
 const [sheetName,range]=previews[i],blob=await wb.render({sheetName,range,scale:1,format:'png'});
 await fs.writeFile(path.join(work,'workbook-previews',`${i+1}-${sheetName}.png`),new Uint8Array(await blob.arrayBuffer()));
}
const xlsx=await SpreadsheetFile.exportXlsx(wb),target=path.join(output,'Bo_test_case_va_ra_soat_QLSK.xlsx');await xlsx.save(target);
await fs.writeFile(path.join(work,'workbook-verification.json'),JSON.stringify({sheets:names,caseRows:data.cases.length,summaryValues:actual,expectedValues:expected,statusRecalculationVerified:true,previews:previews.length,output:target},null,2));
console.log('OUTPUT '+target);
