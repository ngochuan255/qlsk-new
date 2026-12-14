"""Add source-grounded screen design documentation to the retained UC report."""
from pathlib import Path
from copy import deepcopy
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib
import html
import io
import json
import os
import subprocess
import sys
from lxml import etree
from PIL import Image
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import toColor as HexColor
from reportlab.graphics.barcode.qr import QrCodeWidget
from reportlab.graphics.shapes import Drawing
from reportlab.graphics import renderPDF, renderSVG
from docx import Document
from docx.shared import Inches
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
ASSETS = ROOT / 'screen-design'
BASE = ROOT / 'Noi_dung_UC14_UC16.docx'
OUT = ROOT / 'Noi_dung_UC14_UC16_hoan_thien.docx'
BASE_HASH = '48461e105f768952d6f42891fbad0597af7f5732aa11a7bd018e87eeb932713f'
DEPS = Path(r'C:\Users\Lenovo\.cache\codex-runtimes\codex-primary-runtime\dependencies')
PDFTOPPM = DEPS / 'native/poppler/Library/bin/pdftoppm.exe'
pdfmetrics.registerFont(TTFont('Ui', r'C:\Windows\Fonts\arial.ttf'))
pdfmetrics.registerFont(TTFont('UiBold', r'C:\Windows\Fonts\arialbd.ttf'))
BLUE = '#7CCEEE'
INK = '#0F172A'
MUTED = '#64748B'
PURPLE = '#4F46E5'
LINE = '#D9E1EC'
FIGURES = []


