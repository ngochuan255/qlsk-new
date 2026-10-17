"""Build the QLSK analysis diagrams locally; no application code is changed.

Usage: python build_diagrams.py --jar C:/path/to/plantuml.jar
PlantUML 1.2025.2, Java 17+, and its bundled layout engine are sufficient.
"""
from pathlib import Path
import argparse
import html
import json
import re
import subprocess
import xml.etree.ElementTree as ET
import sys
sys.dont_write_bytecode = True
from erd_diagrams import add_erd_diagrams

ROOT = Path(__file__).resolve().parent
DIAGRAMS = {}


def diagram(name, title, group, cases, body):
    DIAGRAMS[name] = dict(title=title, group=group, cases=cases, body=body)


diagram('uc-01-ban-to-chuc', 'Use case của Ban tổ chức', 'Use case', [], r'''
left to right direction
actor "Ban tổ chức" as BTC
actor "Quản trị viên" as Admin
rectangle "QLSK — phạm vi Ban tổ chức" {
  usecase "BTC-01 Đăng nhập" as U1
  usecase "BTC-02 Đăng xuất" as U2
  usecase "BTC-03 Xem tổng quan" as U3
  usecase "BTC-04 Xem / lọc sự kiện của tôi" as U4
  usecase "BTC-05 Tạo sự kiện" as U5
  usecase "Sinh sơ đồ ghế" as Seats
  usecase "BTC-06 Sửa sự kiện" as U6
  usecase "BTC-07 Xóa sự kiện" as U7
  usecase "BTC-08 Đổi trạng thái" as U8
  usecase "BTC-09 Xem danh sách đăng ký" as U9
  usecase "BTC-10 Ghi nhận check-in" as U10
  usecase "BTC-11 Xem / thêm / xóa khoản chi" as U11
  usecase "BTC-12 Xem báo cáo tham dự" as U12
  usecase "BTC-13 Xem báo cáo tài chính" as U13
  usecase "BTC-14 Xem tổng hợp đánh giá" as U14
  usecase "BTC-15 Xem / sửa hồ sơ" as U15
  usecase "BTC-16 Đổi mật khẩu" as U16
  usecase "Phê duyệt sự kiện\n(ngoài phạm vi BTC)" as Approve
}
BTC -- U1
BTC -- U2
BTC -- U3
BTC -- U4
BTC -- U5
BTC -- U6
BTC -- U7
BTC -- U8
BTC -- U9
BTC -- U10
BTC -- U11
BTC -- U12
BTC -- U13
BTC -- U14
BTC -- U15
BTC -- U16
Seats ..> U5 : <<extend>>\n[bật sơ đồ ghế, hàng/cột > 0]
Admin -- Approve
note bottom of U8
Hiện API cho BTC gán trạng thái trước khi
bắt đầu, nếu chưa có lịch sử đăng ký.
Chưa bảo đảm BTC không tự mở đăng ký.
end note
note bottom of U1
Đăng nhập là tiền điều kiện của các UC được bảo vệ;
không vẽ <<include>> đăng nhập vào từng UC.
end note
''')

diagram('uc-02-tram-checkin', 'Use case của trạm check-in', 'Use case', ['BTC-10'], r'''
left to right direction
actor "Ban tổ chức\n(người vận hành)" as BTC
actor "Người tham gia\n(xuất trình vé)" as Guest
rectangle "QLSK — trạm check-in" {
  usecase "CI-01 Mở trạm / chọn sự kiện" as Select
  usecase "BTC-10 / CI-02\nGhi nhận check-in" as CI
  usecase "Check-in bằng camera QR" as QR
  usecase "Check-in bằng token thủ công" as Manual
  usecase "Xác thực vé\nđúng sự kiện, chưa hủy, chưa check-in" as Verify
  usecase "Lưu lượt check-in" as Save
  usecase "Trả kết quả" as Result
}
BTC -- Select
BTC -- QR
BTC -- Manual
Guest -- QR
QR -|> CI
Manual -|> CI
CI ..> Verify : <<include>>
CI ..> Save : <<include>>
CI ..> Result : <<include>>
note bottom of CI
Hai phương thức dùng chung một luồng xử lý.
Nếu xác thực thất bại, kết thúc trước bước lưu.
Chọn sự kiện là tiền điều kiện khi gửi mã.
end note
note bottom of Manual
Nhập qrCodeToken; không tra theo registrationCode.
Camera là thiết bị của giao diện, không là actor nghiệp vụ.
Trạm check-in là một boundary của QLSK.
end note
''')

