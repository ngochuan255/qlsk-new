# Rà soát use case Ban tổ chức và trạm check-in — QLSK

Ngày rà soát: **17/10/2026**. Phạm vi: ứng dụng Spring Boot tại `D:\QLSK`, phần Java và giao diện HTML tĩnh trong `src/main`. “Biểu đồ trình” được hiểu là **biểu đồ trình tự (sequence diagram)**.

**[Mở toàn bộ 18 biểu đồ](index.html)** · **[Xem riêng ERD logic và vật lý](erd.html)** · [Danh mục và ánh xạ use case](manifest.json) · [Nguồn PlantUML](plantuml/).

Bổ sung theo yêu cầu: **[ERD logic, ERD vật lý và từ điển dữ liệu](ERD.md)** bao quát 9 bảng của hệ thống. Bản vật lý dựa trên metadata MySQL được đọc trực tiếp ngày 17/10/2026. Có khác biệt đã xác nhận giữa quan hệ ghế–đăng ký trong entity và ràng buộc CSDL; các biểu đồ lớp trước đó biểu diễn mô hình entity, không thay thế bản vật lý.

## 1. Kết luận rà soát

1. **Actor chính là Ban tổ chức (BTC)**, tương ứng tài khoản có `ROLE_ORGANIZER`. **Trạm check-in là giao diện (`boundary`) bên trong QLSK**, không phải actor độc lập. Hiện không có tài khoản, mã định danh hay thực thể lưu trữ `TramCheckIn`. Nếu sau này có máy trạm độc lập tích hợp qua API thì mới xem xét actor hệ thống ngoài.
2. Người tham gia là actor hỗ trợ khi xuất trình QR; họ không trực tiếp gửi yêu cầu ghi nhận check-in từ màn hình BTC. Camera và thư viện quét là thành phần giao diện.
3. Check-in có hai cách cung cấp đầu vào: **quét QR camera** và **nhập `qrCodeToken` thủ công**. Cả hai dùng chung `processCheckInToken()` và API `POST /api/organizer/check-in`. Nhãn “token/vé” trong UI không có nghĩa API hỗ trợ tra theo `registrationCode`.
4. Check-in không đổi `Registration.status` sang `CHECKED_IN`: trạng thái đăng ký chỉ có `CONFIRMED` / `CANCELLED`; việc đã tham dự được xác định qua bản ghi `CheckIn`.
5. BTC xem các sự kiện của mình, tạo/sửa/xóa sự kiện, đổi trạng thái, xem đăng ký, ghi nhận tham dự, quản lý khoản chi, xem ba báo cáo và quản lý hồ sơ. Quyền duyệt chính thức thuộc Admin.
6. Tài liệu cũ mô tả một số chức năng rộng hơn triển khai. Phần dưới tách **hiện trạng đã đọc trong mã nguồn** và **đề xuất hoàn thiện**. Các biểu đồ trình tự mô tả hiện trạng ở mức phân tích, không tự thêm bước kiểm tra chưa tồn tại.

## 2. Những điểm cần chỉnh trong tài liệu/use case hiện có

