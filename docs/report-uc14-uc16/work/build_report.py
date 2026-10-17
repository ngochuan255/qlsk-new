from pathlib import Path
from copy import deepcopy
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import io
import json
import os
import subprocess
import sys
from lxml import etree
from docx import Document
from docx.shared import Inches
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'work'
ASSETS = ROOT / 'diagrams'
REF = Path(r'C:\Users\Lenovo\Downloads\Báo Cáo Đồ Án Chuyên Ngành (2).docx')
OUT = ROOT / 'Noi_dung_UC14_UC16_theo_mau.docx'
EXPECTED_HASH = '8e944b0e194dd1b725db4f6beca75e2cdc6622e56f9ef488095280739436523e'

COMMON = r'''
skinparam defaultFontName Arial
skinparam defaultFontSize 18
skinparam dpi 200
skinparam shadowing false
skinparam backgroundColor white
skinparam ArrowColor black
skinparam ArrowThickness 1
skinparam classAttributeIconSize 0
skinparam classFontStyle bold
skinparam classAttributeFontStyle plain
skinparam roundcorner 0
skinparam sequence {
  ArrowColor black
  ArrowFontSize 17
  LifeLineBorderColor black
  LifeLineBackgroundColor #7CCEEE
  ParticipantBorderColor black
  ParticipantBackgroundColor #7CCEEE
  ParticipantFontColor black
  ActorBorderColor black
  ActorBackgroundColor #7CCEEE
  ActorFontColor black
  ActivationBorderColor black
  ActivationBackgroundColor #7CCEEE
  BoxPadding 10
  ParticipantPadding 18
  MessageAlign center
}
skinparam class {
  BackgroundColor #7CCEEE
  HeaderBackgroundColor #7CCEEE
  BorderColor black
  FontColor black
  AttributeFontColor black
  FontSize 18
  AttributeFontSize 17
}
'''