diagram('sd-01-xac-thuc', 'Đăng nhập và đăng xuất', 'Trình tự', ['BTC-01', 'BTC-02'], r'''
actor "Ban tổ chức" as A
boundary "GD_DangNhap" as B
control "DK_XacThuc" as C
entity "TaiKhoan" as U
A -> B : nhập tên/email và mật khẩu
B -> C : dangNhap(thongTin)
C -> U : xác thực thông tin và trạng thái hoạt động
U --> C : kết quả và vai trò
alt thông tin sai hoặc tài khoản bị khóa
  C --> B : từ chối đăng nhập
  B --> A : hiển thị lỗi
else hợp lệ
  C -> C : tạo JWT
  C --> B : JWT + thông tin + vai trò
  B -> B : lưu token/user vào localStorage
  B --> A : mở kênh phù hợp vai trò
end
opt BTC chọn đăng xuất sau khi đăng nhập
  A -> B : đăng xuất
  B -> B : xóa token/user trong localStorage
  B --> A : chuyển về trang đăng nhập
end
note over B,C
Đăng xuất hiện không gọi API thu hồi JWT.
Các SD tiếp theo giả định JWT và vai trò đã được kiểm tra.
end note
''')

diagram('sd-02-danh-sach', 'Xem tổng quan và danh sách sự kiện', 'Trình tự', ['BTC-03', 'BTC-04'], r'''
actor "Ban tổ chức" as A
boundary "GD_SuKien" as B
control "DK_SuKien" as C
entity "SuKien" as E
A -> B : mở tổng quan / danh sách sự kiện
B -> C : laySuKienCuaToi(actorId)
C -> E : tìm sự kiện theo người tổ chức
E --> C : danh sách + số đăng ký + quyền sửa/xóa
C --> B : dữ liệu sự kiện
alt tổng quan
  B -> B : đếm sự kiện, cộng số đăng ký
  B --> A : hiển thị các chỉ số
else danh sách
  B --> A : hiển thị danh sách
  opt tìm kiếm / lọc trạng thái
    A -> B : nhập từ khóa / chọn trạng thái
    B -> B : lọc dữ liệu đã tải tại trình duyệt
    B --> A : danh sách sau lọc
  end
end
note over B,E : Danh sách rỗng được hiển thị như trạng thái không có dữ liệu.
''')

diagram('sd-03-tao-su-kien', 'Tạo sự kiện và sinh sơ đồ ghế', 'Trình tự', ['BTC-05'], r'''
actor "Ban tổ chức" as A
boundary "GD_SuKien" as B
control "DK_SuKien" as C
entity "DanhMuc" as D
entity "SuKien" as E
entity "Ghe" as G
A -> B : mở biểu mẫu tạo
B -> C : layDanhMuc()
C -> D : lấy danh mục
D --> C : danh sách
C --> B : danh sách danh mục
A -> B : nhập dữ liệu, tùy chọn sơ đồ ghế
B -> C : taoSuKien(actorId, duLieu)
C -> C : kiểm tra dữ liệu bắt buộc, sức chứa >= 1
C -> D : kiểm tra danh mục tồn tại
alt dữ liệu lỗi / danh mục không tồn tại / kết thúc trước bắt đầu
  C --> B : từ chối, không lưu
  B --> A : hiển thị lỗi
else hợp lệ theo kiểm tra hiện có
  group một giao dịch
    C -> E : tạo sự kiện DRAFT, gán người tổ chức
    opt bật sơ đồ ghế và số hàng/cột > 0
      C -> G : sinh hàng × cột ghế, chưa đặt
      C -> E : đồng bộ sức chứa = số ghế
    end
  end
  C --> B : sự kiện vừa tạo
  B --> A : thông báo thành công
end
note over C,E
Hiện create chưa bắt buộc bắt đầu ở tương lai;
so sánh end < start nên end = start chưa bị chặn.
Duyệt do Admin thực hiện ở use case khác.
end note
''')

diagram('sd-04-sua-trang-thai', 'Sửa sự kiện hoặc đổi trạng thái', 'Trình tự', ['BTC-06', 'BTC-08'], r'''
actor "Ban tổ chức" as A
boundary "GD_SuKien" as B
control "DK_SuKien" as C
entity "SuKien" as E
entity "DangKy" as R
A -> B : sửa thông tin / chọn trạng thái mới
B -> C : capNhat(actorId, eventId, duLieu)
C -> E : lấy và khóa sự kiện
C -> C : kiểm tra chủ sở hữu (hoặc Admin)
C -> R : kiểm tra có bất kỳ đăng ký nào
R --> C : có / không
C -> E : kiểm tra thời gian, trạng thái, cờ lịch sử
alt không sở hữu / đã bắt đầu / ONGOING / COMPLETED / có lịch sử
  C --> B : từ chối cập nhật
else được phép thay đổi
  alt PUT sửa thông tin
    C -> C : cấm gửi maxAttendees; start > now; end > start
    alt dữ liệu không hợp lệ
      C --> B : trả lỗi, không lưu
    else dữ liệu hợp lệ
      C -> E : cập nhật các trường được cung cấp
      opt bật sơ đồ, chưa có ghế, hàng/cột > 0
        C -> C : sinh ghế và đồng bộ sức chứa
      end
      C -> E : lưu thay đổi
      C --> B : sự kiện mới
    end
  else PATCH chỉ đổi trạng thái
    C -> E : gán trạng thái enum và lưu
    C --> B : sự kiện mới
  end
end
B --> A : hiển thị kết quả
note over B,E
UI hiện đổi trạng thái trong form PUT;
PATCH cũng tồn tại ở API. Chưa có ma trận chuyển trạng thái.
Không sửa trực tiếp sức chứa; nhánh sinh ghế vẫn có thể đồng bộ lại nó.
end note
''')

