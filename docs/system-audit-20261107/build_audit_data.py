from pathlib import Path
from lxml import etree
from collections import Counter
import json, re, hashlib, html

ROOT=Path(__file__).resolve().parents[2]
WORK=Path(__file__).resolve().parent
OUT=ROOT/'outputs'/'01a148a9-0bd4-7490-8079-557f75db4355'
OUT.mkdir(parents=True,exist_ok=True)

catalog_data=[
('KT01','Đăng nhập','YC01','Mọi vai trò','Bảng 1.1 dòng 1'),
('KT02','Đăng ký tài khoản','YC02','Khách','Bảng 1.1 dòng 2'),
('KT03','Đăng xuất','UC chi tiết','Mọi vai trò','Mục Phân tích use case Đăng xuất'),
('KT04','Xem và thêm tài khoản','YC03','Admin','Bảng 1.1 dòng 3; use case Thêm tài khoản'),
('KT05','Sửa tài khoản','YC03','Admin','Phân rã Quản lý tài khoản'),
('KT06','Khóa và mở tài khoản','YC03','Admin','Bảng 1.1 dòng 3'),
('KT07','Phân quyền tài khoản','YC03','Admin','Bảng 1.1 dòng 3; yêu cầu phi chức năng'),
('KT08','Xóa tài khoản','YC03','Admin','Phân rã Quản lý tài khoản'),
('KT09','Thông tin cá nhân và mật khẩu','YC04','Mọi vai trò','Bảng 1.1 dòng 4'),
('KT10','Tạo sự kiện','YC05;YC06','BTC;Admin','Bảng 1.1 dòng 5–6'),
('KT11','Sửa sự kiện','YC06','BTC;Admin','Phân rã Quản lý sự kiện'),
('KT12','Xóa sự kiện','YC06','BTC;Admin','Phân rã Quản lý sự kiện'),
('KT13','Phê duyệt và công bố','YC07','Admin;BTC','Use case Phê duyệt; Bảng 1.1 dòng 7'),
('KT14','Xem sự kiện đã đăng ký và QR (UC14)','YC18;UC14','Người tham gia','Use case Xem sự kiện đã đăng ký'),
('KT15','Hủy đăng ký','YC14','Người tham gia;Admin','Bảng 1.1 dòng 14; phân rã'),
('KT16','Check-in bằng QR (UC16)','YC19;UC16','BTC;Admin API','Use case Check-in bằng mã QR'),
('KT17','Danh sách và tìm kiếm sự kiện','YC08','Khách;mọi vai trò','Use case Tìm kiếm; Bảng 1.1 dòng 8'),
('KT18','Xem chi tiết sự kiện','YC09','Khách;mọi vai trò','Use case Xem chi tiết'),
('KT19','Đăng ký tham gia sự kiện','YC10','Người tham gia','Use case Đăng ký sự kiện'),
('KT20','Chọn chỗ ngồi','YC11','Người tham gia','Use case Chọn chỗ ngồi'),
('KT21','Thiết lập sơ đồ ghế','YC12','BTC;Admin','Bảng 1.1 dòng 12'),
('KT22','Giới hạn số người tham gia','YC13','Hệ thống','Bảng 1.1 dòng 13'),
('KT23','Quản lý danh sách đăng ký','YC15','BTC;Admin','Bảng 1.1 dòng 15'),
('KT24','Tạo và gửi thông báo','YC16','BTC','Bảng 1.1 dòng 16'),
('KT25','Nhận thông báo','YC17','Người dùng','Bảng 1.1 dòng 17'),
('KT26','Tạo và kiểm tra mã QR','YC18','Hệ thống','Bảng 1.1 dòng 18'),
('KT27','Theo dõi đã và chưa điểm danh','YC20','BTC;Admin','Bảng 1.1 dòng 20'),
('KT28','Đánh giá sự kiện','YC21','Người tham gia','Use case Đánh giá'),
('KT29','Xem phản hồi và nhận xét','YC22','Người dùng;BTC','Bảng 1.1 dòng 22'),
('KT30','Thêm xem và xóa khoản chi','YC23','BTC;Admin','Bảng 1.1 dòng 23; phân rã kinh phí'),
('KT31','Tính tổng chi và ngân sách còn lại','YC24','Hệ thống','Bảng 1.1 dòng 24'),
('KT32','Báo cáo tham dự','YC25','BTC;Admin','Bảng 1.1 dòng 25'),
('KT33','Báo cáo đánh giá','YC26','BTC;Admin','Bảng 1.1 dòng 26'),
('KT34','Báo cáo kinh phí','YC27','BTC;Admin','Bảng 1.1 dòng 27'),
('KT35','Thêm sửa và xóa danh mục','Phân rã','Admin','Biểu đồ Quản lý sự kiện của Admin'),
('KT36','Bảo mật vòng đời và giao diện','Phi chức năng','Mọi vai trò;hệ thống','Mục Yêu cầu phi chức năng; 3.1'),
('KT37','Phân công và theo dõi công việc','Phạm vi','BTC','Mục tiêu và giải pháp đề xuất chương 1'),
]
catalog=[dict(id=a,title=b,requirements=c,actor=d,source=e) for a,b,c,d,e in catalog_data]

def source(file,needle):
    p=ROOT/file
    for i,line in enumerate(p.read_text(encoding='utf-8-sig').splitlines(),1):
        if needle in line:return f'{file}:{i}'
    raise AssertionError((file,needle))

bugs=[]
def bug(id,priority,title,groups,expected,actual,steps,fix,refs):
    bugs.append(dict(id=id,priority=priority,title=title,groups=groups,expected=expected,actual=actual,steps=steps,fix=fix,source=refs,status='Đã tái hiện',evidence=[]))
