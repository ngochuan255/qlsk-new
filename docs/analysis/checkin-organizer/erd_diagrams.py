"""Logical business model and physical ERD from read-only MySQL metadata."""
from pathlib import Path
from collections import defaultdict
import json

ROOT = Path(__file__).resolve().parent

LOGICAL = r'''
top to bottom direction
hide circle
skinparam linetype polyline
skinparam nodesep 65
skinparam ranksep 65
entity "VAI TRÒ" as roles #DBEAFE {
  * Mã vai trò <<PK>>
  --
  * Tên vai trò <<AK>>
}
entity "TÀI KHOẢN" as users #DBEAFE {
  * Mã tài khoản <<PK>>
  --
  * Tên đăng nhập <<AK>>
  * Email <<AK>>
  * Mật khẩu băm
  * Họ tên
  Số điện thoại
  Hoạt động
  Ngày tạo / cập nhật
}
entity "DANH MỤC" as categories #DBEAFE {
  * Mã danh mục <<PK>>
  --
  * Tên danh mục <<AK>>
  Mô tả
  Ngày tạo
}
entity "SỰ KIỆN" as events #FEF3C7 {
  * Mã sự kiện <<PK>>
  --
  * Tên sự kiện
  Mô tả
  * Thời gian bắt đầu / kết thúc
  * Địa điểm
  * Sức chứa
  * Trạng thái sự kiện
  Dự toán
  Ảnh bìa
  Có sơ đồ ghế / số hàng / số cột
  Có lịch sử đăng ký
  Thời điểm duyệt
  Ngày tạo / cập nhật
}
entity "GHẾ" as seats #DCFCE7 {
  * Mã định danh ghế <<PK>>
  --
  * Mã ghế trong sự kiện
  * Hàng / cột
  Loại ghế
  Đã đặt
  Ngày tạo
  --
  AK: (Sự kiện, mã ghế)
}
entity "ĐĂNG KÝ" as registrations #DCFCE7 {
  * Mã định danh đăng ký <<PK>>
  --
  * Mã đăng ký <<AK>>
  * Token QR <<AK>>
  * Trạng thái: xác nhận / đã hủy
  Thời điểm đăng ký
  Thời điểm hủy
}
entity "LƯỢT CHECK-IN" as check_ins #DCFCE7 {
  * Mã lượt check-in <<PK>>
  --
  Thời điểm check-in
  Ghi chú
  --
  AK: Đăng ký
}
entity "KHOẢN CHI" as expenses #FCE7F3 {
  * Mã khoản chi <<PK>>
  --
  * Tiêu đề
  Mô tả
  * Số tiền
  * Ngày chi
  Ghi chú
  Ngày tạo
}
entity "ĐÁNH GIÁ" as feedbacks #FCE7F3 {
  * Mã đánh giá <<PK>>
  --
  * Số sao
  Bình luận
  Ngày tạo
  --
  AK: (Sự kiện, người đánh giá)
}
roles ||--o{ users : "phân quyền"
categories ||--o{ events : "phân loại"
users ||--o{ events : "tổ chức"
users |o--o{ events : "duyệt (Admin)"
events ||--o{ seats : "bố trí"
events ||--o{ registrations : "nhận đăng ký"
users ||--o{ registrations : "đăng ký"
seats |o--o| registrations : "gán ghế [L1]"
registrations ||--o| check_ins : "được điểm danh"
events ||--o{ check_ins : "ghi nhận tại"
users ||--o{ check_ins : "thực hiện quét"
events ||--o{ expenses : "phát sinh"
users ||--o{ expenses : "lập khoản chi"
events ||--o{ feedbacks : "nhận đánh giá"
users ||--o{ feedbacks : "viết đánh giá"
legend bottom
  MỨC LOGIC — 9 thực thể, 15 liên kết; theo mô hình entity/nghiệp vụ.
  PK: khóa định danh; AK: khóa duy nhất; *: thuộc tính bắt buộc theo mô hình.
  || = 1; |o = 0..1; o{ = 0..n. FK được biểu diễn bằng liên kết.
  [L1] Ghế–đăng ký 0..1 ở cả hai đầu theo @OneToOne hiện tại.
  CSDL thực tế chưa có UNIQUE(seat_id); xem bản vật lý.
  Các vai trò tổ chức/duyệt/quét/lập là những liên kết riêng của cùng TÀI KHOẢN.
endlegend
'''