diagram('sd-05-xoa-su-kien', 'Xóa sự kiện', 'Trình tự', ['BTC-07'], r'''
actor "Ban tổ chức" as A
boundary "GD_SuKien" as B
control "DK_SuKien" as C
entity "SuKien" as E
entity "DangKy" as R
A -> B : chọn xóa sự kiện
B --> A : yêu cầu xác nhận xóa
alt hủy xác nhận
  A -> B : hủy thao tác
else xác nhận
  A -> B : đồng ý xóa
  B -> C : xoaSuKien(actorId, eventId)
  C -> E : khóa và làm mới sự kiện
  C -> C : kiểm tra chủ sở hữu (hoặc Admin)
  C -> R : kiểm tra cả đăng ký đã hủy
  C -> E : kiểm tra chưa bắt đầu, chưa có lịch sử
  alt bị chặn
    C --> B : từ chối, giữ nguyên dữ liệu
  else được phép
    group một giao dịch
      C -> C : xóa dữ liệu phụ thuộc theo thứ tự FK
      C -> E : xóa sự kiện
    end
    C --> B : xóa thành công
    B -> B : tải lại danh sách
  end
  B --> A : kết quả
end
''')

diagram('sd-06-danh-sach-dang-ky', 'Xem và lọc danh sách đăng ký', 'Trình tự', ['BTC-09'], r'''
actor "Ban tổ chức" as A
boundary "GD_DangKy" as B
control "DK_DangKy" as C
entity "SuKien" as E
entity "DangKy" as R
entity "LuotCheckIn" as I
A -> B : chọn danh sách người đăng ký của sự kiện
B -> C : layDangKy(actorId, eventId)
C -> E : tìm và kiểm tra người tổ chức
alt không phải sự kiện của BTC
  C --> B : từ chối truy cập
else đúng chủ sở hữu
  C -> R : lấy tất cả đăng ký, kể cả đã hủy
  R --> C : đăng ký + người tham gia + ghế
  loop mỗi đăng ký
    C -> I : tra trạng thái / thời điểm check-in
    I --> C : có / chưa có lượt check-in
  end
  C --> B : danh sách vé và trạng thái
  B --> A : bảng + thống kê
  opt lọc đã/chưa check-in / tìm người tham gia
    A -> B : chọn bộ lọc / từ khóa
    B -> B : lọc dữ liệu tại trình duyệt
    B --> A : danh sách sau lọc
  end
end
''')

diagram('sd-07-mo-tram', 'Mở trạm và vận hành camera', 'Trình tự', ['BTC-10'], r'''
actor "Ban tổ chức" as A
boundary "GD_TramCheckIn" as B
control "DK_SuKien" as C
entity "SuKien" as E
boundary "Camera / Html5Qrcode" as Cam
A -> B : mở trạm
B -> C : laySuKienCuaToi(actorId)
C -> E : lấy sự kiện của BTC
E --> C : danh sách
C --> B : danh sách
B -> B : tự chọn phần tử đầu nếu có
B --> A : cho phép chọn lại sự kiện
alt danh sách rỗng
  B --> A : chưa có sự kiện để check-in
else có sự kiện
  A -> B : chọn sự kiện
  alt quét QR
    A -> B : bật camera
    B -> Cam : yêu cầu mở camera sau
    alt không có camera / bị từ chối quyền
      Cam --> B : lỗi mở camera
      B --> A : thông báo; có thể nhập token thủ công
    else camera hoạt động
      Cam --> B : callback token đã giải mã
      ref over B : SD-08: xử lý token
      opt dừng camera
        A -> B : dừng
        B -> Cam : stop()
      end
    end
  else nhập thủ công
    A -> B : nhập token QR
    ref over B : SD-08: xử lý token
  end
end
note over B,C
UI hiện tải mọi trạng thái, chưa lọc sự kiện được check-in.
Chưa chọn sự kiện thì processCheckInToken từ chối gửi mã;
startScanner hiện vẫn cho bật camera trước khi chọn.
end note
''')