DIAGRAMS = {
'uc14-trinh-tu': r'''
hide footbox
autonumber
actor "Người tham gia" as A #7CCEEE
boundary "Sự kiện đã đăng ký UI" as B #7CCEEE
control "Xem sự kiện đã đăng ký\nController" as C #7CCEEE
entity "Đăng ký" as R #7CCEEE
entity "Check-in" as I #7CCEEE
A -> B : Chọn sự kiện đã đăng ký
activate A
activate B
B -> C : Lấy vé của người đăng nhập
activate C
C -> R : Lấy danh sách theo userId
activate R
R --> C : Đăng ký, sự kiện và ghế
deactivate R
C -> C : Đồng bộ vé sự kiện đã kết thúc
loop Mỗi vé còn hiển thị
  C -> I : Tra trạng thái và giờ check-in
  activate I
  I --> C : Đã / chưa check-in
  deactivate I
  C -> C : Tạo ảnh QR nếu đăng ký xác nhận
end
C --> B : Danh sách vé kèm ảnh QR
deactivate C
B -> B : Hiển thị danh sách sự kiện
A -> B : Chọn xem mã QR của vé
B -> B : Lấy vé từ danh sách đã tải
B --> A : Hiển thị vé và mã QR
deactivate B
deactivate A
''',
'uc16-trinh-tu': r'''
hide footbox
autonumber
actor "Ban tổ chức" as A #7CCEEE
boundary "Check-in UI" as B #7CCEEE
control "Check-in Controller" as C #7CCEEE
entity "Sự kiện" as E #7CCEEE
entity "Đăng ký" as R #7CCEEE
entity "Check-in" as I #7CCEEE
A -> B : Mở trạm check-in
activate A
activate B
B -> C : Lấy sự kiện của tôi
activate C
C -> E : Lấy theo người tổ chức
activate E
E --> C : Danh sách sự kiện
deactivate E
C --> B : Trả danh sách sự kiện
deactivate C
A -> B : Chọn sự kiện và quét QR
B -> C : Gửi eventId và token QR
activate C
C -> R : Tìm đăng ký theo token
activate R
R --> C : Đăng ký và thông tin vé
deactivate R
C -> C : Kiểm tra đúng sự kiện, chưa hủy
C -> I : Kiểm tra đã check-in
activate I
I --> C : Chưa có lượt check-in
deactivate I
C -> I : Lưu đăng ký, sự kiện, người quét, giờ
activate I
I --> C : Lượt check-in vừa tạo
deactivate I
C --> B : Thành công và thông tin người tham dự
deactivate C
B --> A : Hiển thị kết quả check-in
deactivate B
deactivate A
''',
'uc14-bieu-do-lop': r'''
!pragma layout smetana
top to bottom direction
hide circle
skinparam nodesep 40
skinparam ranksep 45
class XemSuKienDaDangKyUI {
  +chonSuKienDaDangKy()
  +hienThiDanhSach()
  +chonXemMaQR()
  +hienThiVeVaMaQR()
}
class XemSuKienDaDangKyController {
  +layVeCuaToi(userId)
  +dongBoVeDaKetThuc()
  +taoAnhMaQR(token)
}
class DangKy {
  -id
  -registrationCode
  -qrCodeToken
  -status
  -registeredAt
  --
  +getRegistrationCode()
  +getQrCodeToken()
  +getStatus()
  +getEvent()
  +getSeat()
}
class SuKien {
  -id
  -title
  -startTime
  -endTime
  -location
  -status
  --
  +getTitle()
  +getStartTime()
  +getLocation()
}
class Ghe {
  -id
  -seatCode
  -isBooked
  --
  +getSeatCode()
  +setIsBooked(value)
}
class CheckIn {
  -id
  -checkInTime
  --
  +getCheckInTime()
}
XemSuKienDaDangKyUI -- XemSuKienDaDangKyController
XemSuKienDaDangKyController -- DangKy
XemSuKienDaDangKyController -- CheckIn
DangKy -- SuKien
DangKy -- Ghe
DangKy -- CheckIn
SuKien -[hidden]right- Ghe
''',
'uc16-bieu-do-lop': r'''
!pragma layout smetana
top to bottom direction
hide circle
skinparam nodesep 40
skinparam ranksep 45
class CheckInUI {
  +chonSuKien()
  +batCamera()
  +quetMaQR()
  +nhapTokenThuCong()
  +hienThiKetQua()
}
class CheckInController {
  +laySuKienCuaToi(userId)
  +kiemTraVe(eventId, token)
  +ghiNhanCheckIn(operatorId, duLieu)
}
class DangKy {
  -id
  -registrationCode
  -qrCodeToken
  -status
  --
  +getQrCodeToken()
  +getStatus()
  +getEvent()
}
class SuKien {
  -id
  -title
  -organizer
  --
  +getId()
  +getTitle()
  +getOrganizer()
}
class NguoiDung {
  -id
  -fullName
  -email
  --
  +getId()
  +getFullName()
  +getEmail()
}
class CheckIn {
  -id
  -registration
  -event
  -checkInTime
  -checkedInBy
  -note
  --
  +getCheckInTime()
  +setRegistration(value)
  +setEvent(value)
  +setCheckedInBy(value)
}
CheckInUI -- CheckInController
CheckInController -- DangKy
CheckInController -- SuKien
CheckInController -- NguoiDung
CheckInController -- CheckIn
DangKy -[hidden]right- SuKien
NguoiDung -[hidden]right- CheckIn
DangKy -[hidden]down- NguoiDung
SuKien -[hidden]down- CheckIn
''',
}

