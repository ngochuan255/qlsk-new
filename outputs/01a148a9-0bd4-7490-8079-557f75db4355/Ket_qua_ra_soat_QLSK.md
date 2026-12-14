# Kết quả rà soát và kiểm thử QLSK

Ngày 07/11/2026. Đã đọc bản `Báo Cáo Đồ Án Chuyên Ngành (4).docx` trong thư mục dự án và đối chiếu mã nguồn Spring Boot, giao diện phục vụ thực tế, schema và các kiểm thử.

Hệ thống còn **26 lỗi đã tái hiện**, trong đó **5 lỗi P0** cần xử lý trước. Đã viết **359 test case** cho **37 nhóm chức năng**, bao phủ **27 yêu cầu Bảng 1.1** và các use case phân rã. Đã chạy **311 ca: 243 PASS, 68 FAIL**; **16 BLOCKED** và **32 NOT RUN**.

68 ca FAIL gồm 66 ca liên quan 26 lỗi hệ thống, một ca khác biệt xác nhận đăng xuất D02 và một tiêu chí an toàn đề xuất I01. Đây không phải 68 lỗi độc lập. Một nghiệp vụ có thể có ca ở nhiều tầng kiểm thử.

## Phạm vi và giới hạn

Java/Spring Boot 3.2.5; H2 MODE=MySQL; Chrome headless; cổng 18080, DB tách biệt.
Chưa chạy CSDL MySQL thực, tải quy mô lớn, camera vật lý, đa trình duyệt và staging. Kết quả H2 không thay thế xác nhận ràng buộc/collation/khóa trên MySQL.

Mã nguồn ứng dụng, các test có sẵn và báo cáo nguồn được giữ nguyên theo đối chiếu SHA256 trước/sau. Toàn bộ thao tác ghi kiểm thử dùng H2 riêng; không chạy ghi lên MySQL hiện có.

KT01–KT37 là mã nhóm kiểm thử do đợt rà soát đặt, không phải số UC gốc trong báo cáo. KT14 và KT16 tương ứng UC14 và UC16 đã thống nhất. YC01–YC27 theo đúng STT Bảng 1.1.

## Kiểm tra đã thực hiện

| Phép kiểm tra | Kết quả |
|---|---|
| Bộ JUnit có sẵn | 116 ca: 100 đạt, 16 không đạt |
| Kiểm thử bổ sung theo yêu cầu | 39 ca: 14 đạt, 25 không đạt |
| Giải mã QR và thống kê sao | 3 ca: 3 đạt |
| HTTP và trình duyệt Chrome | 153 ca: 126 đạt, 27 không đạt |
| HTTP smoke bổ sung | 68 kiểm tra, 0 lỗi HTTP theo kỳ vọng |
| Frontend tĩnh | 32 khối JavaScript, 118 tham chiếu nội bộ, 0 lỗi |
| DOM mô phỏng sửa/xóa và sức chứa | 8/8 và 6/6 tình huống đạt |
| TypeScript và ESLint | Exit 0 |
| ASCII và reduced motion | 7 nhóm assertion đạt |
| Đóng gói JAR | Thành công với skipTests; full clean verify không đạt vì lỗi kiểm thử |

Smoke, lint và kiểm tra tài nguyên là phép kiểm tra hỗ trợ, không được cộng thêm vào 311 ca nghiệp vụ đã ghi kết quả.

## Thứ tự xử lý

1. Sửa quyền sở hữu API, kiểm tra tài khoản đã khóa, bootstrap Admin và các chỗ dựng HTML từ dữ liệu người dùng (B01–B06).
2. Bảo toàn lịch sử đăng ký/điểm danh, tái sử dụng ghế, giới hạn sơ đồ, vòng đời/phê duyệt và tính nhất quán báo cáo (B07–B17, B23).
3. Hoàn thiện validation, logout, upload và responsive; chốt phần còn thiếu so với báo cáo.
4. Chạy lại các ca FAIL, sau đó chạy phần NOT RUN trên MySQL/staging/camera vật lý trước nghiệm thu.

## Các lỗi đã tái hiện

### B01 P0 BTC khác check-in được sự kiện không sở hữu

- Use case: KT16.
- Mong đợi: BTC chỉ xử lý sự kiện mình quản lý.
- Thực tế: HTTP 200 và tạo CheckIn bằng tài khoản BTC khác.
- Tái hiện: Tạo sự kiện của BTC A và một vé. Dùng JWT BTC B gửi eventId và token của vé.
- Cải tiến: Kiểm tra quyền sở hữu tại dịch vụ check-in trước khi đọc vé hoặc ghi dữ liệu; giữ ngoại lệ Admin có chủ đích.
- Mã nguồn: `src/main/java/com/qlsk/service/CheckInService.java:22`.
- Test case: TC-JU-112, TC-KT16-005.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.KnownIssuesTest.xml | com.qlsk.KnownIssuesTest#organizerCannotCheckInAnotherOrganizersAttendee; live-results.json#TC-KT16-005.