bug('B01','P0','BTC khác check-in được sự kiện không sở hữu','KT16','BTC chỉ xử lý sự kiện mình quản lý.','HTTP 200 và tạo CheckIn bằng tài khoản BTC khác.','Tạo sự kiện của BTC A và một vé. Dùng JWT BTC B gửi eventId và token của vé.','Kiểm tra quyền sở hữu tại dịch vụ check-in trước khi đọc vé hoặc ghi dữ liệu; giữ ngoại lệ Admin có chủ đích.',source('src/main/java/com/qlsk/service/CheckInService.java','processCheckIn'))
bug('B02','P0','BTC khác thêm đọc và xóa khoản chi','KT30;KT31;KT34','Không đọc hoặc thay đổi kinh phí ngoài phạm vi.','Các API thêm, liệt kê và xóa trả 200 cho BTC khác.','BTC A tạo khoản chi. BTC B gọi GET theo eventId, POST thêm khoản chi và DELETE theo expenseId.','Truyền actorId vào mọi thao tác kinh phí; kiểm tra chủ sự kiện cả khi truy cập theo expenseId.',source('src/main/java/com/qlsk/service/ExpenseService.java','addExpense'))
bug('B03','P1','BTC khác đọc được ba báo cáo sự kiện','KT32;KT33;KT34','Chỉ chủ sự kiện hoặc Admin xem báo cáo.','Báo cáo attendance, financial và feedback đều trả 200 cho BTC khác.','Đăng nhập BTC B và đọc ba /api/reports/event/{id}/... của BTC A.','Áp dụng quyền sở hữu sự kiện cho cả ba API báo cáo.',source('src/main/java/com/qlsk/controller/ReportController.java','getAttendanceReport'))
bug('B04','P0','JWT cũ của tài khoản đã khóa vẫn hoạt động','KT01;KT06;KT36','Tài khoản bị khóa mất quyền sử dụng API ngay.','Đăng nhập mới bị chặn nhưng JWT đã cấp vẫn GET profile được với HTTP 200.','Đăng nhập để lấy token. Admin khóa tài khoản. Dùng lại token gọi API.','JWT filter kiểm tra isEnabled/isAccountNonLocked trước khi tạo Authentication; quy định cơ chế thu hồi token.',source('src/main/java/com/qlsk/security/JwtAuthenticationFilter.java','new UsernamePasswordAuthenticationToken'))
bug('B05','P0','Khởi động ứng dụng đặt lại mật khẩu và mở khóa Admin','KT01;KT06;KT36','Giữ mật khẩu và trạng thái Admin đã thiết lập.','Chạy lại DataInitializer làm mất mật khẩu Admin vừa đổi; mã còn đặt isActive=true.','Trên H2, đổi mật khẩu tài khoản admin có sẵn. Chạy lại initializer và kiểm tra BCrypt.','Chỉ tạo Admin khi chưa tồn tại; dùng cấu hình bootstrap riêng; bỏ nhánh reset mật khẩu và trạng thái mỗi lần khởi động.',source('src/main/java/com/qlsk/config/DataInitializer.java','adminUser.setPassword'))
bug('B06','P0','Stored XSS qua tên người tham dự tại trạm check-in','KT09;KT16;KT36','Dữ liệu người dùng được hiển thị như văn bản.','Marker JavaScript vô hại thực thi trên phiên BTC; window.__auditXss=1 và có ảnh HTML được chèn.','Tạo người tham gia có tên chứa ảnh dữ liệu lỗi với onerror. Đăng ký vé. BTC nhập token tại trạm check-in.','Dùng textContent và tạo DOM an toàn cho tên/email/thông báo; xử lý đồng bộ toast và các bảng dùng innerHTML; cân nhắc CSP.',source('src/main/resources/static/organizer/checkin.html','details.innerHTML ='))
bug('B07','P1','GET vé xóa lịch sử đăng ký và điểm danh đã hoàn tất','KT14;KT27;KT28;KT32','Xem vé không xóa lịch sử cần cho đánh giá và báo cáo.','Registration và CheckIn bị xóa; gửi đánh giá tiếp theo bị từ chối 400 vì chưa đăng ký.','Tạo đăng ký và check-in. Đặt sự kiện COMPLETED. GET my-tickets rồi gửi đánh giá.','Tách lọc hiển thị khỏi lưu trữ; giữ nguyên lịch sử; bổ sung bộ lọc vé đã kết thúc hoặc lưu trữ mềm.',source('src/main/java/com/qlsk/service/RegistrationService.java','registrationRepository.delete(reg)'))
bug('B08','P1','Ghế đã hủy không được người khác đặt lại','KT15;KT20','Hủy vé giải phóng ghế cho đăng ký mới.','Ghế isBooked=false nhưng POST đăng ký mới trả 400 do ràng buộc seat_id duy nhất của quan hệ OneToOne.','A đặt một ghế, hủy vé. B đặt lại đúng ghế.','Thiết kế quan hệ lịch sử ghế cho nhiều đăng ký qua thời gian; chỉ giữ một đặt chỗ đang hiệu lực bằng ràng buộc/giao dịch phù hợp. Không bỏ bảo vệ tranh chấp ghế.',source('src/main/java/com/qlsk/entity/Registration.java','@OneToOne'))
bug('B09','P1','Bỏ qua chọn ghế khi sự kiện có sơ đồ','KT19;KT20','Sự kiện có sơ đồ phải nhận ghế hợp lệ khi xác nhận.','POST chỉ có eventId vẫn trả 200 và cấp vé không gắn ghế.','Tạo sơ đồ ghế và mở đăng ký. Gửi POST registrations không có seatId.','Kiểm tra hasSeatMap và seatId tại server trước khi tạo đăng ký.',source('src/main/java/com/qlsk/service/RegistrationService.java','if (request.getSeatId() != null)'))
bug('B10','P1','API tạo sơ đồ nhận kích thước thiếu âm hoặc quá giới hạn','KT10;KT21','Kích thước nguyên dương trong giới hạn biểu mẫu 26 hàng và 30 cột.','8 biến thể null/0/-1/27 hàng/31 cột đều nhận 200.','POST hasSeatMap=true với từng bộ kích thước không hợp lệ.','Thêm validation có điều kiện cho hàng/cột và giới hạn tổng số ghế; đối chiếu giới hạn UI/API.',source('src/main/java/com/qlsk/service/EventService.java','if (savedEvent.getHasSeatMap()'))
bug('B11','P1','Sửa kích thước sơ đồ không đồng bộ ghế thực tế','KT11;KT21','Số ghế, kích thước và sức chứa nhất quán.','Metadata sửa thành 3 x 4 nhưng CSDL vẫn có 6 ghế.','Tạo sơ đồ 2 x 3 chưa đăng ký. PUT hasSeatMap=true, seatRows=3, seatCols=4.','Chọn rõ chính sách khóa sửa sơ đồ hoặc tái tạo nguyên tử khi chưa có lịch sử; không chỉ cập nhật metadata.',source('src/main/java/com/qlsk/service/EventService.java','if (existingSeats == 0'))
bug('B12','P1','Sự kiện FULL không tự chuyển ONGOING','KT22;KT36','Đến giờ bắt đầu, FULL vẫn tiến vào giai đoạn đang diễn ra.','Sau updateEventLifecycle, trạng thái vẫn FULL.','Tạo FULL, đặt now nằm giữa start và end, gọi cập nhật vòng đời.','Xử lý FULL cùng OPEN_FOR_REGISTRATION khi chuyển sang ONGOING.',source('src/main/java/com/qlsk/service/EventService.java','List<Event> openEvents'))
bug('B13','P1','Sự kiện bỏ lỡ thời điểm bắt đầu bị kẹt OPEN','KT13;KT36','Sự kiện đã qua endTime có trạng thái kết thúc phù hợp.','OPEN_FOR_REGISTRATION không đổi dù thời gian kết thúc đã qua.','Đặt start/end trong quá khứ trong khi trạng thái OPEN. Chạy scheduler.','Cho phép cập nhật bù sau downtime: qua endTime chuyển thẳng COMPLETED; bổ sung kiểm tra giờ khi đăng ký.',source('src/main/java/com/qlsk/service/EventService.java','now.isAfter(event.getStartTime())'))
bug('B14','P1','BTC tự công bố sự kiện chưa được Admin duyệt','KT11;KT13','Chỉ sự kiện được duyệt mới mở đăng ký theo luồng phê duyệt.','PATCH status và PUT event.status đều có thể mở DRAFT mà không có approvedBy/approvedAt.','Tạo DRAFT. Gọi PATCH status=OPEN_FOR_REGISTRATION hoặc PUT status tương tự bằng BTC.','Dùng ma trận chuyển trạng thái và điều kiện phê duyệt; tách trường status khỏi cập nhật thông tin tự do.',source('src/main/java/com/qlsk/service/EventService.java','event.setStatus(newStatus)'))
bug('B15','P2','Phê duyệt lặp không bị từ chối','KT13','Sự kiện đã xử lý không được duyệt lại.','Lần duyệt thứ hai vẫn 200 và ghi lại thông tin phê duyệt.','Admin duyệt DRAFT rồi gọi approve lần nữa trước khi có đăng ký.','Kiểm tra trạng thái hiện hành DRAFT/chờ duyệt trong cùng giao dịch khóa.',source('src/main/java/com/qlsk/service/EventService.java','public EventResponseDto approveEvent'))
bug('B16','P1','API công khai lộ sự kiện DRAFT','KT17;KT18','Bản nháp chưa công bố không nằm trong API dành cho khách.','Danh sách và chi tiết công khai đều trả bản nháp.','Khách GET danh sách mặc định hoặc chi tiết theo ID của DRAFT.','Áp dụng tập trạng thái được công bố ở truy vấn và chi tiết; không chỉ lọc tại UI.',source('src/main/java/com/qlsk/repository/EventRepository.java','(:status IS NULL OR e.status = :status)'))
bug('B17','P2','Chi tiết sự kiện hủy không đúng luồng rẽ nhánh báo cáo','KT18','CANCELLED phải báo không tồn tại/đã hủy và điều hướng phù hợp.','GET chi tiết CANCELLED vẫn trả 200 với dữ liệu sự kiện.','Khách mở chi tiết sự kiện CANCELLED.','Thống nhất chính sách hiển thị sự kiện hủy rồi đồng bộ API, giao diện và tài liệu.',source('src/main/java/com/qlsk/service/EventService.java','public EventResponseDto getEventById'))
bug('B18','P2','Ngân sách âm được chấp nhận','KT10;KT11;KT31','Ngân sách dự kiến không âm.','POST tạo và PUT sửa estimatedBudget=-1 đều trả 200.','Tạo hoặc sửa sự kiện chưa đăng ký với ngân sách âm.','Thêm DecimalMin(0) cho DTO tạo/sửa và kiểm tra dịch vụ.',source('src/main/java/com/qlsk/dto/EventDtos.java','private BigDecimal estimatedBudget'))
bug('B19','P2','Tạo sự kiện chấp nhận bắt đầu bằng kết thúc','KT10','endTime phải lớn hơn startTime.','POST có hai thời điểm bằng nhau vẫn trả 200; đường sửa đã kiểm tra chặt hơn.','Tạo sự kiện với cùng startTime/endTime trong tương lai.','Dùng end.isAfter(start) nhất quán cho cả tạo và sửa.',source('src/main/java/com/qlsk/service/EventService.java','request.getEndTime().isBefore'))
bug('B20','P2','Admin tạo và sửa tài khoản với email sai định dạng','KT04;KT05','Email phải hợp lệ trước khi lưu.','Hai test độc lập cho create/update chấp nhận not-an-email.','Admin POST tài khoản email sai, hoặc PUT email sai cho tài khoản đang có email hợp lệ.','Dùng DTO có @Email/@NotBlank với @Valid, chuẩn hóa trước kiểm tra trùng.',source('src/main/java/com/qlsk/controller/UserController.java','createUser(@RequestBody'))
bug('B21','P2','Điện thoại hồ sơ không được kiểm tra định dạng','KT09','Điện thoại nhập vào có định dạng hợp lệ theo yêu cầu 3.1.','Giá trị abc<test> được lưu thành công.','Người dùng PUT profile với số điện thoại chứa chữ.','Thống nhất số quốc gia/độ dài/giá trị trống và validate server; không chỉ pattern của form.',source('src/main/java/com/qlsk/service/UserService.java','user.setPhone(phone.trim())'))
bug('B22','P2','Tạo danh mục tên toàn khoảng trắng','KT35','Tên danh mục sau trim không rỗng.','POST name="   " trả 200 và tạo tên rỗng.','Admin tạo danh mục gồm ba dấu cách.','Trim rồi NotBlank trước kiểm tra trùng và lưu.',source('src/main/java/com/qlsk/service/CategoryService.java','.name(name.trim())'))
bug('B23','P1','Hủy vé bằng Admin làm tỷ lệ tham dự thành 200 phần trăm','KT15;KT27;KT32','Tử số và mẫu số báo cáo thuộc cùng tập đăng ký.','Hai người đã check-in, Admin hủy một vé: registered=1, checkedIn=2, attendanceRate=200.','Tạo hai đăng ký và hai CheckIn. Admin hủy một đăng ký. Đọc attendance report.','Quy định hủy sau check-in và cách điều chỉnh điểm danh; dùng cùng tập dữ liệu cho numerator/denominator, giữ audit trail.',source('src/main/java/com/qlsk/service/ReportService.java','double attendanceRate'))
bug('B24','P1','Đăng xuất không vô hiệu hóa JWT như báo cáo mô tả','KT03;KT36','Phiên bị vô hiệu hóa sau đăng xuất theo use case.','UI xóa localStorage nhưng bản JWT cũ vẫn gọi profile được HTTP 200.','Sao lưu token fixture, đăng xuất qua UI, dùng token cũ gọi API.','Chốt chính sách JWT: thu hồi/token version/refresh token nếu yêu cầu logout server; cập nhật use case cho khớp kiến trúc.',source('src/main/resources/static/js/auth.js','function logout()'))
bug('B25','P1','Upload chỉ tin MIME và nhận SVG không cần đăng nhập','KT36','Chỉ nhận tập định dạng ảnh được hỗ trợ và giới hạn vai trò phù hợp.','Request ẩn danh với image/svg+xml được lưu và trả 200; đã dọn file thử. Chưa thực thi mã trong SVG.','Gửi SVG vô hại qua multipart /api/upload. Kiểm tra kết quả và xóa file fixture.','Kiểm tra chữ ký nội dung, allowlist phần mở rộng/MIME, kích thước và quyền upload; rasterize hoặc loại SVG nếu không cần.',source('src/main/java/com/qlsk/controller/FileUploadController.java','contentType.startsWith("image/")'))
bug('B26','P2','Danh sách đã đăng ký tràn ngang trên điện thoại','KT14;KT36','Ở 375px, cuộn ngang nằm trong vùng bảng, không kéo giãn toàn trang.','Viewport 375px nhưng document.scrollWidth=1280px; wrapperWidth=1230px.','Mở registered-events.html ở 375 x 812 và đo page/table.','Ràng buộc min-width:0 cho vùng chứa, tách cuộn bảng và xếp lại bộ lọc; kiểm tra các chiều rộng 320/375/768.',source('src/main/resources/static/registered-events.html','.table-wrapper {'))