| Nội dung | Kết quả đối chiếu | Căn cứ mã nguồn |
|---|---|---|
| Trạm check-in là actor | Mô hình hiện tại là một giao diện của BTC; không có role hay entity trạm riêng | [checkin.html](../../../src/main/resources/static/organizer/checkin.html), [Role.java](../../../src/main/java/com/qlsk/entity/Role.java) |
| Check-in chỉ bằng camera | Có cả nhập token thủ công; từ chối khi chưa chọn sự kiện | `checkin.html`, các hàm `processCheckInToken`, `checkInManual`, `startScanner` |
| Check-in theo mã đăng ký | Backend tìm bằng `qrCodeToken`, không phải `registrationCode` | [CheckInService.java](../../../src/main/java/com/qlsk/service/CheckInService.java), dòng 22–80 |
| Check-in hợp lệ | Có kiểm tra token tồn tại, đúng sự kiện, chưa hủy, chưa check-in | `CheckInService.processCheckIn` |
| Chỉ BTC sở hữu mới được check-in | UI chỉ liệt kê sự kiện của BTC, nhưng API chưa kiểm tra chủ sở hữu khi nhận `eventId` | `CheckInService.processCheckIn`; [CheckInController.java](../../../src/main/java/com/qlsk/controller/CheckInController.java) |
| Chỉ check-in khi sự kiện đang diễn ra | Chưa có kiểm tra thời điểm/trạng thái sự kiện trong service; UI tải mọi trạng thái | `CheckInService.processCheckIn`; `checkin.html:100` |
| “Real-time” | Kết quả cập nhật khi API phản hồi; không thấy cơ chế đẩy WebSocket/SSE hay đồng bộ trực tiếp giữa nhiều trạm | `checkin.html:124`; [reports.html](../../../src/main/resources/static/organizer/reports.html), hàm `loadAllReports` |
| Duyệt thành `APPROVED` | Hàm duyệt hiện gán thẳng `OPEN_FOR_REGISTRATION`; enum `APPROVED` tồn tại nhưng không phải trạng thái đầu ra của thao tác duyệt này | [EventService.java](../../../src/main/java/com/qlsk/service/EventService.java), dòng 96–108 |
| BTC không thể tự mở đăng ký | Chưa bảo đảm: PUT/PATCH cho phép gán trạng thái enum khi vượt qua các điều kiện sửa; chưa có ma trận chuyển trạng thái riêng theo vai trò | `EventService.updateEvent`, `updateEventStatus`; [EventController.java](../../../src/main/java/com/qlsk/controller/EventController.java) |
| Sửa sức chứa khi sửa sự kiện | Form sửa không cho sửa trực tiếp `maxAttendees`; API từ chối nếu gửi trường này. Tuy nhiên nhánh bật sơ đồ và sinh ghế khi chưa có ghế vẫn có thể đồng bộ lại sức chứa | `EventService.updateEvent`, dòng 191–271 |
| Xóa/sửa sự kiện bất kỳ lúc nào | Bị chặn sau khi bắt đầu, khi `ONGOING`/`COMPLETED`, hoặc đã có lịch sử đăng ký, kể cả đăng ký hủy | `EventService.modificationBlockedReason`, dòng 331–345 |
| Quản lý “thu chi” | Hiện có dự toán ở sự kiện và xem/thêm/xóa **khoản chi**; chưa thấy khoản thu hoặc sửa khoản chi | [ExpenseService.java](../../../src/main/java/com/qlsk/service/ExpenseService.java), [ExpenseController.java](../../../src/main/java/com/qlsk/controller/ExpenseController.java) |
| Báo cáo của sự kiện mình tổ chức | UI chọn từ sự kiện của tôi; API báo cáo/chi tiêu mới kiểm tra role, chưa kiểm tra quyền sở hữu | [ReportController.java](../../../src/main/java/com/qlsk/controller/ReportController.java), [ReportService.java](../../../src/main/java/com/qlsk/service/ReportService.java), `ExpenseService` |
| Xuất báo cáo PDF/Excel/CSV | Trong các controller và màn hình đã rà soát chưa có chức năng xuất; use case đúng hiện tại là **xem báo cáo** | `ReportController`; `reports.html` |
| Đăng xuất hủy JWT trên máy chủ | Hiện chỉ xóa token/user khỏi `localStorage` và chuyển trang đăng nhập | [auth.js](../../../src/main/resources/static/js/auth.js), hàm `logout` |

Tài liệu gốc được đối chiếu: [BAO_CAO_BAI_TAP_LON.md](../../../BAO_CAO_BAI_TAP_LON.md), mục 3.2, 3.4 và chương 4. Bộ tài liệu này bổ sung phần phân tích chi tiết; không ghi đè báo cáo gốc.

## 3. Danh mục use case của actor Ban tổ chức

Tiền điều kiện chung cho BTC-03 đến BTC-16: đăng nhập bằng tài khoản BTC hoạt động và gửi JWT hợp lệ. Sai xác thực hoặc thiếu quyền thì từ chối yêu cầu. Điều kiện sở hữu được ghi rõ từng use case để không nhầm với bước kiểm tra đã triển khai ở API.

