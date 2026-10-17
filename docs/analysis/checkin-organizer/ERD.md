# ERD logic và vật lý — QLSK

**[Mở riêng hai ERD](erd.html)** · [Logic SVG](svg/erd-01-logic.svg) · [Vật lý SVG](svg/erd-02-vat-ly.svg) · [Logic PNG](png/erd-01-logic.png) · [Vật lý PNG](png/erd-02-vat-ly.png).

## Cơ sở và phạm vi

Hai biểu đồ bao quát toàn bộ 9 thực thể/bảng QLSK liên quan tài khoản, sự kiện, đăng ký, ghế, check-in, khoản chi và đánh giá. Đây là ERD dữ liệu; không chứa các lớp giao diện/điều khiển của biểu đồ lớp phân tích.

- **Logic:** theo các entity hiện tại và quan hệ nghiệp vụ, dùng tên tiếng Việt, khóa định danh/khóa duy nhất và lực lượng tham gia; không đưa kiểu dữ liệu SQL, chỉ mục, engine hay hành vi xóa của MySQL vào mô hình này.
- **Vật lý:** lấy trực tiếp metadata của `qlsk_db` qua `information_schema` bằng kết nối chỉ đọc ngày **17/10/2026**. MySQL **8.0.46**. Không truy vấn hoặc đóng gói dữ liệu người dùng; không thay đổi CSDL. Bản vật lý phản ánh cấu trúc hiện có, không trộn những ràng buộc mới chỉ có trong Java.
- **Tệp chứng cứ:** [schema-snapshot.json](schema-snapshot.json) chứa bảng, cột, chỉ mục, PK/UQ/FK và CHECK; không chứa thông tin kết nối hay mật khẩu.

## Các khác biệt cần biết

| Vấn đề | Mức logic/entity | CSDL thực tế / biểu đồ vật lý |
|---|---|---|
| Ghế – đăng ký | `Registration.seat` khai báo `@OneToOne`: mỗi đăng ký có 0..1 ghế, mỗi ghế có 0..1 đăng ký | `seat_id` cho phép NULL, có FK nhưng **không UNIQUE**: mỗi ghế có thể được 0..n đăng ký tham chiếu. Không tự thêm UQ vào bản vật lý |
| Lịch sử đăng ký | Có thuộc tính `hasRegistrationHistory` trong Event | Có cột `events.has_registration_history BIT(1) NULL`, không có default hữu hiệu. `database/schema.sql` chưa có cột này |
| Trạng thái | Java dùng enum ánh xạ chuỗi | MySQL hiện dùng ENUM cho events.status và registrations.status; SQL gốc còn dùng VARCHAR |
| Collation | Không thuộc mức logic | Tất cả bảng hiện dùng `utf8mb4_0900_ai_ci`; SQL gốc tạo database với `utf8mb4_unicode_ci` |
| Giá trị mặc định | `@Builder.Default` là mặc định phía Java | Không suy ra DEFAULT CSDL từ Java: ví dụ status và has_registration_history hiện không có default hữu hiệu |

Do vậy, quan hệ ghế–đăng ký ở bản logic và vật lý được cố ý vẽ khác nhau. Muốn CSDL bảo đảm quan hệ 1–1 như entity thì cần kiểm tra dữ liệu và thiết kế migration riêng; công việc hiện tại chỉ vẽ và đối chiếu.

## Đọc bội số và khóa

- `||`: đúng một; `|o` / `o|`: không hoặc một; `o{`: không hoặc nhiều.
- Bội số cạnh mỗi đầu biểu diễn số bản ghi ở đầu đó cho một bản ghi ở đầu đối diện. Ví dụ `roles ||--o{ users`: mỗi user có đúng một role; một role có thể có 0..n user.
- PK là khóa chính; AK là khóa duy nhất ở mức logic; UQ là unique ở CSDL; FK là khóa ngoại; AI là tự tăng.
- Dấu `*` trước thuộc tính thể hiện bắt buộc (`NOT NULL` trong bản vật lý); mặc định Java không làm cột trở thành NOT NULL.
- Cùng bảng users có các quan hệ riêng với events: người tổ chức bắt buộc, người duyệt tùy chọn. Tương tự có người đăng ký, người quét, người lập khoản chi và người đánh giá.
- Một đăng ký có 0..1 check-in nhờ UNIQUE(registration_id); một check-in bắt buộc có đúng một đăng ký. Không có bảng vé, trạm check-in hoặc báo cáo độc lập.

## Quy tắc nghiệp vụ không được suy ra chỉ từ FK