### B02 P0 BTC khác thêm đọc và xóa khoản chi

- Use case: KT30;KT31;KT34.
- Mong đợi: Không đọc hoặc thay đổi kinh phí ngoài phạm vi.
- Thực tế: Các API thêm, liệt kê và xóa trả 200 cho BTC khác.
- Tái hiện: BTC A tạo khoản chi. BTC B gọi GET theo eventId, POST thêm khoản chi và DELETE theo expenseId.
- Cải tiến: Truyền actorId vào mọi thao tác kinh phí; kiểm tra chủ sự kiện cả khi truy cập theo expenseId.
- Mã nguồn: `src/main/java/com/qlsk/service/ExpenseService.java:27`.
- Test case: TC-JU-110, TC-JU-117, TC-JU-148, TC-KT30-005, TC-KT30-006, TC-KT30-007.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.KnownIssuesTest.xml | com.qlsk.KnownIssuesTest#organizerCannotChargeAnotherOrganizersEvent; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD15_otherOrganizerCannotReadExpenses; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD16_otherOrganizerCannotDeleteExpense; live-results.json#TC-KT30-005; live-results.json#TC-KT30-006; live-results.json#TC-KT30-007.

### B03 P1 BTC khác đọc được ba báo cáo sự kiện

- Use case: KT32;KT33;KT34.
- Mong đợi: Chỉ chủ sự kiện hoặc Admin xem báo cáo.
- Thực tế: Báo cáo attendance, financial và feedback đều trả 200 cho BTC khác.
- Tái hiện: Đăng nhập BTC B và đọc ba /api/reports/event/{id}/... của BTC A.
- Cải tiến: Áp dụng quyền sở hữu sự kiện cho cả ba API báo cáo.
- Mã nguồn: `src/main/java/com/qlsk/controller/ReportController.java:19`.
- Test case: TC-JU-114, TC-JU-153, TC-JU-154, TC-JU-155, TC-KT32-003, TC-KT33-003, TC-KT34-003.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.KnownIssuesTest.xml | com.qlsk.KnownIssuesTest#organizerCannotReadAnotherOrganizersReport; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD14_otherOrganizerCannotReadEventReports(String)[1]; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD14_otherOrganizerCannotReadEventReports(String)[2]; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD14_otherOrganizerCannotReadEventReports(String)[3]; live-results.json#TC-KT32-003; live-results.json#TC-KT33-003; live-results.json#TC-KT34-003.

### B04 P0 JWT cũ của tài khoản đã khóa vẫn hoạt động

- Use case: KT01;KT06;KT36.
- Mong đợi: Tài khoản bị khóa mất quyền sử dụng API ngay.
- Thực tế: Đăng nhập mới bị chặn nhưng JWT đã cấp vẫn GET profile được với HTTP 200.
- Tái hiện: Đăng nhập để lấy token. Admin khóa tài khoản. Dùng lại token gọi API.
- Cải tiến: JWT filter kiểm tra isEnabled/isAccountNonLocked trước khi tạo Authentication; quy định cơ chế thu hồi token.
- Mã nguồn: `src/main/java/com/qlsk/security/JwtAuthenticationFilter.java:37`.
- Test case: TC-JU-147, TC-KT06-003.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD01_lockedAccountExistingJwtMustBeRejected; live-results.json#TC-KT06-003.

### B05 P0 Khởi động ứng dụng đặt lại mật khẩu và mở khóa Admin

- Use case: KT01;KT06;KT36.
- Mong đợi: Giữ mật khẩu và trạng thái Admin đã thiết lập.
- Thực tế: Chạy lại DataInitializer làm mất mật khẩu Admin vừa đổi; mã còn đặt isActive=true.
- Tái hiện: Trên H2, đổi mật khẩu tài khoản admin có sẵn. Chạy lại initializer và kiểm tra BCrypt.
- Cải tiến: Chỉ tạo Admin khi chưa tồn tại; dùng cấu hình bootstrap riêng; bỏ nhánh reset mật khẩu và trạng thái mỗi lần khởi động.
- Mã nguồn: `src/main/java/com/qlsk/config/DataInitializer.java:56`.
- Test case: TC-JU-143.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD33_restartMustNotResetExistingAdminPassword.

### B06 P0 Stored XSS qua tên người tham dự tại trạm check-in

- Use case: KT09;KT16;KT36.
- Mong đợi: Dữ liệu người dùng được hiển thị như văn bản.
- Thực tế: Marker JavaScript vô hại thực thi trên phiên BTC; window.__auditXss=1 và có ảnh HTML được chèn.
- Tái hiện: Tạo người tham gia có tên chứa ảnh dữ liệu lỗi với onerror. Đăng ký vé. BTC nhập token tại trạm check-in.
- Cải tiến: Dùng textContent và tạo DOM an toàn cho tên/email/thông báo; xử lý đồng bộ toast và các bảng dùng innerHTML; cân nhắc CSP.
- Mã nguồn: `src/main/resources/static/organizer/checkin.html:146`.
- Test case: TC-KT36-017.
- Bằng chứng: live-results.json#TC-KT36-017.