diagram('sd-08-checkin', 'Xác thực vé và ghi nhận check-in', 'Trình tự', ['BTC-10'], r'''
actor "Ban tổ chức" as A
boundary "GD_TramCheckIn" as B
control "DK_CheckIn" as C
entity "TaiKhoan / SuKien" as E
entity "DangKy" as R
entity "LuotCheckIn" as I
A -> B : quét QR hoặc nhập qrCodeToken
alt chưa chọn sự kiện / token thủ công trống / đang xử lý
  B --> A : báo thiếu dữ liệu hoặc bỏ qua lần gọi lặp
else có thể gửi
  B -> B : isProcessing = true
  B -> C : checkIn(actorId, eventId, token)
  C -> E : tìm người quét và sự kiện
  break không tìm thấy người quét / sự kiện
    C --> B : lỗi; không ghi nhận
    B --> A : hiển thị lỗi
    B -> B : sau 2 giây bỏ cờ isProcessing (finally)
  end
  C -> R : tìm đăng ký theo token.trim()
  R --> C : đăng ký hoặc không tìm thấy
  break không tìm thấy / sai sự kiện / đăng ký CANCELLED
    C --> B : lỗi vé; không ghi nhận
    B --> A : hiển thị lý do
    B -> B : sau 2 giây bỏ cờ isProcessing (finally)
  end
  C -> I : đã có check-in của đăng ký?
  I --> C : có / chưa
  alt đã check-in
    C -> I : lấy thời gian check-in cũ
    I --> C : thời gian
    C --> B : từ chối check-in trùng + thời gian cũ
  else chưa check-in
    group một giao dịch
      C -> I : tạo và lưu (đăng ký, sự kiện, người quét, thời gian, ghi chú)
    end
    I --> C : lượt check-in mới
    C --> B : thành công + tên/email + mã ĐK + ghế + thời gian
  end
  B --> A : hiển thị kết quả
  B -> B : sau 2 giây bỏ cờ isProcessing (kể cả lỗi)
end
note over C,I
HIỆN TRẠNG: chưa kiểm tra chủ sở hữu sự kiện, trạng thái/thời gian.
Không đổi DangKy.status thành CHECKED_IN; dùng sự tồn tại của LuotCheckIn.
UNIQUE registration_id ngăn hai bản ghi; xử lý lỗi tranh chấp chưa chuyên biệt.
end note
''')

diagram('sd-09-khoan-chi', 'Xem, thêm và xóa khoản chi', 'Trình tự', ['BTC-11'], r'''
actor "Ban tổ chức" as A
boundary "GD_BaoCao" as B
control "DK_KinhPhi" as C
control "DK_BaoCao" as D
entity "SuKien / TaiKhoan" as E
entity "KhoanChi" as X
A -> B : mở chi tiết chi tiêu của sự kiện
B -> D : layBaoCaoTaiChinh(eventId)
D -> C : layKhoanChi(eventId)
C -> X : tìm khoản chi theo sự kiện
X --> C : danh sách
C --> D : danh sách chi tiêu
D --> B : báo cáo tài chính có danh sách khoản chi
B --> A : hiển thị
alt thêm khoản chi
  A -> B : nhập tiêu đề, số tiền, ngày chi, ghi chú
  B -> C : themKhoanChi(actorId, duLieu)
  alt thiếu dữ liệu / số tiền <= 0
    C --> B : từ chối dữ liệu
  else dữ liệu hợp lệ
    C -> E : tìm sự kiện và người tạo
    alt không tìm thấy
      C --> B : trả lỗi
    else tồn tại
      C -> X : lưu khoản chi
      C --> B : khoản chi mới
    end
  end
else xóa khoản chi
  A -> B : chọn xóa và xác nhận
  B -> C : xoaKhoanChi(expenseId)
  C -> X : xóa theo ID
  C --> B : kết quả xóa
end
opt thao tác thành công
  B -> B : tải lại báo cáo của sự kiện
end
B --> A : hiển thị kết quả
note over C,X
HIỆN TRẠNG: API chưa kiểm tra quyền sở hữu ở xem/thêm/xóa.
Chưa có sửa khoản chi hoặc ghi nhận khoản thu.
UI lấy danh sách chi qua báo cáo tài chính;
API GET danh sách khoản chi riêng cũng tồn tại.
end note
''')