def grouped_indexes(snapshot, table):
    indexes = defaultdict(list)
    for row in snapshot['indexes']:
        if row['TABLE_NAME'] == table:
            indexes[row['INDEX_NAME']].append(row)
    return indexes


def physical_body(snapshot):
    blocks = [
        'top to bottom direction', 'hide circle', 'skinparam linetype polyline',
        'skinparam nodesep 65', 'skinparam ranksep 65',
    ]
    # Declaration order favors central placement of the event/registration chain.
    order = ['roles', 'users', 'categories', 'events', 'seats', 'registrations',
             'check_ins', 'expenses', 'feedbacks']
    for table in order:
        columns = [c for c in snapshot['columns'] if c['TABLE_NAME'] == table]
        assert columns, table
        keys = [k for k in snapshot['keys'] if k['TABLE_NAME'] == table]
        fk_cols = {k['COLUMN_NAME'] for k in keys if k['CONSTRAINT_TYPE'] == 'FOREIGN KEY'}
        unique = grouped_indexes(snapshot, table)
        single_unique = {rows[0]['COLUMN_NAME'] for name, rows in unique.items()
                         if name != 'PRIMARY' and rows[0]['NON_UNIQUE'] == '0' and len(rows) == 1}
        blocks.append(f'entity "{table}" as {table} #E8F0FB {{')
        for col in columns:
            name = col['COLUMN_NAME']
            tags = []
            if col['COLUMN_KEY'] == 'PRI': tags.append('PK')
            if name in fk_cols: tags.append('FK')
            if name in single_unique: tags.append('UQ')
            if 'auto_increment' in col['EXTRA']: tags.append('AI')
            tag = f' <<{",".join(tags)}>>' if tags else ''
            sql_type = 'ENUM [E]' if table == 'events' and name == 'status' else (
                'ENUM [R]' if table == 'registrations' and name == 'status' else col['COLUMN_TYPE'].upper())
            required = '* ' if col['IS_NULLABLE'] == 'NO' else ''
            blocks.append(f'  {required}{name} : {sql_type}{tag}')
            if name == 'id': blocks.append('  --')
        multi = [(name, rows) for name, rows in unique.items()
                 if rows[0]['NON_UNIQUE'] == '0' and len(rows) > 1]
        if multi:
            blocks.append('  --')
            for name, rows in multi:
                cols = ', '.join(r['COLUMN_NAME'] for r in rows)
                blocks.append(f'  UQ {name} ({cols})')
        blocks.append('}')
    for key in snapshot['keys']:
        if key['CONSTRAINT_TYPE'] != 'FOREIGN KEY':
            continue
        table, parent, col = key['TABLE_NAME'], key['REFERENCED_TABLE_NAME'], key['COLUMN_NAME']
        column = next(c for c in snapshot['columns'] if c['TABLE_NAME'] == table and c['COLUMN_NAME'] == col)
        mandatory_parent = '||' if column['IS_NULLABLE'] == 'NO' else '|o'
        unique_fk = any(rows[0]['NON_UNIQUE'] == '0' and len(rows) == 1 and rows[0]['COLUMN_NAME'] == col
                        for rows in grouped_indexes(snapshot, table).values())
        child_end = 'o|' if unique_fk else 'o{'
        blocks.append(f'{parent} {mandatory_parent}--{child_end} {table} : "{col}"')
    blocks.extend([
        'legend bottom',
        f'  MỨC VẬT LÝ — qlsk_db, MySQL {snapshot["databaseVersion"]}; snapshot 17/10/2026.',
        '  9 bảng InnoDB; collation utf8mb4_0900_ai_ci. Nguồn: information_schema chỉ đọc.',
        '  PK: primary key; FK: foreign key; UQ: unique; AI: auto_increment; *: NOT NULL.',
        '  Không có dấu * = cho phép NULL. Tên cạnh là cột FK ở bảng con.',
        "  [E] ENUM('DRAFT','APPROVED','OPEN_FOR_REGISTRATION','FULL',",
        "           'ONGOING','COMPLETED','CANCELLED'). [R] ENUM('CONFIRMED','CANCELLED').",
        '  CHECK feedbacks.rating: 1 <= rating <= 5.',
        '  registrations.seat_id KHÔNG UNIQUE: mỗi ghế có thể được nhiều đăng ký tham chiếu ở CSDL.',
        '  DEFAULT, chỉ mục và ON DELETE/UPDATE chi tiết: xem ERD.md / schema-snapshot.json.',
        'endlegend',
    ])
    return '\n'.join(blocks)