meta={}
def m(name,group,title,steps,expected,bug_id='',priority='P1'):
    meta[name]=dict(group=group,title=title,steps=steps,expected=expected,bug=bug_id,priority=priority)

# Existing tests are translated into functional scenarios, preserving each parameterized variant.
m('staticPagesLoad','KT36','Trang tĩnh tải được','GET trang theo biến thể đường dẫn.','200 và content type HTML; / forward tới index.html.','','P2')
m('loginIssuesUsableJwt','KT01','Đăng nhập cấp JWT dùng được','Đăng nhập người tham gia rồi dùng Bearer token GET profile.','200; profile đúng tài khoản.')
m('loginByEmail','KT01','Đăng nhập bằng email','POST login với email và mật khẩu fixture.','200.')
m('wrongPasswordIsRejected','KT01','Từ chối mật khẩu sai','POST login với mật khẩu wrong.','401.')
m('blankLoginIsRejected','KT01','Từ chối đăng nhập thiếu dữ liệu','POST login với JSON rỗng.','400 và lỗi validation.')
m('registrationCreatesAttendee','KT02','Đăng ký mới có vai trò người tham gia','POST đăng ký username/email mới.','200; ROLE_ATTENDEE; không trả password.')
m('invalidRegistrationIsRejected','KT02','Từ chối đăng ký dữ liệu không hợp lệ','POST username=a, password=x, fullName rỗng, email=invalid.','400.')
m('duplicateRegistrationIsRejected','KT02','Từ chối username đã tồn tại','POST đăng ký với username fixture.','400.')
m('anonymousCannotReadPrivateProfile','KT09','Khách không đọc hồ sơ','GET profile không token.','403.')
m('attendeeCannotUseAdminApi','KT04','Người tham gia không gọi API Admin','GET admin/users bằng người tham gia.','403.')
m('attendeeCannotCreateEvents','KT10','Người tham gia không tạo sự kiện','POST organizer/events bằng người tham gia.','403.')
m('publicSearchAndCategoryFilter','KT17','Tìm sự kiện theo tên và danh mục','GET public với keyword=Integration và categoryId fixture; GET danh mục và ghế.','Danh sách đúng một sự kiện; các endpoint 200.')
m('eventCreationGeneratesSeatsAndApprovalOpensRegistration','KT13','Tạo sơ đồ và Admin phê duyệt','BTC tạo sự kiện 2 x 3 ghế, maxAttendees=10; Admin approve.','DRAFT, 6 ghế và sức chứa 6; sau duyệt OPEN_FOR_REGISTRATION.')
m('invalidEventIsRejected','KT10','Từ chối tạo sự kiện thiếu trường','POST JSON rỗng.','400.')
m('ticketBooksSeatAndGeneratesQr','KT26','Đặt ghế và tạo ảnh QR','Đăng ký ghế A1; kiểm tra dữ liệu vé và ghế.','seatCode=A1, PNG base64 và ghế đã đặt.')
m('duplicateTicketIsRejected','KT19','Không đăng ký hai lần đang hiệu lực','Đăng ký một lần rồi POST cùng eventId.','Lần thứ hai 400.')
m('bookedSeatIsRejected','KT20','Không đặt ghế đã có người chọn','A đặt A1 rồi B chọn A1.','B nhận 400.')
m('draftEventCannotBeBooked','KT19','Sự kiện nháp không nhận đăng ký','Đặt status=DRAFT; POST đăng ký.','400.')
m('lastTicketMarksFullAndCancellationReopens','KT22','Đủ suất chuyển FULL và hủy mở lại','Đặt max=1; đăng ký ghế A1 rồi hủy.','FULL sau đặt; OPEN sau hủy; ghế trống.')
m('anotherAttendeeCannotCancelTicket','KT15','Không hủy vé người khác','B gửi cancel cho vé A.','400, vé vẫn CONFIRMED.')
m('checkInSucceedsAndDuplicateIsRejected','KT16','Check-in đúng và chống dùng lại QR','BTC check-in vé hợp lệ; quét lại; người tham gia thử hủy.','Lần đầu 200; lần hai và hủy sau check-in đều 400.')
m('cancelledQrIsRejected','KT16','QR của đăng ký đã hủy bị từ chối','Đặt đăng ký CANCELLED; gửi token check-in.','400.')
m('feedbackRequiresAttendanceAndCompletion','KT28','Đánh giá cần kết thúc check-in và không trùng','Thử đánh giá trước kết thúc, chưa check-in, sau check-in, rồi gửi lại.','Các lần không đủ điều kiện 400; một lần hợp lệ 200; có một nhận xét công khai.')
m('expensesAndReportsUseCorrectTotals','KT31','Tổng chi ngân sách và báo cáo đúng','Thêm khoản chi 250000 trên ngân sách 1000000; xem báo cáo; xóa khoản chi.','Còn 750000; tỷ lệ dùng 25%; các báo cáo và dashboard tải được.')
m('negativeExpenseIsRejected','KT30','Không ghi khoản chi âm','POST khoản chi amount=-1.','400.')
m('profileUpdateAndPasswordChange','KT09','Cập nhật hồ sơ và đổi mật khẩu','Đổi họ tên/điện thoại; thử password cũ sai; đổi với password đúng.','Hồ sơ cập nhật; sai bị từ chối; mật khẩu mới BCrypt khớp.')
m('adminCannotDisableSelf','KT06','Admin không tự khóa','PATCH toggle-status cho chính Admin.','400.')
m('adminUserCrud','KT05','Vòng đời tài khoản do Admin quản lý','Thêm tài khoản, sửa tên, đổi vai trò, khóa, xóa.','Các thao tác 200; tài khoản cuối cùng không còn.')
m('categoryCrud','KT35','Thêm sửa xóa danh mục chưa sử dụng','Admin tạo danh mục mới, sửa tên và xóa.','Các thao tác 200; danh mục không còn.')
m('organizerCannotListAnotherOrganizersRegistrations','KT23','Chặn BTC khác đọc danh sách đăng ký','BTC B GET registrations của sự kiện A.','403.')
m('deleteEventWithRegistrationsPreservesDependencies','KT12','Không xóa sự kiện đã có người tham dự','Tạo đăng ký/check-in rồi Admin DELETE sự kiện.','400; sự kiện, ghế, đăng ký và CheckIn còn nguyên.')
m('uploadRejectsEmptyOrNonImageFiles','KT36','Upload từ chối rỗng và text/plain','Multipart ảnh rỗng và file text.','400 cho cả hai.','','P2')
m('seatCountOverridesEnteredCapacity','KT21','Sức chứa bằng số ghế sinh thực tế','Tạo sơ đồ 2 x 3 với từng sức chứa nhập.','6 ghế A1–B3, sức chứa 6, trống 6, trạng thái DRAFT.')
m('withoutSeatMapCapacityIsPreservedAndNoSeatsAreCreated','KT21','Không sơ đồ không sinh ghế','Tạo max=17, hasSeatMap=false.','Sức chứa/trống 17; không có bản ghi ghế.')
m('nonPositiveCapacityIsRejectedEvenWithValidSeatMap','KT22','Sức chứa không dương bị từ chối','Tạo sơ đồ hợp lệ nhưng max=0 hoặc -1.','400.')
m('requiredCreationFieldsAreValidated','KT10','Kiểm tra từng trường bắt buộc khi tạo','Bỏ từng trường của payload tạo hợp lệ.','400 cho trường thiếu.')
m('endBeforeStartIsRejected','KT10','Kết thúc trước bắt đầu bị từ chối','Tạo sự kiện với endTime sớm hơn startTime.','400.')
m('anonymousAndAttendeeCannotCreateValidEvents','KT10','Tạo sự kiện có kiểm tra vai trò server','Khách và người tham gia gửi payload tạo hợp lệ.','403 cho cả hai.')
m('capacityReachedClosesRegistrationAndCancellationRestoresOnePlace','KT22','Giới hạn chỗ và trả lại suất','Đăng ký đủ sức chứa, thử thêm, rồi hủy một vé; hai biến thể có/không sơ đồ.','FULL đúng ngưỡng; vượt chỗ bị chặn; sau hủy còn đúng một suất.')
m('enabledSeatMapRequiresDimensionsWithinTheFormLimits','KT21','Kích thước sơ đồ phải đúng giới hạn UI','POST hasSeatMap=true với bộ rows/cols theo biến thể.','400 và không tạo sơ đồ không hợp lệ.','B10')
m('seatMapRegistrationMustSelectASeat','KT20','Sự kiện có sơ đồ bắt buộc chọn ghế','Đăng ký sự kiện có ghế nhưng bỏ seatId.','400; không phát sinh đăng ký.','B09')
m('editingCapacityMustKeepItEqualToExistingSeatCount','KT11','Sửa không làm sức chứa lệch số ghế','Thử đổi maxAttendees của sơ đồ đã có.','Từ chối hoặc chuẩn hóa; sức chứa vẫn bằng số ghế.')
m('editingDimensionsMustKeepMetadataAndPhysicalSeatsConsistent','KT21','Sửa kích thước giữ dữ liệu nhất quán','Sửa sơ đồ 2 x 3 thành 3 x 4.','Số ghế thực bằng rows x cols, hoặc từ chối sửa.','B11')
m('reducingCapacityMustNotGoBelowConfirmedRegistrations','KT22','Không giảm dưới số đã đăng ký','Hai người đã đăng ký; thử giảm max còn 1.','Giới hạn cuối cùng không thấp hơn số đăng ký.')
m('fullRegisteredEventCannotBeEditedToIncreaseCapacity','KT11','Sự kiện có đăng ký không sửa tăng sức chứa','Đặt đủ 1 suất rồi PUT max=2.','400, vẫn FULL và max=1.')
m('enablingSeatMapMustNotReduceCapacityBelowExistingRegistrations','KT21','Không bật sơ đồ làm mất chỗ đã cấp','Có hai đăng ký không sơ đồ, thử bật sơ đồ 1 x 1.','Không giảm sức chứa dưới số đăng ký.')
m('cancelledSeatMustBeBookableByAnotherAttendee','KT20','Ghế hủy phải được người khác đặt lại','A đặt A1, hủy, B đăng ký A1.','200 cho B; số xác nhận bằng 1.','B08')
for name,group,title,steps,exp in [
('futureEventWithoutRegistrationsCanBeEditedOrDeleted','KT11','Sửa hoặc xóa sự kiện tương lai chưa đăng ký','Theo role/deletion: PUT tên hoặc DELETE.','200; tên cập nhật hoặc sự kiện/ghế đã xóa.'),
('eventAtOrPastStartCannotBeEditedOrDeletedEvenIfStatusStillOpen','KT11','Chặn sửa xóa từ thời điểm bắt đầu','Đặt start=now, trạng thái vẫn OPEN; thử PUT/DELETE.','400; dữ liệu nguyên trạng.'),
('confirmedRegistrationBlocksEditingAndDeletion','KT11','Đăng ký xác nhận chặn sửa xóa','Tạo đăng ký CONFIRMED rồi PUT/DELETE.','400; sự kiện và lịch sử còn nguyên.'),
('cancelledRegistrationStillBlocksEditingAndDeletion','KT11','Lịch sử đăng ký hủy vẫn chặn sửa xóa','Tạo đăng ký CANCELLED rồi PUT/DELETE.','400; giữ nguyên lịch sử.'),
('startedStatusCannotBeBypassedByFutureDates','KT11','Không vượt khóa qua ngày tương lai','Status ONGOING/COMPLETED nhưng ngày tương lai; thử sửa/xóa.','400.'),
('editingOldEventCannotBypassGuardByMovingStartIntoFuture','KT11','Không sửa sự kiện đã bắt đầu bằng đổi ngày','Sự kiện đã bắt đầu; PUT start về tương lai.','400; start cũ được giữ.'),
('capacityCannotBeChangedThroughUpdateApi','KT11','API sửa không nhận thay đổi sức chứa','BTC/Admin PUT maxAttendees=10.','400; max cũ=2.'),
('editingOnlyStartMustStillValidateExistingEnd','KT11','Sửa start phải kiểm tra end cũ','PUT start sau end đang có.','400.'),
('editingDatesCannotMoveEventIntoPast','KT11','Sửa start không nhận quá khứ','PUT start=now-1h.','400.'),
('equalStartAndEndIsRejectedOnUpdate','KT11','Sửa end bằng start bị chặn','PUT end bằng start hiện tại.','400.'),
('publicMetadataDisablesMutationAfterCancelledRegistration','KT11','Metadata lý do khóa sau đăng ký hủy','So sánh canModify trước/sau đăng ký hủy.','canModify=false, có lý do, registered=0.'),
('internalDeletionAlsoPreservesRegistrationHistory','KT12','Dịch vụ xóa trực tiếp vẫn giữ lịch sử','Tạo đăng ký rồi gọi eventService.deleteEvent.','Ném lỗi nghiệp vụ; sự kiện còn.'),
('deletingAttendeeAccountMustNotUnlockPreviouslyRegisteredEvent','KT08','Xóa tài khoản không mở khóa sự kiện có lịch sử','Đăng ký rồi Admin xóa người tham gia; thử sửa/xóa sự kiện.','canModify=false; thao tác sự kiện bị chặn.'),
('deletingLegacyAttendeeAccountMustPreserveExistingRegistrationHistory','KT08','Dữ liệu cũ vẫn giữ cờ lịch sử khi xóa tài khoản','Tạo đăng ký kiểu dữ liệu cũ rồi Admin xóa tài khoản.','canModify=false.'),
('statusAndApprovalRoutesCannotChangeRegisteredOrStartedEvents','KT13','Đường status và approve không vượt khóa lịch sử','Sự kiện đã bắt đầu hoặc có đăng ký; PATCH status và approve.','400; trạng thái cũ giữ nguyên.')]:m(name,group,title,steps,exp)
m('organizerCannotEditAnotherOrganizersEvent','KT11','BTC khác không sửa sự kiện','BTC B PUT sự kiện A.','403.')
m('organizerCannotDeleteAnotherOrganizersEvent','KT12','BTC khác không xóa sự kiện','BTC B DELETE sự kiện A.','403.')
m('organizerCannotChangeAnotherOrganizersEventStatus','KT13','BTC khác không đổi trạng thái sự kiện','BTC B PATCH status sự kiện A.','403.')
m('organizerCannotCheckInAnotherOrganizersAttendee','KT16','BTC khác không check-in vé sự kiện A','BTC B POST check-in với token và eventId của A.','403.','B01','P0')
m('organizerCannotReadAnotherOrganizersReport','KT34','BTC khác không xem kinh phí sự kiện A','BTC B GET financial report của A.','403.','B03')
m('organizerCannotChargeAnotherOrganizersEvent','KT30','BTC khác không thêm chi cho sự kiện A','BTC B POST expense với eventId A.','403.','B02','P0')
m('readingTicketsMustPreserveCompletedAttendanceHistory','KT14','Xem vé giữ nguyên lịch sử tham dự','Có đăng ký/check-in COMPLETED; GET my-tickets.','Registration và CheckIn vẫn tồn tại.','B07')
m('fullEventMustAdvanceToOngoing','KT36','FULL đến giờ chuyển ONGOING','Đặt FULL trong thời gian diễn ra; gọi lifecycle.','ONGOING.','B12')

