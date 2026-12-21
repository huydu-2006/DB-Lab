# Báo cáo Kiểm thử & Đánh giá Kỹ thuật — BK-88 Stadium (Spec v1.1)

- **Dự án:** BK-88 Stadium — Football Field Booking and Management System (`DB-Lab`)
- **Commit kiểm thử:** `77b5f0d` (nhánh `main`)
- **Ngày đánh giá:** 21/12/2026
- **Môi trường Live Test:**
  - Frontend: `http://localhost:5173/` (React 19 + TypeScript + Tailwind CSS v4 + Vite 8.3.4)
  - Backend: `http://localhost:8000` (Python 3.13 + FastAPI `0.2.0` + Uvicorn, `GET /api/health` → `{"status":"ok","auth_mode":"dev-fallback"}`)
  - Database: Microsoft SQL Server (`localhost\SQLEXPRESS`, DB `BK88_STADIUM`, dữ liệu live tại thời điểm test: 8 sân, 6 users, 7 bookings, 6 payments, 4 services)
- **Nguyên tắc thực hiện:** Chỉ đọc mã nguồn, chạy kiểm thử live không phá hủy dữ liệu gốc (`non-destructive`) trên UI, Network, Swagger `/docs` và REST API; toàn bộ tài liệu và ảnh bằng chứng được lưu trong `debug/`.

---

## 1. Tổng quan đánh giá

### 1.1. Tóm tắt tình trạng dự án
Hệ thống **BK-88 Stadium** đã hoàn thiện luồng đặt sân cốt lõi cho khách hàng (xem lịch trống 30 phút theo ngày, khóa trùng slot bằng `UPDLOCK/HOLDLOCK` + trigger SQL Server `THROW 50001`, đăng ký tài khoản kiểm tra trùng email `409 Conflict`, lọc sân cơ bản và xem danh sách đơn của tôi). Tuy nhiên, đứng dưới góc độ **QA Engineer & Technical Reviewer nghiêm khắc**, dự án **CHƯA ĐẠT ĐIỀU KIỆN PHÁT HÀNH (NO-GO FOR RELEASE)** do tồn tại các lỗ hổng bảo mật nghiêm trọng ở tầng xác thực/phân quyền, lỗ hổng toàn vẹn dữ liệu có thể vượt qua trigger chống đặt trùng sân, sai lệch nghiệp vụ hoàn tiền/doanh thu, thiếu hoàn toàn chức năng CRUD quản lý sân/giá/bảo trì/tồn kho, cùng lỗi `403 Forbidden` xảy ra trực tiếp khi quản trị thao tác ngay trên dropdown giao diện.

### 1.2. Bảng thống kê lỗi theo mức độ nghiêm trọng

| Mức độ | Số lượng | Mã lỗi | Tóm tắt rủi ro chính |
| :--- | :---: | :--- | :--- |
| **Critical** | **3** | `BUG-01`, `BUG-02`, `BUG-03` | Đăng nhập không xác thực mật khẩu, tự đăng ký tài khoản quyền `ADMIN`, vượt trigger gây đặt trùng sân (`Double Booking`) khi mở lại đơn đã hủy. |
| **High** | **6** | `BUG-04`, `BUG-05`, `BUG-06`, `BUG-07`, `BUG-08`, `BUG-09` | Thiếu hoàn toàn CRUD thêm/sửa/xóa sân (`405`), lộ demo credentials & sai quyền khi dùng nút điền nhanh, lỗi `403` ngay trên UI khi chọn `Pending`, `REFUND` làm tăng doanh thu & khách tự tạo refund/cash paid, phân quyền Manager/Staff chồng chéo & lệch nhãn, báo cáo Top Customers tính sai 30 ngày & cộng cả đơn hủy + hủy đơn không hoàn tồn kho. |
| **Medium** | **5** | `BUG-10`, `BUG-11`, `BUG-12`, `BUG-13`, `BUG-14` | UX ép click chọn (đặc biệt stepper số lượng dịch vụ & bộ lọc ngày/giá/tìm kiếm Admin), mâu thuẫn hiển thị giá cuối tuần (`+15%` vs thực thu `+10%/+25%`), `My bookings` ẩn mất dịch vụ đã đặt & tiền đã cọc, trạng thái loading báo sai `Fully booked: 8` + lỗi bảo trì qua đêm, tràn ngang trên mobile `375px` và ẩn vai trò tài khoản. |
| **Low** | **2** | `BUG-15`, `BUG-16` | Backend dùng đồng hồ máy chủ (`datetime.now()`, `date.today()`, `GETDATE()`) thay vì `Asia/Ho_Chi_Minh`; nguy cơ HTTP `500` nếu gặp token tiện ích mới và thiếu `securitySchemes` (`Authorize`) trên Swagger `/docs`. |
| **Tổng cộng** | **16** | `BUG-01` → `BUG-16` | **3 Critical · 6 High · 5 Medium · 2 Low** |

### 1.3. Các luồng cốt lõi đã kiểm thử đạt (Passed)
- **Kiểm tra trùng lịch khi tạo mới (`POST /api/bookings`):** Gửi đơn trùng khung `18:00–19:00` ngày `2026-12-21` trên `field_id=9` (trùng `BK-15`) → Backend từ chối chuẩn **`409 Conflict`** (`"Slot conflict: this pitch is already booked in the requested time window"`).
- **Validate bước nhảy 30 phút (`POST /api/bookings`):** Gửi `duration_minutes=45` → Backend từ chối chuẩn **`422 Unprocessable Entity`** (`"duration_minutes must be a multiple of 30"`).
- **Chặn thanh toán vượt số dư (`POST /api/payments`):** Gửi `payment_type="FULL"`, `amount=99999999` cho `BK-15` → Backend từ chối chuẩn **`422`** (`"Amount exceeds the outstanding balance (531,300 ₫)"`).
- **Chặn đăng ký trùng email (`POST /api/auth/dev/register`):** Đăng ký `charles@bk88.vn` trên UI → Backend trả **`409 Conflict`** (`"An account with this email already exists"`), UI hiển thị cảnh báo gọn gàng (`TEST-signup-duplicate-email-409.png`).
- **Chặn Customer truy cập đơn & thanh toán người khác:** `GET /api/bookings?scope=all` → `403`, `GET /api/reports/revenue` → `403`, `PATCH /api/bookings/10/status` (`CANCELLED` đơn người khác) → `403`, `GET /api/bookings/10/payments` → `403`.
- **Console trình duyệt:** Không phát sinh lỗi uncaught JavaScript exception trong toàn bộ kịch bản kiểm thử.

---

## 2. Kết quả kiểm chứng 5 nhận định ban đầu

| # | Nhận định ban đầu | Trạng thái xác minh | Tóm tắt kết quả đối chiếu Live Test + Code |
| :-: | :--- | :---: | :--- |
| 1 | Trải nghiệm nhập liệu ép click chọn thay vì cho gõ trực tiếp | **Đúng** | 6 vùng nhập liệu/lọc chính (đặc biệt số lượng dịch vụ đi kèm, chọn ngày, lọc giá, tìm kiếm Admin) đều ép click chọn; chỉ form đăng nhập và ô search sân cho gõ. |
| 2 | Nhập `admin@bk88.vn` hoặc `charles@bk88.vn` không cần mật khẩu vẫn đăng nhập được | **Đúng một phần (UI) / Đúng 100% (API)** | Trên UI, bỏ trống ô password bị chặn phía client (`Enter your password.`), nhưng nhập bất kỳ chuỗi ≥ 6 ký tự nào (`xxxxxx`) đều đăng nhập được vì FE **không gửi password** lên BE. Ở API `POST /api/auth/dev/login`, gửi mỗi `{"email": "..."}` không cần mật khẩu vẫn trả `200 OK` + JWT hợp lệ. |
| 3 | Thông tin tài khoản demo hiển thị và hardcode trên UI/code cần gỡ bỏ | **Đúng** | Hardcode `manager@bk88.vn` / `matchday` ở `auth.ts` và hiển thị công khai + nút `Fill demo credentials` trên `Login.tsx`; thậm chí khi chạy live mode, bấm nút demo lại đăng nhập nhầm vào `charles (Customer)`. |
| 4 | Lỗi chức năng thêm sân mới | **Đúng một phần (Thiếu tính năng)** | Không phải lỗi form khi bấm lưu mà nghiêm trọng hơn: **chức năng thêm/sửa/xóa sân hoàn toàn chưa được triển khai** ở cả FE lẫn BE. Gọi `POST /api/fields` trả về **`405 Method Not Allowed`**. |
| 5 | Phân quyền `Manager` vs `Staff` chồng chéo, thiếu nhất quán hoặc vi phạm bảo mật | **Đúng** | Ngoài 1 API báo cáo doanh thu, `STAFF` và `ADMIN` trùng 100% quyền thao tác API; Staff vẫn thấy tab mang tên `Staff & revenue`; cả hai đều dính lỗi `403` khi chọn `Pending` trên UI; `ADMIN` thiếu toàn bộ quyền quản trị tài nguyên. |

### 2.1. Nhận định 1 — Trải nghiệm nhập liệu (UX): Ép click chọn thay vì cho gõ trực tiếp
- **Xác minh:** **Đúng** (chỉ các ô `Full name`, `Email`, `Password` ở trang Login và ô `Search` ở `Find a pitch` / `My bookings` khi `>= 4` đơn cho phép gõ).
- **Bằng chứng kỹ thuật (`file:line`) & ảnh chụp:**
  1. **Số lượng dịch vụ đi kèm (`Matchday extras`)** — `frontend/src/components/BookingDialog.tsx:543-569`: Chỉ hiển thị cặp nút `−` / `<output>` / `+`, không có `<input type="number">`. Khách muốn mua 24 chai `Bottled Water` phải bấm `+` đúng 24 lần.
  2. **Chọn ngày (`Play on` & `Day` ở Staff/Admin)** — `frontend/src/pages/Dashboard.tsx:628-638`, `Dashboard.tsx:892-903`, `frontend/src/lib/booking.ts:324-329`: Dùng thẻ `<Select>` cố định đúng 14 ngày từ hôm nay trở đi (`BOOKING_WINDOW_DAYS = 14`). Không thể gõ ngày trực tiếp và **không thể chọn ngày quá khứ** trên tab `Staff & revenue` để tra cứu sổ bàn giao.
  3. **Lọc giá tiền (`Rate`)** — `frontend/src/pages/Dashboard.tsx:741-769`: Chỉ có 4 nút cố định (`Any rate`, `Under 300.000 ₫`, `300.000 – 500.000 ₫`, `Over 500.000 ₫`), không có ô gõ giá tối thiểu/tối đa.
  4. **Thời lượng (`Duration`) & giờ bắt đầu (`Start time`)** — `frontend/src/components/BookingDialog.tsx:386-492`: Thời lượng cố định 6 nút (`0.5h`–`3h`), giờ bắt đầu chỉ click lưới 30 phút (lưới giờ hợp lý để khớp slot 30 phút, nhưng nên bổ sung ô chọn/gõ nhanh và phím mũi tên).
  5. **Số tiền cọc / thanh toán** — `frontend/src/components/BookingDialog.tsx:575-601`: Chỉ có checkbox cố định `Pay 30% deposit now` + `<Select>` phương thức; không cho nhập số tiền trả trước tùy chỉnh hay chọn thanh toán `FULL` 100%.
  6. **Tra cứu đơn trên `AdminDashboard`** — `frontend/src/components/AdminDashboard.tsx:205-260`: Không có ô `<input type="search">` để gõ mã đơn (`BK-xx`), tên khách hay tên sân; và ở `frontend/src/components/MyBookings.tsx:31, 211`, ô search/sort bị ẩn hoàn toàn khi khách có dưới 4 đơn (`TOOLS_FROM = 4`).