# Source paragraph indices distinguish the source's field/subheading/step roles.
UC14 = [
(127, '2.2.2. Use case xem sự kiện đã đăng ký và mã QR (UC14)'),
(128, '1. Tên use case: Xem sự kiện đã đăng ký và mã QR (UC14).'),
(129, '2. Tác nhân: Người tham gia.'),
(130, '3. Mô tả vắn tắt: Use case cho phép người tham gia xem các sự kiện đã đăng ký, thông tin vé, vị trí ghế và mã QR để xuất trình khi đến sự kiện.'),
(131, '4. Luồng sự kiện'),
(132, '4.1. Luồng cơ bản'),
(133, '1. Use case bắt đầu khi người tham gia mở chức năng “Sự kiện đã đăng ký”.'),
(134, '2. Hệ thống xác định người đang đăng nhập và lấy danh sách đăng ký của người đó; đồng bộ các vé thuộc sự kiện đã kết thúc theo quy định hiện tại.'),
(135, '3. Hệ thống hiển thị tên sự kiện, thời gian, địa điểm, mã đăng ký, ghế và tình trạng đăng ký, check-in.'),
(136, '4. Người tham gia chọn chức năng xem mã QR của một vé trong danh sách.'),
(137, '5. Hệ thống hiển thị thông tin vé và ảnh mã QR tương ứng. Người tham gia có thể xuất trình mã này tại trạm check-in. Use case kết thúc.'),
(138, '4.2. Luồng rẽ nhánh'),
(139, '1. Tại bước 2, nếu không có vé còn hiển thị, hệ thống thông báo danh sách trống.'),
(140, '2. Tại bước 4, nếu đăng ký đã bị hủy, hệ thống hiển thị “Vé Đã Hủy” và không hiển thị mã QR.'),
(140, '3. Tại bước 5, nếu vé đã check-in, hệ thống hiển thị trạng thái đã check-in và thời gian ghi nhận; vé không được sử dụng để check-in lần thứ hai.'),
(140, '4. Nếu không tải được dữ liệu do lỗi kết nối hoặc phiên đăng nhập hết hiệu lực, hệ thống thông báo lỗi hoặc yêu cầu đăng nhập lại.'),
(141, '5. Các yêu cầu đặc biệt'),
(142, '1. Chỉ hiển thị danh sách vé của tài khoản đang đăng nhập; không lấy danh sách của người khác.'),
(143, '2. Mã QR được tạo từ token duy nhất của đăng ký, không phải từ tên sự kiện hoặc tên người tham gia.'),
(143, '3. Khi mở vé, giao diện sử dụng dữ liệu và ảnh QR đã tải cùng danh sách; không tạo thêm lượt đăng ký.'),
(144, '6. Tiền điều kiện: Người tham gia đã đăng nhập vào hệ thống.'),
(145, '7. Hậu điều kiện: Danh sách sự kiện và thông tin vé được hiển thị; vé hợp lệ có mã QR tương ứng. Không tạo mới lượt đăng ký hoặc lượt check-in.'),
]

UC16 = [
(127, '2.2.3. Use case check-in bằng mã QR (UC16)'),
(128, '1. Tên use case: Check-in bằng mã QR (UC16).'),
(129, '2. Tác nhân: Ban tổ chức.'),
(130, '3. Mô tả vắn tắt: Use case cho phép ban tổ chức quét mã QR trên vé của người tham gia, kiểm tra tính hợp lệ và ghi nhận thời gian tham dự sự kiện.'),
(131, '4. Luồng sự kiện'),
(132, '4.1. Luồng cơ bản'),
(133, '1. Use case bắt đầu khi ban tổ chức mở chức năng “Check-in Mã QR”.'),
(134, '2. Hệ thống hiển thị danh sách sự kiện của ban tổ chức và giao diện quét mã.'),
(135, '3. Ban tổ chức chọn sự kiện cần check-in, bật camera và quét mã QR do người tham gia xuất trình.'),
(136, '4. Hệ thống đọc token từ mã QR và gửi token cùng mã sự kiện để kiểm tra.'),
(136, '5. Hệ thống tìm đăng ký tương ứng, kiểm tra vé thuộc đúng sự kiện và chưa bị hủy.'),
(136, '6. Hệ thống kiểm tra đăng ký chưa có bản ghi check-in.'),
(136, '7. Hệ thống lưu lượt check-in gồm đăng ký, sự kiện, thời gian và tài khoản ban tổ chức thực hiện.'),
(137, '8. Hệ thống thông báo “Check-in thành công!”, hiển thị người tham dự, email, ghế, mã đăng ký và thời gian. Use case kết thúc.'),
(138, '4.2. Luồng rẽ nhánh'),
(139, '1. Tại bước 3, nếu chưa chọn sự kiện, hệ thống yêu cầu chọn sự kiện trước khi xử lý mã.'),
(140, '2. Tại bước 3, nếu không mở được camera, ban tổ chức có thể nhập token QR thủ công và xác nhận; luồng tiếp tục từ bước 4.'),
(140, '3. Tại bước 5, nếu token không tồn tại, vé thuộc sự kiện khác hoặc đăng ký đã hủy, hệ thống thông báo nguyên nhân và không ghi nhận check-in.'),
(140, '4. Tại bước 6, nếu vé đã check-in, hệ thống từ chối ghi nhận lần nữa và hiển thị thời gian đã check-in.'),
(140, '5. Nếu có lỗi kết nối khi gửi yêu cầu, hệ thống hiển thị thông báo lỗi; ban tổ chức có thể quét lại để kiểm tra kết quả.'),
(141, '5. Các yêu cầu đặc biệt'),
(142, '1. Mỗi đăng ký chỉ có tối đa một lượt check-in; các yêu cầu quét lặp không được tạo thêm bản ghi tham dự.'),
(143, '2. Tài khoản người quét được xác định từ phiên đăng nhập, không lấy từ dữ liệu người dùng tự nhập.'),
(143, '3. Việc ghi nhận check-in được thực hiện trong giao dịch. Quét camera và nhập token thủ công áp dụng cùng quy tắc kiểm tra.'),
(144, '6. Tiền điều kiện: Ban tổ chức đã đăng nhập và có sự kiện để lựa chọn. Người tham gia xuất trình vé hoặc cung cấp token QR.'),
(145, '7. Hậu điều kiện: Nếu thành công, hệ thống có một lượt check-in gắn với đăng ký và người quét; trạng thái đăng ký vẫn là xác nhận. Nếu vé không hợp lệ, không tạo lượt check-in mới.'),
]