# Audit-specific cases, with functional expected results rather than accepting current defects.
audits=[
('AUD01_lockedAccountExistingJwtMustBeRejected','KT06','Chặn JWT cũ của tài khoản đã khóa','Lấy JWT, Admin khóa tài khoản, gọi profile bằng JWT cũ.','401/403.','B04','P0'),
('AUD02_adminCreateMustValidateEmail','KT04','Admin thêm tài khoản phải kiểm tra email','POST admin/users với not-an-email.','400.','B20','P2'),
('AUD03_adminUpdateMustValidateEmail','KT05','Admin sửa email phải kiểm tra định dạng','PUT tài khoản có email hợp lệ thành not-an-email.','400.','B20','P2'),
('AUD04_profileMustValidatePhone','KT09','Hồ sơ phải kiểm tra điện thoại','PUT phone=abc<test>.','400.','B21','P2'),
('AUD05_eventCreationMustRejectEqualTimes','KT10','Tạo sự kiện không nhận hai thời điểm bằng nhau','POST endTime=startTime trong tương lai.','400.','B19','P2'),
('AUD06_eventCreationMustRejectNegativeBudget','KT10','Tạo sự kiện không nhận ngân sách âm','POST estimatedBudget=-1.','400.','B18','P2'),
('AUD07_eventUpdateMustRejectNegativeBudget','KT11','Sửa sự kiện không nhận ngân sách âm','PUT estimatedBudget=-1.','400.','B18','P2'),
('AUD08_alreadyApprovedEventCannotBeApprovedAgain','KT13','Không phê duyệt lặp','Duyệt DRAFT rồi approve lần nữa.','Lần hai 400.','B15','P2'),
('AUD09_organizerCannotPublishWithoutApproval','KT13','BTC không tự công bố sự kiện chưa duyệt','DRAFT chưa approved; PATCH OPEN_FOR_REGISTRATION.','400.','B14','P1'),
('AUD10_updateCannotBypassApproval','KT13','PUT thông tin không vượt phê duyệt','DRAFT chưa approved; PUT status OPEN_FOR_REGISTRATION.','400.','B14','P1'),
('AUD11_publicListMustHideDrafts','KT17','Danh sách công khai ẩn DRAFT','Đặt DRAFT rồi GET danh sách không filter.','Không có ID bản nháp.','B16','P1'),
('AUD12_publicDetailMustHideDrafts','KT18','Chi tiết công khai ẩn DRAFT','Đặt DRAFT rồi khách GET chi tiết theo ID.','400/403/404.','B16','P1'),
('AUD13_publicDetailMustRejectCancelledEvent','KT18','Chi tiết CANCELLED đúng mô tả báo cáo','Đặt CANCELLED rồi GET chi tiết.','400/404.','B17','P2'),
('AUD14_otherOrganizerCannotReadEventReports','KT32','Cả ba báo cáo chặn BTC khác','BTC B GET attendance/financial/feedback của A theo biến thể.','403.','B03','P1'),
('AUD15_otherOrganizerCannotReadExpenses','KT30','Không đọc khoản chi ngoài phạm vi','BTC B GET danh sách chi của A.','403.','B02','P0'),
('AUD16_otherOrganizerCannotDeleteExpense','KT30','Không xóa khoản chi ngoài phạm vi','BTC A thêm khoản chi; BTC B DELETE khoản chi đó.','403.','B02','P0'),
('AUD17_completedTicketReadMustNotBreakFeedback','KT28','Xem vé không làm mất quyền đánh giá','Tạo đăng ký/check-in; COMPLETED; GET my-tickets; gửi rating=5.','Đánh giá thành công 200.','B07','P1'),
('AUD18_missedOpenEventMustEventuallyComplete','KT36','Cập nhật vòng đời bù sau khi lỡ thời gian chạy','OPEN có start/end quá khứ; gọi lifecycle.','COMPLETED.','B13','P1'),
('AUD19_attendanceRateMustNotExceed100AfterAdminCancellation','KT32','Hủy vé Admin không làm sai mẫu số báo cáo','Hai người check-in; Admin hủy một vé; xem attendance.','Tỷ lệ thuộc 0–100%.','B23','P1'),
('AUD20_feedbackRatingBoundaries','KT28','Biên điểm đánh giá ngoài 1–5','COMPLETED và có check-in; gửi rating theo biến thể.','400.','','P1'),
('AUD21_wrongEventQrMustBeRejected','KT16','QR khác sự kiện không ghi điểm danh','Token hợp lệ nhưng eventId khác.','400; không có CheckIn.','','P1'),
('AUD22_invalidQrMustNotWrite','KT16','Token không hợp lệ không ghi dữ liệu','Gửi token rỗng/trắng/không tồn tại theo biến thể.','400 và số CheckIn không đổi.','','P1'),
('AUD23_qrWhitespaceIsTrimmed','KT16','Trim token QR thủ công','Gửi token hợp lệ có khoảng trắng hai đầu.','200.','','P1'),
('AUD24_ticketsMustBeScopedToCurrentAccount','KT14','Vé chỉ thuộc tài khoản đang đăng nhập','A và B có vé; A GET my-tickets.','Một vé của A, không lộ vé B.','','P1'),
('AUD25_cancelledTicketMustNotContainQrImage','KT14','Vé CANCELLED không trả ảnh QR','Đặt vé CANCELLED; GET my-tickets.','qrCodeImageBase64=null.','','P1'),
('AUD26_categoryNameMustNotBeBlank','KT35','Tên danh mục không được trắng','Admin POST name gồm dấu cách.','400.','B22','P2'),
('AUD27_categoryInUseCannotBeDeleted','KT35','Danh mục có sự kiện không bị xóa','DELETE danh mục đang được sự kiện tham chiếu.','400; danh mục vẫn còn.','','P1'),
('AUD28_adminCannotRemoveOwnAdminRole','KT07','Khuyến nghị chặn Admin tự bỏ quyền','Admin PATCH role của chính mình thành ATTENDEE.','400 theo tiêu chí an toàn đề xuất; chưa được báo cáo quy định.','I01','P1'),
('AUD29_adminCannotRegisterForEvents','KT19','Admin không đăng ký tham dự','Admin POST registrations.','400.','','P1'),
('AUD30_foreignSeatMustBeRejected','KT20','Ghế khác sự kiện bị từ chối','Gửi seatId thuộc sự kiện khác.','400; ghế không bị đặt.','','P1'),
('AUD31_positiveBudgetAndTotalsRemainExact','KT31','Tính tiền chính xác hai chữ số thập phân','Ngân sách 1000000, chi 100.25.','Còn 999899.75.','','P1'),
('AUD32_authenticatedUploadMustRejectSvgActiveContent','KT36','Upload ảnh chỉ nhận định dạng được hỗ trợ','Ẩn danh gửi SVG vô hại, dọn file thử.','400 theo allowlist raster của giao diện; không thực thi SVG trong phép thử.','B25','P1'),
('AUD33_restartMustNotResetExistingAdminPassword','KT36','Khởi động lại giữ mật khẩu Admin','Đổi password Admin H2 rồi chạy DataInitializer lần nữa.','Mật khẩu mới vẫn khớp BCrypt.','B05','P0'),
('AUD34_generatedQrDecodesToTheExactToken','KT26','Giải mã ảnh QR đúng token','Đăng ký, giải mã PNG bằng ZXing.','Nội dung QR bằng chính qrCodeToken.','','P1'),
('AUD35_twoRegistrationsReceiveDifferentQrTokens','KT26','Hai đăng ký có token và mã riêng','Đăng ký hai ghế bằng hai tài khoản khác nhau.','qrCodeToken và registrationCode khác nhau.','','P1'),
('AUD36_feedbackSummaryCalculatesAverageAndDistribution','KT33','Báo cáo điểm trung bình và phân bố sao','Hai người có check-in đánh giá 1 và 5 sao.','Trung bình 3, số đánh giá 2; mỗi mức 1/5 có một lượt.','','P1'),
]
for row in audits:m(*row)

