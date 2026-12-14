from pathlib import Path
import json, html
from collections import Counter

WORK=Path(__file__).resolve().parent
ROOT=WORK.parents[1]
OUT=ROOT/'outputs'/'01a148a9-0bd4-7490-8079-557f75db4355'
d=json.loads((WORK/'audit-data.json').read_text(encoding='utf-8'))
esc=lambda x:html.escape(str(x))
t=d['totals'];executed=t['PASS']+t['FAIL']
priority_counts=Counter(b['priority'] for b in d['bugs'])
smoke=json.loads((WORK/'local-smoke-results.json').read_text(encoding='utf-8-sig'))

md=['# Kết quả rà soát và kiểm thử QLSK','',
f"Ngày 07/11/2026. Đã đọc bản `{d['scope']['reference']}` trong thư mục dự án và đối chiếu mã nguồn Spring Boot, giao diện phục vụ thực tế, schema và các kiểm thử.",
'',f"Hệ thống còn **{len(d['bugs'])} lỗi đã tái hiện**, trong đó **{priority_counts['P0']} lỗi P0** cần xử lý trước. Đã viết **{len(d['cases'])} test case** cho **37 nhóm chức năng**, bao phủ **27 yêu cầu Bảng 1.1** và các use case phân rã. Đã chạy **{executed} ca: {t['PASS']} PASS, {t['FAIL']} FAIL**; **{t['BLOCKED']} BLOCKED** và **{t['NOT RUN']} NOT RUN**.",
'','68 ca FAIL gồm 66 ca liên quan 26 lỗi hệ thống, một ca khác biệt xác nhận đăng xuất D02 và một tiêu chí an toàn đề xuất I01. Đây không phải 68 lỗi độc lập. Một nghiệp vụ có thể có ca ở nhiều tầng kiểm thử.',
'','## Phạm vi và giới hạn','',d['scope']['runtime']+'.',d['scope']['limitations'],
'','Mã nguồn ứng dụng, các test có sẵn và báo cáo nguồn được giữ nguyên theo đối chiếu SHA256 trước/sau. Toàn bộ thao tác ghi kiểm thử dùng H2 riêng; không chạy ghi lên MySQL hiện có.',
'',d['scope']['id_policy'],
'','## Kiểm tra đã thực hiện','',
'| Phép kiểm tra | Kết quả |','|---|---|',
'| Bộ JUnit có sẵn | 116 ca: 100 đạt, 16 không đạt |',
'| Kiểm thử bổ sung theo yêu cầu | 39 ca: 14 đạt, 25 không đạt |',
'| Giải mã QR và thống kê sao | 3 ca: 3 đạt |',
'| HTTP và trình duyệt Chrome | 153 ca: 126 đạt, 27 không đạt |',
f"| HTTP smoke bổ sung | {smoke['Total']} kiểm tra, {smoke['Failed']} lỗi HTTP theo kỳ vọng |",
'| Frontend tĩnh | 32 khối JavaScript, 118 tham chiếu nội bộ, 0 lỗi |',
'| DOM mô phỏng sửa/xóa và sức chứa | 8/8 và 6/6 tình huống đạt |',
'| TypeScript và ESLint | Exit 0 |',
'| ASCII và reduced motion | 7 nhóm assertion đạt |',
'| Đóng gói JAR | Thành công với skipTests; full clean verify không đạt vì lỗi kiểm thử |',
'','Smoke, lint và kiểm tra tài nguyên là phép kiểm tra hỗ trợ, không được cộng thêm vào 311 ca nghiệp vụ đã ghi kết quả.',
'','## Thứ tự xử lý','',
'1. Sửa quyền sở hữu API, kiểm tra tài khoản đã khóa, bootstrap Admin và các chỗ dựng HTML từ dữ liệu người dùng (B01–B06).',
'2. Bảo toàn lịch sử đăng ký/điểm danh, tái sử dụng ghế, giới hạn sơ đồ, vòng đời/phê duyệt và tính nhất quán báo cáo (B07–B17, B23).',
'3. Hoàn thiện validation, logout, upload và responsive; chốt phần còn thiếu so với báo cáo.',
'4. Chạy lại các ca FAIL, sau đó chạy phần NOT RUN trên MySQL/staging/camera vật lý trước nghiệm thu.',
'','## Các lỗi đã tái hiện','']
for b in d['bugs']:
    md += [f"### {b['id']} {b['priority']} {b['title']}",'',f"- Use case: {b['groups']}.",f"- Mong đợi: {b['expected']}",f"- Thực tế: {b['actual']}",f"- Tái hiện: {b['steps']}",f"- Cải tiến: {b['fix']}",f"- Mã nguồn: `{b['source']}`.",f"- Test case: {', '.join(b['testcases'])}.",f"- Bằng chứng: {'; '.join(b['evidence'])}.",'']