### B07 P1 GET vé xóa lịch sử đăng ký và điểm danh đã hoàn tất

- Use case: KT14;KT27;KT28;KT32.
- Mong đợi: Xem vé không xóa lịch sử cần cho đánh giá và báo cáo.
- Thực tế: Registration và CheckIn bị xóa; gửi đánh giá tiếp theo bị từ chối 400 vì chưa đăng ký.
- Tái hiện: Tạo đăng ký và check-in. Đặt sự kiện COMPLETED. GET my-tickets rồi gửi đánh giá.
- Cải tiến: Tách lọc hiển thị khỏi lưu trữ; giữ nguyên lịch sử; bổ sung bộ lọc vé đã kết thúc hoặc lưu trữ mềm.
- Mã nguồn: `src/main/java/com/qlsk/service/RegistrationService.java:182`.
- Test case: TC-JU-111, TC-JU-135.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.KnownIssuesTest.xml | com.qlsk.KnownIssuesTest#readingTicketsMustPreserveCompletedAttendanceHistory; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD17_completedTicketReadMustNotBreakFeedback.

### B08 P1 Ghế đã hủy không được người khác đặt lại

- Use case: KT15;KT20.
- Mong đợi: Hủy vé giải phóng ghế cho đăng ký mới.
- Thực tế: Ghế isBooked=false nhưng POST đăng ký mới trả 400 do ràng buộc seat_id duy nhất của quan hệ OneToOne.
- Tái hiện: A đặt một ghế, hủy vé. B đặt lại đúng ghế.
- Cải tiến: Thiết kế quan hệ lịch sử ghế cho nhiều đăng ký qua thời gian; chỉ giữ một đặt chỗ đang hiệu lực bằng ràng buộc/giao dịch phù hợp. Không bỏ bảo vệ tranh chấp ghế.
- Mã nguồn: `src/main/java/com/qlsk/entity/Registration.java:33`.
- Test case: TC-JU-064, TC-KT20-004.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#cancelledSeatMustBeBookableByAnotherAttendee; live-results.json#TC-KT20-004.

### B09 P1 Bỏ qua chọn ghế khi sự kiện có sơ đồ

- Use case: KT19;KT20.
- Mong đợi: Sự kiện có sơ đồ phải nhận ghế hợp lệ khi xác nhận.
- Thực tế: POST chỉ có eventId vẫn trả 200 và cấp vé không gắn ghế.
- Tái hiện: Tạo sơ đồ ghế và mở đăng ký. Gửi POST registrations không có seatId.
- Cải tiến: Kiểm tra hasSeatMap và seatId tại server trước khi tạo đăng ký.
- Mã nguồn: `src/main/java/com/qlsk/service/RegistrationService.java:62`.
- Test case: TC-JU-068, TC-KT20-003.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#seatMapRegistrationMustSelectASeat; live-results.json#TC-KT20-003.

### B10 P1 API tạo sơ đồ nhận kích thước thiếu âm hoặc quá giới hạn

- Use case: KT10;KT21.
- Mong đợi: Kích thước nguyên dương trong giới hạn biểu mẫu 26 hàng và 30 cột.
- Thực tế: 8 biến thể null/0/-1/27 hàng/31 cột đều nhận 200.
- Tái hiện: POST hasSeatMap=true với từng bộ kích thước không hợp lệ.
- Cải tiến: Thêm validation có điều kiện cho hàng/cột và giới hạn tổng số ghế; đối chiếu giới hạn UI/API.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:68`.
- Test case: TC-JU-071, TC-JU-072, TC-JU-073, TC-JU-074, TC-JU-075, TC-JU-076, TC-JU-077, TC-JU-078.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[1]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[2]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[3]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[4]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[5]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[6]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[7]; baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#enabledSeatMapRequiresDimensionsWithinTheFormLimits(Integer, Integer)[8].

### B11 P1 Sửa kích thước sơ đồ không đồng bộ ghế thực tế

- Use case: KT11;KT21.
- Mong đợi: Số ghế, kích thước và sức chứa nhất quán.
- Thực tế: Metadata sửa thành 3 x 4 nhưng CSDL vẫn có 6 ghế.
- Tái hiện: Tạo sơ đồ 2 x 3 chưa đăng ký. PUT hasSeatMap=true, seatRows=3, seatCols=4.
- Cải tiến: Chọn rõ chính sách khóa sửa sơ đồ hoặc tái tạo nguyên tử khi chưa có lịch sử; không chỉ cập nhật metadata.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:247`.
- Test case: TC-JU-069.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.EventCapacityKnownIssuesTest.xml | com.qlsk.EventCapacityKnownIssuesTest#editingDimensionsMustKeepMetadataAndPhysicalSeatsConsistent.

### B12 P1 Sự kiện FULL không tự chuyển ONGOING