def variants(java):
    out={}
    for hit in re.finditer(r'@(ParameterizedTest|Test)\b([\s\S]*?)\bvoid\s+(\w+)\s*\(',java):
        block,name=hit.group(2),hit.group(3)
        values=re.search(r'@ValueSource\s*\(\s*(strings|ints|booleans)\s*=\s*\{([^}]+)\}',block)
        csv=re.search(r'@CsvSource\s*\(\s*(?:value\s*=\s*)?\{([^}]+)\}',block)
        enum=re.search(r'@EnumSource[^\n]+names\s*=\s*\{([^}]+)\}',block)
        if values:
            out[name]=re.findall(r'"([^"\n]*)"',values.group(2)) if values.group(1)=='strings' else [v.strip() for v in values.group(2).split(',')]
        elif csv:out[name]=re.findall(r'"([^"\n]*)"',csv.group(1))
        elif enum:out[name]=re.findall(r'"([^"\n]*)"',enum.group(1))
    return out

all_cases=[]
sources=[]
run_summaries=[]
xml_paths=list((WORK/'baseline-surefire').glob('TEST-*.xml'))+[WORK/'TEST-com.qlsk.SystemAuditTest.xml',WORK/'TEST-com.qlsk.SystemAuditAdditional.xml']
for xml in xml_paths:
    tree=etree.parse(str(xml)).getroot();suite=tree.get('name');short=suite.split('.')[-1]
    java_path=(WORK/'SystemAuditTest.java') if short=='SystemAuditTest' else ROOT/'src/test/java/com/qlsk'/f'{short}.java'
    params=variants(java_path.read_text(encoding='utf-8'))
    run_summaries.append(dict(suite=short+(' Additional' if 'Additional' in xml.name else ''),tests=int(tree.get('tests')),failures=int(tree.get('failures')),errors=int(tree.get('errors')),skipped=int(tree.get('skipped')),evidence=str(xml.relative_to(WORK))))
    for tc in tree.findall('testcase'):
        name=tc.get('name');method=re.split(r'[\[(]',name)[0]
        if method not in meta:raise ValueError('Missing scenario: '+method)
        d=meta[method].copy();idx=re.search(r'\[(\d+)\]$',name)
        variant=params.get(method,[]);value=variant[int(idx.group(1))-1] if idx and len(variant)>=int(idx.group(1)) else ''
        if short=='EventMutationIntegrationTest' and value:
            if value.endswith(',true'):d['group']='KT12'
        if method=='AUD14_otherOrganizerCannotReadEventReports' and value:d['group']={'attendance':'KT32','financial':'KT34','feedback':'KT33'}[value]
        fail=tc.find('failure');fail=fail if fail is not None else tc.find('error')
        case=dict(id=f'TC-JU-{len(all_cases)+1:03}',group=d['group'],title=d['title']+(f' ({value})' if value else ''),priority=d['priority'],precondition='H2 MySQL mode; tạo mới Admin/BTC A/BTC B/người tham gia A/B; sự kiện riêng; giao dịch rollback sau mỗi ca.',steps=d['steps']+(f' Dữ liệu biến thể: {value}.' if value else ''),expected=d['expected'],actual=('Đạt các khẳng định HTTP và dữ liệu của ca kiểm thử.' if fail is None else fail.get('message','').strip()),status='PASS' if fail is None else 'FAIL',layer='JUnit MockMvc/JPA H2',bug=d['bug'] if fail is not None else '',evidence=f'{xml.relative_to(WORK)} | {suite}#{name}')
        all_cases.append(case)