def write_dictionary(snapshot):
    lines = [
        '# ERD logic và vật lý — QLSK', '',
        '**[Mở riêng hai ERD](erd.html)** · [Logic SVG](svg/erd-01-logic.svg) · '
        '[Vật lý SVG](svg/erd-02-vat-ly.svg) · [Logic PNG](png/erd-01-logic.png) · '
        '[Vật lý PNG](png/erd-02-vat-ly.png).', '',
        '## Cơ sở và phạm vi', '',
        'Hai biểu đồ bao quát toàn bộ 9 thực thể/bảng QLSK liên quan tài khoản, sự kiện, '
        'đăng ký, ghế, check-in, khoản chi và đánh giá. Đây là ERD dữ liệu; không chứa các lớp giao diện/điều khiển của biểu đồ lớp phân tích.', '',
        '- **Logic:** theo các entity hiện tại và quan hệ nghiệp vụ, dùng tên tiếng Việt, khóa định danh/khóa duy nhất và lực lượng tham gia; không đưa kiểu dữ liệu SQL, chỉ mục, engine hay hành vi xóa của MySQL vào mô hình này.',
        '- **Vật lý:** lấy trực tiếp metadata của `qlsk_db` qua `information_schema` bằng kết nối chỉ đọc ngày **17/10/2026**. '
        f'MySQL **{snapshot["databaseVersion"]}**. Không truy vấn hoặc đóng gói dữ liệu người dùng; không thay đổi CSDL. '
        'Bản vật lý phản ánh cấu trúc hiện có, không trộn những ràng buộc mới chỉ có trong Java.',
        '- **Tệp chứng cứ:** [schema-snapshot.json](schema-snapshot.json) chứa bảng, cột, chỉ mục, PK/UQ/FK và CHECK; không chứa thông tin kết nối hay mật khẩu.', '',
        '## Các khác biệt cần biết', '',
        '| Vấn đề | Mức logic/entity | CSDL thực tế / biểu đồ vật lý |',
        '|---|---|---|',
        '| Ghế – đăng ký | `Registration.seat` khai báo `@OneToOne`: mỗi đăng ký có 0..1 ghế, mỗi ghế có 0..1 đăng ký | `seat_id` cho phép NULL, có FK nhưng **không UNIQUE**: mỗi ghế có thể được 0..n đăng ký tham chiếu. Không tự thêm UQ vào bản vật lý |',
        '| Lịch sử đăng ký | Có thuộc tính `hasRegistrationHistory` trong Event | Có cột `events.has_registration_history BIT(1) NULL`, không có default hữu hiệu. `database/schema.sql` chưa có cột này |',
        '| Trạng thái | Java dùng enum ánh xạ chuỗi | MySQL hiện dùng ENUM cho events.status và registrations.status; SQL gốc còn dùng VARCHAR |',
        '| Collation | Không thuộc mức logic | Tất cả bảng hiện dùng `utf8mb4_0900_ai_ci`; SQL gốc tạo database với `utf8mb4_unicode_ci` |',
        '| Giá trị mặc định | `@Builder.Default` là mặc định phía Java | Không suy ra DEFAULT CSDL từ Java: ví dụ status và has_registration_history hiện không có default hữu hiệu |', '',
        'Do vậy, quan hệ ghế–đăng ký ở bản logic và vật lý được cố ý vẽ khác nhau. Muốn CSDL bảo đảm quan hệ 1–1 như entity thì cần kiểm tra dữ liệu và thiết kế migration riêng; công việc hiện tại chỉ vẽ và đối chiếu.', '',
        '## Đọc bội số và khóa', '',
        '- `||`: đúng một; `|o` / `o|`: không hoặc một; `o{`: không hoặc nhiều.',
        '- Bội số cạnh mỗi đầu biểu diễn số bản ghi ở đầu đó cho một bản ghi ở đầu đối diện. Ví dụ `roles ||--o{ users`: mỗi user có đúng một role; một role có thể có 0..n user.',
        '- PK là khóa chính; AK là khóa duy nhất ở mức logic; UQ là unique ở CSDL; FK là khóa ngoại; AI là tự tăng.',
        '- Dấu `*` trước thuộc tính thể hiện bắt buộc (`NOT NULL` trong bản vật lý); mặc định Java không làm cột trở thành NOT NULL.',
        '- Cùng bảng users có các quan hệ riêng với events: người tổ chức bắt buộc, người duyệt tùy chọn. Tương tự có người đăng ký, người quét, người lập khoản chi và người đánh giá.',
        '- Một đăng ký có 0..1 check-in nhờ UNIQUE(registration_id); một check-in bắt buộc có đúng một đăng ký. Không có bảng vé, trạm check-in hoặc báo cáo độc lập.', '',
        '## Quy tắc nghiệp vụ không được suy ra chỉ từ FK', '',
        'Các FK hiện tại chỉ kiểm tra từng ID tham chiếu tồn tại. Chúng không tự bảo đảm ghế và đăng ký thuộc cùng sự kiện, '
        'check-in và đăng ký thuộc cùng sự kiện, người tổ chức/người duyệt/người quét có đúng role, hoặc thời điểm hợp lệ. '
        'Không có UNIQUE(event_id,user_id) trên registrations; không vẽ ràng buộc đó như hiện trạng. '
        'CHECK số sao 1..5 tồn tại tại CSDL; điều kiện số tiền chi > 0 hiện nằm ở validation ứng dụng, không phải CHECK của bảng expenses.', '',
        '## Từ điển dữ liệu vật lý', '',
        'Mỗi bảng có khóa chính `id BIGINT AUTO_INCREMENT`. `NULL` trong cột DEFAULT dưới đây là giá trị metadata null ở cột nullable; '
        'dấu `—` ở cột NOT NULL nghĩa metadata không có default hữu hiệu. Không suy diễn thành một mệnh đề DEFAULT được khai báo rõ trong DDL. '
        'Tất cả bảng dùng InnoDB / utf8mb4_0900_ai_ci.', '',
    ]
    for table in [t['TABLE_NAME'] for t in snapshot['tables']]:
        lines += [f'### {table}', '', '| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |', '|---|---|---|---|---|']
        for c in snapshot['columns']:
            if c['TABLE_NAME'] != table: continue
            default = c['COLUMN_DEFAULT']
            if default is None: default = 'NULL' if c['IS_NULLABLE'] == 'YES' else '—'
            lines.append(f'| `{c["COLUMN_NAME"]}` | `{c["COLUMN_TYPE"]}` | {c["IS_NULLABLE"]} | `{default}` | {c["EXTRA"] or "—"} |')
        lines += ['', '**Chỉ mục đang tồn tại:**', '']
        for name, rows in grouped_indexes(snapshot, table).items():
            kind = 'PRIMARY KEY' if name == 'PRIMARY' else ('UNIQUE' if rows[0]['NON_UNIQUE'] == '0' else 'INDEX')
            cols = ', '.join(r['COLUMN_NAME'] for r in rows)
            lines.append(f'- `{name}`: {kind} (`{cols}`), {rows[0]["INDEX_TYPE"]}.')
        lines.append('')
    lines += ['## Khóa ngoại và hành vi tham chiếu', '', '| Bảng.cột | Tham chiếu | ON DELETE | ON UPDATE |', '|---|---|---|---|']
    for k in snapshot['keys']:
        if k['CONSTRAINT_TYPE'] == 'FOREIGN KEY':
            lines.append(f'| `{k["TABLE_NAME"]}.{k["COLUMN_NAME"]}` | `{k["REFERENCED_TABLE_NAME"]}.{k["REFERENCED_COLUMN_NAME"]}` | {k["DELETE_RULE"]} | {k["UPDATE_RULE"]} |')
    lines += ['', '## CHECK đang tồn tại', '']
    for c in snapshot['checks']:
        lines.append(f'- `{c["TABLE_NAME"]}.{c["CONSTRAINT_NAME"]}`: `{c["CHECK_CLAUSE"]}`.')
    lines += ['', '## Nguồn và tạo lại', '',
              '- [Entity Java](../../../src/main/java/com/qlsk/entity/) là căn cứ mô hình logic.',
              '- [schema.sql](../../../database/schema.sql) chỉ được dùng đối chiếu; không phải nguồn thay thế snapshot CSDL hiện tại.',
              '- Chạy `build_diagrams.py --jar <đường-dẫn-plantuml.jar>` để dựng lại từ snapshot được bàn giao. Script không tự kết nối CSDL.',
              '- Script dựng kiểm tra đủ bảng, cột, FK và toàn bộ unique index của metadata trong nguồn vật lý, rồi render SVG/PNG. Đã kiểm tra trực quan hai sơ đồ sau render.', '']
    (ROOT / 'ERD.md').write_text('\n'.join(lines), encoding='utf-8')