| Mã | Mục tiêu | Tiền điều kiện riêng / dữ liệu vào | Kết quả và ngoại lệ chính | Trình tự |
|---|---|---|---|---|
| BTC-01 | Đăng nhập | Tên đăng nhập/email, mật khẩu | Trả JWT và thông tin vai trò; sai mật khẩu/khóa tài khoản thì báo lỗi | [SD-01](svg/sd-01-xac-thuc.svg) |
| BTC-02 | Đăng xuất | Đang có phiên cục bộ | Xóa token và user trên trình duyệt, chuyển trang đăng nhập | [SD-01](svg/sd-01-xac-thuc.svg) |
| BTC-03 | Xem tổng quan | Không có điều kiện riêng | Số sự kiện và tổng số đăng ký lấy từ danh sách của tôi | [SD-02](svg/sd-02-danh-sach.svg) |
| BTC-04 | Xem/lọc sự kiện của tôi | Từ khóa/trạng thái tùy chọn | Chỉ tải sự kiện theo ID người tổ chức; UI lọc danh sách đã tải; có thể rỗng | [SD-02](svg/sd-02-danh-sach.svg) |
| BTC-05 | Tạo sự kiện | Tên, danh mục, địa điểm, thời gian, sức chứa; tùy chọn dự toán/banner/sơ đồ | Tạo `DRAFT`; bật sơ đồ hợp lệ thì sinh ghế và đồng bộ sức chứa; lỗi dữ liệu thì không tạo | [SD-03](svg/sd-03-tao-su-kien.svg) |
| BTC-06 | Sửa sự kiện | Đúng chủ sở hữu, chưa bắt đầu, không `ONGOING`/`COMPLETED`, chưa có lịch sử đăng ký | Lưu thông tin; từ chối gửi sức chứa trực tiếp; bắt đầu mới phải ở tương lai, kết thúc sau bắt đầu | [SD-04](svg/sd-04-sua-trang-thai.svg) |
| BTC-07 | Xóa sự kiện | Điều kiện quyền/thời gian/lịch sử như BTC-06; xác nhận xóa ở UI | Xóa phụ thuộc rồi sự kiện trong giao dịch; bị chặn thì không xóa | [SD-05](svg/sd-05-xoa-su-kien.svg) |
| BTC-08 | Đổi trạng thái | Điều kiện quyền/thời gian/lịch sử như BTC-06; trạng thái enum hợp lệ | Gán trạng thái qua PUT hoặc PATCH; chưa có quy tắc đầy đủ về chuyển trạng thái | [SD-04](svg/sd-04-sua-trang-thai.svg) |
| BTC-09 | Xem danh sách đăng ký | Sự kiện do BTC sở hữu; service có kiểm tra điều kiện này | Dữ liệu gồm cả đăng ký đã hủy; UI hiển thị người tham gia, ghế, tình trạng check-in; lọc đã/chưa check-in và tìm kiếm | [SD-06](svg/sd-06-danh-sach-dang-ky.svg) |
| BTC-10 | Ghi nhận check-in | Chọn sự kiện, có token QR; API xác nhận người quét và sự kiện tồn tại | Lưu `CheckIn`; trả tên/email/ghế/mã đăng ký/thời gian; lỗi token/sai sự kiện/hủy/trùng thì không lưu | [SD-07](svg/sd-07-mo-tram.svg), [SD-08](svg/sd-08-checkin.svg) |
| BTC-11 | Xem/thêm/xóa khoản chi | UI chọn sự kiện của tôi; thêm cần tiêu đề, số tiền > 0, ngày chi | Hiển thị/lưu/xóa khoản chi, tải lại báo cáo; API chưa kiểm tra quyền sở hữu | [SD-09](svg/sd-09-khoan-chi.svg) |
| BTC-12 | Xem báo cáo tham dự | UI chọn sự kiện; backend kiểm tra sự kiện tồn tại | Sức chứa, đăng ký `CONFIRMED`, đã check-in, vắng, tỷ lệ | [SD-10](svg/sd-10-bao-cao.svg) |
| BTC-13 | Xem báo cáo tài chính | Như BTC-12 | Dự toán, tổng chi, còn lại, tỷ lệ sử dụng, danh sách khoản chi | [SD-10](svg/sd-10-bao-cao.svg) |
| BTC-14 | Xem tổng hợp đánh giá | Như BTC-12 | Số đánh giá, sao trung bình, phân bố 1–5, tối đa 10 đánh giá ở phần gần đây | [SD-10](svg/sd-10-bao-cao.svg) |
| BTC-15 | Xem/sửa hồ sơ | Chỉ tài khoản từ người đăng nhập | Xem hồ sơ; sửa họ tên và số điện thoại; cập nhật tên hiển thị cục bộ | [SD-11](svg/sd-11-ho-so.svg) |
| BTC-16 | Đổi mật khẩu | Mật khẩu cũ đúng; mới ít nhất 6 ký tự sau trim; UI kiểm tra xác nhận | Lưu mật khẩu mới dạng BCrypt; sai cũ/ngắn/không khớp xác nhận thì từ chối | [SD-11](svg/sd-11-ho-so.svg) |