live=json.loads((WORK/'live-results.json').read_text(encoding='utf-8'))
links={
 'TC-KT04-004':'B20','TC-KT05-002':'B20','TC-KT06-003':'B04','TC-KT09-004':'B21','TC-KT35-004':'B22','TC-KT10-006':'B19','TC-KT10-007':'B18','TC-KT13-001':'B15','TC-KT13-003':'B14','TC-KT11-004':'B18','TC-KT17-005':'B16','TC-KT18-003':'B16','TC-KT18-004':'B17','TC-KT20-003':'B09','TC-KT16-005':'B01','TC-KT20-004':'B08','TC-KT30-005':'B02','TC-KT30-006':'B02','TC-KT32-003':'B03','TC-KT33-003':'B03','TC-KT34-003':'B03','TC-KT30-007':'B02','TC-KT36-014':'B26','TC-KT36-017':'B06','TC-KT03-002':'D02','TC-KT03-003':'B24','TC-KT36-018':'B26'}
for row in live['rows']:
    row['bug']=links.get(row['id'],'')
    row['actual']=row['actual'].replace('\x1b[2m','').replace('\x1b[22m','').replace('\x1b[32m','').replace('\x1b[39m','')
    if row['id']=='TC-KT03-001':row['actual']='Đã xóa token/user và chuyển /login.html.'
    if row['bug']:
        b=next((b for b in bugs if b['id']==row['bug']),None)
        if b:row['priority']=b['priority']
    all_cases.append(row)

# Planned cases retain explicit NOT RUN/BLOCKED states. No simulated evidence is promoted to a real run.
def planned(group,title,pre,steps,expected,status='NOT RUN',why='',issue='',priority='P1'):
    seq=sum(c['id'].startswith('TC-MAN-') for c in all_cases)+1
    all_cases.append(dict(id=f'TC-MAN-{seq:03}',group=group,title=title,precondition=pre,steps=steps,expected=expected,actual=why or 'Chưa thực hiện trong đợt này.',status=status,priority=priority,layer='Thủ công hoặc môi trường bổ sung',bug=issue,evidence='Kế hoạch kiểm thử; chưa có bằng chứng thực thi.'))