md+=['## Phần chức năng còn thiếu','']
for x in d['gaps']:md += [f"### {x['id']} {x['title']}",'',x['actual'],x['action'],f"Nguồn: {x['source']}. Nhóm: {x['groups']}.",'']
md+=['## Cải tiến đề xuất','']
for x in d['improvements']:md += [f"### {x['id']} {x['priority']} {x['title']}",'',x['actual'],x['action'],'']
md+=['## Điểm cần sửa trong báo cáo','']
for x in d['document_issues']:md += [f"- **{x['id']} {x['title']}** ({x['location']}): {x['actual']} {x['action']}"]
md+=['','## Độ bao phủ chức năng','','| Mã nhóm | Chức năng | Yêu cầu | PASS | FAIL | NOT RUN | BLOCKED |','|---|---|---|---:|---:|---:|---:|']
for x in d['catalog']:md += [f"| {x['id']} | {x['title']} | {x['requirements']} | {x['counts'].get('PASS',0)} | {x['counts'].get('FAIL',0)} | {x['counts'].get('NOT RUN',0)} | {x['counts'].get('BLOCKED',0)} |"]
md+=['','## Đo thời gian phản hồi cục bộ','']
for x in d['timings']:md += [f"- {x['label']}: 10 mẫu tuần tự, p50={x['p50']}ms, p95 quan sát={x['p95']}ms."]
md+=['','Các mẫu nhỏ trên dịch vụ H2 đã ấm chỉ phản ánh môi trường cục bộ; chưa kết luận đạt SLA 1–2s hoặc 2–3s khi nhiều người dùng.',
'','## Tệp và cách chạy lại','',
'- Excel: `Bo_test_case_va_ra_soat_QLSK.xlsx` cùng thư mục báo cáo này.',
'- Kết quả gốc, mã test bổ sung và hướng dẫn: `docs/system-audit-20261107` trong dự án.',
'- Các ca BLOCKED không được ghi PASS. Các ca NOT RUN cần được thực hiện sau khi chuẩn bị đúng môi trường. Chưa áp dụng sửa lỗi ứng dụng trong đợt này.']
(OUT/'Ket_qua_ra_soat_QLSK.md').write_text('\n'.join(md),encoding='utf-8')

def dl(label,text):return f'<dt>{esc(label)}</dt><dd>{esc(text)}</dd>'
cards=[]
for b in d['bugs']:
    cards.append(f'''<details class="issue" id="{b['id']}"><summary><span class="id">{b['id']}</span><span class="priority {b['priority']}">{b['priority']}</span><strong>{esc(b['title'])}</strong><span class="groups">{esc(b['groups'])}</span></summary><div class="issue-body"><dl>{dl('Mong đợi',b['expected'])}{dl('Quan sát',b['actual'])}{dl('Tái hiện',b['steps'])}{dl('Cách cải tiến',b['fix'])}{dl('Mã nguồn',b['source'])}</dl><p class="testlinks">{''.join(f'<button type="button" onclick="findCase(\'{tc}\')">{tc}</button>' for tc in b['testcases'])}</p><details><summary>Tệp bằng chứng</summary><pre>{esc(chr(10).join(b['evidence']))}</pre></details></div></details>''')