def add_erd_diagrams(register):
    snapshot = json.loads((ROOT / 'schema-snapshot.json').read_text(encoding='utf-8'))
    assert len(snapshot['tables']) == 9
    physical = physical_body(snapshot)
    # Check every physical attribute, FK, and unique key in its own table.
    assert sum(k['CONSTRAINT_TYPE'] == 'FOREIGN KEY' for k in snapshot['keys']) == 15
    assert physical.count('--o') == 15
    assert 'seats |o--o{ registrations' in physical
    assert 'registrations ||--o| check_ins' in physical
    for t in snapshot['tables']:
        table = t['TABLE_NAME']
        assert f'entity "{table}"' in physical
        table_body = physical.split(f'entity "{table}"', 1)[1].split('}', 1)[0]
        cols = [c for c in snapshot['columns'] if c['TABLE_NAME'] == table]
        assert sum(' :' in line for line in table_body.splitlines()) == len(cols)
        for col in cols:
            assert any(re_column(line, col['COLUMN_NAME']) for line in table_body.splitlines())
        for name, rows in grouped_indexes(snapshot, table).items():
            if name == 'PRIMARY' or rows[0]['NON_UNIQUE'] != '0': continue
            if len(rows) > 1: assert f'UQ {name}' in physical
            else:
                line = next(l for l in table_body.splitlines() if re_column(l, rows[0]['COLUMN_NAME']))
                assert 'UQ' in line
    register('erd-01-logic', 'ERD mức logic — QLSK', 'Thực thể liên kết', [], LOGICAL)
    register('erd-02-vat-ly', 'ERD mức vật lý — MySQL hiện tại', 'Thực thể liên kết', [], physical)
    write_dictionary(snapshot)


def re_column(line, name):
    return line.strip().removeprefix('* ').startswith(name + ' :')