for title,steps,expected in [
('BTC tạo thông báo','Chọn sự kiện mình quản lý, nhập tiêu đề/nội dung, lưu nháp.','Thông báo nháp lưu đúng sự kiện/người tạo.'),
('Gửi đúng tập người nhận','Gửi cho người đăng ký còn hiệu lực; gồm A, không gồm khách B.','Chỉ người thuộc phạm vi nhận thông báo.'),
('BTC khác không gửi thay','BTC B gửi thông báo cho sự kiện A.','Từ chối và không phát sinh thông báo.'),
('Nội dung và người nhận bắt buộc','Bỏ trống tiêu đề/nội dung/tập nhận.','Báo lỗi từng trường.'),
('Gửi lại không trùng','Nhấn gửi hai lần hoặc retry sau timeout.','Không nhân đôi thông báo ngoài chủ đích.')]:planned('KT24',title,'Cần module thông báo.',steps,expected,'BLOCKED','Không tìm thấy API, entity, bảng và UI thông báo trong bản triển khai.','G01')
for title,steps,expected in [
('Người dùng xem thông báo của mình','Đăng nhập A, mở hộp thông báo.','Chỉ có thông báo gửi cho A.'),
('Đánh dấu đã đọc','Mở một thông báo, tải lại trang.','Giữ trạng thái đã đọc.'),
('Không đọc thông báo người khác','A truy cập ID thông báo của B.','403/404.'),
('Danh sách rỗng và lỗi mạng','Không có thông báo hoặc ngắt API khi mở danh sách.','Thông báo rõ và cho phép tải lại.')]:planned('KT25',title,'Cần module nhận thông báo.',steps,expected,'BLOCKED','Chức năng YC17 chưa có trong mã nguồn và schema.','G02')
for title,steps,expected in [
('Tạo và giao việc','BTC tạo nhiệm vụ, chọn thành viên và hạn hoàn thành.','Lưu người phụ trách, deadline và trạng thái.'),
('Cập nhật tiến độ','Người được giao cập nhật trạng thái nhiệm vụ.','Cập nhật đúng quyền và ghi lịch sử.'),
('Chặn thành viên ngoài sự kiện','Tài khoản không thuộc sự kiện sửa nhiệm vụ.','Từ chối.'),
('Thông báo việc quá hạn','Đặt hạn đã qua và kiểm tra màn hình theo dõi.','Nhận diện công việc quá hạn.')]:planned('KT37',title,'Cần module quản lý công việc.',steps,expected,'BLOCKED','Phạm vi chương 1 có phân công công việc nhưng chưa có entity/API/UI.','G03')
planned('KT20','Chọn hoặc đổi ghế sau khi đã đăng ký theo use case','Có đăng ký CONFIRMED còn hiệu lực.','Mở vé đã đăng ký, chọn ghế trống mới và xác nhận.','Cập nhật seat_id và trạng thái hai ghế nguyên tử.','BLOCKED','Hiện chỉ chọn ghế khi POST đăng ký mới; chưa có thao tác đổi/chọn sau đăng ký.','G04')
planned('KT27','Đối chiếu danh sách đã/chưa điểm danh bằng UI','Có ba vé xác nhận, hai đã điểm danh.','Mở danh sách đăng ký; lọc hoặc đối chiếu isCheckedIn.','Đúng hai đã điểm danh và một chưa điểm danh. Không tự đổi trạng thái.')
planned('KT24','Retry gửi thông báo sau lỗi dịch vụ gửi','Module thông báo và nhà cung cấp thử nghiệm.','Giả lập timeout nhà cung cấp rồi retry.','Có trạng thái gửi và không gửi trùng.','BLOCKED','Chưa triển khai chức năng gửi thông báo.','G01')
planned('KT36','Timeout sau thời gian không hoạt động','Chốt số phút timeout và tài khoản thử.','Đăng nhập, để yên quá timeout rồi gọi API.','Bị yêu cầu đăng nhập lại theo yêu cầu phi chức năng.','BLOCKED','JWT hiện hết hạn tuyệt đối sau 86400000 ms; chưa có timeout theo inactivity.','G05')
for group,title,pre,steps,exp in [
('KT16','Quét mã bằng camera vật lý','Camera điện thoại và HTTPS/localhost tin cậy.','Quét mã vé thật trong điều kiện sáng/tối và xa/gần.','Đọc đúng token, phản hồi rõ, ghi một lần.'),
('KT16','Đổi camera trước và sau','Điện thoại có hai camera.','Mở/tắt camera, đổi thiết bị, quét liên tiếp.','Giải phóng camera và tiếp tục quét ổn định.'),
('KT16','Chuyển tab khi camera đang chạy','Đang bật camera vật lý.','Chuyển nền rồi trở lại; đổi sự kiện trong lúc quét.','Không check-in sai sự kiện hoặc treo camera.'),
('KT14','In hoặc xuất trình QR trên màn hình nhỏ','Mã QR thật của tài khoản thử.','Mở vé ở 320px, zoom 200%, quét từ máy khác.','QR không méo, thông tin không bị che.'),
('KT36','Quyền camera trên Chrome và Edge','Máy có hai trình duyệt và camera.','Lần lượt cho phép/từ chối/thu hồi quyền camera.','Có thông báo và nhánh nhập token hoạt động.'),
('KT36','Bàn phím và trình đọc màn hình','Chrome với NVDA hoặc công cụ tương đương.','Tab qua form, modal và sơ đồ ghế; mở/đóng hộp QR.','Focus rõ, thứ tự hợp lý, nhãn/role đúng.'),
('KT14','Đóng modal bằng Escape và khôi phục focus','Mở hộp QR từ nút Mã Vé.','Nhấn Escape rồi Tab.','Đóng đúng và trả focus về nút mở theo tiêu chí khả dụng.'),
('KT36','Giao diện 320 768 và 1024px','Dữ liệu tên dài và nhiều bản ghi.','Mở các trang quản trị và người tham gia ở từng độ rộng.','Không tràn toàn trang, thao tác vẫn dùng được.'),
('KT36','Mạng chậm và mất mạng khi lưu','Proxy/throttle mạng cho môi trường thử.','Giảm băng thông hoặc cắt mạng giữa lúc đăng ký/check-in.','Hiển thị chờ/lỗi; retry không tạo trùng; dữ liệu nhất quán.'),
('KT36','Lỗi CSDL và rollback thực tế','MySQL riêng có thể ngắt kết nối an toàn.','Ngắt CSDL trong bước ghi đăng ký/kinh phí; kết nối lại.','Không ghi một phần, không trả thành công sai.'),
('KT22','Tranh chấp suất trên MySQL','MySQL 8 riêng với dữ liệu kiểm thử.','50 yêu cầu đồng thời vào 1/10 suất cuối.','Không vượt sức chứa và không deadlock kéo dài.'),
('KT20','Tranh chấp và tái sử dụng ghế trên MySQL','Schema MySQL triển khai thực tế riêng.','A/B cùng đặt A1, hủy rồi cho người khác đặt.','Một đặt chỗ đang hiệu lực; lịch sử hủy không khóa ghế vĩnh viễn.'),
('KT16','Tranh chấp QR trên nhiều instance','Hai instance và MySQL thử nghiệm chung.','Gửi đồng thời cùng QR qua hai instance.','Một CheckIn, phản hồi từ chối rõ ở lần còn lại.'),
('KT17','Kiểm tra tiếng Việt theo collation MySQL','MySQL có collation như môi trường triển khai.','Tìm từ khóa hoa/thường/có dấu/không dấu theo quy định.','Kết quả đúng quy tắc tìm kiếm đã chốt.'),
('KT36','Tải 100 người dùng hỗn hợp','Môi trường tải riêng, cấu hình gần triển khai.','Chạy 15 phút xem/tìm/đặt/check-in/báo cáo.','Đo p50/p95/p99, lỗi và throughput; đối chiếu mốc 2–3s/1–2s của báo cáo.'),
('KT36','Báo cáo 10000 đăng ký','Dữ liệu thử lớn trong DB riêng.','Mở danh sách đăng ký/QR/báo cáo và đo truy vấn.','Không cạn RAM/timeout; phân trang khi cần.'),
('KT36','Backup và khôi phục','Bản sao MySQL thử có đăng ký/điểm danh/chi.','Backup, xóa môi trường thử rồi khôi phục.','Số liệu và khóa ngoại được phục hồi đúng.'),
('KT36','Cấu hình triển khai và bí mật','Môi trường staging được chỉ định.','Kiểm tra HTTPS, biến môi trường, quyền file, log và tài khoản DB.','Không dùng cấu hình demo; không lộ bí mật.'),
('KT36','Hết hạn JWT thực','Token thử với thời gian hết hạn ngắn.','Chờ hết exp rồi gọi API và mở trang bảo vệ.','401/403 nhất quán và UI quay lại đăng nhập phù hợp.'),
('KT09','Thu hồi phiên khi đổi mật khẩu','Chốt chính sách thu hồi các phiên đang có.','Đăng nhập hai thiết bị, đổi mật khẩu trên một máy, gọi API máy còn lại.','Kết quả đúng chính sách được duyệt.'),
('KT07','Hạ quyền và phiên cũ cập nhật giao diện','Một tài khoản có phiên BTC, Admin hạ xuống ATTENDEE.','Không đăng nhập lại, thử trang/API BTC.','API chặn ngay; UI cập nhật hoặc yêu cầu đăng nhập lại.'),
('KT13','Hai Admin phê duyệt đồng thời','Hai Admin và một DRAFT hợp lệ.','Gửi hai approve cùng lúc.','Một quyết định được ghi; yêu cầu sau nhận trạng thái đã xử lý.'),
('KT26','Độ duy nhất mã đăng ký qua chu kỳ thời gian','Chạy dài hạn trong DB riêng.','Đăng ký cùng sự kiện qua chu kỳ 1000000ms của mã hiện tại.','Không va chạm registrationCode. Cần cải tiến bộ sinh mã.'),
('KT30','Độ lớn và số lẻ khoản chi','DB thử và quy định tiền tệ được chốt.','Gửi số tiền sát giới hạn DECIMAL(15,2), nhiều số lẻ và overflow.','Validation rõ, không làm tròn hoặc tràn âm ngoài quy định.'),
('KT35','Tên danh mục dài và Unicode','Admin trên DB thử.','Tạo/sửa tên 100 và 101 ký tự, khoảng trắng, Unicode.','Đúng giới hạn; thông báo trường lỗi rõ.'),
('KT04','Giới hạn tên email điện thoại','Admin trên DB thử.','Nhập dữ liệu ở độ dài biên của từng cột.','Từ chối trước lỗi DB; không trả SQL nội bộ.'),
('KT18','Chi tiết sự kiện đã xóa khi còn tab cũ','Khách giữ tab chi tiết; BTC xóa sự kiện chưa đăng ký.','Tải lại và thử đăng ký từ tab cũ.','Thông báo không còn khả dụng, không tạo bản ghi mồ côi.'),
('KT29','Nhận xét HTML được hiển thị an toàn','Sự kiện đã kết thúc và có check-in.','Gửi nhận xét chứa ký tự HTML rồi xem bằng tài khoản khác.','Hiển thị văn bản an toàn, không chạy nội dung.'),
('KT32','Tỷ lệ tham dự sau khi mở trang vé','Có sự kiện hoàn tất với nhiều người check-in.','Đọc báo cáo, mở vé từng người, đọc lại báo cáo.','Số liệu lịch sử không thay đổi. B07 cần sửa trước khi chạy hồi quy.'),
('KT15','Hủy đăng ký đúng sát giờ bắt đầu','Chốt thời hạn cho phép hủy trong nghiệp vụ.','Hủy trước đúng thời điểm và sau giờ giới hạn.','Quy tắc được áp dụng nhất quán UI/API.'),
('KT16','Check-in trước hoặc sau khoảng thời gian cho phép','Chốt cửa sổ check-in và trạng thái cho phép.','Gửi QR khi DRAFT/CANCELLED/chưa bắt đầu/đã kết thúc.','Chỉ chấp nhận trong chính sách được thống nhất.')]:planned(group,title,pre,steps,exp)