def build_assets():
    ASSETS.mkdir(exist_ok=True)
    for name, body in DIAGRAMS.items():
        (ASSETS / f'{name}.puml').write_text('@startuml\n' + COMMON + '\n' + body + '\n@enduml\n', encoding='utf-8')
    jar = Path(os.environ['TEMP']) / 'qlsk-plantuml-1.2025.2.jar'
    for fmt in ['svg', 'png']:
        subprocess.run(['java', '-Djava.awt.headless=true', '-jar', str(jar), '-charset', 'UTF-8',
                        '-failfast2', '-t'+fmt, str(ASSETS/'*.puml')], check=True)


def replace_text(p, text):
    first = p.find(qn('w:r'))
    rpr = deepcopy(first.find(qn('w:rPr'))) if first is not None and first.find(qn('w:rPr')) is not None else OxmlElement('w:rPr')
    for child in list(p):
        if child.tag != qn('w:pPr'): p.remove(child)
    r = OxmlElement('w:r'); r.append(rpr)
    # Explicit source-derived black text; remove theme overrides.
    color = rpr.find(qn('w:color'))
    if color is None: color = OxmlElement('w:color'); rpr.append(color)
    color.attrib.clear(); color.set(qn('w:val'), '000000')
    t = OxmlElement('w:t'); t.set(qn('xml:space'),'preserve'); t.text = text
    r.append(t); p.append(r)
    return p


def property_node(p, name, **attrs):
    ppr = p.find(qn('w:pPr'))
    if ppr is None: ppr = OxmlElement('w:pPr'); p.insert(0,ppr)
    node = ppr.find(qn('w:'+name))
    if node is None: node = OxmlElement('w:'+name); ppr.append(node)
    for k,v in attrs.items():node.set(qn('w:'+k),str(v))
    return node