- Use case: KT22;KT36.
- Mong đợi: Đến giờ bắt đầu, FULL vẫn tiến vào giai đoạn đang diễn ra.
- Thực tế: Sau updateEventLifecycle, trạng thái vẫn FULL.
- Tái hiện: Tạo FULL, đặt now nằm giữa start và end, gọi cập nhật vòng đời.
- Cải tiến: Xử lý FULL cùng OPEN_FOR_REGISTRATION khi chuyển sang ONGOING.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:173`.
- Test case: TC-JU-116.
- Bằng chứng: baseline-surefire\TEST-com.qlsk.KnownIssuesTest.xml | com.qlsk.KnownIssuesTest#fullEventMustAdvanceToOngoing.

### B13 P1 Sự kiện bỏ lỡ thời điểm bắt đầu bị kẹt OPEN

- Use case: KT13;KT36.
- Mong đợi: Sự kiện đã qua endTime có trạng thái kết thúc phù hợp.
- Thực tế: OPEN_FOR_REGISTRATION không đổi dù thời gian kết thúc đã qua.
- Tái hiện: Đặt start/end trong quá khứ trong khi trạng thái OPEN. Chạy scheduler.
- Cải tiến: Cho phép cập nhật bù sau downtime: qua endTime chuyển thẳng COMPLETED; bổ sung kiểm tra giờ khi đăng ký.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:175`.
- Test case: TC-JU-118.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD18_missedOpenEventMustEventuallyComplete.

### B14 P1 BTC tự công bố sự kiện chưa được Admin duyệt

- Use case: KT11;KT13.
- Mong đợi: Chỉ sự kiện được duyệt mới mở đăng ký theo luồng phê duyệt.
- Thực tế: PATCH status và PUT event.status đều có thể mở DRAFT mà không có approvedBy/approvedAt.
- Tái hiện: Tạo DRAFT. Gọi PATCH status=OPEN_FOR_REGISTRATION hoặc PUT status tương tự bằng BTC.
- Cải tiến: Dùng ma trận chuyển trạng thái và điều kiện phê duyệt; tách trường status khỏi cập nhật thông tin tự do.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:118`.
- Test case: TC-JU-123, TC-JU-129, TC-KT13-003.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD09_organizerCannotPublishWithoutApproval; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD10_updateCannotBypassApproval; live-results.json#TC-KT13-003.

### B15 P2 Phê duyệt lặp không bị từ chối

- Use case: KT13.
- Mong đợi: Sự kiện đã xử lý không được duyệt lại.
- Thực tế: Lần duyệt thứ hai vẫn 200 và ghi lại thông tin phê duyệt.
- Tái hiện: Admin duyệt DRAFT rồi gọi approve lần nữa trước khi có đăng ký.
- Cải tiến: Kiểm tra trạng thái hiện hành DRAFT/chờ duyệt trong cùng giao dịch khóa.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:96`.
- Test case: TC-JU-144, TC-KT13-001.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD08_alreadyApprovedEventCannotBeApprovedAgain; live-results.json#TC-KT13-001.

### B16 P1 API công khai lộ sự kiện DRAFT

- Use case: KT17;KT18.
- Mong đợi: Bản nháp chưa công bố không nằm trong API dành cho khách.
- Thực tế: Danh sách và chi tiết công khai đều trả bản nháp.
- Tái hiện: Khách GET danh sách mặc định hoặc chi tiết theo ID của DRAFT.
- Cải tiến: Áp dụng tập trạng thái được công bố ở truy vấn và chi tiết; không chỉ lọc tại UI.
- Mã nguồn: `src/main/java/com/qlsk/repository/EventRepository.java:30`.
- Test case: TC-JU-119, TC-JU-139, TC-KT17-005, TC-KT18-003.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD11_publicListMustHideDrafts; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD12_publicDetailMustHideDrafts; live-results.json#TC-KT17-005; live-results.json#TC-KT18-003.

### B17 P2 Chi tiết sự kiện hủy không đúng luồng rẽ nhánh báo cáo