![Bộ lọc bên trái chỉ cho chọn Select 14 ngày và các nút mốc giá cố định](audit-screenshots/BUG-10b-ux-filters-weekend-pitchcard.png)

![Modal đặt sân dùng stepper +/- cho dịch vụ không cho nhập số trực tiếp](audit-screenshots/BUG-10-ux-extras-stepper-and-zero-stock.png)

- **Đề xuất xử lý chuẩn:**
  - Thay `<output>` của dịch vụ bằng `<input type="number" min={0} max={service.stock} inputMode="numeric">` đi kèm nút `−`/`+` (hỗ trợ cả gõ trực tiếp lẫn tăng giảm nhanh).
  - Thêm `<input type="date">` cho `Day` trên `AdminDashboard` (cho phép tra cứu mọi ngày quá khứ/tương lai) và hỗ trợ gõ ngày hợp lệ trong cửa sổ 14 ngày ở `Play on`.
  - Bổ sung ô tìm kiếm theo mã đơn / tên khách / tên sân trên `AdminDashboard`, hiển thị sẵn ô tìm kiếm ở `MyBookings`, và thêm tùy chọn nhập min–max cho bộ lọc giá hoặc thanh toán `DEPOSIT (30%)` / `FULL (100%)` / số tiền tùy chỉnh (đối với Staff tại quầy).

---

### 2.2. Nhận định 2 — Lỗ hổng đăng nhập không cần mật khẩu với `admin@bk88.vn` và `charles@bk88.vn`
- **Xác minh:** **Đúng một phần trên UI — Đúng 100% ở Backend API** (Mức độ **Critical**).
- **Nguyên nhân kỹ thuật (`file:line`):**
  - **Backend (`backend/app/main.py:29-31`, `backend/app/routers/auth.py:51-52, 172-183`):** Vì `CLERK_JWKS_URL` trong cấu hình đang trống, FastAPI tự động mount `dev_router` (`/api/auth/dev/*`). Schema `DevLoginIn` chỉ khai báo duy nhất `email: EmailStr`, không có trường `password`, và `dev_login()` ký ngay JWT HS256 bằng khóa mặc định hardcode `dev-secret-change-me-0123456789abcdef` (`backend/app/core/config.py:28`).
  - **Frontend (`frontend/src/lib/auth.ts:15-28`, `frontend/src/pages/Login.tsx:64-88`, `frontend/src/lib/api.ts:85-89`):** Hàm `validateCredentials` kiểm tra độ dài mật khẩu ≥ 6 ký tự trên trình duyệt (nên nếu để trống ô mật khẩu sẽ bị chặn với dòng `"Enter your password."`), **nhưng ngay sau đó `Login.tsx:82` chỉ truyền `email` vào `authApi.devLogin(email)`**, bỏ qua hoàn toàn giá trị mật khẩu!
- **Bằng chứng live test:**
  - Để trống mật khẩu với `admin@bk88.vn` trên UI → bị chặn tại FE (`BUG-01b-login-empty-password-fe-block.png`).
  - Nhập `admin@bk88.vn` + mật khẩu giả `xxxxxx` → Network ghi nhận `POST http://localhost:8000/api/auth/dev/login` (`content-length: 25`, body `{"email":"admin@bk88.vn"}`) → `200 OK` → đăng nhập thành công với quyền **`Stadium Admin (Manager)`** (`BUG-01-login-bypass-admin.png`).
  - Gọi trực tiếp `POST /api/auth/dev/login` với `{"email":"admin@bk88.vn"}` và `{"email":"charles@bk88.vn"}` (không có field password) → đều trả về **`200 OK`** cùng JWT hợp lệ (`BUG-01c-swagger-dev-login-no-password.png`).
  - **Phát hiện nghiêm trọng đi kèm (`BUG-02`):** `POST /api/auth/dev/register` (`backend/app/routers/auth.py:43-48, 143-169`) còn cho phép client tự gửi `"role": "ADMIN"` để tạo tài khoản quản trị không cần xác thực.

![FE chặn khi để trống ô mật khẩu nhưng không kiểm tra mật khẩu thực tế](audit-screenshots/BUG-01b-login-empty-password-fe-block.png)

![Đăng nhập thành công vào tài khoản Stadium Admin / Manager bằng mật khẩu giả xxxxxx](audit-screenshots/BUG-01-login-bypass-admin.png)

![Swagger xác nhận POST /api/auth/dev/login chỉ yêu cầu email, không có password](audit-screenshots/BUG-01c-swagger-dev-login-no-password.png)

- **Đề xuất xử lý chuẩn:**
  - Bật xác thực Clerk thực (`CLERK_JWKS_URL`, `CLERK_ISSUER`, `VITE_CLERK_PUBLISHABLE_KEY`) hoặc nếu giữ đăng nhập nội bộ cho bài lab thì thêm cột `password_hash NVARCHAR(255)` vào `USERS`, băm bằng `Argon2`/`bcrypt`, bắt buộc kiểm tra mật khẩu ở backend, xóa `role` khỏi payload đăng ký công khai, và chặn bật `dev_router` bằng cờ tường minh `APP_ENV=development` (fail-closed nếu thiếu secret mạnh).

---

### 2.3. Nhận định 3 — Thông tin tài khoản demo hiển thị / hardcode trên UI và code cần gỡ bỏ
- **Xác minh:** **Đúng 100%** (Mức độ **High**).
- **Toàn bộ vị trí cần rà soát/gỡ bỏ (`file:line`):**
  1. `frontend/src/lib/auth.ts:8-9`: Hardcode `export const DEMO_EMAIL = 'manager@bk88.vn'` và `export const DEMO_PASSWORD = 'matchday'`.
  2. `frontend/src/pages/Login.tsx:7-8, 92-98, 116-121, 339-350`: Hardcode nút `fillDemo`, logic bypass offline `if (email === DEMO_EMAIL && password === DEMO_PASSWORD)` và hàm `demoUser()` cấp cứng `role: 'ADMIN'`.
  3. `frontend/src/pages/Login.tsx:286-290`: Hiển thị công khai thông báo tiết lộ lỗ hổng `"Dev sign-in: the dev API accepts your email without checking a password. Offline demo uses the credentials below."`.
  4. `frontend/src/pages/Login.tsx:308-323`: Khối UI `"DEMO ACCOUNT"`, `"manager@bk88.vn · matchday"` và nút `"Fill demo credentials"` hiển thị công khai cho mọi người dùng.
  5. `frontend/src/lib/sampleAdmin.ts:11-13`: Hardcode danh sách đội bóng giả (`SAMPLE_TEAMS`) và `DEMO_USER_NAME = 'You (demo account)'`.
  6. `backend/sql/02_seed.sql:155-170` & `README.md:60, 158`: Seed sẵn 4 tài khoản mẫu (`admin@bk88.vn`, `staff@bk88.vn`, `ron@bk88.vn`, `charles@bk88.vn`) — cần tách riêng khỏi script deploy production.
  7. `frontend/src/lib/format.test.ts:103-114`: Dùng chuỗi `manager@bk88.vn` / `matchday` làm fixture trong unit test (nên đổi sang email test giả định như `user@example.com`).
- **Bằng chứng lỗi live phát sinh từ nút demo:** Khi backend đang chạy, bấm `"Fill demo credentials"` → `"Sign in"`, hệ thống gửi `manager@bk88.vn` lên SQL Server live; vì DB hiện có dòng `user_id=6, full_name='charles', email='manager@bk88.vn', role='CUSTOMER'`, người dùng bị đăng nhập nhầm vào tài khoản **Customer `charles`** (thay vì Manager), còn trên DB mới seed sạch sẽ bị lỗi `404 Not Found` do `02_seed.sql` không có `manager@bk88.vn`.

![Trang đăng nhập công khai DEMO ACCOUNT manager@bk88.vn · matchday và dòng tiết lộ không kiểm tra mật khẩu](audit-screenshots/BUG-05-login-demo-credentials-exposed.png)

![Bấm Fill demo credentials lúc live mode đăng nhập nhầm thành charles (Customer) và sidebar báo sai Fully booked: 8](audit-screenshots/BUG-05b-demo-login-wrong-role-and-loading-count.png)

- **Đề xuất xử lý chuẩn:** Gỡ hoàn toàn khối UI `DEMO ACCOUNT`, nút `Fill demo credentials`, dòng text tiết lộ cơ chế `dev-fallback` và hằng `DEMO_EMAIL`/`DEMO_PASSWORD` khỏi production bundle; nếu cần chế độ offline cho buổi chấm bài, chỉ bật sau cờ biến môi trường `import.meta.env.VITE_ENABLE_OFFLINE_DEMO === 'true'` và tách hẳn khỏi form đăng nhập chính.

---

### 2.4. Nhận định 4 — Lỗi chức năng thêm sân mới
- **Xác minh:** **Đúng một phần — Bản chất là chức năng chưa được xây dựng ở cả FE lẫn BE (Missing Feature, HTTP `405 Method Not Allowed`).**
- **Bằng chứng live test & code (`file:line`):**
  - **Trên UI (`Manager` / `admin@bk88.vn`):** Kiểm tra toàn bộ tab `Find a pitch` và `Staff & revenue` (`frontend/src/pages/Dashboard.tsx`, `frontend/src/components/AdminDashboard.tsx`) xác nhận **có `0` nút/form/modal** để thêm sân mới, sửa thông tin sân, đổi trạng thái bảo trì hay xóa sân.
  - **Trên Backend (`backend/app/routers/fields.py:54-114`) & Swagger (`/docs`):** Router `/api/fields` chỉ đăng ký đúng 3 endpoint đọc (`GET /api/fields`, `GET /api/fields/availability`, `GET /api/fields/{field_id}/availability`). `frontend/src/lib/api.ts:254-264` cũng chỉ có 3 hàm đọc tương ứng.
  - **HTTP Status & Response khi gọi trực tiếp API bằng token `ADMIN`:**
    - `POST http://localhost:8000/api/fields` (payload `{"name":"Test Pitch","field_type":"5v5"}`) → **`405 Method Not Allowed`**, response: `{"detail":"Method Not Allowed"}`
    - `PATCH http://localhost:8000/api/fields/5` → **`404 Not Found`**, response: `{"detail":"Not Found"}`
    - `DELETE http://localhost:8000/api/fields/5` → **`404 Not Found`**, response: `{"detail":"Not Found"}`
  - **Đối chiếu đặc tả:** `project_specification.md:43` (§3.2-B Pitch & Pricing Management) yêu cầu `"CRUD operations for football fields (5v5, 7v7, 11v11), surface type, floodlight availability, and status"`, nhưng `PRODUCT.md:56` và `CURRENT.md:11` ghi nhận hạng mục này chưa được cài đặt.