diagram('sd-10-bao-cao', 'Xem ba báo cáo của sự kiện', 'Trình tự', ['BTC-12', 'BTC-13', 'BTC-14'], r'''
actor "Ban tổ chức" as A
boundary "GD_BaoCao" as B
control "DK_BaoCao" as C
entity "SuKien" as E
entity "DangKy / LuotCheckIn" as R
entity "KhoanChi" as X
entity "DanhGia" as F
A -> B : chọn sự kiện từ danh sách của tôi
loop lần lượt: tham dự, tài chính, đánh giá
  B -> C : layBaoCao(eventId, loai)
  C -> E : tìm sự kiện
  alt không tồn tại
    C --> B : báo lỗi
  else tồn tại
    alt báo cáo tham dự
      C -> R : đếm đăng ký CONFIRMED và lượt check-in
      R --> C : số đăng ký, số tham dự
      C -> C : vắng = max(0, đăng ký - tham dự)\ntỷ lệ = tham dự / đăng ký × 100; mẫu 0 => 0
    else báo cáo tài chính
      C -> E : lấy dự toán
      C -> X : tổng chi và danh sách khoản chi
      X --> C : tổng chi, danh sách
      C -> C : còn lại = dự toán - tổng chi\ntỷ lệ dùng = tổng chi / dự toán × 100; dự toán 0 => 0
    else tổng hợp đánh giá
      C -> F : lấy số lượng, trung bình sao, phân bố 1..5, danh sách
      F --> C : dữ liệu đánh giá
      C -> C : lấy tối đa 10 đánh giá cho phần gần đây
    end
    C --> B : dữ liệu báo cáo
    B --> A : cập nhật bảng / số liệu / biểu đồ
  end
end
note over B,F
UI đang gọi lần lượt, không phải luồng đẩy WebSocket.
API báo cáo hiện kiểm tra vai trò, chưa kiểm tra chủ sở hữu.
Chưa có chức năng xuất PDF/Excel/CSV.
end note
''')

diagram('sd-11-ho-so', 'Xem, sửa hồ sơ và đổi mật khẩu', 'Trình tự', ['BTC-15', 'BTC-16'], r'''
actor "Ban tổ chức" as A
boundary "GD_HoSo" as B
control "DK_TaiKhoan" as C
entity "TaiKhoan" as U
A -> B : mở hồ sơ
B -> C : layHoSo(actorId)
C -> U : tìm tài khoản theo người đăng nhập
U --> C : hồ sơ
C --> B : thông tin công khai, không trả mật khẩu
B --> A : hiển thị hồ sơ
alt sửa họ tên / điện thoại
  A -> B : nhập thông tin và lưu
  B -> C : capNhatHoSo(actorId, duLieu)
  C -> U : cập nhật họ tên / điện thoại và lưu
  C --> B : hồ sơ mới
  B -> B : cập nhật thông tin user trong localStorage
else đổi mật khẩu
  A -> B : mật khẩu cũ, mới, xác nhận
  B -> B : kiểm tra khớp xác nhận và ít nhất 6 ký tự
  alt UI không hợp lệ
    B --> A : báo lỗi, không gửi
  else UI hợp lệ
    B -> C : doiMatKhau(actorId, matKhauCu, matKhauMoi)
    C -> U : đối chiếu hash mật khẩu cũ
    alt sai mật khẩu cũ / mật khẩu mới dưới 6 ký tự sau trim
      C --> B : từ chối
    else hợp lệ
      C -> C : BCrypt mật khẩu mới
      C -> U : lưu hash mới
      C --> B : thành công
    end
  end
end
B --> A : hiển thị kết quả
note over B,C : Sửa hồ sơ và đổi mật khẩu dùng chung PUT /api/users/profile.
''')