Các FK hiện tại chỉ kiểm tra từng ID tham chiếu tồn tại. Chúng không tự bảo đảm ghế và đăng ký thuộc cùng sự kiện, check-in và đăng ký thuộc cùng sự kiện, người tổ chức/người duyệt/người quét có đúng role, hoặc thời điểm hợp lệ. Không có UNIQUE(event_id,user_id) trên registrations; không vẽ ràng buộc đó như hiện trạng. CHECK số sao 1..5 tồn tại tại CSDL; điều kiện số tiền chi > 0 hiện nằm ở validation ứng dụng, không phải CHECK của bảng expenses.

## Từ điển dữ liệu vật lý

Mỗi bảng có khóa chính `id BIGINT AUTO_INCREMENT`. `NULL` trong cột DEFAULT dưới đây là giá trị metadata null ở cột nullable; dấu `—` ở cột NOT NULL nghĩa metadata không có default hữu hiệu. Không suy diễn thành một mệnh đề DEFAULT được khai báo rõ trong DDL. Tất cả bảng dùng InnoDB / utf8mb4_0900_ai_ci.

### categories

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `name` | `varchar(100)` | NO | `—` | — |
| `description` | `text` | YES | `NULL` | — |
| `created_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |

**Chỉ mục đang tồn tại:**

- `name`: UNIQUE (`name`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.

### check_ins

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `registration_id` | `bigint` | NO | `—` | — |
| `event_id` | `bigint` | NO | `—` | — |
| `check_in_time` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |
| `check_in_by` | `bigint` | NO | `—` | — |
| `note` | `varchar(255)` | YES | `NULL` | — |

**Chỉ mục đang tồn tại:**

- `fk_checkins_event`: INDEX (`event_id`), BTREE.
- `fk_checkins_user`: INDEX (`check_in_by`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.
- `registration_id`: UNIQUE (`registration_id`), BTREE.

### events

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `title` | `varchar(255)` | NO | `—` | — |
| `description` | `longtext` | YES | `NULL` | — |
| `category_id` | `bigint` | NO | `—` | — |
| `organizer_id` | `bigint` | NO | `—` | — |
| `start_time` | `datetime` | NO | `—` | — |
| `end_time` | `datetime` | NO | `—` | — |
| `location` | `varchar(255)` | NO | `—` | — |
| `max_attendees` | `int` | NO | `50` | — |
| `estimated_budget` | `decimal(15,2)` | YES | `0.00` | — |
| `status` | `enum('DRAFT','APPROVED','OPEN_FOR_REGISTRATION','FULL','ONGOING','COMPLETED','CANCELLED')` | NO | `—` | — |
| `banner_url` | `varchar(500)` | YES | `NULL` | — |
| `has_seat_map` | `tinyint(1)` | YES | `0` | — |
| `seat_rows` | `int` | YES | `0` | — |
| `seat_cols` | `int` | YES | `0` | — |
| `approved_by` | `bigint` | YES | `NULL` | — |
| `approved_at` | `datetime` | YES | `NULL` | — |
| `created_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |
| `updated_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED on update CURRENT_TIMESTAMP |
| `has_registration_history` | `bit(1)` | YES | `NULL` | — |

**Chỉ mục đang tồn tại:**

- `fk_events_approved_by`: INDEX (`approved_by`), BTREE.
- `fk_events_category`: INDEX (`category_id`), BTREE.
- `fk_events_organizer`: INDEX (`organizer_id`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.

### expenses

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `event_id` | `bigint` | NO | `—` | — |
| `title` | `varchar(200)` | NO | `—` | — |
| `description` | `text` | YES | `NULL` | — |
| `amount` | `decimal(15,2)` | NO | `0.00` | — |
| `expense_date` | `date` | NO | `—` | — |
| `note` | `varchar(255)` | YES | `NULL` | — |
| `created_by` | `bigint` | NO | `—` | — |
| `created_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |

**Chỉ mục đang tồn tại:**