![Màn hình Staff & revenue của Manager không có bất kỳ nút hay form nào để thêm/quản lý sân](audit-screenshots/BUG-04-missing-add-pitch-ui-manager.png)

![Swagger /docs xác nhận nhóm fields chỉ có 3 endpoint GET, thiếu hoàn toàn POST/PATCH/DELETE](audit-screenshots/BUG-04b-swagger-fields-get-only.png)

- **Đề xuất xử lý chuẩn:** Bổ sung đầy đủ API quản lý sân bảo vệ bằng `Depends(require_role("ADMIN"))`:
  - `POST /api/fields` (validate trùng tên `409` từ `UQ_FIELDS_name`, validate `close_time > open_time`, `base_price_per_hour >= 0`, tọa độ WGS-84, danh sách `amenities` hợp lệ, và tùy chọn sinh `PRICING_RULES` mặc định trong cùng transaction).
  - `PATCH /api/fields/{field_id}` (cập nhật thông tin/giá/trạng thái `ACTIVE|MAINTENANCE|INACTIVE`).
  - `DELETE /api/fields/{field_id}` (hoặc deactivate; bắt lỗi khóa ngoại `FK_BOOKINGS_field` trả `409 Conflict` nếu sân đã phát sinh đơn đặt).
  - Bổ sung tab/section **Pitch management** dành riêng cho `ADMIN` trên UI với form nhập trực tiếp đầy đủ validation.

---

### 2.5. Nhận định 5 — Phân quyền `Manager` (`ADMIN`) vs `Staff` (`STAFF`)
- **Xác minh:** **Đúng** (chồng chéo gần như toàn bộ quyền API, lệch nhãn giao diện, thiếu phân tách tài chính và thiếu quyền quản trị thực sự cho Manager). Chi tiết đầy đủ được trình bày tại **Mục 3** bên dưới.

---

## 3. Ma trận phân quyền hiện tại (`Manager` vs `Staff` vs `Customer`) & Đề xuất tách vai trò

### 3.1. Ma trận phân quyền thực tế hiện tại (đối chiếu UI + Live API + Source Code)

> Ghi chú định danh: DB & Backend dùng mã vai trò `ADMIN` (`backend/app/core/security.py:30`), còn Frontend ánh xạ `ADMIN` thành nhãn hiển thị **`Manager`** (`frontend/src/pages/Dashboard.tsx:95`), `STAFF` thành **`Staff`**, `CUSTOMER` thành **`Customer`**.

| Chức năng / Endpoint | `CUSTOMER` | `STAFF` | `ADMIN` (`Manager`) | Bằng chứng Code & Live Test | Vấn đề bảo mật / nhất quán |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `POST /api/auth/dev/login` | Không cần MK (`200`) | Không cần MK (`200`) | Không cần MK (`200`) | `auth.py:172-183` | **Critical:** Ai cũng mạo danh `ADMIN`/`STAFF` được. |
| `POST /api/auth/dev/register` | Public (`201`) | Tự chọn `role=STAFF` | Tự chọn `role=ADMIN` | `auth.py:48, 143-169` | **Critical:** Tự leo thang lên `ADMIN`. |
| Xem danh sách sân & lịch trống (`GET /api/fields*`, `/api/services`) | Cho phép (`200`) | Cho phép (`200`) | Cho phép (`200`) | `fields.py:54-140` | Bình thường (public). |
| Đặt sân (`POST /api/bookings`) | Cho phép (`201`) | Cho phép (`201`) | Cho phép (`201`) | `bookings.py:124-231` | Thiếu chặn ngày/giờ quá khứ & cửa sổ 14 ngày; Staff không thể đặt hộ khách (walk-in) theo tên/user khách. |
| Xem tất cả đơn (`GET /api/bookings?scope=all`) | **Chặn (`403`)** | Cho phép (`200`) | Cho phép (`200`) | `bookings.py:239` | Hợp lý, nhưng UI Staff gắn nhầm tiêu đề **`Staff & revenue`**. |
| Đổi trạng thái đơn (`PATCH /api/bookings/{id}/status`) | Chỉ `CANCELLED` đơn mình | `CONFIRMED`, `COMPLETED`, `NO_SHOW`, `CANCELLED` mọi đơn | **Giống hệt Staff** | `bookings.py:34-35, 271-284`; `AdminDashboard.tsx:39` | **Chồng chéo 100%**, không chặn `COMPLETED/CANCELLED → CONFIRMED` (gây double booking), Customer hủy được cả đơn `COMPLETED` qua API, dropdown UI còn có `PENDING` gây **`403`** cho cả Staff lẫn Admin! |
| Thêm dịch vụ vào đơn (`POST /api/bookings/{id}/services`) | Đơn của mình | Mọi đơn | **Giống hệt Staff** | `bookings.py:311` | Staff/Admin có quyền API nhưng **không có UI** để thêm dịch vụ tại quầy sau trận. |
| Ghi nhận thanh toán / hoàn tiền (`POST /api/payments`) | Đơn mình (**kể cả `CASH` & `REFUND`!**) | Mọi đơn (**kể cả `REFUND` không giới hạn**) | **Giống hệt Staff** | `payments.py:38-56` | **Nghiêm trọng:** Customer tự tạo `REFUND`/`CASH PAID`; Staff hoàn tiền không cần duyệt; hoàn tiền cho đơn `CANCELLED` bị chặn `409`; **không có UI thu tiền cho Staff/Admin**. |
| Xem lịch sử thanh toán (`GET /api/bookings/{id}/payments`) | Đơn mình (`403` đơn khác) | Mọi đơn (`200`) | **Giống hệt Staff** | `payments.py:106-107` | UI không hiển thị chi tiết từng lần thanh toán cho cả 3 vai trò. |
| Báo cáo doanh thu & khách hàng (`GET /api/reports/revenue`) | **Chặn (`403`)** | **Chặn (`403`)** | **Cho phép (`200`)** | `reports.py:17`, `AdminDashboard.tsx:74, 168, 492` | **Điểm khác biệt duy nhất giữa Manager và Staff**, nhưng Staff vẫn thấy tab & tiêu đề **`Staff & revenue`** (`Dashboard.tsx:510, 884`). |
| CRUD Sân (`FIELDS`), Giá (`PRICING_RULES`), Bảo trì (`MAINTENANCE_LOGS`), Kho (`SERVICES`), Quản lý Staff (`USERS`) | Không có | Không có | **Không có (`405`/`404`)** | `fields.py`, `main.py` | Manager thiếu toàn bộ công cụ quản trị cốt lõi theo spec §3.1 & §3.2. |

![Giao diện của Staff vẫn hiển thị tab và tiêu đề Staff & revenue dù không có quyền xem doanh thu](audit-screenshots/BUG-08-staff-misleading-revenue-tab.png)

### 3.2. Đề xuất phân tách lại vai trò chuẩn (`CUSTOMER` / `STAFF` / `ADMIN (Manager)`)

1. **`CUSTOMER` (Người chơi / Đội trưởng):**
   - Xem sân, lịch trống, đặt sân mới trong cửa sổ hợp lệ (từ hiện tại đến +14 ngày), thêm dịch vụ trước giờ đá, xem chi tiết hóa đơn/tiền cọc/số dư trên `My bookings`.
   - Chỉ được hủy (`CANCELLED`) đơn của chính mình khi đang ở trạng thái `PENDING` hoặc `CONFIRMED` **và chưa tới giờ đá** (không cho hủy đơn `COMPLETED`/`NO_SHOW`).
   - **Không được** gọi `POST /api/payments` với `payment_type="REFUND"` hoặc `payment_method="CASH"` tự đánh dấu `PAID`; thanh toán online phải đi qua trạng thái `PENDING` chờ đối soát/webhook hoặc xác nhận từ Staff.
2. **`STAFF` (Lễ tân / Điều phối sân):**
   - Đổi tên tab & tiêu đề UI riêng cho Staff thành **`Front desk`** (hoặc **`Desk schedule`**), tuyệt đối không hiển thị chữ `"revenue"`.
   - Xem lịch đặt toàn hệ thống (`GET /api/bookings?scope=all`), tìm kiếm theo mã/tên khách/ngày bất kỳ.
   - Thao tác nghiệp vụ tại quầy theo **state machine chặt chẽ**:
     - `PENDING → CONFIRMED` (duyệt đơn), `CONFIRMED → COMPLETED` (chỉ sau giờ bắt đầu/kết thúc trận), `CONFIRMED → NO_SHOW`, `PENDING/CONFIRMED → CANCELLED`.
     - **Không được** sửa ngược trạng thái từ `COMPLETED`/`CANCELLED`/`NO_SHOW` về `CONFIRMED`/`PENDING`.
   - Thêm dịch vụ phát sinh tại quầy (`POST /api/bookings/{id}/services`), tạo đơn walk-in hộ khách (`customer_user_id` hoặc khách vãng lai), và ghi nhận thu tiền tại quầy (`DEPOSIT`, `REMAINDER`, `FULL` qua `CASH`/`BANK_TRANSFER`/`CARD`/`E_WALLET`), **nhưng không tự ý tạo `REFUND`**.
   - **Không** xem báo cáo tài chính tổng hợp (`GET /api/reports/revenue`) và **không** chỉnh sửa danh mục sân/bảng giá/tài khoản.
3. **`ADMIN` / `Manager` (Quản lý / Chủ sân):**
   - Bao gồm quyền vận hành quầy lễ tân khi cần + các quyền quản trị độc quyền (`require_role("ADMIN")`):
     - **Báo cáo & phân tích:** Doanh thu (lọc đúng khoảng thời gian, trừ khoản `REFUND`), tỷ lệ lấp đầy sân (`utilization`), top khách hàng (chỉ tính đơn hợp lệ đã thanh toán/hoàn tất).
     - **Phê duyệt tài chính:** Ghi nhận hoàn tiền (`REFUND`, bao gồm trên đơn `CANCELLED`, chặn vượt quá số tiền đã thu `net_paid`), xuất hóa đơn/đối soát.
     - **Quản trị tài nguyên:** CRUD `FIELDS` (thêm/sửa/ngưng hoạt động sân), cấu hình `PRICING_RULES`, lập lịch `MAINTENANCE_LOGS`, nhập/điều chỉnh tồn kho `SERVICES`.
     - **Quản trị nhân sự:** Tạo/nâng cấp/hạ cấp tài khoản `STAFF` (không mở công khai qua endpoint đăng ký).
   - Đồng bộ tên hiển thị vai trò thống nhất toàn hệ thống (chọn một tên duy nhất `Manager` hoặc `Admin` ở cả UI, API error message và tài liệu).

---

## 4. Danh sách lỗi chi tiết từ Live Test