gap_cards=''.join(f'<article><span class="id">{x["id"]}</span><h3>{esc(x["title"])}</h3><p>{esc(x["actual"])}</p><p><strong>Đề xuất:</strong> {esc(x["action"])}</p></article>' for x in d['gaps'])
improve_rows=''.join(f'<tr><td>{x["id"]}</td><td>{x["priority"]}</td><td><strong>{esc(x["title"])}</strong><p>{esc(x["actual"])}</p></td><td>{esc(x["action"])}</td></tr>' for x in d['improvements'])
doc_rows=''.join(f'<tr><td>{x["id"]}</td><td><strong>{esc(x["title"])}</strong><p>{esc(x["location"])}</p></td><td>{esc(x["actual"])}</td><td>{esc(x["action"])}</td></tr>' for x in d['document_issues'])
uc_rows=''.join(f'<tr><td>{x["id"]}</td><td>{esc(x["title"])}</td><td>{esc(x["requirements"])}</td><td>{x["counts"].get("PASS",0)}</td><td>{x["counts"].get("FAIL",0)}</td><td>{x["counts"].get("NOT RUN",0)}</td><td>{x["counts"].get("BLOCKED",0)}</td></tr>' for x in d['catalog'])
payload=json.dumps(d['cases'],ensure_ascii=False).replace('<','\\u003c').replace('>','\\u003e').replace('&','\\u0026')
page='''<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Rà soát và test case QLSK</title><style>
:root{--ink:#172b43;--muted:#52657b;--line:#dce3ec;--blue:#23466b;--red:#9d2020}*{box-sizing:border-box}body{margin:0;color:var(--ink);background:#f6f8fb;font:16px/1.6 Arial,sans-serif}header{padding:36px max(24px,calc((100vw - 1240px)/2));background:#fff;border-bottom:1px solid var(--line)}h1{font-size:32px;line-height:1.25;margin:8px 0 18px}h2{font-size:25px;margin:0 0 18px}h3{font-size:18px;margin:8px 0}p{margin:8px 0 14px}a{color:#244e8f}header p{max-width:1100px}.eyebrow{color:var(--muted);font-size:14px}.downloads{display:flex;gap:12px;flex-wrap:wrap}.downloads a{display:inline-block;border:1px solid #adbfd4;border-radius:5px;padding:8px 14px;text-decoration:none}.downloads a:first-child{background:var(--blue);color:white}nav{display:flex;gap:20px;flex-wrap:wrap;padding:14px max(24px,calc((100vw - 1240px)/2));background:#edf2f8;border-bottom:1px solid var(--line)}nav a{text-decoration:none;font-weight:bold}main{max-width:1288px;margin:auto;padding:28px 24px 60px}section{margin:0 0 32px;padding:26px;background:#fff;border:1px solid var(--line);border-radius:6px;scroll-margin-top:20px}.metrics{display:grid;grid-template-columns:repeat(6,1fr);margin:18px 0 24px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.metric{padding:18px 10px}.metric strong{font-size:29px;display:block}.metric span{color:var(--muted);font-size:14px}.critical{color:var(--red)}.muted{color:var(--muted)}.issue{border-bottom:1px solid var(--line);padding:13px 0}.issue:last-child{border:0}.issue>summary{display:flex;align-items:center;gap:12px;cursor:pointer;list-style:none}.issue>summary:before{content:'+';font-weight:bold;font-size:23px;color:var(--blue)}.issue[open]>summary:before{content:'−'}.issue summary strong{flex:1}.id{font:600 14px/1.5 monospace;white-space:nowrap}.priority,.status{padding:3px 8px;border-radius:4px;font-size:12px;font-weight:bold;white-space:nowrap}.P0,.FAIL{background:#fde7e7;color:#9d2020}.P1,.BLOCKED{background:#fff0d0;color:#805200}.P2,.NOTRUN{background:#edf2f8;color:#52657b}.PASS{background:#f2f5f8;color:#314961}.groups{color:var(--muted);font:13px monospace}.issue-body{padding:20px 0 10px 28px}dl{display:grid;grid-template-columns:145px minmax(0,1fr);gap:9px 20px;margin:0}dt{font-weight:bold}dd{margin:0;overflow-wrap:anywhere}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.7 monospace}.testlinks{display:flex;flex-wrap:wrap;gap:6px;margin-top:20px}.testlinks button{font:13px monospace;color:#244e8f;border:1px solid var(--line);padding:4px 7px;border-radius:3px;background:#fff;cursor:pointer}.grid{display:grid;grid-template-columns:1fr 1fr;gap:22px}.grid article{padding:16px 0;border-top:1px solid var(--line)}.table-wrap{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th{text-align:left;background:#edf2f8;padding:12px;border-bottom:2px solid #cad5e2}td{padding:13px 12px;vertical-align:top;border-bottom:1px solid var(--line);min-width:70px}table p{color:var(--muted);margin:5px 0 0}td:nth-child(3),td:nth-child(4){min-width:220px}.controls{display:grid;grid-template-columns:minmax(200px,1fr) 270px 170px;gap:12px;margin:12px 0}input,select{font:15px Arial;padding:11px;border:1px solid #aabbd0;border-radius:4px;background:#fff;width:100%;min-width:0}label{font-weight:bold;font-size:14px}label input,label select{display:block;margin-top:5px}.case{padding:14px 0;border-bottom:1px solid var(--line)}.case summary{cursor:pointer;display:flex;gap:12px;align-items:start}.case summary strong{flex:1}.case .id{min-width:110px}.case dl{padding:18px 0 8px 18px;font-size:14px}.case .status{min-width:75px;text-align:center}.count{margin:10px 0;color:var(--muted)}footer{color:var(--muted);font-size:14px}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #6b99d8;outline-offset:3px}@media(max-width:850px){.metrics{grid-template-columns:repeat(3,1fr)}.grid{grid-template-columns:1fr}.controls{grid-template-columns:1fr}.issue>summary{flex-wrap:wrap}.groups{display:none}dl{grid-template-columns:1fr;gap:3px}dd{margin-bottom:12px}.case summary{flex-wrap:wrap}.case summary strong{flex-basis:65%}header,nav{padding-left:20px;padding-right:20px}main{padding:20px 12px}section{padding:20px 16px}h1{font-size:27px}}@media print{nav,.controls,.downloads{display:none}body{background:#fff}section{break-inside:auto;border:0;padding:0}details.issue>summary{list-style:none}summary:before{display:none}h2{break-after:avoid}}
</style></head><body><header><div class="eyebrow">QLSK EventHub · Rà soát ngày 07/11/2026</div><h1>Kết quả kiểm thử toàn bộ use case</h1><p>Hệ thống còn <strong>26 lỗi đã tái hiện</strong>, trong đó <strong class="critical">5 lỗi P0</strong> cần xử lý trước khi nghiệm thu. Bộ test case đối chiếu cả luồng chính, luồng lỗi, phân quyền và tính nhất quán dữ liệu.</p><div class="downloads"><a href="Bo_test_case_va_ra_soat_QLSK.xlsx">Mở bộ test case Excel</a><a href="Ket_qua_ra_soat_QLSK.md">Bản báo cáo văn bản</a></div></header><nav><a href="#ket-qua">Kết quả</a><a href="#loi">26 lỗi</a><a href="#testcases">Test case</a><a href="#bao-phu">Use case</a><a href="#con-thieu">Chức năng còn thiếu</a><a href="#cai-tien">Cải tiến</a><a href="#tai-lieu">Báo cáo mẫu</a></nav><main>
<section id="ket-qua"><h2>Kết quả và phạm vi</h2><div class="metrics"><div class="metric"><strong>359</strong><span>test case</span></div><div class="metric"><strong>311</strong><span>đã thực thi</span></div><div class="metric"><strong>243</strong><span>PASS</span></div><div class="metric critical"><strong>68</strong><span>FAIL</span></div><div class="metric"><strong>16</strong><span>BLOCKED</span></div><div class="metric"><strong>32</strong><span>NOT RUN</span></div></div><p>68 ca không đạt gồm 66 ca thuộc 26 lỗi hệ thống, một khác biệt tài liệu D02 và một tiêu chí an toàn đề xuất I01. Nhiều ca kiểm tra cùng nghiệp vụ ở các tầng khác nhau; số ca không phải số lỗi riêng.</p><p>Đã đọc 27 yêu cầu chức năng trong Bảng 1.1, các biểu đồ phân rã và các use case chi tiết của bản <strong>Báo Cáo Đồ Án Chuyên Ngành (4)</strong>. KT01–KT37 là mã nhóm kiểm thử riêng; KT14/KT16 tương ứng UC14/UC16 đã thống nhất.</p><p>Kiểm thử bằng Spring Boot và <strong>H2 riêng</strong>, HTTP localhost và Chrome headless. Đã chạy 158 ca JUnit và 153 ca HTTP/trình duyệt. Kiểm tra bổ sung 68 HTTP smoke đạt; JavaScript tĩnh, TypeScript, ESLint và kiểm tra giao diện mô phỏng không báo lỗi. Đóng gói JAR thành công với skipTests; full clean verify vẫn thất bại do các test lỗi.</p><p class="muted">Chưa kiểm thử ghi trên MySQL thực, tải quy mô lớn, camera vật lý, đa trình duyệt và staging. Các trường hợp này được ghi NOT RUN. Mã nguồn ứng dụng và báo cáo nguồn được giữ nguyên theo đối chiếu hash.</p></section>
<section id="loi"><h2>Các lỗi đã tái hiện</h2><p>Nhấn từng lỗi để xem điều kiện, cách tái hiện, mã nguồn và các testcase liên quan. P0 cần xử lý trước; P1 ảnh hưởng nghiệp vụ hoặc dữ liệu; P2 ảnh hưởng validation và khả dụng.</p>__BUGS__</section>
<section id="testcases"><h2>Bộ test case</h2><p>Mỗi ca có tiền điều kiện, bước thực hiện, kết quả mong đợi, kết quả thực tế, trạng thái và bằng chứng. PASS chỉ áp dụng cho điều kiện đã kiểm tra.</p><div class="controls"><label>Tìm kịch bản hoặc mã lỗi<input id="query" type="search" placeholder="Ví dụ UC14, B07, check-in, TC-JU-..." autocomplete="off"></label><label>Nhóm use case<select id="group"><option value="">Tất cả nhóm</option>__OPTIONS__</select></label><label>Kết quả<select id="status"><option value="">Tất cả</option><option>FAIL</option><option>PASS</option><option>BLOCKED</option><option>NOT RUN</option></select></label></div><p id="case-count" class="count" aria-live="polite"></p><div id="case-list"></div></section>
<section id="bao-phu"><h2>Độ bao phủ 37 nhóm chức năng</h2><div class="table-wrap"><table><thead><tr><th>Nhóm</th><th>Use case</th><th>Yêu cầu</th><th>PASS</th><th>FAIL</th><th>NOT RUN</th><th>BLOCKED</th></tr></thead><tbody>__COVERAGE__</tbody></table></div></section>
<section id="con-thieu"><h2>Phần chức năng chưa hoàn thiện</h2><p>Các mục này được tách khỏi lỗi đã thực thi; testcase bị chặn không được ghi đạt.</p><div class="grid">__GAPS__</div></section>
<section id="cai-tien"><h2>Cải tiến đề xuất</h2><div class="table-wrap"><table><thead><tr><th>Mã</th><th>Ưu tiên</th><th>Nhận định và giới hạn</th><th>Đề xuất</th></tr></thead><tbody>__IMPROVEMENTS__</tbody></table></div></section>
<section id="tai-lieu"><h2>Điểm cần sửa trong báo cáo mẫu</h2><div class="table-wrap"><table><thead><tr><th>Mã</th><th>Vị trí</th><th>Quan sát</th><th>Nội dung cần đồng bộ</th></tr></thead><tbody>__DOCUMENT__</tbody></table></div></section>
<section><h2>Thứ tự thực hiện</h2><ol><li>Sửa quyền sở hữu API, JWT tài khoản khóa, khởi tạo Admin và dựng HTML từ dữ liệu người dùng.</li><li>Giữ lịch sử tham dự, sửa ghế và sơ đồ, vòng đời/phê duyệt và báo cáo tham dự.</li><li>Hoàn thiện validation, logout, upload, responsive và chốt các chức năng còn thiếu.</li><li>Chạy lại toàn bộ ca FAIL; sau đó kiểm thử MySQL, tải lớn và thiết bị thật trước nghiệm thu.</li></ol><p>Đã xác nhận các bảo vệ sửa/xóa sự kiện của BTC khác và khóa sửa khi có lịch sử đăng ký đang hoạt động đúng trong các test hiện tại. Không dùng danh sách lỗi cũ để kết luận những phần đã sửa vẫn lỗi.</p></section>
<footer>Bằng chứng và mã kiểm thử được lưu trong docs/system-audit-20261107 của dự án. Bản này là kết quả rà soát; chưa áp dụng sửa lỗi vào ứng dụng.</footer></main>
<script type="application/json" id="test-data">__DATA__</script><script>
const cases=JSON.parse(document.getElementById('test-data').textContent),q=document.getElementById('query'),group=document.getElementById('group'),status=document.getElementById('status'),list=document.getElementById('case-list');
const groupNames=__GROUPNAMES__;
function add(parent,tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;parent.append(el);return el;}
function render(){const query=q.value.toLocaleLowerCase('vi').trim(),filtered=cases.filter(c=>(!group.value||c.group===group.value)&&(!status.value||c.status===status.value)&&(!query||[c.id,c.group,groupNames[c.group],c.title,c.steps,c.expected,c.actual,c.bug].join(' ').toLocaleLowerCase('vi').includes(query)));list.replaceChildren();document.getElementById('case-count').textContent=`Hiển thị ${filtered.length} / ${cases.length} ca`;
for(const c of filtered){const details=add(list,'details',undefined,'case');details.id='case-'+c.id;const summary=add(details,'summary');add(summary,'span',c.id,'id');add(summary,'strong',c.title);add(summary,'span',c.status,'status '+c.status.replaceAll(' ',''));const dl=add(details,'dl');for(const [label,value] of [['Nhóm',c.group+' '+groupNames[c.group]],['Ưu tiên',c.priority],['Tiền điều kiện',c.precondition],['Các bước và dữ liệu',c.steps],['Mong đợi',c.expected],['Thực tế',c.actual],['Cấp kiểm thử',c.layer],['Mã vấn đề',c.bug||'Không ghi nhận'],['Bằng chứng',c.evidence]]){add(dl,'dt',label);add(dl,'dd',value);}}}
function findCase(id){q.value=id;group.value='';status.value='';render();const el=document.getElementById('case-'+id);if(el){el.open=true;el.scrollIntoView({behavior:'smooth',block:'center'});}}
q.addEventListener('input',render);group.addEventListener('change',render);status.addEventListener('change',render);render();
</script></body></html>'''
for key,val in {'__BUGS__':''.join(cards),'__OPTIONS__':''.join(f'<option value="{x["id"]}">{x["id"]} {esc(x["title"])}</option>' for x in d['catalog']),'__COVERAGE__':uc_rows,'__GAPS__':gap_cards,'__IMPROVEMENTS__':improve_rows,'__DOCUMENT__':doc_rows,'__DATA__':payload,'__GROUPNAMES__':json.dumps({x['id']:x['title'] for x in d['catalog']},ensure_ascii=False)}.items():page=page.replace(key,val)
(OUT/'Ket_qua_ra_soat_QLSK.html').write_text(page,encoding='utf-8')