- `fk_expenses_created_by`: INDEX (`created_by`), BTREE.
- `fk_expenses_event`: INDEX (`event_id`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.

### feedbacks

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `event_id` | `bigint` | NO | `—` | — |
| `user_id` | `bigint` | NO | `—` | — |
| `rating` | `int` | NO | `—` | — |
| `comment` | `text` | YES | `NULL` | — |
| `created_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |

**Chỉ mục đang tồn tại:**

- `fk_feedbacks_user`: INDEX (`user_id`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.
- `uk_event_user_feedback`: UNIQUE (`event_id, user_id`), BTREE.

### registrations

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `registration_code` | `varchar(50)` | NO | `—` | — |
| `event_id` | `bigint` | NO | `—` | — |
| `user_id` | `bigint` | NO | `—` | — |
| `seat_id` | `bigint` | YES | `NULL` | — |
| `qr_code_token` | `varchar(255)` | NO | `—` | — |
| `status` | `enum('CONFIRMED','CANCELLED')` | NO | `—` | — |
| `registered_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |
| `cancelled_at` | `datetime` | YES | `NULL` | — |

**Chỉ mục đang tồn tại:**

- `fk_registrations_event`: INDEX (`event_id`), BTREE.
- `fk_registrations_seat`: INDEX (`seat_id`), BTREE.
- `fk_registrations_user`: INDEX (`user_id`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.
- `qr_code_token`: UNIQUE (`qr_code_token`), BTREE.
- `registration_code`: UNIQUE (`registration_code`), BTREE.

### roles

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `name` | `varchar(50)` | NO | `—` | — |

**Chỉ mục đang tồn tại:**

- `name`: UNIQUE (`name`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.

### seats

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `event_id` | `bigint` | NO | `—` | — |
| `seat_code` | `varchar(20)` | NO | `—` | — |
| `seat_row` | `int` | NO | `—` | — |
| `seat_col` | `int` | NO | `—` | — |
| `seat_type` | `varchar(20)` | YES | `STANDARD` | — |
| `is_booked` | `tinyint(1)` | YES | `0` | — |
| `created_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |

**Chỉ mục đang tồn tại:**

- `PRIMARY`: PRIMARY KEY (`id`), BTREE.
- `uk_event_seat`: UNIQUE (`event_id, seat_code`), BTREE.

### users

| Cột | Kiểu MySQL | NULL? | DEFAULT | EXTRA |
|---|---|---|---|---|
| `id` | `bigint` | NO | `—` | auto_increment |
| `username` | `varchar(50)` | NO | `—` | — |
| `password` | `varchar(255)` | NO | `—` | — |
| `full_name` | `varchar(100)` | NO | `—` | — |
| `email` | `varchar(100)` | NO | `—` | — |
| `phone` | `varchar(20)` | YES | `NULL` | — |
| `role_id` | `bigint` | NO | `—` | — |
| `is_active` | `tinyint(1)` | YES | `1` | — |
| `created_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED |
| `updated_at` | `timestamp` | YES | `CURRENT_TIMESTAMP` | DEFAULT_GENERATED on update CURRENT_TIMESTAMP |

**Chỉ mục đang tồn tại:**

- `email`: UNIQUE (`email`), BTREE.
- `fk_users_role`: INDEX (`role_id`), BTREE.
- `PRIMARY`: PRIMARY KEY (`id`), BTREE.
- `username`: UNIQUE (`username`), BTREE.

## Khóa ngoại và hành vi tham chiếu

| Bảng.cột | Tham chiếu | ON DELETE | ON UPDATE |
|---|---|---|---|
| `check_ins.event_id` | `events.id` | CASCADE | NO ACTION |
| `check_ins.registration_id` | `registrations.id` | CASCADE | NO ACTION |
| `check_ins.check_in_by` | `users.id` | NO ACTION | NO ACTION |
| `events.approved_by` | `users.id` | NO ACTION | NO ACTION |
| `events.category_id` | `categories.id` | NO ACTION | NO ACTION |
| `events.organizer_id` | `users.id` | NO ACTION | NO ACTION |
| `expenses.created_by` | `users.id` | NO ACTION | NO ACTION |
| `expenses.event_id` | `events.id` | CASCADE | NO ACTION |
| `feedbacks.event_id` | `events.id` | CASCADE | NO ACTION |
| `feedbacks.user_id` | `users.id` | NO ACTION | NO ACTION |
| `registrations.event_id` | `events.id` | CASCADE | NO ACTION |
| `registrations.seat_id` | `seats.id` | CASCADE | NO ACTION |
| `registrations.user_id` | `users.id` | NO ACTION | NO ACTION |
| `seats.event_id` | `events.id` | CASCADE | NO ACTION |
| `users.role_id` | `roles.id` | NO ACTION | NO ACTION |

## CHECK đang tồn tại

- `feedbacks.feedbacks_chk_1`: `((`rating` >= 1) and (`rating` <= 5))`.

## Nguồn và tạo lại

- [Entity Java](../../../src/main/java/com/qlsk/entity/) là căn cứ mô hình logic.
- [schema.sql](../../../database/schema.sql) chỉ được dùng đối chiếu; không phải nguồn thay thế snapshot CSDL hiện tại.
- Chạy `build_diagrams.py --jar <đường-dẫn-plantuml.jar>` để dựng lại từ snapshot được bàn giao. Script không tự kết nối CSDL.
- Script dựng kiểm tra đủ bảng, cột, FK và toàn bộ unique index của metadata trong nguồn vật lý, rồi render SVG/PNG. Đã kiểm tra trực quan hai sơ đồ sau render.