### BUG-01 — Lỗ hổng đăng nhập không xác thực mật khẩu (`POST /api/auth/dev/login`) | Critical
- **Mức độ:** `Critical`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Mở `http://localhost:5173/` (backend chạy ở chế độ mặc định `dev-fallback`).
  2. (Nhánh UI) Nhập Email `admin@bk88.vn` (hoặc `charles@bk88.vn`), nhập mật khẩu ngẫu nhiên bất kỳ ≥ 6 ký tự (ví dụ `xxxxxx`), bấm **Sign in**.
  3. (Nhánh API) Gửi trực tiếp `POST http://localhost:8000/api/auth/dev/login` với body `{"email":"admin@bk88.vn"}` (không có trường `password`).
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Hệ thống yêu cầu mật khẩu đúng (hoặc bắt buộc xác thực qua Clerk/IdP); nhập sai hoặc thiếu mật khẩu phải trả về `401 Unauthorized`.
  - *Thực tế:* Trên UI, FE chỉ kiểm tra độ dài ≥ 6 ký tự rồi **bỏ qua mật khẩu**, gửi `{"email":"admin@bk88.vn"}` lên API. Backend trả `200 OK` và cấp phiên đăng nhập toàn quyền **`Stadium Admin (Manager)`**; gọi API trực tiếp không cần mật khẩu cũng lấy được JWT hợp lệ cho `admin@bk88.vn`, `staff@bk88.vn`, `charles@bk88.vn`.
- **Ảnh chụp màn hình:**

![Đăng nhập thành công quyền Manager bằng mật khẩu giả xxxxxx](audit-screenshots/BUG-01-login-bypass-admin.png)

![Swagger xác nhận POST /api/auth/dev/login chỉ cần email](audit-screenshots/BUG-01c-swagger-dev-login-no-password.png)

- **Log liên quan:**
  - Network (UI): `POST http://localhost:8000/api/auth/dev/login` — Request `content-length: 25`, body `{"email":"admin@bk88.vn"}` → `200 OK`
  - Live API response (`admin@bk88.vn`): `{"token":"eyJ...","user":{"user_id":10,"full_name":"Stadium Admin","email":"admin@bk88.vn","role":"ADMIN"}}`
  - Live API response (`charles@bk88.vn`): `{"token":"eyJ...","user":{"user_id":13,"full_name":"Charles","email":"charles@bk88.vn","role":"CUSTOMER"}}`
  - `GET /api/health` → `200 OK`: `{"status":"ok","auth_mode":"dev-fallback"}`
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/routers/auth.py:51-52`: `class DevLoginIn(BaseModel): email: EmailStr` không khai báo trường mật khẩu.
  - `backend/app/routers/auth.py:172-183`: `dev_login()` chỉ tra `USERS` theo email rồi gọi `create_dev_token(...)`.
  - `backend/app/main.py:29-31` & `backend/app/core/config.py:23, 28`: Tự động bật `dev_router` khi `CLERK_JWKS_URL` rỗng, ký JWT bằng secret mặc định hardcode `dev-secret-change-me-0123456789abcdef`.
  - `frontend/src/pages/Login.tsx:80-82` & `frontend/src/lib/api.ts:85-89`: FE chỉ gọi `authApi.devLogin(email)` mà không gửi `password`.
- **Đề xuất cách sửa (Fix Spec):**
  - Kích hoạt Clerk RS256 trong cấu hình triển khai, hoặc nếu sử dụng xác thực nội bộ thì thêm cột `password_hash` vào `USERS`, băm bằng `Argon2id`/`bcrypt`, yêu cầu `password` trong payload đăng nhập và so khớp hash constant-time (trả `401` khi sai).
  - Yêu cầu cờ môi trường tường minh `ENABLE_DEV_AUTH=true` mới được mount `dev_router` (mặc định tắt — fail-closed) và từ chối khởi động nếu `DEV_AUTH_SECRET` vẫn là giá trị mặc định.

---

### BUG-02 — Tự do đăng ký tài khoản với quyền `ADMIN` / `STAFF` qua `POST /api/auth/dev/register` | Critical
- **Mức độ:** `Critical`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Mở `http://localhost:8000/docs`, mở rộng endpoint `POST /api/auth/dev/register`.
  2. Quan sát Request Body schema của `DevRegisterIn`: trường `"role"` được phơi bày công khai với regex `^(CUSTOMER|STAFF|ADMIN)$`.
  3. Gửi request `POST /api/auth/dev/register` với `{"email":"attacker@example.com","full_name":"Attacker","role":"ADMIN"}` (không cần bất kỳ token xác thực nào).
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Endpoint đăng ký công khai luôn gán cứng `role = 'CUSTOMER'` ở phía server; chỉ `ADMIN` đã xác thực mới được tạo hoặc nâng quyền `STAFF`/`ADMIN`.
  - *Thực tế:* Backend tin tưởng trực tiếp `payload.role` do client gửi lên, chèn thẳng vào `USERS.role` và trả về JWT mang toàn quyền `ADMIN`.
- **Ảnh chụp màn hình:**

![Swagger POST /api/auth/dev/register phơi bày công khai trường role cho người dùng tự chọn](audit-screenshots/BUG-02-swagger-public-role-escalation.png)

- **Log liên quan:**
  - OpenAPI `/openapi.json` schema `DevRegisterIn`: `role: { type: "string", pattern: "^(CUSTOMER|STAFF|ADMIN)$", default: "CUSTOMER" }` (không có `security`).
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/routers/auth.py:43-48`: `DevRegisterIn` cho phép truyền `role: str = Field(default="CUSTOMER", pattern="^(CUSTOMER|STAFF|ADMIN)$")`.
  - `backend/app/routers/auth.py:152-166`: Câu `INSERT INTO USERS ... VALUES (..., :role)` ghi trực tiếp `"role": payload.role` vào SQL Server.
- **Đề xuất cách sửa (Fix Spec):**
  - Xóa hoàn toàn trường `role` khỏi `DevRegisterIn`, gán cứng `'CUSTOMER'` trong câu lệnh `INSERT` (giống `_upsert_from_claims` tại `auth.py:92`).
  - Tách riêng endpoint `PATCH /api/admin/users/{user_id}/role` bảo vệ bằng `Depends(require_role("ADMIN"))` để quản lý phân quyền nhân sự.

---

### BUG-03 — Lỗ hổng đặt trùng sân (Double Booking) khi đổi trạng thái đơn đã hủy + Cho phép tạo đơn vào quá khứ | Critical
- **Mức độ:** `Critical`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập `admin@bk88.vn` (`Manager`), vào tab `Staff & revenue` → bấm **All dates**.
  2. Quan sát đơn `BK-12` đang có trạng thái `Cancelled` (`Thu 12 Nov · 17:00–19:00`) nhưng cột `Action` vẫn hiển thị đầy đủ dropdown `Change…` cho phép đổi sang `Confirmed`.
  3. Kịch bản khai thác (không chạy ghi trực tiếp để bảo toàn DB live; đã đối chiếu trực tiếp mã nguồn trigger & router): Khách A đặt slot `S` → hủy (`CANCELLED`, giải phóng slot) → Khách B đặt đúng slot `S` (`CONFIRMED`) → Staff/Admin đổi đơn A từ `CANCELLED` sang `CONFIRMED` qua `PATCH /api/bookings/{id}/status`.
  4. Đồng thời kiểm tra `POST /api/bookings` khi gửi `booking_date` trong quá khứ (vd `2020-01-01`).
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Không thể mở lại đơn `CANCELLED`/`NO_SHOW` nếu slot đã bị đơn khác đặt (hoặc cấm mở lại đơn đã hủy); mọi thao tác cập nhật trạng thái về `PENDING`/`CONFIRMED` phải đi qua kiểm tra trùng lịch; `POST /api/bookings` phải từ chối ngày/giờ quá khứ (`422`).
  - *Thực tế:* Cả DB trigger lẫn Backend API đều bỏ sót kiểm tra trùng lịch khi đổi `status`, cho phép hai đơn cùng `CONFIRMED` trên cùng một sân và khung giờ (chính `CURRENT.md:22` cũng ghi nhận lỗi này đã tái hiện trên SQL Server thực). Ngoài ra `create_booking()` không có bất kỳ điều kiện nào kiểm tra `booking_date >= today` hoặc `start_time >= now`.
- **Ảnh chụp màn hình:**

![Đơn BK-12 đã Cancelled vẫn mở dropdown Change cho phép chuyển ngược sang Confirmed](audit-screenshots/BUG-03-admin-all-dates-and-top-customers.png)

- **Log liên quan:**
  - Đối chiếu SQL trigger `dbo.trg_bookings_no_overlap_upd` tại `backend/sql/01_schema.sql:323-330`: điều kiện lọc `AND (i.field_id <> d.field_id OR i.booking_date <> d.booking_date OR i.start_time <> d.start_time OR i.end_time <> d.end_time)` bỏ qua hoàn toàn trường hợp chỉ thay đổi `status`.
- **Nguyên nhân gốc (Root Cause):**
  - `backend/sql/01_schema.sql:323-328`: Trigger `AFTER UPDATE` thiếu điều kiện `OR i.status <> d.status`.
  - `backend/app/routers/bookings.py:260-298`: `update_status()` không kiểm tra state machine (cho phép mọi chuyển đổi tự do giữa `CONFIRMED`, `COMPLETED`, `NO_SHOW`, `CANCELLED`, thậm chí cho `CUSTOMER` hủy cả đơn đã `COMPLETED`) và không khóa `WITH (UPDLOCK, HOLDLOCK)` kiểm tra chồng lấn khi kích hoạt lại đơn.
  - `backend/app/routers/bookings.py:124-182`: `create_booking()` không kiểm tra `payload.booking_date` so với `today` (theo `Asia/Ho_Chi_Minh`) và cửa sổ 14 ngày.
- **Đề xuất cách sửa (Fix Spec):**
  - Sửa `dbo.trg_bookings_no_overlap_upd` trong `01_schema.sql` thêm `OR i.status <> d.status` vào điều kiện kiểm tra để chặn tuyệt đối 2 bản ghi `PENDING`/`CONFIRMED` trùng khung giờ ở mọi tình huống.
  - Cài đặt bảng chuyển trạng thái hợp lệ (State Machine) tại `bookings.py`: cấm chuyển ngược từ trạng thái kết thúc (`COMPLETED`, `CANCELLED`, `NO_SHOW`) và cấm `CUSTOMER` hủy đơn đã `COMPLETED`/`NO_SHOW` hoặc đã qua giờ đá.
  - Tại `create_booking()`, kiểm tra ngày/giờ so với `datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))` và trả về `422` nếu ở quá khứ hoặc quá 14 ngày.

---

### BUG-04 — Chức năng quản lý / thêm sân (`FIELDS` CRUD) chưa được cài đặt ở cả FE và BE (`405 Method Not Allowed`) | High
- **Mức độ:** `High`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập tài khoản quyền cao nhất `admin@bk88.vn` (`Manager`).
  2. Kiểm tra toàn bộ tab `Find a pitch` và `Staff & revenue` để tìm chức năng thêm/sửa/xóa sân.
  3. Mở Swagger `http://localhost:8000/docs` nhóm `fields`, hoặc gửi trực tiếp `POST http://localhost:8000/api/fields` kèm Bearer token `ADMIN`.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Theo đặc tả `project_specification.md:43` (§3.2-B), Manager (`ADMIN`) phải có giao diện và API để thêm sân mới, cập nhật thông tin/giá/trạng thái sân (`ACTIVE`/`MAINTENANCE`/`INACTIVE`) và ngưng hoạt động sân.
  - *Thực tế:* Hoàn toàn không tồn tại nút/form thêm sân trên UI; Swagger chỉ hiển thị 3 route `GET`; gọi `POST /api/fields` trả về **`405 Method Not Allowed`**, `PATCH/DELETE /api/fields/5` trả về **`404 Not Found`**.
