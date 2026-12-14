# Chạy lại kiểm thử QLSK

Các test bổ sung được giữ trong thư mục tài liệu, không sửa mã nguồn ứng dụng. Môi trường thực thi là H2 in-memory, không phải MySQL đang sử dụng. Kiểm thử vi phạm yêu cầu phải tiếp tục báo FAIL cho tới khi ứng dụng được sửa.

## Bộ test có sẵn

```powershell
mvn '-Dmaven.repo.local=C:\Users\Lenovo\.m2\repository' clean verify
```

Kết quả lần này: 116 ca, 100 PASS và 16 FAIL. Kết quả gốc đã sao lưu vào baseline-surefire để không bị lần chạy sau ghi đè.

## Test bổ sung

```powershell
mvn '-Dmaven.repo.local=C:\Users\Lenovo\.m2\repository' dependency:build-classpath '-Dmdep.includeScope=test' '-Dmdep.outputFile=docs/system-audit-20261107/test-classpath.txt'
$auditCp = 'D:\QLSK\target\test-classes;D:\QLSK\target\classes;' + (Get-Content docs/system-audit-20261107/test-classpath.txt -Raw).Trim()
javac --release 17 -encoding UTF-8 -cp $auditCp -d target/test-classes docs/system-audit-20261107/SystemAuditTest.java
mvn '-Dmaven.repo.local=C:\Users\Lenovo\.m2\repository' surefire:test '-Dtest=SystemAuditTest'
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