- Use case: KT18.
- Mong đợi: CANCELLED phải báo không tồn tại/đã hủy và điều hướng phù hợp.
- Thực tế: GET chi tiết CANCELLED vẫn trả 200 với dữ liệu sự kiện.
- Tái hiện: Khách mở chi tiết sự kiện CANCELLED.
- Cải tiến: Thống nhất chính sách hiển thị sự kiện hủy rồi đồng bộ API, giao diện và tài liệu.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:145`.
- Test case: TC-JU-140, TC-KT18-004.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD13_publicDetailMustRejectCancelledEvent; live-results.json#TC-KT18-004.

### B18 P2 Ngân sách âm được chấp nhận

- Use case: KT10;KT11;KT31.
- Mong đợi: Ngân sách dự kiến không âm.
- Thực tế: POST tạo và PUT sửa estimatedBudget=-1 đều trả 200.
- Tái hiện: Tạo hoặc sửa sự kiện chưa đăng ký với ngân sách âm.
- Cải tiến: Thêm DecimalMin(0) cho DTO tạo/sửa và kiểm tra dịch vụ.
- Mã nguồn: `src/main/java/com/qlsk/dto/EventDtos.java:42`.
- Test case: TC-JU-122, TC-JU-126, TC-KT10-007, TC-KT11-004.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD07_eventUpdateMustRejectNegativeBudget; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD06_eventCreationMustRejectNegativeBudget; live-results.json#TC-KT10-007; live-results.json#TC-KT11-004.

### B19 P2 Tạo sự kiện chấp nhận bắt đầu bằng kết thúc

- Use case: KT10.
- Mong đợi: endTime phải lớn hơn startTime.
- Thực tế: POST có hai thời điểm bằng nhau vẫn trả 200; đường sửa đã kiểm tra chặt hơn.
- Tái hiện: Tạo sự kiện với cùng startTime/endTime trong tương lai.
- Cải tiến: Dùng end.isAfter(start) nhất quán cho cả tạo và sửa.
- Mã nguồn: `src/main/java/com/qlsk/service/EventService.java:38`.
- Test case: TC-JU-121, TC-KT10-006.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD05_eventCreationMustRejectEqualTimes; live-results.json#TC-KT10-006.

### B20 P2 Admin tạo và sửa tài khoản với email sai định dạng

- Use case: KT04;KT05.
- Mong đợi: Email phải hợp lệ trước khi lưu.
- Thực tế: Hai test độc lập cho create/update chấp nhận not-an-email.
- Tái hiện: Admin POST tài khoản email sai, hoặc PUT email sai cho tài khoản đang có email hợp lệ.
- Cải tiến: Dùng DTO có @Email/@NotBlank với @Valid, chuẩn hóa trước kiểm tra trùng.
- Mã nguồn: `src/main/java/com/qlsk/controller/UserController.java:60`.
- Test case: TC-JU-124, TC-JU-128, TC-KT04-004, TC-KT05-002.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD02_adminCreateMustValidateEmail; TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD03_adminUpdateMustValidateEmail; live-results.json#TC-KT04-004; live-results.json#TC-KT05-002.

### B21 P2 Điện thoại hồ sơ không được kiểm tra định dạng

- Use case: KT09.
- Mong đợi: Điện thoại nhập vào có định dạng hợp lệ theo yêu cầu 3.1.
- Thực tế: Giá trị abc<test> được lưu thành công.
- Tái hiện: Người dùng PUT profile với số điện thoại chứa chữ.
- Cải tiến: Thống nhất số quốc gia/độ dài/giá trị trống và validate server; không chỉ pattern của form.
- Mã nguồn: `src/main/java/com/qlsk/service/UserService.java:54`.
- Test case: TC-JU-141, TC-KT09-004.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD04_profileMustValidatePhone; live-results.json#TC-KT09-004.

### B22 P2 Tạo danh mục tên toàn khoảng trắng

- Use case: KT35.
- Mong đợi: Tên danh mục sau trim không rỗng.
- Thực tế: POST name="   " trả 200 và tạo tên rỗng.
- Tái hiện: Admin tạo danh mục gồm ba dấu cách.
- Cải tiến: Trim rồi NotBlank trước kiểm tra trùng và lưu.
- Mã nguồn: `src/main/java/com/qlsk/service/CategoryService.java:35`.
- Test case: TC-JU-137, TC-KT35-004.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD26_categoryNameMustNotBeBlank; live-results.json#TC-KT35-004.

### B23 P1 Hủy vé bằng Admin làm tỷ lệ tham dự thành 200 phần trăm

- Use case: KT15;KT27;KT32.
- Mong đợi: Tử số và mẫu số báo cáo thuộc cùng tập đăng ký.
- Thực tế: Hai người đã check-in, Admin hủy một vé: registered=1, checkedIn=2, attendanceRate=200.
- Tái hiện: Tạo hai đăng ký và hai CheckIn. Admin hủy một đăng ký. Đọc attendance report.
- Cải tiến: Quy định hủy sau check-in và cách điều chỉnh điểm danh; dùng cùng tập dữ liệu cho numerator/denominator, giữ audit trail.
- Mã nguồn: `src/main/java/com/qlsk/service/ReportService.java:43`.
- Test case: TC-JU-138.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD19_attendanceRateMustNotExceed100AfterAdminCancellation.

### B24 P1 Đăng xuất không vô hiệu hóa JWT như báo cáo mô tả

- Use case: KT03;KT36.
- Mong đợi: Phiên bị vô hiệu hóa sau đăng xuất theo use case.
- Thực tế: UI xóa localStorage nhưng bản JWT cũ vẫn gọi profile được HTTP 200.
- Tái hiện: Sao lưu token fixture, đăng xuất qua UI, dùng token cũ gọi API.
- Cải tiến: Chốt chính sách JWT: thu hồi/token version/refresh token nếu yêu cầu logout server; cập nhật use case cho khớp kiến trúc.
- Mã nguồn: `src/main/resources/static/js/auth.js:23`.
- Test case: TC-KT03-003.
- Bằng chứng: live-results.json#TC-KT03-003.

### B25 P1 Upload chỉ tin MIME và nhận SVG không cần đăng nhập

- Use case: KT36.
- Mong đợi: Chỉ nhận tập định dạng ảnh được hỗ trợ và giới hạn vai trò phù hợp.
- Thực tế: Request ẩn danh với image/svg+xml được lưu và trả 200; đã dọn file thử. Chưa thực thi mã trong SVG.
- Tái hiện: Gửi SVG vô hại qua multipart /api/upload. Kiểm tra kết quả và xóa file fixture.
- Cải tiến: Kiểm tra chữ ký nội dung, allowlist phần mở rộng/MIME, kích thước và quyền upload; rasterize hoặc loại SVG nếu không cần.
- Mã nguồn: `src/main/java/com/qlsk/controller/FileUploadController.java:37`.
- Test case: TC-JU-130.
- Bằng chứng: TEST-com.qlsk.SystemAuditTest.xml | com.qlsk.SystemAuditTest#AUD32_authenticatedUploadMustRejectSvgActiveContent.

### B26 P2 Danh sách đã đăng ký tràn ngang trên điện thoại

- Use case: KT14;KT36.
- Mong đợi: Ở 375px, cuộn ngang nằm trong vùng bảng, không kéo giãn toàn trang.
- Thực tế: Viewport 375px nhưng document.scrollWidth=1280px; wrapperWidth=1230px.
- Tái hiện: Mở registered-events.html ở 375 x 812 và đo page/table.
- Cải tiến: Ràng buộc min-width:0 cho vùng chứa, tách cuộn bảng và xếp lại bộ lọc; kiểm tra các chiều rộng 320/375/768.
- Mã nguồn: `src/main/resources/static/registered-events.html:117`.
- Test case: TC-KT36-014, TC-KT36-018.
- Bằng chứng: live-results.json#TC-KT36-014; live-results.json#TC-KT36-018.

## Phần chức năng còn thiếu

### G01 Chưa có tạo/gửi thông báo

Không tìm thấy entity, repository, controller, bảng hoặc UI thông báo.
Triển khai lưu trữ, phân quyền, tập người nhận, idempotency và trạng thái gửi; hoặc thu hẹp phạm vi báo cáo.
Nguồn: Bảng 1.1 YC16. Nhóm: KT24.

### G02 Chưa có nhận và đọc thông báo

Chưa có hộp thông báo, danh sách cá nhân hay trạng thái đã đọc.
Bổ sung sau G01 và kiểm tra chống đọc thông báo người khác.
Nguồn: Bảng 1.1 YC17. Nhóm: KT25.

### G03 Chưa có phân công công việc

Chưa có Task/Assignment, API hoặc màn hình tiến độ.
Chốt đây là phạm vi cần hoàn thành hay hướng phát triển; đồng bộ mục tiêu với schema và sản phẩm.
Nguồn: Mục tiêu và giải pháp chương 1. Nhóm: KT37.

### G04 Chọn ghế sau đăng ký khác cách triển khai

Tài liệu yêu cầu đã có đăng ký; hiện seatId chỉ đi cùng POST tạo đăng ký, không có thao tác đổi ghế.
Chọn một luồng chính thức: ghế là một phần đăng ký mới, hoặc bổ sung giao dịch chọn/đổi ghế sau đăng ký.
Nguồn: Use case Chọn chỗ ngồi. Nhóm: KT20.

### G05 Chưa có timeout theo thời gian không hoạt động

JWT có exp tuyệt đối 24 giờ; không theo dõi last activity.
Quy định timeout nhàn rỗi và cơ chế thực hiện hoặc sửa yêu cầu cho đúng phiên JWT hiện tại.
Nguồn: Yêu cầu phi chức năng. Nhóm: KT01;KT03;KT36.

## Cải tiến đề xuất

### I01 P1 Bảo vệ Admin cuối cùng và tự hạ quyền

Test an toàn đề xuất AUD28 thất bại: Admin tự đổi thành ATTENDEE được. Báo cáo chưa định nghĩa quy tắc này.
Chặn tự hạ quyền hoặc đảm bảo luôn còn ít nhất một Admin hoạt động; bổ sung test chấp nhận.

### I02 P1 Giới hạn thời gian và trạng thái check-in

Dịch vụ hiện kiểm tra vé/sự kiện tương ứng nhưng chưa có cửa sổ thời gian hoặc gate trạng thái sự kiện.
Chốt cho phép check-in sớm/muộn bao lâu; xử lý DRAFT/CANCELLED/COMPLETED và bổ sung validation.

### I03 P2 Sinh mã đăng ký không lặp theo đồng hồ

registrationCode dùng currentTimeMillis modulo 1000000. Rủi ro lặp theo chu kỳ được nhận diện từ mã nguồn; chưa chạy phép thử dài hạn.
Dùng ID/sequence/UUID hoặc bộ sinh có retry và ràng buộc duy nhất.

### I04 P2 Phân trang và giảm truy vấn lặp

Nhiều API trả findAll; chuyển từng vé gọi truy vấn check-in và sinh QR. Chưa đo tải dữ liệu lớn.
Phân trang phía server, DTO query/join, cache ảnh QR phù hợp; đo truy vấn và p95 trước/sau.

### I05 P2 Chuẩn hóa lỗi xác thực và validation

API chưa đăng nhập thường 403; apiCall chỉ tự chuyển đăng nhập khi 401; nhiều RuntimeException đều quy về 400.
Phân biệt 401/403/404/409/5xx, trả mã lỗi nghiệp vụ ổn định và không đưa SQL/stacktrace vào phản hồi.

### I06 P2 Kiểm thử MySQL tải và camera thật

Đợt này dùng H2, Chrome headless và các request đồng thời quy mô nhỏ. Chưa xác minh vận hành MySQL/thiết bị thật/SLA.
Chạy các ca NOT RUN trong staging riêng rồi đối chiếu mục tiêu 1–2s và 2–3s.

### I07 P2 Audit log cho thao tác quan trọng

Mô hình có người tạo/duyệt/quét nhưng chưa có nhật ký mọi lần thay đổi quyền, hủy, xóa chi.
Lưu ai làm gì, thời gian, trước/sau, lý do và correlation ID; có chính sách giữ lịch sử.

### I08 P2 Đưa thư viện camera và biểu tượng về bản triển khai ổn định

Trang hiện phụ thuộc một số script/CSS CDN; camera thật cần quyền và HTTPS phù hợp.
Cố định phiên bản, tự phục vụ tài nguyên cần thiết hoặc dùng SRI; có xử lý khi thư viện không tải được.

## Điểm cần sửa trong báo cáo

- **D01 Tên bảng UC14 bị sao chép nhầm** (Bảng mô tả Use case xem sự kiện đã đăng ký): Tên use case ghi Tìm kiếm sự kiện, trong khi mô tả là xem vé và QR. Đổi tên thành Xem sự kiện đã đăng ký và mã QR; giữ mã UC14 thống nhất.
- **D02 Luồng đăng xuất chưa khớp giao diện và JWT** (Use case Đăng xuất): Tài liệu có xác nhận và yêu cầu hủy HTTP Session/cookie; UI không có xác nhận và server dùng JWT stateless. Chốt hành vi xác nhận; mô tả JWT/localStorage và cơ chế thu hồi đúng với B24.
- **D03 Kiến trúc Thymeleaf không đúng mã hiện tại** (Yêu cầu phần mềm; Bảng 3.2; luồng xử lý): Mã triển khai dùng trang HTML tĩnh, REST JSON và một phần React; pom không có starter-thymeleaf. Sửa mô tả thành Spring Boot REST + HTML/JavaScript/React và cập nhật sơ đồ kiến trúc.
- **D04 Phạm vi thông báo và nhiệm vụ chưa được đánh dấu** (Chương 1; Bảng 1.1 YC16–17): Mục tiêu nêu có chức năng, nhưng schema và sản phẩm chưa có. Gắn trạng thái chưa triển khai/hướng phát triển hoặc hoàn thành G01–G03.
- **D05 Chọn ghế có tiền điều kiện khác luồng đăng ký** (Use case Chọn chỗ ngồi và Đăng ký sự kiện): Một use case đòi có đăng ký sẵn; mã chỉ chọn ghế khi tạo đăng ký. Đồng bộ với quyết định G04 và cập nhật include/extend theo tình huống có sơ đồ.
- **D06 Điều kiện đánh giá thiếu thời điểm kết thúc** (Tiền điều kiện Use case Đánh giá sự kiện): Nêu đăng nhập và check-in; dịch vụ còn yêu cầu đã hết endTime hoặc COMPLETED. Bổ sung thời điểm sự kiện và giữ riêng quy tắc không xóa lịch sử trong UC14.
- **D07 Một số sơ đồ use case chưa thể hiện ranh giới và ký pháp rõ** (Biểu đồ tổng quát và phân rã): Có chữ a/ExtensionPoint mặc định; các liên kết phân rã nhiều nơi dùng đường thường; thiếu ranh giới hệ thống. Chuẩn hóa actor, boundary, tên UC và quan hệ include/extend có điều kiện; bỏ nhãn công cụ mặc định.
- **D08 Lỗi trình bày và chính tả** (Bìa và mô tả quan hệ CSDL): Năm ghi 20226; câu quy trình nêu 3 giai đoạn rồi liệt kê 4; on delete casadae. Sửa thành 2026, 4 giai đoạn và ON DELETE CASCADE; rà soát danh mục hình/bảng và đánh số UC.

## Độ bao phủ chức năng

| Mã nhóm | Chức năng | Yêu cầu | PASS | FAIL | NOT RUN | BLOCKED |
|---|---|---|---:|---:|---:|---:|
| KT01 | Đăng nhập | YC01 | 12 | 0 | 0 | 0 |
| KT02 | Đăng ký tài khoản | YC02 | 13 | 0 | 0 | 0 |
| KT03 | Đăng xuất | UC chi tiết | 1 | 2 | 0 | 0 |
| KT04 | Xem và thêm tài khoản | YC03 | 4 | 2 | 1 | 0 |
| KT05 | Sửa tài khoản | YC03 | 2 | 2 | 0 | 0 |
| KT06 | Khóa và mở tài khoản | YC03 | 3 | 2 | 0 | 0 |
| KT07 | Phân quyền tài khoản | YC03 | 2 | 1 | 1 | 0 |
| KT08 | Xóa tài khoản | YC03 | 4 | 0 | 0 | 0 |
| KT09 | Thông tin cá nhân và mật khẩu | YC04 | 6 | 2 | 1 | 0 |
| KT10 | Tạo sự kiện | YC05;YC06 | 15 | 4 | 0 | 0 |
| KT11 | Sửa sự kiện | YC06 | 25 | 2 | 0 | 0 |
| KT12 | Xóa sự kiện | YC06 | 14 | 0 | 0 | 0 |
| KT13 | Phê duyệt và công bố | YC07 | 5 | 5 | 1 | 0 |
| KT14 | Xem sự kiện đã đăng ký và QR (UC14) | YC18;UC14 | 7 | 1 | 2 | 0 |
| KT15 | Hủy đăng ký | YC14 | 4 | 0 | 1 | 0 |
| KT16 | Check-in bằng QR (UC16) | YC19;UC16 | 20 | 2 | 5 | 0 |
| KT17 | Danh sách và tìm kiếm sự kiện | YC08 | 5 | 2 | 1 | 0 |
| KT18 | Xem chi tiết sự kiện | YC09 | 2 | 4 | 1 | 0 |
| KT19 | Đăng ký tham gia sự kiện | YC10 | 8 | 0 | 0 | 0 |
| KT20 | Chọn chỗ ngồi | YC11 | 4 | 4 | 1 | 1 |
| KT21 | Thiết lập sơ đồ ghế | YC12 | 6 | 9 | 0 | 0 |
| KT22 | Giới hạn số người tham gia | YC13 | 10 | 0 | 1 | 0 |
| KT23 | Quản lý danh sách đăng ký | YC15 | 4 | 0 | 0 | 0 |
| KT24 | Tạo và gửi thông báo | YC16 | 0 | 0 | 0 | 6 |
| KT25 | Nhận thông báo | YC17 | 0 | 0 | 0 | 4 |
| KT26 | Tạo và kiểm tra mã QR | YC18 | 3 | 0 | 1 | 0 |
| KT27 | Theo dõi đã và chưa điểm danh | YC20 | 1 | 0 | 1 | 0 |
| KT28 | Đánh giá sự kiện | YC21 | 7 | 1 | 0 | 0 |
| KT29 | Xem phản hồi và nhận xét | YC22 | 1 | 0 | 1 | 0 |
| KT30 | Thêm xem và xóa khoản chi | YC23 | 5 | 6 | 1 | 0 |
| KT31 | Tính tổng chi và ngân sách còn lại | YC24 | 3 | 0 | 0 | 0 |
| KT32 | Báo cáo tham dự | YC25 | 3 | 3 | 1 | 0 |
| KT33 | Báo cáo đánh giá | YC26 | 3 | 2 | 0 | 0 |
| KT34 | Báo cáo kinh phí | YC27 | 2 | 3 | 0 | 0 |
| KT35 | Thêm sửa và xóa danh mục | Phân rã | 8 | 2 | 1 | 0 |
| KT36 | Bảo mật vòng đời và giao diện | Phi chức năng | 31 | 7 | 10 | 1 |
| KT37 | Phân công và theo dõi công việc | Phạm vi | 0 | 0 | 0 | 4 |

## Đo thời gian phản hồi cục bộ

- Chi tiết: 10 mẫu tuần tự, p50=12ms, p95 quan sát=19ms.
- Sơ đồ ghế: 10 mẫu tuần tự, p50=9ms, p95 quan sát=34ms.

Các mẫu nhỏ trên dịch vụ H2 đã ấm chỉ phản ánh môi trường cục bộ; chưa kết luận đạt SLA 1–2s hoặc 2–3s khi nhiều người dùng.

## Tệp và cách chạy lại

- Excel: `Bo_test_case_va_ra_soat_QLSK.xlsx` cùng thư mục báo cáo này.
- Kết quả gốc, mã test bổ sung và hướng dẫn: `docs/system-audit-20261107` trong dự án.
- Các ca BLOCKED không được ghi PASS. Các ca NOT RUN cần được thực hiện sau khi chuẩn bị đúng môi trường. Chưa áp dụng sửa lỗi ứng dụng trong đợt này.