readme='''# Chạy lại kiểm thử QLSK

Các test bổ sung được giữ trong thư mục tài liệu, không sửa mã nguồn ứng dụng. Môi trường thực thi là H2 in-memory, không phải MySQL đang sử dụng. Kiểm thử vi phạm yêu cầu phải tiếp tục báo FAIL cho tới khi ứng dụng được sửa.

## Bộ test có sẵn

```powershell
mvn '-Dmaven.repo.local=C:\\Users\\Lenovo\\.m2\\repository' clean verify
```

Kết quả lần này: 116 ca, 100 PASS và 16 FAIL. Kết quả gốc đã sao lưu vào baseline-surefire để không bị lần chạy sau ghi đè.

## Test bổ sung

```powershell
mvn '-Dmaven.repo.local=C:\\Users\\Lenovo\\.m2\\repository' dependency:build-classpath '-Dmdep.includeScope=test' '-Dmdep.outputFile=docs/system-audit-20261107/test-classpath.txt'
$auditCp = 'D:\\QLSK\\target\\test-classes;D:\\QLSK\\target\\classes;' + (Get-Content docs/system-audit-20261107/test-classpath.txt -Raw).Trim()
javac --release 17 -encoding UTF-8 -cp $auditCp -d target/test-classes docs/system-audit-20261107/SystemAuditTest.java
mvn '-Dmaven.repo.local=C:\\Users\\Lenovo\\.m2\\repository' surefire:test '-Dtest=SystemAuditTest'
```

SystemAuditTest hiện có 42 biến thể: 39 ca audit ban đầu và ba ca bổ sung giải mã QR/phân bố sao. Đợt này chạy 39 ca (14 PASS/25 FAIL) và riêng ba ca bổ sung (3 PASS). Không được chỉ chạy các ca PASS rồi coi hệ thống đã qua nghiệm thu.

## Kiểm thử HTTP và trình duyệt

audit-live.cjs tạo dữ liệu fixture trên http://127.0.0.1:18080 và chỉ dùng H2 riêng. Cần khởi động ứng dụng bằng classpath test với profile test, server.port=18080, app.init-sample-data=true và URL H2 in-memory riêng. KHÔNG trỏ script này vào MySQL/dữ liệu người dùng.

Các file audit-ui-followup.cjs và audit-final-http.cjs là bước kiểm tra bổ sung cho cùng phiên H2. Chạy trên dữ liệu mới nếu chạy lại toàn bộ; không tái sử dụng fixture trùng tên. live-results.json giữ kết quả cuối và ghi lại những lần sửa bộ chọn/đầu vào của test.

Tất cả các tình huống chèn HTML chỉ dùng marker vô hại trên tài khoản thử trong H2. Không thực hiện trên người dùng thật. File SVG thử được dọn ngay sau kiểm tra.

## Bằng chứng và cách hiểu

- audit-data.json liên kết mỗi testcase với trạng thái và mã vấn đề.
- local-smoke-results.json có 68 kiểm tra HTTP đạt; không thay thế assertion nghiệp vụ.
- source-before.json là hash source trước kiểm thử; builder dữ liệu đối chiếu lại trước khi xuất.
- Không suy diễn PASS trên MySQL, thiết bị camera thật, tải lớn hoặc staging từ kết quả H2/headless.
- Mã KT01–KT37 là mã rà soát, không tự thay số UC của báo cáo. KT14/KT16 khớp UC14/UC16.
- PASS/FAIL mô tả tiêu chí cụ thể từng ca. I01 là yêu cầu an toàn đề xuất; D02 là khác biệt với tài liệu.
'''
(WORK/'README.md').write_text(readme,encoding='utf-8')
print('Saved report HTML, Markdown and audit README')