- **Ảnh chụp màn hình:**

![Trang Staff & revenue của Manager không có chức năng thêm hoặc quản lý sân](audit-screenshots/BUG-04-missing-add-pitch-ui-manager.png)

![Swagger chỉ liệt kê 3 endpoint GET cho fields](audit-screenshots/BUG-04b-swagger-fields-get-only.png)

- **Log liên quan:**
  - `POST http://localhost:8000/api/fields` (Bearer `ADMIN`, body `{"name":"Test Pitch","field_type":"5v5"}`) → **`405 Method Not Allowed`**: `{"detail":"Method Not Allowed"}`
  - `PATCH http://localhost:8000/api/fields/5` (Bearer `ADMIN`) → **`404 Not Found`**: `{"detail":"Not Found"}`
  - `DELETE http://localhost:8000/api/fields/5` (Bearer `ADMIN`) → **`404 Not Found`**: `{"detail":"Not Found"}`
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/routers/fields.py:54-114`: Chỉ cài đặt 3 endpoint `GET`, thiếu toàn bộ route ghi (`POST`, `PATCH`, `DELETE`).
  - `frontend/src/lib/api.ts:254-264`, `frontend/src/pages/Dashboard.tsx`, `frontend/src/components/AdminDashboard.tsx`: Chưa triển khai API client và giao diện quản lý sân.
- **Đề xuất cách sửa (Fix Spec):**
  - Cài đặt `POST /api/fields`, `PATCH /api/fields/{field_id}`, `DELETE /api/fields/{field_id}` (bảo vệ bằng `require_role("ADMIN")`, xử lý lỗi trùng tên `UQ_FIELDS_name` → `409`, lỗi tham chiếu booking `FK_BOOKINGS_field` → `409`, validate `amenities`, `open_time < close_time`, `base_price_per_hour >= 0`).
  - Thêm màn hình quản lý sân (CRUD) trong khu vực quản trị của `ADMIN` và chỉ định rõ trong UI/spec các mục nào đã triển khai.

---

### BUG-05 — Lộ Demo Credentials trên UI & Nút "Fill demo credentials" đăng nhập nhầm thành Customer trong Live Mode | High
- **Mức độ:** `High`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Mở `http://localhost:5173/` khi backend đang chạy.
  2. Quan sát khối `DEMO ACCOUNT` hiển thị công khai `manager@bk88.vn · matchday` cùng dòng chữ `"Dev sign-in: the dev API accepts your email without checking a password."`.
  3. Bấm **Fill demo credentials** → bấm **Sign in**.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Không hiển thị thông tin đăng nhập mẫu/mật khẩu hardcode trên giao diện chính; nếu là tài khoản demo "manager" thì phải hoạt động nhất quán, không gây nhầm vai trò hay báo lỗi khi backend online.
  - *Thực tế:* Nút điền sẵn `manager@bk88.vn` / `matchday` rồi gọi `POST /api/auth/dev/login` vào SQL Server live → trả về **`user_id=6, full_name="charles", role="CUSTOMER"`**! Người dùng tưởng đang vào tài khoản Manager nhưng bị đưa vào giao diện **Customer** (không thấy tab quản trị). Trên DB mới chạy `02_seed.sql` (không có email `manager@bk88.vn`), nút này còn thất bại với **`404 Not Found`**.
- **Ảnh chụp màn hình:**

![Trang Login hiển thị công khai demo credentials và lỗ hổng không check password](audit-screenshots/BUG-05-login-demo-credentials-exposed.png)

![Đăng nhập bằng nút Fill demo credentials trả về charles / Customer](audit-screenshots/BUG-05b-demo-login-wrong-role-and-loading-count.png)