BTC-11 và BTC-15 là **nhóm use case** gộp các thao tác liên quan để biểu đồ tổng quan đọc được. Biểu đồ trình tự phân nhánh thao tác cụ thể. Tạo/sửa/xóa sự kiện được tách riêng vì có tiền điều kiện và hậu điều kiện khác nhau.

## 4. Đặc tả chi tiết trạm check-in

### CI-01 — Mở trạm và chọn sự kiện

- **Actor:** BTC.
- **Kích hoạt:** mở `/organizer/checkin.html`.
- **Luồng chính:** UI kiểm tra vai trò → gọi danh sách sự kiện của tôi → hiển thị danh sách → tự chọn sự kiện đầu nếu có → BTC có thể chọn lại → chọn quét camera hoặc nhập token.
- **Nhánh thay thế:** không có sự kiện thì chưa thể gửi check-in; không mở được camera thì thông báo lỗi và có thể dùng nhập token; có thể dừng camera bằng nút dừng.
- **Hậu điều kiện:** UI có sự kiện đang chọn và phương thức nhận token. Bản thân thao tác mở trạm chưa tạo bản ghi tham dự.
- **Chi tiết hiện trạng:** nút mở camera không bắt buộc chọn sự kiện trước; kiểm tra lựa chọn nằm ở bước gửi token. Danh sách chưa lọc theo trạng thái sự kiện.

### CI-02 / BTC-10 — Ghi nhận check-in

- **Actor chính:** BTC; **actor hỗ trợ:** người tham gia xuất trình QR trong phương thức camera.
- **Kích hoạt:** thư viện camera giải mã được chuỗi hoặc BTC nhập token rồi nhấn xác nhận.
- **Tiền điều kiện UI:** có sự kiện đang chọn; token thủ công không rỗng; không đang xử lý lần trước. Vai trò BTC được kiểm tra khi truy cập trang; API cho phép cả `ORGANIZER` và `ADMIN`.
- **Dữ liệu vào:** `eventId`, `qrCodeToken`; API còn có `note` tùy chọn, UI hiện không gửi ghi chú. `operatorId` lấy từ người đăng nhập, không lấy từ dữ liệu do người quét nhập.

Luồng thành công:

1. UI đặt cờ đang xử lý và gửi yêu cầu.
2. Hệ thống tìm tài khoản người quét và sự kiện.
3. Tìm đăng ký theo token sau khi bỏ khoảng trắng đầu/cuối.
4. Xác nhận đăng ký thuộc đúng sự kiện.
5. Xác nhận đăng ký chưa bị hủy.
6. Kiểm tra chưa có lượt check-in cho đăng ký.
7. Lưu lượt check-in gồm đăng ký, sự kiện, thời gian, người quét và ghi chú trong giao dịch.
8. Trả thành công cùng tên, email, mã đăng ký, ghế hoặc “Tự do”, thời gian.
9. UI hiển thị kết quả; sau 2 giây cho phép xử lý mã tiếp theo.

| Nhánh lỗi | Xử lý hiện có |
|---|---|
| Chưa chọn sự kiện / token thủ công rỗng | UI báo lỗi, không gửi API |
| Đang xử lý | UI bỏ qua lần gọi mới; đây là cờ cục bộ trên một trang |
| Người quét hoặc sự kiện không tồn tại | Service báo lỗi, không lưu |
| Token không tồn tại | Báo mã QR không hợp lệ/không tồn tại |
| Token thuộc sự kiện khác | Từ chối; không chuyển sự kiện theo token |
| Đăng ký `CANCELLED` | Từ chối vé đã hủy |
| Đã có check-in | Từ chối, kèm thời gian đã check-in |
| Camera lỗi/không được cấp quyền | Thông báo lỗi mở camera; có thể nhập token |
| API hoặc mạng báo lỗi | UI hiện thông báo lỗi; bỏ cờ đang xử lý sau 2 giây trong `finally` |

**Hậu điều kiện thành công:** có đúng một bản ghi `CheckIn` gắn với đăng ký; `Registration.status` vẫn là `CONFIRMED`. Thất bại nghiệp vụ không tạo lượt tham dự.