def main():
    assert hashlib.sha256(REF.read_bytes()).hexdigest() == EXPECTED_HASH
    source = Document(REF)
    with ZipFile(REF) as z:
        original = {n: z.read(n) for n in z.namelist()}
        inventory = [dict(path=n,size=len(b),sha256=hashlib.sha256(b).hexdigest(),
                          handling='edit' if n in ['word/document.xml','word/_rels/document.xml.rels'] else 'preserve')
                     for n,b in original.items()]
    (WORK/'reference-package-inventory.json').write_text(json.dumps(inventory,ensure_ascii=False,indent=2),encoding='utf-8')
    build_assets()
    xml = etree.fromstring(original['word/document.xml'])
    body = xml.find(qn('w:body'))
    sect = deepcopy(body.find(qn('w:sectPr')))
    border = sect.find(qn('w:pgBorders'))
    if border is not None:sect.remove(border)
    for child in list(body):body.remove(child)
    rels = etree.fromstring(original['word/_rels/document.xml.rels'])
    ns = 'http://schemas.openxmlformats.org/package/2006/relationships'
    new_members = {}

    def para(idx,text, page_break=False, keep=False):
        p=replace_text(deepcopy(source.paragraphs[idx]._p),text)
        if page_break:property_node(p,'pageBreakBefore')
        if keep:property_node(p,'keepNext')
        property_node(p,'widowControl')
        body.append(p)
        return p

    for section in [UC14,UC16]:
        for j,(idx,text) in enumerate(section):
            p=para(idx,text,page_break=(j==0 and section is UC16),keep=(idx in [127,131,132,138,141]))
            if idx in [132,138]:property_node(p,'ind',left=360)
            elif idx in [133,134,135,136,137,139,140]:property_node(p,'ind',left=720)

    def picture(name, rel_id, number):
        png = ASSETS / (name+'.png')
        w,h=Image.open(png).size
        width=6.10
        height=width*h/w
        if height>8.55:width*=8.55/height
        scratch=Document()
        image=scratch.add_picture(str(png),width=Inches(width))
        picture_p=deepcopy(scratch.paragraphs[-1]._p)
        for blip in picture_p.xpath('.//a:blip'):blip.set(qn('r:embed'),rel_id)
        for docpr in picture_p.xpath('.//wp:docPr'):
            docpr.set('id',str(number));docpr.set('name',name)
            docpr.set('descr',('Biểu đồ trình tự ' if 'trinh-tu' in name else 'Biểu đồ lớp ')+ ('xem sự kiện đã đăng ký và mã QR' if name.startswith('uc14') else 'check-in bằng mã QR'))
        property_node(picture_p,'jc',val='center')
        property_node(picture_p,'spacing',before=100,after=0,line=240,lineRule='auto')
        body.append(picture_p)
        rel=etree.SubElement(rels,'{'+ns+'}Relationship')
        rel.set('Id',rel_id);rel.set('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/image')
        filename='uc-report-'+name+'.png';rel.set('Target','media/'+filename)
        new_members['word/media/'+filename]=png.read_bytes()

    para(196,'3.4.3. Use case xem sự kiện đã đăng ký và mã QR (UC14)',True,True)
    para(197,'a. Biểu đồ trình tự',keep=True)
    picture('uc14-trinh-tu','rIdUC14Sequence',901)
    para(199,'b. Biểu đồ lớp',True,True)
    picture('uc14-bieu-do-lop','rIdUC14Class',902)
    para(196,'3.4.4. Use case check-in bằng mã QR (UC16)',True,True)
    para(197,'a. Biểu đồ trình tự',keep=True)
    picture('uc16-trinh-tu','rIdUC16Sequence',903)
    para(199,'b. Biểu đồ lớp',True,True)
    picture('uc16-bieu-do-lop','rIdUC16Class',904)
    body.append(sect)
    original['word/document.xml']=etree.tostring(xml,encoding='UTF-8',xml_declaration=True,standalone=True)
    original['word/_rels/document.xml.rels']=etree.tostring(rels,encoding='UTF-8',xml_declaration=True,standalone=True)
    with ZipFile(OUT,'w',ZIP_DEFLATED) as z:
        for n,b in {**original,**new_members}.items():z.writestr(n,b)
    with ZipFile(REF) as a,ZipFile(OUT) as b:
        changed=[n for n in a.namelist() if a.read(n)!=b.read(n)]
        assert set(changed)=={'word/document.xml','word/_rels/document.xml.rels'},changed
        assert len(set(b.namelist())-set(a.namelist()))==4
    result=Document(OUT)
    txt='\n'.join(p.text for p in result.paragraphs)
    assert len(result.inline_shapes)==4
    for s in ['2.2.2.','2.2.3.','3.4.3.','3.4.4.']:assert sum(p.text.startswith(s) for p in result.paragraphs)==1
    for s in ['1. Tên use case:','2. Tác nhân:','3. Mô tả vắn tắt:','4. Luồng sự kiện','4.1. Luồng cơ bản','4.2. Luồng rẽ nhánh','5. Các yêu cầu đặc biệt','6. Tiền điều kiện:','7. Hậu điều kiện:']:assert txt.count(s)==2,s
    assert hashlib.sha256(REF.read_bytes()).hexdigest()==EXPECTED_HASH
    print(json.dumps(dict(output=str(OUT),paragraphs=len(result.paragraphs),diagrams=4,changed_package_parts=changed,source_unchanged=True),ensure_ascii=False,indent=2))


if __name__=='__main__':main()