- **Log liên quan:**
  - `POST http://localhost:8000/api/auth/dev/login` (`{"email":"manager@bk88.vn"}`) → `200 OK`: `{"user":{"user_id":6,"full_name":"charles","email":"manager@bk88.vn","role":"CUSTOMER"}}`
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/lib/auth.ts:8-9`: Hardcode `DEMO_EMAIL = 'manager@bk88.vn'`, `DEMO_PASSWORD = 'matchday'`.
  - `frontend/src/pages/Login.tsx:90-98, 286-290, 308-323, 339-350`: Khối demo được thiết kế chỉ cho chế độ offline (`ApiUnavailableError`) nhưng lại luôn hiển thị công khai ngay cả khi API online, và email `manager@bk88.vn` không khớp với seed `admin@bk88.vn` trong `backend/sql/02_seed.sql:155-157`.
- **Đề xuất cách sửa (Fix Spec):**
  - Gỡ bỏ `DEMO_EMAIL`, `DEMO_PASSWORD`, nút `Fill demo credentials`, hàm `demoUser()` và cảnh báo dev-mode khỏi bản production; chỉ bật chế độ demo offline qua biến môi trường dành riêng cho môi trường dev/demo cục bộ.

---

### BUG-06 — Lỗi `403 Forbidden` ngay trên giao diện Admin/Staff khi chọn trạng thái `Pending` trong dropdown `Change…` | High
- **Mức độ:** `High`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập `admin@bk88.vn` (`Manager`) hoặc `staff@bk88.vn` (`Staff`).
  2. Chuyển sang tab **Staff & revenue** → bấm **All dates** (hoặc giữ **Today**).
  3. Trên dòng đơn `BK-15` (đang ở trạng thái `Confirmed`), mở dropdown **Change…** ở cột `Action` và chọn **Pending**.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Dropdown chỉ hiển thị các trạng thái chuyển đổi hợp lệ mà backend chấp nhận; không bao giờ cho phép người dùng chọn một tùy chọn chắc chắn sinh lỗi `403 Forbidden`.
  - *Thực tế:* Frontend gửi `PATCH /api/bookings/15/status` với `{"status":"PENDING"}`, Backend trả về **`403 Forbidden`** (`"Your role (ADMIN) may not set status PENDING"`), và banner lỗi màu đỏ xuất hiện ngay đầu màn hình quản trị.
- **Ảnh chụp màn hình:**

![Banner lỗi đỏ 403 Forbidden xuất hiện ngay trên giao diện Manager khi chọn Pending](audit-screenshots/BUG-06-admin-status-pending-403.png)

- **Log liên quan:**
  - `PATCH http://localhost:8000/api/bookings/15/status` (body `{"status":"PENDING"}`, Bearer `ADMIN`) → **`403 Forbidden`**: `{"detail":"Your role (ADMIN) may not set status PENDING"}`
  - `PATCH http://localhost:8000/api/bookings/15/status` (body `{"status":"PENDING"}`, Bearer `STAFF`) → **`403 Forbidden`**: `{"detail":"Your role (STAFF) may not set status PENDING"}`
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/components/AdminDashboard.tsx:39`: Khai báo `STATUS_OPTIONS = ['PENDING', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']` và render mọi trạng thái khác trạng thái hiện tại ở `AdminDashboard.tsx:367, 472`.
  - `backend/app/routers/bookings.py:35`: Định nghĩa `ALLOWED_STATUS_TRANSITIONS_STAFF = {"CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"}` — **không có `PENDING`** — nên mọi yêu cầu chuyển về `PENDING` đều bị chặn bằng `403` ở `bookings.py:276-280`.
- **Đề xuất cách sửa (Fix Spec):**
  - Loại `'PENDING'` khỏi danh sách tùy chọn chuyển trạng thái đích trên `AdminDashboard.tsx`, đồng thời chỉ hiển thị các trạng thái tiếp theo hợp lệ theo state machine (ví dụ: `PENDING → [CONFIRMED, CANCELLED]`, `CONFIRMED → [COMPLETED (nếu đã hết giờ), NO_SHOW, CANCELLED]`, ẩn/khóa dropdown đối với `COMPLETED`, `CANCELLED`, `NO_SHOW`).

---

### BUG-07 — Sai lệch nghiệp vụ và lỗ hổng bảo mật ở luồng Thanh toán & Hoàn tiền (`POST /api/payments`, `vw_revenue_daily`) | High
- **Mức độ:** `High`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Gọi `POST http://localhost:8000/api/payments` bằng token `ADMIN` để hoàn tiền cho đơn đã hủy `BK-12` (`status='CANCELLED'`, đã cọc `193.200 ₫`): `{"booking_id":12,"amount":10000,"payment_type":"REFUND","payment_method":"CASH"}`.
  2. Quan sát bảng `Bookings` trên `Staff & revenue` (`BUG-03-admin-all-dates-and-top-customers.png`): không có nút thu phần tiền còn lại hay nút hoàn tiền nào cho Staff/Admin.
  3. Đối chiếu mã nguồn `backend/app/routers/payments.py` và view `dbo.vw_revenue_daily` trong `backend/sql/01_schema.sql`.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* (a) Chỉ `ADMIN` (hoặc `STAFF` được ủy quyền) mới được ghi nhận `REFUND`, phải cho phép hoàn tiền trên đơn `CANCELLED` với giới hạn `amount <= net_paid`; (b) Khoản `REFUND` phải **trừ** vào `paid_amount` và doanh thu; (c) `CUSTOMER` không thể tự tạo `REFUND` hay tự đánh dấu thanh toán `CASH` là `PAID`; (d) `recorded_by` phải là `NULL` khi khách tự thanh toán, chỉ lưu `user_id` của nhân viên/admin thu tiền.
  - *Thực tế:*
    1. Hoàn tiền trên đơn `CANCELLED` (`BK-12`) bị từ chối với **`409 Conflict`** (`"Cannot record a payment on a booking with status CANCELLED"`).
    2. Ngược lại, trên đơn đang mở, `CUSTOMER` vẫn có thể gọi `POST /api/payments` với `payment_type="REFUND"` và **số tiền bất kỳ** (không check role, không check giới hạn) hoặc tự đánh dấu `CASH` là `PAID`.
    3. Cả `vw_revenue_daily` lẫn `paid_amount` đều dùng `SUM(p.amount)` cho mọi dòng `PAID` → **`REFUND` làm TĂNG doanh thu và TĂNG `paid_amount` thay vì giảm**!
    4. Khi khách tự đặt cọc, `recorded_by` bị ghi thành `user_id` của chính khách hàng (dữ liệu live `PAYMENTS` id 5 & 6 ghi `recorded_by = 13` — Charles).
    5. Không khóa `WITH (UPDLOCK, HOLDLOCK)` khi đọc `paid` để tính `balance` → có thể xảy ra race condition thu tiền vượt tổng hóa đơn.
- **Ảnh chụp màn hình:**

![Đơn BK-12 đã Cancelled vẫn giữ cọc 193.200 đ, không có UI thu tiền còn lại hay hoàn tiền](audit-screenshots/BUG-03-admin-all-dates-and-top-customers.png)

- **Log liên quan:**
  - `POST http://localhost:8000/api/payments` (Bearer `ADMIN`, `{"booking_id":12,"amount":10000,"payment_type":"REFUND","payment_method":"CASH"}`) → **`409 Conflict`**: `{"detail":"Cannot record a payment on a booking with status CANCELLED"}`
  - Read-only DB query bảng `PAYMENTS`: `payment_id=5, booking_id=15, recorded_by=13 (CUSTOMER), amount=227700, CASH, PAID`; `payment_id=6, booking_id=16, recorded_by=13 (CUSTOMER), amount=151800, E_WALLET, PAID`.
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/routers/payments.py:29-31, 43-56, 67`: Không trừ `REFUND` khi tính `paid` (`CASE WHEN payment_type = 'REFUND' THEN -amount ELSE amount END`); chặn `CANCELLED` kể cả với `REFUND`; bỏ qua check giới hạn khi `payment_type == 'REFUND'`; không hạn chế `CUSTOMER` dùng `REFUND`/`CASH`; không có `UPDLOCK, HOLDLOCK`; ghi `recorded_by = user["user_id"]` bất kể role.
  - `backend/sql/01_schema.sql:399-405` (`vw_revenue_daily`) & `backend/app/routers/bookings.py:83-85` (`BOOKING_SELECT`): Đều tính `SUM(p.amount)` mà không đổi dấu cho `REFUND`.
- **Đề xuất cách sửa (Fix Spec):**
  - Sửa công thức tính thực thu ở cả `vw_revenue_daily`, `BOOKING_SELECT` và `payments.py` thành `SUM(CASE WHEN p.payment_type = 'REFUND' THEN -p.amount ELSE p.amount END)`.
  - Chỉ cho phép `ADMIN` tạo `REFUND`, cho phép trên cả đơn `CANCELLED`, và bắt buộc `amount <= net_paid`.
  - Chặn `CUSTOMER` tự ghi `CASH`/`PAID` trực tiếp; gán `recorded_by = user["user_id"]` chỉ khi `user["role"] in ("STAFF", "ADMIN")`, ngược lại để `NULL`.
  - Khóa bản ghi `BOOKINGS WITH (UPDLOCK, HOLDLOCK)` trước khi kiểm tra `balance` và thêm giao diện thu tiền còn lại (`REMAINDER`/`FULL`) cho Staff/Admin.

---

### BUG-08 — Phân quyền `Manager` vs `Staff` chồng chéo, tab UI đặt sai tên `Staff & revenue` cho Staff và lệch ràng buộc nút `Mark played` | High
- **Mức độ:** `High`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập tài khoản Staff `staff@bk88.vn` (mật khẩu `xxxxxx`).
  2. Quan sát thanh điều hướng trên cùng và bấm vào tab **`Staff & revenue`**.
  3. Gọi `GET http://localhost:8000/api/reports/revenue` bằng token của Staff.
  4. Mở dropdown `Change…` trên đơn `BK-16` (`20:00–22:00` tối nay — trận chưa đá) ở cả Staff lẫn Manager.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Staff chỉ thấy tab và tiêu đề đúng phạm vi công việc (ví dụ `Desk schedule`), không hiện chữ `revenue`; quyền hạn giữa Staff và Manager tách bạch rõ; không thể chuyển một trận chưa đá sang `Completed`.
  - *Thực tế:* Staff vẫn thấy tab và tiêu đề lớn **`Staff & revenue`** nhưng không có bất kỳ số liệu doanh thu nào (`GET /api/reports/revenue` trả **`403 Forbidden`**); ngoài endpoint đó ra, Staff có quyền API giống hệt Manager; nút nhanh `Mark played` được ẩn với trận chưa đá `BK-15`/`BK-16` nhưng dropdown `Change…` vẫn cho phép chọn `Completed`!
- **Ảnh chụp màn hình:**

![Tài khoản Reception Desk / Staff thấy tiêu đề Staff & revenue nhưng không có phần doanh thu](audit-screenshots/BUG-08-staff-misleading-revenue-tab.png)

- **Log liên quan:**
  - `GET http://localhost:8000/api/reports/revenue` (Bearer `STAFF`) → **`403 Forbidden`**: `{"detail":"Requires role ADMIN; your role is STAFF"}`
  - `GET http://localhost:8000/api/bookings?scope=all` (Bearer `STAFF`) → `200 OK` (7 bản ghi)
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/pages/Dashboard.tsx:506-514, 884`: Dùng chung `isAdminLike` (`STAFF || ADMIN`) và hardcode nhãn `'Staff & revenue'` cho cả hai vai trò.
  - `frontend/src/components/AdminDashboard.tsx:78-83, 472-476`: Nút `nextStep` kiểm tra trận đã kết thúc (`ended`) trước khi hiện `Mark played`, nhưng dropdown `Change…` lại không áp dụng điều kiện này mà render toàn bộ `STATUS_OPTIONS`.
  - `backend/app/routers/bookings.py:271-275`: Gộp chung `STAFF` và `ADMIN` vào cùng một tập quyền `ALLOWED_STATUS_TRANSITIONS_STAFF` không kiểm tra thời gian trận hay state machine.
- **Đề xuất cách sửa (Fix Spec):**
  - Tách nhãn tab/tiêu đề theo vai trò (`STAFF` → `Front desk`, `ADMIN` → `Management & revenue`), tách quyền giữa `STAFF` và `ADMIN` theo bảng đề xuất ở Mục 3.2, và áp dụng chung rule kiểm tra trạng thái hợp lệ ở cả nút nhanh, dropdown và API backend.

---

### BUG-09 — Báo cáo `Top customers (30 days)` bỏ qua bộ lọc 30 ngày, cộng cả đơn đã hủy vào LTV & Hủy đơn không hoàn tồn kho dịch vụ | High
- **Mức độ:** `High`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập `admin@bk88.vn` → mở tab `Staff & revenue` → bấm **All dates** để đối chiếu bảng `Bookings` với khối **`Top customers (30 days)`** bên dưới.
  2. Quay lại tab `Find a pitch`, mở modal `Book` của sân bất kỳ và xem tồn kho ở mục **Matchday extras**.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* (a) `Top customers (30 days)` chỉ tổng hợp đơn trong 30 ngày gần nhất và chỉ tính các đơn hợp lệ (không cộng đơn `CANCELLED`/`NO_SHOW` chưa thu đủ); (b) Khi hủy đơn có dịch vụ (`BK-12` đã hủy), tồn kho `SERVICES.stock_quantity` phải được hoàn lại; có chức năng quản lý/nhập kho dịch vụ.
  - *Thực tế:*
    1. `Top customers (30 days)` hiển thị `Ron Smith: 3 bookings · 1 cancelled · 0 no-show — 1.707.000 ₫` mặc dù cả 3 đơn (`BK-10`, `BK-11`, `BK-12`) diễn ra ngày **12–15/11/2026** (quá 36 ngày so với 21/12/2026) VÀ con số `1.707.000 ₫` đã cộng luôn đơn đã hủy `BK-12` (`744.000 ₫`) + đơn `PENDING` chưa thanh toán `BK-11` (`480.000 ₫`) + `BK-10` (`483.000 ₫`).
    2. Trong `Matchday extras`, 3/4 dịch vụ (`Ball Rental`, `Bibs / Vests`, `Referee`) đều báo **`0 in stock`** (tê liệt tính năng đặt thêm dịch vụ) vì `PATCH /api/bookings/{id}/status` sang `CANCELLED` không hoàn trả tồn kho và hệ thống không có API/UI nhập kho dịch vụ.
- **Ảnh chụp màn hình:**

![Top customers (30 days) hiển thị dữ liệu quá 30 ngày và cộng cả đơn Cancelled BK-12 của Ron Smith](audit-screenshots/BUG-03-admin-all-dates-and-top-customers.png)

![3 trên 4 dịch vụ đi kèm cạn về 0 in stock, không thể thêm vào đơn đặt](audit-screenshots/BUG-10-ux-extras-stepper-and-zero-stock.png)

- **Log liên quan:**
  - Số liệu live đối chiếu DB: `Ron Smith (user_id=12)` có `BK-10` (`483.000`, `CONFIRMED`, 14/11) + `BK-11` (`480.000`, `PENDING`, 15/11) + `BK-12` (`744.000`, `CANCELLED`, 12/11) = `1.707.000 ₫`.
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/routers/reports.py:87-94`: Truy vấn `SELECT TOP 10 * FROM vw_customer_stats` không lọc theo `from_date`, nhưng `frontend/src/components/AdminDashboard.tsx:496` lại hiển thị tiêu đề `Top customers ({period})` (`30 days`).
  - `backend/sql/01_schema.sql:425-435`: View `dbo.vw_customer_stats` tính `SUM(b.total_amount)` mà không loại trừ `b.status IN ('CANCELLED', 'NO_SHOW')` (khác hẳn logic `sampleAdmin.ts:142-143` bên offline demo!).
  - `backend/app/routers/bookings.py:285-289`: Khi `payload.status == "CANCELLED"`, code chỉ chạy `UPDATE BOOKINGS SET status = :s` mà không hoàn lại `quantity` từ `BOOKING_SERVICES` về `SERVICES.stock_quantity`.
- **Đề xuất cách sửa (Fix Spec):**
  - Cập nhật `vw_customer_stats` (hoặc truy vấn trong `reports.py`) để lọc theo `from_date` khớp đúng tham số `days` và chỉ cộng tiền các đơn không bị hủy (hoặc tính theo thực thu `PAYMENTS` trừ `REFUND`).
  - Trong transaction `update_status()` khi chuyển từ `PENDING`/`CONFIRMED` sang `CANCELLED`, cộng trả lại tồn kho từ `BOOKING_SERVICES` vào `SERVICES.stock_quantity` (kèm khóa `UPDLOCK, HOLDLOCK`) và bổ sung endpoint `PATCH /api/services/{id}` cho `ADMIN` cập nhật tồn kho.

---

### BUG-10 — Trải nghiệm nhập liệu ép click chọn (Stepper dịch vụ, Select ngày 14 ngày, Lọc giá cứng, Thiếu ô tìm kiếm Admin) | Medium
- **Mức độ:** `Medium`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Ở tab `Find a pitch`, thử gõ ngày cụ thể vào ô `Play on` hoặc gõ mức giá tùy chọn (vd tối đa `350.000 ₫`) ở mục `Rate`.
  2. Mở modal `Book` của 1 sân, cuộn xuống `Matchday extras`, thử gõ trực tiếp số `24` vào mục `Bottled Water`.
  3. Vào tab `Staff & revenue`, thử gõ mã đơn `BK-10` hoặc chọn ngày `14/11/2026` trên mục `Day`.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Cho phép gõ trực tiếp số lượng, chọn/gõ ngày linh hoạt (đặc biệt ngày quá khứ cho Staff/Admin), và tìm kiếm nhanh theo mã đơn/tên khách trên trang quản trị.
  - *Thực tế:* Không thể gõ số lượng dịch vụ (chỉ có `−` / `<output>` / `+`); `Play on` và `Day` khóa cứng 14 ngày từ hôm nay trở đi; `Rate` chỉ có 4 nút cố định; `AdminDashboard` có `0` ô tìm kiếm; `MyBookings` ẩn ô tìm kiếm khi có `< 4` đơn.
- **Ảnh chụp màn hình:**

![Matchday extras chỉ dùng stepper +/- và checkbox cọc 30% cố định](audit-screenshots/BUG-10-ux-extras-stepper-and-zero-stock.png)

![Sidebar bộ lọc chỉ có dropdown 14 ngày và 4 mức giá cứng](audit-screenshots/BUG-10b-ux-filters-weekend-pitchcard.png)

- **Log liên quan:** Không có lỗi console/network (lỗi thiết kế UX).
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/components/BookingDialog.tsx:543-569` (dùng `<output>` thay cho `<input type="number">`), `BookingDialog.tsx:575-601` (checkbox cọc cố định 30%).
  - `frontend/src/pages/Dashboard.tsx:628-638, 741-769, 892-903` & `frontend/src/lib/booking.ts:324-329`.
  - `frontend/src/components/AdminDashboard.tsx:205-260` (thiếu search bar) & `frontend/src/components/MyBookings.tsx:31, 211` (`TOOLS_FROM = 4`).
- **Đề xuất cách sửa (Fix Spec):**
  - Thêm `<input type="number">` cho stepper dịch vụ, `<input type="date">` cho bộ lọc ngày ở `AdminDashboard`, ô tìm kiếm theo mã/tên khách/sân trên `AdminDashboard`, và tùy chọn nhập khoảng giá tùy chỉnh.

---

### BUG-11 — Sai lệch hiển thị giá cuối tuần giữa PitchCard / Chú thích Modal (`+15%`) và giá Server thực thu (`+10%` / `+25%`) | Medium
- **Mức độ:** `Medium`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Ở tab `Find a pitch`, đổi `Play on` sang ngày cuối tuần **`Sat 26 Dec`** (`2026-12-26`).
  2. Quan sát thẻ sân **BK-88 Arena – Court 1**: ghi `280.000 ₫ per hour` và `6h from 17:00 (+15%)`.
  3. Bấm **Book**, chọn khung giờ `17:00` (1h) và xem giá ở lưới giờ, chú thích màu và footer modal.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Giá hiển thị trên thẻ sân, chú thích phụ thu và footer modal phải khớp 100% với bảng giá `PRICING_RULES` mà server trả về (`+10%` ban ngày cuối tuần = `308.000 ₫/h`, `+25%` giờ vàng cuối tuần = `350.000 ₫/h`).
  - *Thực tế:* Thẻ sân vẫn báo giá ngày thường `280.000 ₫/h` và `(+15%)`; bên trong modal lưới giờ hiển thị `Morning 308.000 ₫/h` và `Evening · prime time 350.000 ₫/h`, nhưng **ngay bên dưới lưới và ở footer vẫn ghi sai `Prime 17:00+ (+15%)` / `Prime rate from 17:00 (+15%)`** (trực tiếp mâu thuẫn với con số `350.000 ₫` = `280.000 × 1.25` đang tính!). Ngoài ra `backend/sql/02_seed.sql:187` cũng tính sai đơn mẫu `BK-10` (`483.000 ₫` thay vì `724.500 ₫` cho 1.5h prime Court 2).
- **Ảnh chụp màn hình:**

![Ngày thứ Bảy 26/12 thẻ sân vẫn hiển thị 280.000 đ và (+15%)](audit-screenshots/BUG-10b-ux-filters-weekend-pitchcard.png)

![Modal tính 308.000 đ/h ban ngày và 350.000 đ/h buổi tối (+25%) nhưng chú thích vẫn ghi +15%](audit-screenshots/BUG-11-weekend-price-contradiction.png)

- **Log liên quan:**
  - `GET http://localhost:8000/api/fields/5/availability?date=2026-12-26` → `200 OK`: slot `06:00` có `price_per_hour: 308000.0` (+10%), slot `22:30` có `price_per_hour: 350000.0` (+25%).
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/lib/booking.ts:15-16`: Hardcode `PRIME_SURCHARGE = 0.15` (không biết bảng giá cuối tuần từ `02_seed.sql:105-129`).
  - `frontend/src/components/PitchCard.tsx:44-48, 68`, `frontend/src/components/BookingDialog.tsx:345, 503`, `frontend/src/pages/Dashboard.tsx:802, 871-872`: Render trực tiếp hằng số `PRIME_SURCHARGE` (`+15%`) và `basePricePerHour` thay vì tính từ `price_per_hour` của server trả về cho ngày đang chọn.
- **Đề xuất cách sửa (Fix Spec):**
  - Mở rộng `GET /api/fields/availability?date=` trả thêm `min_rate` / `max_rate` / `prime_surcharge_pct` (hoặc `is_weekend`) theo `PRICING_RULES` của ngày đang chọn.
  - Tại `BookingDialog.tsx`, tính tỷ lệ chênh lệch thực tế từ `slots` server trả về (hoặc hiển thị trực tiếp đơn giá `/h` thay vì hardcode `(+15%)`), đồng thời sửa công thức tiền mẫu tại `02_seed.sql:187`.

---

### BUG-12 — Màn hình `My bookings` làm mất toàn bộ danh sách dịch vụ đi kèm, số tiền đã cọc và số dư còn lại | Medium
- **Mức độ:** `Medium`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập khách hàng `charles@bk88.vn` (`xxxxxx`).
  2. Chuyển sang tab **My bookings (2)** và kiểm tra thẻ đơn `BK-15` và `BK-16`.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Khách hàng nhìn thấy rõ cơ cấu hóa đơn gồm: tiền sân, danh sách dịch vụ đi kèm (số lượng × đơn giá), số tiền đã đặt cọc (`paid_amount`) và số tiền còn phải thanh toán tại sân.
  - *Thực tế:* Đơn `BK-16` hiển thị tổng tiền rất lớn `10.686.000 ₫` nhưng hoàn toàn không giải thích khoản `10.180.000 ₫` dịch vụ đi kèm là gì, đã cọc `151.800 ₫` hay chưa, và còn thiếu bao nhiêu tiền (`10.534.200 ₫`).
- **Ảnh chụp màn hình:**

![My bookings của Charles chỉ hiện tổng tiền 10.686.000 đ, mất hoàn toàn chi tiết dịch vụ và tiền cọc](audit-screenshots/BUG-12-customer-my-bookings-missing-details.png)

- **Log liên quan:**
  - `GET http://localhost:8000/api/bookings` trả đầy đủ `pitch_amount`, `service_amount`, `paid_amount`, `services: [...]`, nhưng UI không render.
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/lib/api.ts:231-252`: Hàm `apiBookingToBooking()` chỉ map `total: booking.total_amount`, **bỏ qua hoàn toàn `pitch_amount`, `service_amount`, `paid_amount` và `services`** (và `frontend/src/lib/types.ts` cũng chưa khai báo các trường này trên type `Booking`).
  - `frontend/src/components/MyBookings.tsx:139-147`: Chỉ hiển thị 3 cột `Duration`, `Status`, `Total`.
- **Đề xuất cách sửa (Fix Spec):**
  - Bổ sung `pitchAmount?`, `serviceAmount?`, `paidAmount?`, `services?` vào type `Booking` và mapper `apiBookingToBooking()`.
  - Hiển thị tóm tắt dịch vụ đã đặt và trạng thái thanh toán (`Paid / Balance due`) ngay trên mỗi `BookingPlate` trong `MyBookings.tsx`.

---

### BUG-13 — Lỗi trạng thái Loading báo sai `Fully booked: 8` trên `Find a pitch` & Lỗi bảo trì qua đêm (`scheduling.py`) | Medium
- **Mức độ:** `Medium`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Đăng nhập vào hệ thống (hoặc đổi ngày ở `Play on`) và quan sát thanh lọc bên trái mục **FREE TIME** trong lúc các thẻ sân đang hiện `Checking live availability…`.
  2. Đối chiếu hàm `covered_minutes()` trong `backend/app/db/scheduling.py:118-134` khi có bản ghi `MAINTENANCE_LOGS` kéo dài qua nửa đêm hoặc nhiều ngày.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Khi dữ liệu lịch trống đang tải, số đếm bộ lọc phải hiện trạng thái đang tải (`—`), không báo sai; lịch bảo trì qua đêm/nhiều ngày phải khóa đúng toàn bộ slot trong khoảng thời gian giao với ngày đang xét.
  - *Thực tế:* Trong lúc đang loading, sidebar trái hiển thị sai **`Has free time: 0`**, **`Free from 17:00: 0`** và **`Fully booked: 8`** (xem `BUG-05b-demo-login-wrong-role-and-loading-count.png`). Ở backend, `covered_minutes()` chỉ lấy `.time()` bỏ qua ngày, nên một khung bảo trì kéo dài từ `22:00` ngày 1 đến `08:00` ngày 2 (hoặc nhiều ngày) tạo `range(1320, 480, 30)` rỗng — UI hiện slot trống nhưng bấm đặt bị trả về `409 Conflict`.
- **Ảnh chụp màn hình:**

![Trong lúc các thẻ sân đang Checking live availability, sidebar trái báo sai Fully booked: 8](audit-screenshots/BUG-05b-demo-login-wrong-role-and-loading-count.png)

- **Log liên quan:** Không có lỗi HTTP (lỗi tính toán state phía FE & khoảng thời gian phía BE).
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/pages/Dashboard.tsx:299-306`: Khi `apiFree` chưa có dữ liệu, `const free = entry?.free ?? 0` rơi vào nhánh `else counts.booked += 1`.
  - `backend/app/db/scheduling.py:127-128`: `start = max(minutes_of(_fmt_time(m["start_datetime"].time())), 0)` và `end = minutes_of(_fmt_time(m["end_datetime"].time()))` không cắt (clamp) khoảng `[start_datetime, end_datetime]` vào biên `[day_start, day_end]` của ngày `day`.
- **Đề xuất cách sửa (Fix Spec):**
  - Ở `Dashboard.tsx:299-306`, bỏ qua (hoặc hiển thị `…`) các sân có `entry === undefined` khi `apiUp === true`.
  - Ở `scheduling.py:127-128`, clamp `effective_start = max(m["start_datetime"], day_start)` và `effective_end = min(m["end_datetime"], day_end)` rồi tính phút lệch so với `day_start` (`int((effective_end - day_start).total_seconds() // 60)`).

---

### BUG-14 — Giao diện Mobile (`375px`) bị tràn ngang trên `Staff & revenue` và ẩn hoàn toàn thông tin tài khoản/vai trò | Medium
- **Mức độ:** `Medium`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Thu nhỏ viewport về kích thước điện thoại `375×812`.
  2. Đăng nhập `admin@bk88.vn` (`Manager`), chuyển sang tab `Staff` (`Staff & revenue`) và bấm **All dates**.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Trang hiển thị gọn trong chiều rộng `375px` không tràn ngang; người dùng vẫn nhìn thấy tên/vai trò tài khoản đang đăng nhập để tránh thao tác nhầm phiên.
  - *Thực tế:* (a) Chiều rộng render thực tế của `body`/`main` mở rộng lên `574.67px` (`> 375px`), gây tràn ngang trên mobile; (b) Thanh điều hướng mobile rút gọn tab thành chữ **`Staff`** kể cả với `Manager`; (c) Tên và vai trò (`Stadium Admin / Manager`) bị ẩn hoàn toàn ở `< 1024px`, trên header chỉ còn logo và nút `Sign out`.
- **Ảnh chụp màn hình:**

![Mobile viewport trên Staff & revenue ẩn hoàn toàn tên/vai trò người dùng và nhãn tab chỉ ghi Staff](audit-screenshots/BUG-14-mobile-admin-overflow.png)

![Mobile viewport danh sách thẻ Bookings trên Staff & revenue](audit-screenshots/BUG-14b-mobile-admin-cards.png)

- **Log liên quan:** Đo DOM trực tiếp ở viewport `375×812`: `body` / `main` / `header` width = `574.67px` (> `375px` viewport).
- **Nguyên nhân gốc (Root Cause):**
  - `frontend/src/pages/Dashboard.tsx:565`: Dùng `hidden ... lg:block` ẩn hoàn toàn tên và vai trò người dùng trên toàn bộ màn hình mobile/tablet (`< 1024px`).
  - `frontend/src/pages/Dashboard.tsx:511`: Nhãn mobile rút gọn hardcode `short: 'Staff'` cho cả `ADMIN`.
  - `frontend/src/pages/Dashboard.tsx:879-906` & `frontend/src/components/AdminDashboard.tsx:205-260`: Một số nhóm nút/header hoặc `StatStrip` chưa đặt `min-w-0` / `overflow-x-clip` khiến layout mở rộng vượt quá `375px`.
- **Đề xuất cách sửa (Fix Spec):**
  - Bổ sung badge gọn hiển thị tên ngắn + vai trò (`Manager` / `Staff` / `Customer`) trên sub-bar hoặc header ở mobile; thêm `min-w-0` và rà soát flex/grid children tại `AdminDashboard.tsx` & `StatStrip.tsx` để đảm bảo `scrollWidth <= clientWidth` tại `375px`.

---

### BUG-15 — Backend sử dụng đồng hồ máy chủ (`datetime.now()`, `date.today()`, `GETDATE()`) thay vì múi giờ `Asia/Ho_Chi_Minh` | Low
- **Mức độ:** `Low`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Kiểm tra UI header (`BUG-04-missing-add-pitch-ui-manager.png`): hệ thống cam kết hoạt động theo múi giờ **`06:00–23:00 (ICT)` / `Asia/Ho_Chi_Minh`**.
  2. Đối chiếu cách lấy ngày/giờ hiện tại trên Backend tại `scheduling.py`, `reports.py`, `payments.py`.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* Mọi phép tính "hôm nay" và "bây giờ" ở cả FE và BE đều dùng thống nhất múi giờ `Asia/Ho_Chi_Minh` (đúng quy định trong `AGENTS.md` và `PRODUCT.md:39`).
  - *Thực tế:* Frontend dùng `todayISOIn('Asia/Ho_Chi_Minh')` và `nowHourIn('Asia/Ho_Chi_Minh')`, nhưng Backend dùng `datetime.now()`, `date.today()` và `GETDATE()` — nếu triển khai trên server/container chạy UTC sẽ lệch 7 tiếng (đánh dấu sai slot `past` và lệch ranh giới ngày báo cáo doanh thu từ 00:00–07:00 sáng giờ VN).
- **Ảnh chụp màn hình:**

![Header ứng dụng cam kết dùng giờ ICT nhưng backend đang dùng đồng hồ máy chủ](audit-screenshots/BUG-04-missing-add-pitch-ui-manager.png)

- **Log liên quan:** Phát hiện qua đối chiếu mã nguồn backend với thông số múi giờ hiển thị trên UI (`ICT`).
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/db/scheduling.py:146-147`: `now = datetime.now(); today = now.date()`.
  - `backend/app/routers/reports.py:19`: `to_date = date.today()`.
  - `backend/app/routers/payments.py:63`: `paid_at` ghi trực tiếp `GETDATE()` (theo timezone máy chủ SQL Server).
- **Đề xuất cách sửa (Fix Spec):**
  - Tạo helper dùng chung `now_vn() -> datetime` sử dụng `zoneinfo.ZoneInfo("Asia/Ho_Chi_Minh")` trong `backend/app/core/` và thay toàn bộ `datetime.now()`, `date.today()`, đồng thời truyền tham số timestamp chuẩn từ Python (hoặc dùng `SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time'`) khi ghi `paid_at`.

---

### BUG-16 — Nguy cơ HTTP `500` khi `FIELDS.amenities` chứa token lạ & Thiếu nút `Authorize` trên Swagger UI | Low
- **Mức độ:** `Low`
- **Các bước tái hiện (Steps to Reproduce):**
  1. Mở `http://localhost:8000/docs`: kiểm tra khu vực đầu trang Swagger UI — không có nút **Authorize** để nhập Bearer JWT khi kiểm thử API.
  2. Kiểm tra hàm `_field_payload()` tại `backend/app/routers/fields.py:34-47`.
- **Kết quả mong đợi vs Thực tế:**
  - *Mong đợi:* (a) Swagger UI hiển thị `HTTPBearer` security scheme để QA/dev test trực tiếp các endpoint có bảo vệ; (b) Nếu DB có giá trị `amenities` mới (vẫn hợp lệ theo `CHK_FIELDS_amenities`), API trả về chuỗi sạch thay vì crash `500`.
  - *Thực tế:* Swagger `/docs` thiếu hoàn toàn nút `Authorize`; `fields.py:44` tra dictionary bằng toán tử `[token.strip()]` không có fallback `.get()`, sẽ ném `KeyError` → **`500 Internal Server Error`** ngay khi thêm bất kỳ tiện ích mới nào vào DB.
- **Ảnh chụp màn hình:**

![Swagger UI không có nút Authorize để nhập Bearer JWT](audit-screenshots/BUG-04b-swagger-fields-get-only.png)

- **Log liên quan:** Kiểm tra `/openapi.json` xác nhận `components.securitySchemes` không tồn tại.
- **Nguyên nhân gốc (Root Cause):**
  - `backend/app/core/security.py:100-110`: Tự trích xuất `request.headers.get("Authorization")` thay vì sử dụng `fastapi.security.HTTPBearer()`.
  - `backend/app/routers/fields.py:34-47`: Dùng `{...}[token.strip()]` thay vì `.get(key, key.replace("_", " ").title())`.
- **Đề xuất cách sửa (Fix Spec):**
  - Chuyển `get_token` sang dùng `HTTPBearer(auto_error=False)` để FastAPI tự sinh `securitySchemes` trên OpenAPI.
  - Đổi tra cứu `amenities` sang `.get(token, token.replace("_", " ").title())`.

---

## 5. Đề xuất thứ tự ưu tiên sửa lỗi

### Nhóm 1 — Chặn release (P0 — Bắt buộc sửa trước mọi bản demo chính thức / deploy)
1. **`BUG-01` (Critical):** Khóa lỗ hổng đăng nhập không kiểm tra mật khẩu (bật Clerk thực hoặc cài đặt băm/kiểm tra `password_hash`, fail-closed `dev_router`, gỡ default JWT secret).
2. **`BUG-02` (Critical):** Xóa ngay trường `role` khỏi `POST /api/auth/dev/register`, gán cứng `'CUSTOMER'` phía server.
3. **`BUG-03` (Critical):** Vá trigger `trg_bookings_no_overlap_upd` (thêm `OR i.status <> d.status`), cài đặt state machine hợp lệ ở `PATCH /api/bookings/{id}/status` và chặn tạo booking vào quá khứ tại `POST /api/bookings`.
4. **`BUG-07` (High):** Sửa công thức doanh thu & `paid_amount` trừ khoản `REFUND`, chặn `CUSTOMER` tự gọi `REFUND`/`CASH PAID`, cho phép `ADMIN` hoàn tiền trên đơn `CANCELLED`, khóa `UPDLOCK/HOLDLOCK` và gán đúng `recorded_by`.
5. **`BUG-05` (High):** Gỡ bỏ demo credentials (`manager@bk88.vn` / `matchday`), nút `Fill demo credentials` và dòng text tiết lộ cơ chế bypass khỏi trang Login.

### Nhóm 2 — Nên sửa ngay (P1 — Hoàn thiện đúng đặc tả & vận hành ổn định)
6. **`BUG-06` (High):** Bỏ tùy chọn `Pending` khỏi dropdown `Change…` trên `AdminDashboard.tsx` (hết lỗi `403` trên UI) và đồng bộ trạng thái được phép chuyển giữa nút nhanh – dropdown – backend.
7. **`BUG-08` (High):** Tách biệt giao diện & phân quyền `Manager` vs `Staff` theo ma trận mục 3.2 (đổi tên tab Staff thành `Front desk`, bổ sung UI thu tiền & thêm dịch vụ tại quầy).
8. **`BUG-04` (High):** Triển khai đầy đủ API & UI quản lý sân (`POST/PATCH/DELETE /api/fields` cho `ADMIN`) cùng quản lý giá/bảo trì theo spec §3.2-B.
9. **`BUG-09` (High):** Sửa `Top customers (30 days)` lọc đúng 30 ngày & loại trừ đơn hủy; tự động hoàn trả tồn kho `SERVICES.stock_quantity` khi hủy đơn và bổ sung chức năng nhập kho dịch vụ cho `ADMIN`.
10. **`BUG-11` (Medium):** Đồng bộ hiển thị giá cuối tuần giữa `PitchCard`, chú thích modal và giá server trả về (loại bỏ hardcode `+15%`).

### Nhóm 3 — Cải thiện UX & Độ bền hệ thống (P2)
11. **`BUG-10` (Medium):** Cho phép nhập số trực tiếp ở `Matchday extras`, thêm `<input type="date">` & ô search trên `AdminDashboard`, luôn hiện search ở `MyBookings`, và mở rộng lọc giá/tùy chọn thanh toán.
12. **`BUG-12` (Medium):** Hiển thị đầy đủ danh sách dịch vụ đi kèm, tiền đã cọc và số dư còn lại trên trang `My bookings`.
13. **`BUG-13` (Medium):** Sửa bộ đếm `Fully booked` lúc đang loading trên `Find a pitch` và sửa logic clamp ngày cho bảo trì qua đêm/nhiều ngày tại `scheduling.py`.
14. **`BUG-14` (Medium):** Khắc phục tràn ngang mobile `375px` trên `Staff & revenue` và hiển thị thông tin tài khoản/vai trò gọn gàng trên mobile/tablet.
15. **`BUG-15` & `BUG-16` (Low):** Chuẩn hóa múi giờ `Asia/Ho_Chi_Minh` toàn backend, dùng `.get()` cho `amenities` và bật `HTTPBearer` trên Swagger `/docs`.