**Ràng buộc dữ liệu:** `CheckIn.registration` có `unique = true`, quan hệ một đăng ký có 0 hoặc 1 check-in. Kiểm tra tồn tại ở service cùng ràng buộc unique bảo vệ khỏi lưu hai bản ghi; không suy ra từ đó rằng phản hồi khi hai thiết bị quét đồng thời đã được xử lý thân thiện. Chưa chạy kiểm thử đồng thời trong lần rà soát này.

## 5. Cách đọc biểu đồ lớp phân tích

Bộ lớp được tách thành ba góc nhìn để đọc và đưa vào báo cáo:

| Góc nhìn | Nội dung | Biểu đồ |
|---|---|---|
| Trạm check-in | Nhận token, xác thực vé, liên kết người tham gia–đăng ký–ghế–check-in–người quét | [CL-01](svg/cl-01-tram-checkin.svg) |
| Sự kiện và tài khoản | Xác thực, tổng quan, sự kiện, ghế, danh sách đăng ký, hồ sơ | [CL-02](svg/cl-02-su-kien-tai-khoan.svg) |
| Khoản chi và báo cáo | Điều khiển kinh phí, tính báo cáo từ các thực thể nghiệp vụ | [CL-03](svg/cl-03-kinh-phi-bao-cao.svg) |

- `<<boundary>>`: màn hình hoặc giao tiếp thiết bị. Chỉ quản lý đầu vào, trình bày kết quả và trạng thái UI.
- `<<control>>`: điều phối một nhóm use case và các quy tắc nghiệp vụ. Đây là trách nhiệm phân tích, có thể ánh xạ sang nhiều controller/service.
- `<<entity>>`: khái niệm nghiệp vụ có dữ liệu và quan hệ. Không vẽ repository, DTO, khóa ngoại hay Spring annotation như các lớp phân tích.
- Đường nét đứt là phụ thuộc sử dụng. Đường liền giữa thực thể là liên kết có bội số; không ngụ ý cascade xóa.
- Lớp xuất hiện lại ở nhiều góc nhìn là cùng một khái niệm, không phải nhiều bảng hoặc nhiều lớp khác nhau.
- Không tạo lớp `BanToChuc` kế thừa `TaiKhoan`: triển khai hiện dùng `TaiKhoan` có `VaiTro`. Không thêm thực thể `Ve` riêng: vé hiện là dữ liệu từ `Registration` cùng QR được tạo cho hiển thị.
- Không tạo entity `BaoCao` lưu trữ: kết quả báo cáo được tính khi yêu cầu. Số lượt vắng = `max(0, đăng ký xác nhận − check-in)`, tỷ lệ tham dự lấy đăng ký xác nhận làm mẫu số; mẫu bằng 0 trả 0.
- Quan hệ ghế–đăng ký trong mô hình hiện có là tùy chọn ở cả hai phía và tối đa một; không tự sửa thành lịch sử gán ghế nhiều lần. Các quan hệ của `LuotCheckIn` được vẽ đầy đủ trong CL-01.

### Ánh xạ tên phân tích về mã nguồn

| Tên phân tích | Thành phần hiện tại |
|---|---|
| `GD_DangNhap` | `login.html`, `js/auth.js` |
| `GD_SuKien` | `organizer/index.html`, `events.html`, `event-form.html`, phần danh sách sự kiện của `event-list.html` |
| `GD_DangKy` | Modal người đăng ký trong `organizer/event-list.html` |
| `GD_TramCheckIn`, `CameraQR` | `organizer/checkin.html`, `Html5Qrcode` |
| `GD_BaoCao` | `organizer/reports.html` |
| `GD_HoSo` | `organizer/profile.html` |
| `DK_XacThuc` | `AuthController`, `AuthService`, Spring Security, JWT |
| `DK_SuKien` | `EventController`, `EventService`; lấy danh mục qua `CategoryController/Service` |
| `DK_DangKy` | `RegistrationController`, `RegistrationService` |
| `DK_CheckIn` | `CheckInController`, `CheckInService` |
| `DK_KinhPhi` | `ExpenseController`, `ExpenseService` |
| `DK_BaoCao` | `ReportController`, `ReportService`, kết hợp dữ liệu từ expense/feedback service |
| `DK_TaiKhoan` | `UserController`, `UserService` |
| `TaiKhoan`, `VaiTro`, `DanhMuc`, `SuKien`, `Ghe`, `DangKy`, `LuotCheckIn`, `KhoanChi`, `DanhGia` | `User`, `Role`, `Category`, `Event`, `Seat`, `Registration`, `CheckIn`, `Expense`, `Feedback` trong `com.qlsk.entity` |