diagram('cl-01-tram-checkin', 'Lớp phân tích — trạm check-in', 'Lớp phân tích', ['BTC-10'], r'''
top to bottom direction
class GD_TramCheckIn <<boundary>> {
  suKienDangChon
  dangXuLy
  +chonSuKien()
  +batCamera()
  +dungCamera()
  +nhapToken()
  +hienThiKetQua()
}
class CameraQR <<boundary>> {
  +moCamera()
  +giaiMaQR()
  +dung()
}
class DK_SuKien <<control>> {
  +laySuKienCuaToi(actorId)
}
class DK_CheckIn <<control>> {
  +checkIn(actorId, eventId, token)
  +xacThucVe()
  +ghiNhanThamDu()
}
class TaiKhoan <<entity>> {
  id
  hoTen
  email
  vaiTro
}
class SuKien <<entity>> {
  id
  ten
  trangThai
  batDau
  ketThuc
}
class DangKy <<entity>> {
  id
  maDangKy
  qrCodeToken
  trangThai: CONFIRMED / CANCELLED
}
class Ghe <<entity>> {
  maGhe
  hang
  cot
}
class LuotCheckIn <<entity>> {
  id
  thoiGian
  ghiChu
}
GD_TramCheckIn ..> CameraQR : nhận token
GD_TramCheckIn ..> DK_SuKien
GD_TramCheckIn ..> DK_CheckIn
DK_SuKien ..> SuKien
DK_CheckIn ..> TaiKhoan
DK_CheckIn ..> SuKien
DK_CheckIn ..> DangKy
DK_CheckIn ..> LuotCheckIn
TaiKhoan "1" -- "0..*" SuKien : tổ chức
TaiKhoan "1" -- "0..*" DangKy : sở hữu vé
SuKien "1" -- "0..*" DangKy : nhận đăng ký
SuKien "1" -- "0..*" Ghe : có
DangKy "0..1" -- "0..1" Ghe : được gán
DangKy "1" -- "0..1" LuotCheckIn : được điểm danh
SuKien "1" -- "0..*" LuotCheckIn : ghi nhận tại
TaiKhoan "1" -- "0..*" LuotCheckIn : thực hiện quét
note bottom of LuotCheckIn
{unique đăng ký; event của lượt check-in = event của đăng ký}
Check-in là thực thể riêng, không là một trạng thái DangKy.
end note
note bottom of GD_TramCheckIn
Mô hình phân tích BCE; phương thức thể hiện trách nhiệm,
không phải bản sao chữ ký Java hay bảng cơ sở dữ liệu.
end note
''')

diagram('cl-02-su-kien-tai-khoan', 'Lớp phân tích — sự kiện, đăng ký, tài khoản', 'Lớp phân tích', ['BTC-01','BTC-02','BTC-03','BTC-04','BTC-05','BTC-06','BTC-07','BTC-08','BTC-09','BTC-15','BTC-16'], r'''
top to bottom direction
class GD_DangNhap <<boundary>>
class GD_SuKien <<boundary>>
class GD_DangKy <<boundary>>
class GD_HoSo <<boundary>>
class DK_XacThuc <<control>> {
  +dangNhap()
}
class DK_SuKien <<control>> {
  +laySuKienCuaToi()
  +layDanhMuc()
  +taoSuKien()
  +capNhat()
  +xoaSuKien()
  +kiemTraQuyenVaDieuKienSua()
}
class DK_DangKy <<control>> {
  +layDangKy(actorId, eventId)
}
class DK_TaiKhoan <<control>> {
  +layHoSo()
  +capNhatHoSo()
  +doiMatKhau()
}
class TaiKhoan <<entity>> {
  id
  tenDangNhap
  matKhauBam
  hoTen
  email
  dienThoai
  hoatDong
}
class VaiTro <<entity>> {
  ten: ADMIN / ORGANIZER / ATTENDEE
}
class DanhMuc <<entity>> {
  id
  ten
}
class SuKien <<entity>> {
  id
  ten
  moTa
  batDau
  ketThuc
  diaDiem
  sucChua
  duToan
  trangThai
  coLichSuDangKy
  coSoDoGhe
  soHang / soCot
}
class Ghe <<entity>> {
  maGhe
  loaiGhe
  daDat
}
class DangKy <<entity>> {
  maDangKy
  qrCodeToken
  trangThai
  thoiGianDangKy
  thoiGianHuy
}
class LuotCheckIn <<entity>> {
  thoiGian
}
GD_DangNhap ..> DK_XacThuc
GD_SuKien ..> DK_SuKien
GD_DangKy ..> DK_DangKy
GD_HoSo ..> DK_TaiKhoan
DK_XacThuc ..> TaiKhoan
DK_TaiKhoan ..> TaiKhoan
DK_SuKien ..> TaiKhoan
DK_SuKien ..> DanhMuc
DK_SuKien ..> SuKien
DK_SuKien ..> Ghe
DK_SuKien ..> DangKy
DK_DangKy ..> SuKien
DK_DangKy ..> DangKy
DK_DangKy ..> LuotCheckIn
VaiTro "1" -- "0..*" TaiKhoan : phân quyền
TaiKhoan "1" -- "0..*" SuKien : tổ chức
TaiKhoan "0..1" -- "0..*" SuKien : duyệt (Admin)
DanhMuc "1" -- "0..*" SuKien : phân loại
SuKien "1" -- "0..*" Ghe : bố trí
SuKien "1" -- "0..*" DangKy : tiếp nhận
TaiKhoan "1" -- "0..*" DangKy : đăng ký
DangKy "0..1" -- "0..1" Ghe : được gán
DangKy "1" -- "0..1" LuotCheckIn : có
note bottom of SuKien
Sửa/xóa/đổi trạng thái: phải có quyền quản lý;
chưa bắt đầu, không ONGOING/COMPLETED,
không có lịch sử đăng ký kể cả đã hủy.
end note
note bottom of GD_DangNhap
Đăng xuất là thao tác cục bộ của giao diện;
không gán trách nhiệm thu hồi JWT cho DK_XacThuc.
end note
''')