gaps=[
dict(id='G01',priority='P1',title='Chưa có tạo/gửi thông báo',groups='KT24',source='Bảng 1.1 YC16',actual='Không tìm thấy entity, repository, controller, bảng hoặc UI thông báo.',action='Triển khai lưu trữ, phân quyền, tập người nhận, idempotency và trạng thái gửi; hoặc thu hẹp phạm vi báo cáo.'),
dict(id='G02',priority='P1',title='Chưa có nhận và đọc thông báo',groups='KT25',source='Bảng 1.1 YC17',actual='Chưa có hộp thông báo, danh sách cá nhân hay trạng thái đã đọc.',action='Bổ sung sau G01 và kiểm tra chống đọc thông báo người khác.'),
dict(id='G03',priority='P2',title='Chưa có phân công công việc',groups='KT37',source='Mục tiêu và giải pháp chương 1',actual='Chưa có Task/Assignment, API hoặc màn hình tiến độ.',action='Chốt đây là phạm vi cần hoàn thành hay hướng phát triển; đồng bộ mục tiêu với schema và sản phẩm.'),
dict(id='G04',priority='P1',title='Chọn ghế sau đăng ký khác cách triển khai',groups='KT20',source='Use case Chọn chỗ ngồi',actual='Tài liệu yêu cầu đã có đăng ký; hiện seatId chỉ đi cùng POST tạo đăng ký, không có thao tác đổi ghế.',action='Chọn một luồng chính thức: ghế là một phần đăng ký mới, hoặc bổ sung giao dịch chọn/đổi ghế sau đăng ký.'),
dict(id='G05',priority='P2',title='Chưa có timeout theo thời gian không hoạt động',groups='KT01;KT03;KT36',source='Yêu cầu phi chức năng',actual='JWT có exp tuyệt đối 24 giờ; không theo dõi last activity.',action='Quy định timeout nhàn rỗi và cơ chế thực hiện hoặc sửa yêu cầu cho đúng phiên JWT hiện tại.'),
]
improvements=[
dict(id='I01',priority='P1',title='Bảo vệ Admin cuối cùng và tự hạ quyền',groups='KT07',actual='Test an toàn đề xuất AUD28 thất bại: Admin tự đổi thành ATTENDEE được. Báo cáo chưa định nghĩa quy tắc này.',action='Chặn tự hạ quyền hoặc đảm bảo luôn còn ít nhất một Admin hoạt động; bổ sung test chấp nhận.'),
dict(id='I02',priority='P1',title='Giới hạn thời gian và trạng thái check-in',groups='KT16',actual='Dịch vụ hiện kiểm tra vé/sự kiện tương ứng nhưng chưa có cửa sổ thời gian hoặc gate trạng thái sự kiện.',action='Chốt cho phép check-in sớm/muộn bao lâu; xử lý DRAFT/CANCELLED/COMPLETED và bổ sung validation.'),
dict(id='I03',priority='P2',title='Sinh mã đăng ký không lặp theo đồng hồ',groups='KT26',actual='registrationCode dùng currentTimeMillis modulo 1000000. Rủi ro lặp theo chu kỳ được nhận diện từ mã nguồn; chưa chạy phép thử dài hạn.',action='Dùng ID/sequence/UUID hoặc bộ sinh có retry và ràng buộc duy nhất.'),
dict(id='I04',priority='P2',title='Phân trang và giảm truy vấn lặp',groups='KT14;KT17;KT23;KT32;KT34',actual='Nhiều API trả findAll; chuyển từng vé gọi truy vấn check-in và sinh QR. Chưa đo tải dữ liệu lớn.',action='Phân trang phía server, DTO query/join, cache ảnh QR phù hợp; đo truy vấn và p95 trước/sau.'),
dict(id='I05',priority='P2',title='Chuẩn hóa lỗi xác thực và validation',groups='KT01;KT36',actual='API chưa đăng nhập thường 403; apiCall chỉ tự chuyển đăng nhập khi 401; nhiều RuntimeException đều quy về 400.',action='Phân biệt 401/403/404/409/5xx, trả mã lỗi nghiệp vụ ổn định và không đưa SQL/stacktrace vào phản hồi.'),
dict(id='I06',priority='P2',title='Kiểm thử MySQL tải và camera thật',groups='KT16;KT20;KT22;KT36',actual='Đợt này dùng H2, Chrome headless và các request đồng thời quy mô nhỏ. Chưa xác minh vận hành MySQL/thiết bị thật/SLA.',action='Chạy các ca NOT RUN trong staging riêng rồi đối chiếu mục tiêu 1–2s và 2–3s.'),
dict(id='I07',priority='P2',title='Audit log cho thao tác quan trọng',groups='KT06;KT07;KT13;KT15;KT30',actual='Mô hình có người tạo/duyệt/quét nhưng chưa có nhật ký mọi lần thay đổi quyền, hủy, xóa chi.',action='Lưu ai làm gì, thời gian, trước/sau, lý do và correlation ID; có chính sách giữ lịch sử.'),
dict(id='I08',priority='P2',title='Đưa thư viện camera và biểu tượng về bản triển khai ổn định',groups='KT16;KT36',actual='Trang hiện phụ thuộc một số script/CSS CDN; camera thật cần quyền và HTTPS phù hợp.',action='Cố định phiên bản, tự phục vụ tài nguyên cần thiết hoặc dùng SRI; có xử lý khi thư viện không tải được.'),
]
doc_issues=[
dict(id='D01',title='Tên bảng UC14 bị sao chép nhầm',location='Bảng mô tả Use case xem sự kiện đã đăng ký',actual='Tên use case ghi Tìm kiếm sự kiện, trong khi mô tả là xem vé và QR.',action='Đổi tên thành Xem sự kiện đã đăng ký và mã QR; giữ mã UC14 thống nhất.'),
dict(id='D02',title='Luồng đăng xuất chưa khớp giao diện và JWT',location='Use case Đăng xuất',actual='Tài liệu có xác nhận và yêu cầu hủy HTTP Session/cookie; UI không có xác nhận và server dùng JWT stateless.',action='Chốt hành vi xác nhận; mô tả JWT/localStorage và cơ chế thu hồi đúng với B24.'),
dict(id='D03',title='Kiến trúc Thymeleaf không đúng mã hiện tại',location='Yêu cầu phần mềm; Bảng 3.2; luồng xử lý',actual='Mã triển khai dùng trang HTML tĩnh, REST JSON và một phần React; pom không có starter-thymeleaf.',action='Sửa mô tả thành Spring Boot REST + HTML/JavaScript/React và cập nhật sơ đồ kiến trúc.'),
dict(id='D04',title='Phạm vi thông báo và nhiệm vụ chưa được đánh dấu',location='Chương 1; Bảng 1.1 YC16–17',actual='Mục tiêu nêu có chức năng, nhưng schema và sản phẩm chưa có.',action='Gắn trạng thái chưa triển khai/hướng phát triển hoặc hoàn thành G01–G03.'),
dict(id='D05',title='Chọn ghế có tiền điều kiện khác luồng đăng ký',location='Use case Chọn chỗ ngồi và Đăng ký sự kiện',actual='Một use case đòi có đăng ký sẵn; mã chỉ chọn ghế khi tạo đăng ký.',action='Đồng bộ với quyết định G04 và cập nhật include/extend theo tình huống có sơ đồ.'),
dict(id='D06',title='Điều kiện đánh giá thiếu thời điểm kết thúc',location='Tiền điều kiện Use case Đánh giá sự kiện',actual='Nêu đăng nhập và check-in; dịch vụ còn yêu cầu đã hết endTime hoặc COMPLETED.',action='Bổ sung thời điểm sự kiện và giữ riêng quy tắc không xóa lịch sử trong UC14.'),
dict(id='D07',title='Một số sơ đồ use case chưa thể hiện ranh giới và ký pháp rõ',location='Biểu đồ tổng quát và phân rã',actual='Có chữ a/ExtensionPoint mặc định; các liên kết phân rã nhiều nơi dùng đường thường; thiếu ranh giới hệ thống.',action='Chuẩn hóa actor, boundary, tên UC và quan hệ include/extend có điều kiện; bỏ nhãn công cụ mặc định.'),
dict(id='D08',title='Lỗi trình bày và chính tả',location='Bìa và mô tả quan hệ CSDL',actual='Năm ghi 20226; câu quy trình nêu 3 giai đoạn rồi liệt kê 4; on delete casadae.',action='Sửa thành 2026, 4 giai đoạn và ON DELETE CASCADE; rà soát danh mục hình/bảng và đánh số UC.'),
]

for b in bugs:
    matches=[c for c in all_cases if c['bug']==b['id']]
    b['testcases']=[c['id'] for c in matches]
    b['evidence']=list(dict.fromkeys(c['evidence'] for c in matches))
    assert matches,b['id']+' lacks execution evidence'
for c in all_cases:
    assert c['group'] in {x['id'] for x in catalog}
    assert c['status'] in {'PASS','FAIL','NOT RUN','BLOCKED'}
    if c['status']=='FAIL':assert c['bug'],c['id']
assert len({c['id'] for c in all_cases})==len(all_cases)
for uc in catalog:
    cases=[c for c in all_cases if c['group']==uc['id']]
    assert cases,uc['id']
    uc['counts']=dict(Counter(c['status'] for c in cases))
    uc['issues']=';'.join(x['id'] for x in bugs+gaps if uc['id'] in x['groups'].split(';'))
    uc['implementation']='Chưa triển khai' if uc['id'] in {'KT24','KT25','KT37'} else 'Có, cần đồng bộ luồng chọn ghế' if uc['id']=='KT20' else 'Có'

baseline=json.loads((WORK/'source-before.json').read_text(encoding='utf-8'))
changed=[name for name,sha in baseline.items() if not (ROOT/name).exists() or hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=sha]
assert not changed,changed
assert hashlib.sha256((ROOT/'Báo Cáo Đồ Án Chuyên Ngành (4).docx').read_bytes()).hexdigest()=='f0a981480476489a76ac7a49894e38aa28ebd5ddc07932e4f137e3525b398ec0'
totals=dict(Counter(c['status'] for c in all_cases))
artifact=dict(date='2026-11-07',catalog=catalog,cases=sorted(all_cases,key=lambda c:(int(c['group'][2:]),c['id'])),bugs=bugs,gaps=gaps,improvements=improvements,document_issues=doc_issues,totals=totals,runs=run_summaries,timings=live['timings'],source_unchanged=True,scope=dict(requirements=27,groups=len(catalog),reference='Báo Cáo Đồ Án Chuyên Ngành (4).docx',reference_sha256='f0a981480476489a76ac7a49894e38aa28ebd5ddc07932e4f137e3525b398ec0',runtime='Java/Spring Boot 3.2.5; H2 MODE=MySQL; Chrome headless; cổng 18080, DB tách biệt',limitations='Chưa chạy CSDL MySQL thực, tải quy mô lớn, camera vật lý, đa trình duyệt và staging. Kết quả H2 không thay thế xác nhận ràng buộc/collation/khóa trên MySQL.',id_policy='KT01–KT37 là mã nhóm kiểm thử do đợt rà soát đặt, không phải số UC gốc trong báo cáo. KT14 và KT16 tương ứng UC14 và UC16 đã thống nhất. YC01–YC27 theo đúng STT Bảng 1.1.'))
(WORK/'audit-data.json').write_text(json.dumps(artifact,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(dict(cases=len(all_cases),totals=totals,groups=len(catalog),bugs=len(bugs),gaps=len(gaps),improvements=len(improvements),source_unchanged=True),ensure_ascii=False,indent=2))