## 6. Đề xuất hoàn thiện nghiệp vụ (chưa triển khai)

1. **Kiểm tra sở hữu tại API check-in, báo cáo và khoản chi.** Lấy người dùng từ xác thực; đối chiếu người tổ chức của sự kiện hoặc cho Admin theo chính sách riêng. Khi xóa khoản chi phải tìm sự kiện thông qua khoản chi trước khi xét quyền.
2. **Chốt cửa sổ cho phép check-in.** Cần quyết định nghiệp vụ có mở trước giờ bắt đầu hay chỉ khi đang diễn ra, có cho sự kiện đầy chỗ check-in không, và khi nào đóng. Chặn ít nhất sự kiện nháp/hủy theo chính sách đã thống nhất; áp dụng ở API và UI. Hiện chưa có chính sách này nên biểu đồ không tự gán điều kiện `ONGOING` là bắt buộc.
3. **Chốt ma trận chuyển trạng thái theo vai trò.** Nếu chỉ Admin được duyệt/mở đăng ký thì BTC không được đặt trực tiếp `OPEN_FOR_REGISTRATION` để bỏ qua duyệt. Cần xét quy tắc “không sửa sau khi có đăng ký” đối với thao tác vận hành như hủy/kết thúc; không mặc định đây đều là sửa nội dung.
4. **Thống nhất kiểm tra ngày giờ và cấu hình ghế khi tạo/sửa.** Luồng tạo hiện chưa chặn thời điểm quá khứ hay hai mốc bằng nhau; kiểm tra sơ đồ/sức chứa còn khác luồng sửa. Tài liệu phải nói rõ nếu cho thay đổi sức chứa gián tiếp bằng sinh ghế.
5. **Xử lý hai thiết bị quét cùng một vé.** Giữ unique ở CSDL và chuyển lỗi tranh chấp thành thông báo “đã check-in”, không trả lỗi lưu trữ chung. Cờ `isProcessing` không thay thế kiểm soát đồng thời phía server.
6. Nếu cần xuất PDF/Excel, khoản thu, sửa khoản chi, check-out hoặc quản lý từng máy trạm, cần đặc tả use case mới; chưa đưa các chức năng này vào sơ đồ hiện trạng.

## 7. Tệp bàn giao và kiểm chứng

- `index.html`: trang xem offline, nhúng 18 SVG; có mục lục và liên kết mở từng SVG/nguồn.
- `erd.html`, `ERD.md`: trang riêng hai ERD, giải thích mô hình và từ điển dữ liệu vật lý.
- `plantuml/*.puml`: 18 nguồn UML/ERD chỉnh sửa được.
- `svg/*.svg`: 18 ảnh vector có thể phóng to và đưa vào báo cáo.
- `png/erd-*.png`: 2 ảnh ERD để chèn trực tiếp vào tài liệu.
- `schema-snapshot.json`, `erd_diagrams.py`: metadata CSDL và bộ dựng ERD từ snapshot.
- `manifest.json`: danh mục 18 biểu đồ, liên kết và ánh xạ 16 nhóm use case.
- `build_diagrams.py`: tạo lại nguồn, render bằng PlantUML cục bộ, kiểm tra XML SVG, lỗi cú pháp và độ phủ trình tự 16/16 nhóm use case.

Trong danh sách đăng ký, thống kê của modal hiện đếm toàn bộ dữ liệu được trả về (kể cả đăng ký hủy); báo cáo tham dự lại lấy số đăng ký `CONFIRMED` làm mẫu số. Hai nơi này có thể cho số liệu khác nhau. Đây là điểm cần thống nhất thêm nếu yêu cầu các màn hình dùng cùng định nghĩa “tổng đăng ký”.

Tạo lại trên PowerShell khi có Java và PlantUML JAR:

```powershell
python .\docs\analysis\checkin-organizer\build_diagrams.py --jar "$env:TEMP\qlsk-plantuml-1.2025.2.jar"
```

Kết luận nghiệp vụ dựa trên đọc tài liệu, UI và mã nguồn; **không phải kết quả kiểm thử ứng dụng đang chạy**. Việc render/kiểm tra biểu đồ tách biệt với kiểm thử API, camera, phân quyền và tải đồng thời. Không thay đổi mã ứng dụng hoặc cơ sở dữ liệu.