diagram('cl-03-kinh-phi-bao-cao', 'Lớp phân tích — khoản chi và báo cáo', 'Lớp phân tích', ['BTC-11','BTC-12','BTC-13','BTC-14'], r'''
top to bottom direction
class GD_BaoCao <<boundary>> {
  +chonSuKien()
  +hienThiSoLieu()
  +themKhoanChi()
  +xacNhanXoaKhoanChi()
}
class DK_BaoCao <<control>> {
  +layBaoCaoThamDu()
  +layBaoCaoTaiChinh()
  +layTongHopDanhGia()
}
class DK_KinhPhi <<control>> {
  +layKhoanChi()
  +themKhoanChi()
  +xoaKhoanChi()
}
class SuKien <<entity>> {
  id
  ten
  sucChua
  duToan
}
class TaiKhoan <<entity>> {
  id
  hoTen
  vaiTro
}
class KhoanChi <<entity>> {
  id
  tieuDe
  moTa
  soTien
  ngayChi
  ghiChu
}
class DangKy <<entity>> {
  id
  trangThai
}
class LuotCheckIn <<entity>> {
  id
  thoiGian
}
class DanhGia <<entity>> {
  id
  soSao: 1..5
  binhLuan
  thoiGianTao
}
GD_BaoCao ..> DK_BaoCao
GD_BaoCao ..> DK_KinhPhi
DK_BaoCao ..> SuKien
DK_BaoCao ..> DangKy
DK_BaoCao ..> LuotCheckIn
DK_BaoCao ..> KhoanChi
DK_BaoCao ..> DanhGia
DK_KinhPhi ..> SuKien
DK_KinhPhi ..> TaiKhoan
DK_KinhPhi ..> KhoanChi
TaiKhoan "1" -- "0..*" SuKien : tổ chức
TaiKhoan "1" -- "0..*" KhoanChi : lập
SuKien "1" -- "0..*" KhoanChi : phát sinh
SuKien "1" -- "0..*" DangKy : có
DangKy "1" -- "0..1" LuotCheckIn : được điểm danh
SuKien "1" -- "0..*" LuotCheckIn : tham dự tại
SuKien "1" -- "0..*" DanhGia : nhận
TaiKhoan "1" -- "0..*" DanhGia : viết
note bottom of DK_BaoCao
Kết quả báo cáo được tính khi yêu cầu;
không có thực thể/bảng BaoCao lưu riêng.
end note
note bottom of DK_KinhPhi
Hiện chỉ có khoản CHI; số tiền phải > 0.
Quyền sở hữu ở API kinh phí và báo cáo chưa được kiểm tra.
end note
''')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jar', required=True, type=Path)
    args = parser.parse_args()
    add_erd_diagrams(diagram)
    sources = ROOT / 'plantuml'
    output = ROOT / 'svg'
    png_output = ROOT / 'png'
    sources.mkdir(exist_ok=True)
    output.mkdir(exist_ok=True)
    png_output.mkdir(exist_ok=True)
    for name, item in DIAGRAMS.items():
        text = '\n'.join([
            '@startuml', '!pragma layout smetana',
            'skinparam defaultFontName Arial', 'skinparam defaultFontSize 14',
            'skinparam shadowing false', 'skinparam backgroundColor white',
            'skinparam ArrowColor #334155', 'skinparam classAttributeIconSize 0',
            'skinparam sequenceMessageAlign center', 'hide empty members',
            'skinparam class {', ' BackgroundColor<<boundary>> #DBEAFE',
            ' BackgroundColor<<control>> #FEF3C7', ' BackgroundColor<<entity>> #DCFCE7', '}',
            f'title {item["title"]}', item['body'].strip(), '@enduml', ''
        ])
        (sources / f'{name}.puml').write_text(text, encoding='utf-8')
    subprocess.run([
        'java', '-Djava.awt.headless=true', '-jar', str(args.jar.resolve()),
        '-charset', 'UTF-8', '-failfast2', '-tsvg', '-o', str(output), str(sources / '*.puml')
    ], check=True)
    subprocess.run([
        'java', '-Djava.awt.headless=true', '-jar', str(args.jar.resolve()),
        '-charset', 'UTF-8', '-failfast2', '-tpng', '-o', str(png_output), str(sources / 'erd-*.puml')
    ], check=True)
    sections = []
    navigation = []
    manifest = []
    for name, item in DIAGRAMS.items():
        svg_file = output / f'{name}.svg'
        svg = svg_file.read_text(encoding='utf-8')
        tree = ET.fromstring(svg)
        visible_text = ' '.join(tree.itertext())
        if 'Syntax Error' in visible_text or 'An error has occured' in visible_text:
            raise RuntimeError(f'PlantUML error in {name}')
        title = html.escape(item['title'])
        svg = svg[svg.index('<svg'):]
        svg = re.sub(r'<\?xml.*?\?>', '', svg)
        navigation.append(f'<a href="#{name}">{title}</a>')
        png_link = f' · <a href="png/{name}.png">Ảnh PNG</a>' if name.startswith('erd-') else ''
        sections.append(f'''<section id="{name}"><p class="eyebrow">{html.escape(item['group'])}</p>
<h2>{title}</h2><p class="links"><a href="svg/{name}.svg">Mở SVG</a> ·
<a href="plantuml/{name}.puml">Nguồn PlantUML</a>{png_link}</p><div class="canvas">{svg}</div></section>''')
        manifest.append(dict(id=name, title=item['title'], group=item['group'], cases=item['cases'],
                             svg=f'svg/{name}.svg', source=f'plantuml/{name}.puml',
                             width=tree.get('width'), height=tree.get('height')))
    sequence_cases = {c for d in manifest if d['group'] == 'Trình tự' for c in d['cases']}
    expected = {f'BTC-{i:02}' for i in range(1, 17)}
    if sequence_cases != expected:
        raise RuntimeError(f'UC sequence coverage mismatch: {sequence_cases ^ expected}')
    page = '''<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>QLSK — UML và thực thể liên kết</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#172033;background:#f1f5f9;font:16px/1.6 Arial,sans-serif}
header{padding:36px 40px;background:#102d4d;color:white}h1{font-size:28px;line-height:1.3;margin:0 0 12px}
header p{max-width:1000px;margin:8px 0}header a{color:#b8e2ff}nav{padding:20px 30px;display:flex;gap:8px;flex-wrap:wrap;background:white}
nav a{font-size:14px;border:1px solid #cbd5e1;padding:6px 12px;border-radius:5px;text-decoration:none;color:#174a78}
main{max-width:1800px;margin:auto;padding:24px}section{background:white;border:1px solid #d7e1ed;border-radius:8px;margin-bottom:24px;padding:24px;scroll-margin-top:16px}
h2{margin:0 0 8px;font-size:22px}.eyebrow{margin:0;color:#52677d;font-size:13px;text-transform:uppercase;letter-spacing:1px}
.links{font-size:14px;margin:8px 0 20px}a{color:#185a91}.canvas{overflow:auto;border-top:1px solid #e2e8f0;padding-top:16px}
.canvas svg{display:block;max-width:none;margin:auto}.legend{padding:16px 30px;background:#e8eff8}
@media(max-width:700px){header{padding:24px}main{padding:12px}section{padding:12px}h1{font-size:24px}}
@media print{nav,.links{display:none}header{background:white;color:black;padding:0}main{padding:0}section{break-before:page;border:0;padding:0}.canvas{overflow:visible}.canvas svg{max-width:100%;height:auto}body{background:white}}
</style><header><h1>QLSK — UML và thực thể liên kết</h1>
<p>Bộ tài liệu ngày 17/10/2026 · 16 nhóm use case · 2 use case · 11 trình tự · 3 lớp phân tích · 2 ERD.</p>
<p>ERD logic theo entity/nghiệp vụ. ERD vật lý theo metadata MySQL đang chạy; đã ghi rõ khác biệt về ràng buộc ghế–đăng ký.</p>
<p><a href="erd.html">Xem riêng 2 ERD</a> · <a href="ERD.md">Giải thích ERD và từ điển dữ liệu</a> · <a href="README.md">Rà soát use case</a> · <a href="manifest.json">Danh mục biểu đồ</a> · <a href="index.html">Toàn bộ 18 biểu đồ</a></p></header>
<div class="legend">BCE: xanh dương = giao diện; vàng = điều khiển; xanh lá = thực thể. ERD dùng ký hiệu chân quạ: || = 1, o| = 0..1, o{ = 0..n. Cuộn ngang hoặc mở SVG riêng để phóng to.</div><nav>'''
    prefix = page
    page += '\n'.join(navigation) + '</nav><main>' + '\n'.join(sections) + '</main></html>'
    (ROOT / 'index.html').write_text(page, encoding='utf-8')
    erd_page = prefix + '\n'.join(n for n in navigation if '#erd-' in n)
    erd_page += '</nav><main>' + '\n'.join(s for s in sections if 'id="erd-' in s) + '</main></html>'
    (ROOT / 'erd.html').write_text(erd_page, encoding='utf-8')
    (ROOT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Validated {len(manifest)} SVG diagrams; sequence coverage: {len(sequence_cases)}/16 use cases.')


if __name__ == '__main__':
    main()