class Scene:
    """Keep editable SVG and PDF drawing instructions geometrically identical."""
    def __init__(self, name, title, w, h, kind):
        self.name, self.title, self.w, self.h, self.kind = name,title,w,h,kind
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
                    f'<title>{html.escape(title)}</title>', '<rect width="100%" height="100%" fill="white"/>']
        self.pdf_path = WORK / (name+'.pdf')
        self.c = canvas.Canvas(str(self.pdf_path),pagesize=(w,h))
        self.c.setFillColor(HexColor('#FFFFFF'));self.c.rect(0,0,w,h,fill=1,stroke=0)

    def rect(self,x,y,w,h,fill='white',stroke=LINE,r=0):
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke or "none"}"/>')
        self.c.setFillColor(HexColor(fill));self.c.setStrokeColor(HexColor(stroke or fill))
        self.c.roundRect(x,self.h-y-h,w,h,r,fill=1,stroke=bool(stroke))

    def text(self,x,y,text,size=20,bold=False,color=INK,align='left',max_width=None):
        font='UiBold' if bold else 'Ui'
        if max_width is not None:
            assert pdfmetrics.stringWidth(text,font,size)<=max_width+1,(self.name,text,max_width)
        anchor={'left':'start','center':'middle','right':'end'}[align]
        self.svg.append(f'<text x="{x}" y="{y}" font-family="Arial, sans-serif" font-size="{size}" font-weight="{"bold" if bold else "normal"}" text-anchor="{anchor}" fill="{color}">{html.escape(text)}</text>')
        self.c.setFillColor(HexColor(color));self.c.setFont(font,size)
        getattr(self.c,{'left':'drawString','center':'drawCentredString','right':'drawRightString'}[align])(x,self.h-y,text)

    def lines(self,x,y,lines,size=20,gap=29,**kwargs):
        for n,line in enumerate(lines):self.text(x,y+n*gap,line,size=size,**kwargs)

    def line(self,x1,y1,x2,y2,color='#111111',arrow=False,both=False,width=1.4,dash=False):
        self.svg.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{width}"'+(' stroke-dasharray="7 5"' if dash else '')+'/>')
        self.c.setStrokeColor(HexColor(color));self.c.setLineWidth(width)
        self.c.setDash([7,5] if dash else []);self.c.line(x1,self.h-y1,x2,self.h-y2);self.c.setDash([])
        if arrow:self.arrow_head(x1,y1,x2,y2,color)
        if both:self.arrow_head(x2,y2,x1,y1,color)

    def polygon(self,points,fill=INK):
        self.svg.append('<polygon points="'+' '.join(f'{x},{y}' for x,y in points)+f'" fill="{fill}"/>')
        p=self.c.beginPath();p.moveTo(points[0][0],self.h-points[0][1])
        for x,y in points[1:]:p.lineTo(x,self.h-y)
        p.close();self.c.setFillColor(HexColor(fill));self.c.drawPath(p,fill=1,stroke=0)

    def arrow_head(self,x1,y1,x2,y2,color):
        import math
        a=math.atan2(y2-y1,x2-x1);l=12;w=5
        bx=x2-l*math.cos(a);by=y2-l*math.sin(a)
        self.polygon([(x2,y2),(bx+w*math.sin(a),by-w*math.cos(a)),(bx-w*math.sin(a),by+w*math.cos(a))],color)

    def circle(self,x,y,r,fill=BLUE,stroke='#111111'):
        self.svg.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke}"/>')
        self.c.setFillColor(HexColor(fill));self.c.setStrokeColor(HexColor(stroke));self.c.circle(x,self.h-y,r,fill=1,stroke=1)

    def actor(self,x,y,label):
        self.circle(x,y,14);self.line(x,y+14,x,y+57);self.line(x-23,y+29,x+23,y+29)
        self.line(x,y+57,x-23,y+83);self.line(x,y+57,x+23,y+83)
        self.text(x,y+111,label,size=21,bold=True,align='center')

    def link(self,points):
        for a,b in zip(points,points[1:]):self.line(*a,*b)
        self.arrow_head(*points[1],*points[0],'#111111')
        self.arrow_head(*points[-2],*points[-1],'#111111')

    def button(self,x,y,w,label,filled=True,color=PURPLE):
        self.rect(x,y,w,42,fill=color if filled else 'white',stroke=color,r=6)
        self.text(x+w/2,y+28,label,size=18,bold=True,color='white' if filled else color,align='center',max_width=w-12)

    def chip(self,x,y,w,label,color=PURPLE,bg='#E0E7FF'):
        self.rect(x,y,w,30,fill=bg,stroke=bg,r=12);self.text(x+w/2,y+21,label,16,True,color,'center',w-8)

    def qr(self,x,y,size):
        widget=QrCodeWidget('DEMO-UC14-20261107-001',barLevel='M')
        x1,y1,x2,y2=widget.getBounds();d=Drawing(size,size,transform=[size/(x2-x1),0,0,size/(y2-y1),0,0]);d.add(widget)
        renderPDF.draw(d,self.c,x,self.h-y-size)
        svg=renderSVG.drawToString(d);svg=svg[svg.index('<svg'):]
        self.svg.append(f'<svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="0 0 {size} {size}">'+svg[svg.index('>')+1:])

    def save(self):
        self.c.showPage();self.c.save();self.svg.append('</svg>')
        (ASSETS/(self.name+'.svg')).write_text('\n'.join(self.svg),encoding='utf-8')
        subprocess.run([str(PDFTOPPM),'-singlefile','-scale-to','2600','-png',str(self.pdf_path),str(ASSETS/self.name)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
        FIGURES.append(dict(id=self.name,title=self.title,kind=self.kind,svg=self.name+'.svg',png=self.name+'.png'))


def ui_header(s,title):
    s.rect(0,0,s.w,s.h,fill='#F8FAFC',stroke=None)
    s.rect(0,0,s.w,70,stroke=LINE)
    s.text(35,45,'QLSK  |  EventHub Pro',25,True,PURPLE)
    s.text(s.w-35,43,'Sự kiện đã đăng ký    Vé của tôi    Người tham gia A',17,False,MUTED,'right')
    s.text(40,128,title,31,True)


def mockups():
    s=Scene('uc14-man-hinh-danh-sach','UC14 Màn hình sự kiện đã đăng ký',1200,660,'Thiết kế màn hình')
    ui_header(s,'Sự kiện đã đăng ký')
    s.text(40,163,'Theo dõi thông tin sự kiện, tình trạng check-in và mã vé.',21,color=MUTED)
    s.rect(40,196,735,52,r=7);s.text(58,230,'Tìm theo tên sự kiện, mã đăng ký, địa điểm...',21,color=MUTED)
    s.rect(795,196,365,52,r=7);s.text(814,230,'Tất cả trạng thái',21);s.text(1135,228,'v',20)
    s.rect(40,280,1120,315,r=7)
    columns=[(55,'STT'),(104,'Mã đăng ký'),(254,'Tên sự kiện'),(490,'Thời gian'),(625,'Địa điểm'),(757,'Ghế'),(813,'Trạng thái'),(1005,'Thao tác')]
    s.rect(41,281,1118,52,fill='#EEF2FF',stroke=None)
    for x,label in columns:s.text(x,314,label,17,True)
    rows=[('01','DK-DEMO-01','Hội thảo Công nghệ','21/11/2026','Hội trường A','A1','Đã xác nhận'),
          ('02','DK-DEMO-02','Kỹ năng làm việc nhóm','22/11/2026','Phòng B201','B4','Đã check-in'),
          ('03','DK-DEMO-03','Giao lưu câu lạc bộ','28/11/2026','Hội trường B','--','Đã hủy')]
    for n,row in enumerate(rows):
        y=377+n*87
        if n:s.line(40,y-45,1160,y-45,color=LINE)
        for j,(x,_) in enumerate(columns[:6]):s.text(x,y,row[j],17,bold=(j==1),color=PURPLE if j==1 else INK)
        s.text(490,y+25,'09:00 - 11:00',16,color=MUTED)
        color,bg=('#059669','#D1FAE5') if n<2 else ('#DC2626','#FEE2E2')
        s.chip(805,y-23,165,row[6],color,bg)
        s.button(994,y-31,70,'Mã vé',False)
        s.button(1073,y-31,73,'Chi tiết',False)
    s.text(40,634,'Dữ liệu minh họa. “Chi tiết” và “Hủy đăng ký” thuộc các use case liên quan.',17,color=MUTED)
    s.save()

    s=Scene('uc14-hop-thoai-ma-qr','UC14 Hộp thoại vé hợp lệ và vé đã hủy',1200,810,'Thiết kế màn hình')
    for x,label in [(25,'Mã vé hợp lệ'),(625,'Vé đã hủy')]:
        s.text(x+275,35,label,24,True,align='center')
        s.rect(x,65,550,710,fill='white',stroke=LINE,r=12)
        s.text(x+510,102,'×',31,color=MUTED)
        s.chip(x+25,92,170,'DK-DEMO-01' if x==25 else 'DK-DEMO-03')
        s.chip(x+305,92,200,'Đã xác nhận' if x==25 else 'Đã hủy','#059669' if x==25 else '#DC2626','#D1FAE5' if x==25 else '#FEE2E2')
        s.text(x+275,174,'Hội thảo Công nghệ' if x==25 else 'Giao lưu câu lạc bộ',26,True,align='center')
        s.text(x+275,211,'Ghế ngồi: A1' if x==25 else 'Không chọn chỗ trước',21,False,MUTED,'center')
        if x==25:
            s.qr(x+155,228,240);s.text(x+275,493,'DEMO-UC14-20261107-001',18,False,MUTED,'center')
        else:
            s.rect(x+155,248,240,215,fill='#FEF2F2',stroke='#FECACA',r=8)
            s.text(x+275,362,'Vé Đã Hủy',29,True,'#DC2626','center')
        s.line(x+28,518,x+522,518,color=LINE)
        s.lines(x+30,559,['Thời gian: 21/11/2026 09:00' if x==25 else 'Thời gian: 28/11/2026 09:00','Địa điểm: Hội trường A' if x==25 else 'Địa điểm: Hội trường B','Người tham dự: Người tham gia A','Check-in: Chưa check-in'],size=20,gap=32)
        s.button(x+190,710,170,'Đóng')
    s.save()

    s=Scene('uc16-man-hinh-tram','UC16 Màn hình trạm check-in',1200,850,'Thiết kế màn hình')
    s.rect(0,0,1200,850,fill='#F8FAFC',stroke=None)
    s.rect(0,0,235,850,fill='#0F172A',stroke=None)
    s.text(25,55,'BTC  |  QLSK',26,True,'white')
    for i,t in enumerate(['Tổng quan','Quản lý sự kiện','Danh sách sự kiện','Check-in Mã QR','Báo cáo và thống kê','Thông tin cá nhân']):
        if i==3:s.rect(13,108+i*58,209,47,fill=PURPLE,stroke=None,r=7)
        s.text(24,140+i*58,t,19,color='white' if i==3 else '#CBD5E1')
    s.rect(235,0,965,85,stroke=LINE)
    s.text(265,52,'Trạm kiểm soát check-in bằng mã QR',29,True)
    s.rect(310,120,810,680,r=10)
    s.text(345,167,'Chọn sự kiện cần check-in',22,True)
    s.rect(345,187,740,52,r=7);s.text(363,221,'Hội thảo Công nghệ (Đang diễn ra)',22);s.text(1059,219,'v')
    s.rect(465,269,500,280,fill='#E2E8F0',stroke='#94A3B8',r=8)
    s.text(715,326,'Vùng xem trước camera',22,False,MUTED,'center')
    s.rect(622,351,186,151,fill='#E2E8F0',stroke=PURPLE,r=2)
    s.text(715,529,'Đưa mã QR của vé vào khung',18,False,MUTED,'center')
    s.button(590,574,250,'Tắt Camera',False)
    s.line(345,643,1085,643,color=LINE,dash=True)
    s.text(345,680,'Hoặc nhập mã Token / Mã vé thủ công',21,color=MUTED)
    s.rect(345,700,530,49,r=6);s.text(362,733,'Nhập token QR trên vé...',20,color=MUTED)
    s.button(898,703,187,'Xác nhận')
    s.text(310,829,'Camera đang bật: chỉ hiển thị nút Tắt Camera.',18,color=MUTED)
    s.save()

    s=Scene('uc16-ket-qua-checkin','UC16 Kết quả thành công và từ chối check-in',1200,655,'Thiết kế màn hình')
    s.text(600,45,'Kết quả hiển thị ngay trên trạm check-in',28,True,align='center')
    for x,color,bg,title in [(25,'#047857','#ECFDF5','CHECK-IN THÀNH CÔNG'),(625,'#B91C1C','#FEF2F2','CHECK-IN KHÔNG HỢP LỆ')]:
        s.rect(x,85,550,520,fill=bg,stroke=color,r=9)
        s.text(x+275,140,title,23,True,color,'center')
        if x==25:
            s.lines(x+27,202,['Người tham dự: Người tham gia A','Email: attendee@example.org','Vị trí ghế: A1','Mã đăng ký: DK-DEMO-01','Thời gian: 21/11/2026 08:45'],size=22,gap=48)
        else:
            s.lines(x+27,211,['Mã QR này ĐÃ ĐƯỢC CHECK-IN','lúc 21/11/2026 08:45.','Không ghi nhận thêm lượt tham dự.'],size=22,gap=45,color=color)
        s.line(x+27,503,x+523,503,color=color)
        s.lines(x+27,546,['Sau thời gian chờ xử lý, có thể tiếp tục','quét vé tiếp theo trên cùng màn hình.'],size=19,gap=28,color=MUTED)
    s.save()


def class_box(s,x,y,w,name,attrs,methods):
    size=19;gap=28;head=48
    h=head+(len(attrs)+len(methods))*gap+28
    s.rect(x,y,w,h,fill=BLUE,stroke='#111111')
    s.text(x+w/2,y+32,name,22,True,align='center',max_width=w-16)
    s.line(x,y+head,x+w,y+head)
    for i,t in enumerate(attrs):s.text(x+12,y+head+26+i*gap,'- '+t,size,max_width=w-24)
    split=y+head+len(attrs)*gap+10;s.line(x,split,x+w,split)
    for i,t in enumerate(methods):s.text(x+12,split+27+i*gap,'+ '+t,size,max_width=w-24)
    return (x+w/2,y,x+w/2,y+h)


def composition(s,x1,y1,x2,y2):
    s.polygon([(x1,y1),(x1-7,y1+11),(x1,y1+22),(x1+7,y1+11)])
    s.line(x1,y1+22,x2,y2)


def screen_classes():
    s=Scene('uc14-lop-man-hinh','UC14 Biểu đồ lớp màn hình',1120,1125,'Biểu đồ lớp màn hình')
    # Links precede boxes so node interiors stay legible.
    for start,dest in [(410,(270,490)),(710,(850,490)),(560,(560,825))]:composition(s,start,307,*dest)
    class_box(s,260,35,600,'ManHinhSuKienDaDangKy',
              ['allTickets: List<TicketDto>','keyword; statusFilter','selectedTicketId'],
              ['loadRegisteredEvents()','renderTable(tickets)','filterEvents()','viewQrModal(ticketId)'])
    class_box(s,35,490,470,'BoLocSuKien',
              ['search-input: TextBox','status-filter: Select'],
              ['layTuKhoaVaTrangThai()','yeuCauLocDanhSach()'])
    class_box(s,615,490,470,'BangSuKienDaDangKy',
              ['events-table-body: TableBody','danhSachDangHienThi'],
              ['hienThiDanhSach()','hienThiRongHoacLoi()'])
    class_box(s,290,825,540,'HopThoaiVeQR',
              ['qr-modal; modal-ticket-container','ticketDangChon'],
              ['hienThiQRHoacVeDaHuy()','closeQrModal()'])
    s.text(560,1104,'Hình thoi đặc: màn hình chứa các thành phần giao diện; không phải quan hệ bảng dữ liệu.',19,False,MUTED,'center')
    s.save()

    s=Scene('uc16-lop-man-hinh','UC16 Biểu đồ lớp màn hình',1120,1180,'Biểu đồ lớp màn hình')
    for start,dest in [(400,(270,450)),(720,(850,450))]:composition(s,start,269,*dest)
    composition(s,540,269,540,735);s.line(540,735,270,800)
    composition(s,580,269,580,735);s.line(580,735,850,800)
    class_box(s,260,25,600,'TramCheckInUI',
              ['selectedEventId; isProcessing','html5QrCode'],
              ['loadOrganizerEvents()','processCheckInToken(token)','checkInManual()','hienThiKetQua()'])
    class_box(s,35,450,470,'BoChonSuKien',
              ['event-select: Select','danhSachSuKien'],
              ['hienThiSuKienCuaToi()','laySuKienDangChon()'])
    class_box(s,615,450,470,'BoQuetCameraQR',
              ['reader: CameraView','trangThaiCamera'],
              ['startScanner()','stopScanner()','onDecoded(token)'])
    class_box(s,35,800,470,'NhapTokenThuCong',
              ['manual-token: TextBox','nutXacNhan: Button'],
              ['kiemTraTokenKhongRong()','guiTokenDenBoXuLyChung()'])
    class_box(s,615,800,470,'BangKetQuaCheckIn',
              ['result-box; result-title','result-details'],
              ['hienThiThanhCong(ketQua)','hienThiLoi(thongBao)'])
    s.text(560,1152,'Các lớp biểu diễn trách nhiệm thiết kế của trang HTML và các thành phần trên cùng màn hình.',19,False,MUTED,'center')
    s.save()


def obj(s,x,y,w,title,subtitle=None):
    h=84 if subtitle else 65;s.rect(x,y,w,h,fill=BLUE,stroke='#111111')
    s.text(x+w/2,y+31,title,22,True,align='center',max_width=w-15)
    tw=pdfmetrics.stringWidth(title,'UiBold',22)
    s.line(x+w/2-tw/2,y+35,x+w/2+tw/2,y+35,width=1)
    if subtitle:s.text(x+w/2,y+64,subtitle,19,align='center',max_width=w-15)


def communications():
    s=Scene('uc14-cong-tac-man-hinh','UC14 Biểu đồ cộng tác luồng màn hình',1120,1040,'Biểu đồ cộng tác')
    s.actor(560,35,'Người tham gia')
    s.line(560,150,560,245,arrow=True)
    s.lines(605,172,['1: moDanhSach()','2: doiDieuKienLoc()','3: chonMaVe(ticketId)'],size=20,gap=28)
    obj(s,300,245,520,':ManHinhSuKienDaDangKy','Trang danh sách và dữ liệu vé đã tải')
    s.link([(300,287),(10,287),(10,552),(30,552)])
    s.lines(30,395,['1.1: layVeCuaToi(userId)','1.2: traDanhSachVeVaQR(data)'],size=20,gap=32)
    obj(s,30,510,400,':DangKyController','Dịch vụ dữ liệu vé của người đăng nhập')
    s.link([(820,287),(1110,287),(1110,552),(1090,552)])
    s.lines(715,395,['2.1: locDanhSachDaTai()','2.2: hienThiKetQuaLoc()'],size=20,gap=32)
    obj(s,690,510,400,':BoLocSuKien','Cập nhật bảng tại trình duyệt')
    s.line(560,329,560,780,arrow=True,both=True)
    s.lines(580,627,['3.1: mo(veDaChon)','3.2 [CONFIRMED]: hienQR()','3.2a [CANCELLED]: hienVeDaHuy()','4: dongVaTroLaiDanhSach()'],size=20,gap=32)
    obj(s,290,780,540,':HopThoaiVeQR','Cửa sổ trên trang, sử dụng dữ liệu đã tải')
    s.text(560,953,'Đối tượng được gạch chân; số thông điệp thể hiện thứ tự trao đổi, chữ a chỉ nhánh thay thế.',19,False,MUTED,'center')
    s.text(560,988,'Mở hộp thoại QR không phát sinh yêu cầu tải vé lần thứ hai.',21,True,align='center')
    s.save()

    s=Scene('uc16-cong-tac-man-hinh','UC16 Biểu đồ cộng tác luồng màn hình',1120,1130,'Biểu đồ cộng tác')
    s.actor(560,35,'Ban tổ chức')
    s.line(560,150,560,260,arrow=True)
    s.lines(600,164,['1: moTram()','2: chonSuKien(eventId)','3: batCamera()','4: nhapTokenVaXacNhan()'],size=20,gap=26)
    obj(s,310,260,500,':TramCheckInUI','Chọn sự kiện và bộ xử lý token dùng chung')
    s.link([(310,302),(10,302),(10,582),(25,582)])
    s.lines(25,407,['3.1: startScanner()','3.2: onDecoded(token)','3.3: stopScanner()'],size=20,gap=30)
    obj(s,25,540,390,':BoQuetCameraQR','Camera và callback giải mã QR')
    s.link([(810,302),(1110,302),(1110,582),(1095,582)])
    s.lines(710,400,['1.1: laySuKienCuaToi()','1.2: traDanhSachSuKien()','4.1: checkIn(eventId, token)','4.2: traKetQuaHoacLoi()'],size=20,gap=30)
    obj(s,705,540,390,':CheckInController','Xác thực vé và ghi nhận tham dự')
    s.line(560,344,560,850,arrow=True)
    s.lines(583,689,['5 [success]: hienThiThanhCong()','5a [error]: hienThiLoi()'],size=20,gap=34)
    obj(s,310,850,500,':BangKetQuaCheckIn','Vùng kết quả ngay trong trạm check-in')
    s.lines(25,210,['4.0 [isProcessing]:','bỏ qua lần gọi mới','6: boCoSau2Giay()'],size=19,gap=28,color=MUTED)
    # A self-message link, not a transition to a second page.
    s.line(310,290,252,290);s.line(252,290,252,360);s.line(252,360,310,330,arrow=True)
    s.text(560,1039,'Callback camera và token thủ công cùng gọi processCheckInToken(token).',21,True,align='center')
    s.text(560,1080,'Kết quả là một vùng trên trang; sau khi chờ 2 giây, bỏ cờ xử lý để nhận vé tiếp theo.',19,False,MUTED,'center')
    s.save()


UC14_FIELDS = [
('search-input','Ô tìm kiếm','Lọc theo tên sự kiện, mã đăng ký hoặc địa điểm; không gửi truy vấn mới khi gõ.'),
('status-filter','Bộ lọc trạng thái','Tất cả, đã xác nhận, đã check-in, đã hủy; kết hợp với từ khóa.'),
('events-table-body','Bảng đăng ký','Hiển thị mã vé, sự kiện, thời gian, địa điểm, ghế, trạng thái và thao tác.'),
('Nút Mã Vé','Mở vé đang chọn','Gọi viewQrModal(ticketId), lấy vé từ allTickets đã tải.'),
('qr-modal','Hộp thoại QR','Hiển thị thông tin vé; vé hủy thay QR bằng thông báo Vé Đã Hủy.'),
('Nút Đóng / ×','Đóng hộp thoại','Trở lại danh sách, giữ nguyên nội dung tìm kiếm và bộ lọc.'),
]
UC16_FIELDS = [
('event-select','Chọn sự kiện','Nạp sự kiện của ban tổ chức; tự chọn phần tử đầu nếu có.'),
('reader','Vùng camera','Xem camera và nhận token đã giải mã.'),
('start-cam-btn','Bật camera','Mở camera; ẩn nút bật và hiện nút tắt.'),
('stop-cam-btn','Tắt camera','Dừng camera, khôi phục nút bật.'),
('manual-token','Ô token thủ công','Bỏ khoảng trắng và không nhận chuỗi rỗng.'),
('Nút Xác Nhận','Gửi token','Gửi qua bộ xử lý chung với camera.'),
('result-box','Vùng kết quả','Hiện thông tin tham dự hoặc lý do từ chối.'),
]


def new_docx():
    assert hashlib.sha256(BASE.read_bytes()).hexdigest()==BASE_HASH
    source=Document(BASE)
    with ZipFile(BASE) as z:parts={n:z.read(n) for n in z.namelist()}
    document=etree.fromstring(parts['word/document.xml']);body=document.find(qn('w:body'))
    original_nodes=[etree.tostring(x) for x in body if x.tag!=qn('w:sectPr')]
    sect=body.find(qn('w:sectPr'))
    anchor14=next(x for x in body if x.tag==qn('w:p') and ''.join(x.itertext()).startswith('3.4.4.'))
    # lxml itertext includes all run text; use the source heading index if needed.
    rels=etree.fromstring(parts['word/_rels/document.xml.rels'])
    additions={};counter=0

    def p(text,role='body',newpage=False):
        idx=49 if role=='subhead' else 1
        el=deepcopy(source.paragraphs[idx]._p)
        for child in list(el):
            if child.tag!=qn('w:pPr'):el.remove(child)
        ppr=el.find(qn('w:pPr'))
        if ppr is None:ppr=OxmlElement('w:pPr');el.insert(0,ppr)
        for old in list(ppr):
            if old.tag in [qn('w:pageBreakBefore'),qn('w:keepNext'),qn('w:ind'),qn('w:jc')]:ppr.remove(old)
        if newpage:ppr.append(OxmlElement('w:pageBreakBefore'))
        if role in ['subhead','minor']:ppr.append(OxmlElement('w:keepNext'))
        if role=='caption':
            a=OxmlElement('w:jc');a.set(qn('w:val'),'center');ppr.append(a)
        r=OxmlElement('w:r');rpr=OxmlElement('w:rPr');f=OxmlElement('w:rFonts')
        for a in ['ascii','hAnsi','eastAsia','cs']:f.set(qn('w:'+a),'Times New Roman')
        rpr.append(f);sz=OxmlElement('w:sz');sz.set(qn('w:val'),'24' if role=='caption' else '28');rpr.append(sz)
        color=OxmlElement('w:color');color.set(qn('w:val'),'000000');rpr.append(color)
        if role in ['subhead','minor']:rpr.append(OxmlElement('w:b'))
        if role=='caption':rpr.append(OxmlElement('w:i'))
        r.append(rpr);t=OxmlElement('w:t');t.text=text;r.append(t);el.append(r)
        return el

    def picture(name,maxheight=6.3):
        nonlocal counter
        counter+=1;path=ASSETS/(name+'.png');w,h=Image.open(path).size
        width=6.10;height=width*h/w
        if height>maxheight:width*=maxheight/height
        tmp=Document();tmp.add_picture(str(path),width=Inches(width));el=deepcopy(tmp.paragraphs[-1]._p)
        for b in el.xpath('.//a:blip'):b.set(qn('r:embed'),f'rIdScreen{counter}')
        for dp in el.xpath('.//wp:docPr'):
            dp.set('id',str(1000+counter));dp.set('name',name)
            dp.set('descr',next(f['title'] for f in FIGURES if f['id']==name))
        ppr=OxmlElement('w:pPr');jc=OxmlElement('w:jc');jc.set(qn('w:val'),'center');ppr.append(jc)
        spacing=OxmlElement('w:spacing');spacing.set(qn('w:line'),'240');spacing.set(qn('w:lineRule'),'auto');spacing.set(qn('w:after'),'80');ppr.append(spacing)
        el.insert(0,ppr)
        rel=etree.SubElement(rels,'{http://schemas.openxmlformats.org/package/2006/relationships}Relationship')
        rel.set('Id',f'rIdScreen{counter}');rel.set('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/image')
        rel.set('Target',f'media/screen-design-{name}.png');additions[f'word/media/screen-design-{name}.png']=path.read_bytes()
        return el

    def table(headers,rows,widths):
        tmp=Document();t=tmp.add_table(rows=1,cols=len(headers));t.autofit=False
        for col,w in zip(t.columns,widths):col.width=Inches(w)
        tpr=t._tbl.tblPr
        borders=OxmlElement('w:tblBorders')
        for side in ['top','left','bottom','right','insideH','insideV']:
            b=OxmlElement('w:'+side);b.set(qn('w:val'),'single');b.set(qn('w:sz'),'4');b.set(qn('w:color'),'D9D9D9');borders.append(b)
        tpr.append(borders);margins=OxmlElement('w:tblCellMar')
        for side in ['top','left','bottom','right']:
            m=OxmlElement('w:'+side);m.set(qn('w:w'),'95');m.set(qn('w:type'),'dxa');margins.append(m)
        tpr.append(margins)
        for i,h in enumerate(headers):t.rows[0].cells[i].text=h
        for row in rows:
            cells=t.add_row().cells
            for c,txt in zip(cells,row):c.text=txt
        for rn,row in enumerate(t.rows):
            trpr=row._tr.get_or_add_trPr();trpr.append(OxmlElement('w:cantSplit'))
            if rn==0:trpr.append(OxmlElement('w:tblHeader'))
            for ci,c in enumerate(row.cells):
                c.width=Inches(widths[ci]);tcpr=c._tc.get_or_add_tcPr()
                va=OxmlElement('w:vAlign');va.set(qn('w:val'),'center');tcpr.append(va)
                if rn==0:
                    shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'E8F4FA');tcpr.append(shade)
                for pp in c.paragraphs:
                    pp.paragraph_format.line_spacing=1.12
                    pp.paragraph_format.space_after=Inches(.025)
                    for rr in pp.runs:
                        rr.font.name='Times New Roman';rr.font.size=Inches(11.5/72);rr.bold=rn==0
        return deepcopy(t._tbl)

    def add_14():
        els=[]
        def add(x):els.append(x)
        add(p('c. Thiết kế màn hình', 'subhead',True))
        add(p('Màn hình chính trình bày danh sách sự kiện đã đăng ký của người tham gia. Bộ lọc và bảng được bố trí trên cùng trang; mã QR được xem trong hộp thoại mà không rời danh sách. Các hình dùng dữ liệu minh họa.'))
        add(picture('uc14-man-hinh-danh-sach',4.0))
        add(p('Thiết kế màn hình danh sách sự kiện đã đăng ký của UC14', 'caption'))
        add(table(['Thành phần','Vai trò','Xử lý trên màn hình'],UC14_FIELDS,[1.37,1.25,3.48]))
        add(p('Hộp thoại vé và trạng thái hiển thị','minor',True))
        add(picture('uc14-hop-thoai-ma-qr',4.5))
        add(p('Hai trạng thái minh họa của hộp thoại vé trong UC14', 'caption'))
        add(table(['Trạng thái','Quy tắc hiển thị'],[
            ('Đang tải / tải lỗi','Bảng hiện thông báo tải; nếu lỗi thì hiển thị nguyên nhân tại vùng dữ liệu.'),
            ('Danh sách rỗng','Thông báo không tìm thấy sự kiện phù hợp; có liên kết khám phá sự kiện.'),
            ('CONFIRMED','Hiển thị ảnh QR, mã đăng ký, token, tên sự kiện, ghế và thông tin người tham gia.'),
            ('Đã check-in','Hiển thị nhãn và thời gian đã check-in. Đăng ký vẫn có trạng thái CONFIRMED; nhãn dựa trên dữ liệu check-in.'),
            ('CANCELLED','Thay ảnh QR bằng Vé Đã Hủy; không sử dụng vé để ghi nhận tham dự.')],[1.45,4.65]))
        add(p('Nút Chi Tiết dẫn sang use case xem chi tiết sự kiện; thao tác Hủy thuộc use case hủy đăng ký. Đóng hộp thoại không làm mất bộ lọc hay danh sách đã tải.'))
        add(p('d. Biểu đồ lớp màn hình','subhead',True))
        add(p('Các lớp mô hình hóa trách nhiệm của trang, bộ lọc, bảng và hộp thoại. Trong mã hiện tại, các trách nhiệm này được triển khai bằng HTML và các hàm JavaScript tương ứng, không phải các lớp dữ liệu nghiệp vụ.'))
        add(picture('uc14-lop-man-hinh',6.4))
        add(p('Biểu đồ lớp màn hình của UC14', 'caption'))
        add(p('ManHinhSuKienDaDangKy chứa các thành phần giao diện. allTickets giữ dữ liệu vé; viewQrModal() lấy đúng vé từ danh sách này. Các phép lọc và đóng hộp thoại không tạo yêu cầu ghi dữ liệu.'))
        add(p('e. Biểu đồ cộng tác luồng màn hình','subhead',True))
        add(p('Biểu đồ dùng các đối tượng giao diện và thông điệp đánh số để thể hiện sự cộng tác. Các mũi tên hai chiều mô tả trao đổi yêu cầu và kết quả trên cùng liên kết.'))
        add(picture('uc14-cong-tac-man-hinh',5.6))
        add(p('Biểu đồ cộng tác luồng màn hình của UC14', 'caption'))
        add(table(['Thông điệp','Ý nghĩa'],[
            ('1 → 1.1 → 1.2','Mở trang, lấy vé của tài khoản đang đăng nhập, trả dữ liệu kèm QR về màn hình.'),
            ('2 → 2.1 → 2.2','Lọc allTickets tại trình duyệt và cập nhật bảng kết quả.'),
            ('3 → 3.1 → 3.2 / 3.2a','Mở vé đã chọn; hiển thị QR hoặc thông báo vé đã hủy theo trạng thái.'),
            ('4','Đóng hộp thoại, tiếp tục làm việc với danh sách hiện tại.')],[1.55,4.55]))
        return els

    def add_16():
        els=[]
        def add(x):els.append(x)
        add(p('c. Thiết kế màn hình', 'subhead',True))
        add(p('Trạm check-in là một màn hình của ban tổ chức. Từ trên xuống gồm bộ chọn sự kiện, vùng camera, điều khiển bật/tắt, ô nhập token thủ công và vùng kết quả.'))
        add(picture('uc16-man-hinh-tram',4.45))
        add(p('Thiết kế bố cục trạm check-in của UC16', 'caption'))
        add(table(['Thành phần','Vai trò','Xử lý trên màn hình'],UC16_FIELDS,[1.25,1.2,3.65]))
        add(p('Kết quả và các trạng thái thao tác','minor',True))
        add(picture('uc16-ket-qua-checkin',3.75))
        add(p('Hai kết quả minh họa tại vùng thông báo của trạm check-in', 'caption'))
        add(table(['Trạng thái','Phản hồi và thao tác tiếp theo'],[
            ('Chưa chọn sự kiện','Yêu cầu chọn sự kiện trước khi gửi mã; chưa tạo lượt tham dự.'),
            ('Camera không mở được','Hiển thị lỗi; ban tổ chức có thể dùng ô nhập token thủ công.'),
            ('Token thủ công rỗng','Thông báo cần nhập token; không gửi yêu cầu check-in.'),
            ('Đang xử lý','Bỏ qua callback hoặc lần gửi mới khi isProcessing đang bật. Đây là cờ cục bộ của trang.'),
            ('Thành công','Hiện thông tin người tham dự và thời gian; dữ liệu được lưu thành CheckIn.'),
            ('Từ chối','Hiện lý do: mã không tồn tại, sai sự kiện, đăng ký hủy hoặc đã check-in; có thể xử lý vé tiếp theo.'),
            ('Sau phản hồi','Sau 2 giây bỏ cờ isProcessing ở cả thành công và lỗi. Camera có thể tiếp tục hoạt động.')],[1.55,4.55]))
        add(p('Thông báo dùng đồng thời chữ và màu để phân biệt kết quả. Mã nhập thủ công là qrCodeToken, không phải registrationCode. Vùng kết quả nằm trong trang, không chuyển tới một màn hình thành công riêng.'))
        add(p('d. Biểu đồ lớp màn hình','subhead',True))
        add(p('TramCheckInUI điều phối các thành phần giao diện. Bộ quét camera và ô token thủ công đưa dữ liệu vào cùng một hàm xử lý; bảng kết quả chỉ trình bày phản hồi.'))
        add(picture('uc16-lop-man-hinh',6.45))
        add(p('Biểu đồ lớp màn hình của UC16', 'caption'))
        add(p('Các lớp là mô hình thiết kế của các thành phần HTML và hàm JavaScript. isProcessing hỗ trợ hạn chế gửi lặp tại giao diện; ràng buộc mỗi đăng ký có tối đa một CheckIn thuộc xử lý nghiệp vụ và cơ sở dữ liệu.'))
        add(p('e. Biểu đồ cộng tác luồng màn hình','subhead',True))
        add(p('Các đối tượng trong biểu đồ phối hợp trên cùng màn hình trạm. Callback từ camera và token nhập thủ công cùng đi qua processCheckInToken().'))
        add(picture('uc16-cong-tac-man-hinh',5.65))
        add(p('Biểu đồ cộng tác luồng màn hình của UC16', 'caption'))
        add(table(['Thông điệp','Ý nghĩa'],[
            ('1 → 1.1 → 1.2; 2','Tải danh sách sự kiện của ban tổ chức và chọn sự kiện cần kiểm soát.'),
            ('3 → 3.1 → 3.2 / 3.3','Bật camera, nhận token đã giải mã; dừng camera khi có yêu cầu.'),
            ('4 / callback 3.2 → 4.1','Kiểm tra đầu vào và cờ xử lý, gửi eventId và token để xác thực vé.'),
            ('4.2 → 5 / 5a → 6','Nhận phản hồi, cập nhật vùng kết quả; sau thời gian chờ cho phép xử lý lượt tiếp theo.')],[1.75,4.35]))
        return els

    for el in add_14():anchor14.addprevious(el)
    for el in add_16():sect.addprevious(el)
    parts['word/document.xml']=etree.tostring(document,encoding='UTF-8',xml_declaration=True,standalone=True)
    parts['word/_rels/document.xml.rels']=etree.tostring(rels,encoding='UTF-8',xml_declaration=True,standalone=True)
    with ZipFile(OUT,'w',ZIP_DEFLATED) as z:
        for n,b in {**parts,**additions}.items():z.writestr(n,b)
    with ZipFile(BASE) as a,ZipFile(OUT) as b:
        changed=[n for n in a.namelist() if a.read(n)!=b.read(n)]
        assert set(changed)=={'word/document.xml','word/_rels/document.xml.rels'}
    # Existing XML nodes remain as an ordered, byte-identical subsequence.
    finalnodes=[etree.tostring(x) for x in body]
    pos=0
    for target in original_nodes:
        while pos<len(finalnodes) and finalnodes[pos]!=target:pos+=1
        assert pos<len(finalnodes),'Original report content changed'
        pos+=1
    d=Document(OUT);txt='\n'.join(pp.text for pp in d.paragraphs)
    assert len(d.inline_shapes)==12
    for heading in ['c. Thiết kế màn hình','d. Biểu đồ lớp màn hình','e. Biểu đồ cộng tác luồng màn hình']:assert txt.count(heading)==2
    assert len(d.tables)==6
    assert hashlib.sha256(BASE.read_bytes()).hexdigest()==BASE_HASH
    print(json.dumps(dict(output=str(OUT),figures=len(d.inline_shapes),new_figures=8,tables=len(d.tables),base_unchanged=True,package_changed=changed),ensure_ascii=False,indent=2))


def preview():
    (ASSETS/'manifest.json').write_text(json.dumps(FIGURES,ensure_ascii=False,indent=2),encoding='utf-8')
    cards=[]
    for f in FIGURES:
        cards.append(f'<section><p>{html.escape(f["kind"])}</p><h2>{html.escape(f["title"])}</h2><a href="{f["svg"]}">Mở SVG</a> · <a href="{f["png"]}">Mở PNG</a><img src="{f["svg"]}" alt="{html.escape(f["title"])}"></section>')
    page='''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>UC14 UC16 Thiết kế màn hình</title><style>
body{font:16px/1.6 Arial,sans-serif;background:#f1f5f9;color:#0f172a;margin:0}header{padding:28px;background:#102d4d;color:white}main{max-width:1200px;margin:auto;padding:20px}section{background:white;padding:24px;border:1px solid #d9e1ec;margin-bottom:24px}h1,h2{line-height:1.3}section p{color:#64748b}img{display:block;max-width:100%;height:auto;margin:24px auto}a{color:#4f46e5}header a{color:#c7d2fe}</style><header><h1>UC14 và UC16 Thiết kế màn hình</h1><p>Thiết kế minh họa, lớp màn hình và biểu đồ cộng tác · 07/11/2026</p><p><a href="../Noi_dung_UC14_UC16_hoan_thien.docx">Mở báo cáo Word hoàn thiện</a></p></header><main>'''
    page+='\n'.join(cards)+'</main></html>'
    (ASSETS/'index.html').write_text(page,encoding='utf-8')
    (ASSETS/'README.md').write_text('''# UC14 và UC16 thiết kế màn hình

Mở index.html để xem bốn hình thiết kế màn hình, hai biểu đồ lớp màn hình và hai biểu đồ cộng tác.
SVG là nguồn vector chỉnh sửa được; PNG độ phân giải cao đã được nhúng vào bản Word.
Dữ liệu, mã QR và camera trong thiết kế là minh họa, không phải ảnh kiểm thử ứng dụng đang chạy.
Màu giao diện theo css/style.css; các điều khiển và luồng theo registered-events.html và organizer/checkin.html.
Các hình chữ nhật có tên đối tượng gạch chân và thông điệp đánh số là biểu đồ cộng tác, không dùng trục thời gian.
Source dựng: ../work/screens-20261107/build_continuation.py. Không thay đổi mã ứng dụng hay CSDL.
''',encoding='utf-8')


def main():
    ASSETS.mkdir(exist_ok=True)
    mockups();screen_classes();communications();new_docx();preview()


if __name__=='__main__':main()
