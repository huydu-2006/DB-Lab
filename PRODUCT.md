# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Có ba vai trò, đều dùng app chủ yếu trên **máy tính**. Mobile chỉ cần dùng được, không phải ưu tiên.

- **Khách hàng (CUSTOMER):** người chơi hoặc đội trưởng ở TP.HCM. Họ so sánh sân, xem giờ trống theo ngày, đặt một khung giờ, thêm dịch vụ (bóng, áo bib, nước, trọng tài), đặt cọc và theo dõi các lượt đặt của mình.
- **Nhân viên (STAFF):** lễ tân hoặc điều phối sân, ngồi ở quầy. Họ xem lịch trong ngày và đổi trạng thái booking: check-in, hoàn tất, no-show.
- **Quản trị (ADMIN):** chủ hoặc quản lý sân. Họ xem doanh thu, sân và khách hàng đóng góp nhiều nhất, và quản lý trạng thái booking.

App được đánh giá theo **hai bối cảnh ngang nhau**:

- **Chấm đồ án môn Database Lab:** demo phải mượt, và phần thiết kế database phải thấy được qua sản phẩm: trigger chặn trùng giờ, transaction, báo cáo phân tích.
- **Như một sản phẩm thật** cho một sân bóng.

## Product Purpose

BK-88 Stadium là web đặt và quản lý sân bóng 5, 7 và 11 người. Nó thay việc gọi điện hoặc nhắn tin giữ sân bằng một lịch trống chính xác: khách tự đặt, còn sân quản lý booking, thanh toán và doanh thu ở một chỗ.

Thành công nghĩa là:

- khách đặt được một khung giờ trong vài thao tác mà không bao giờ bị trùng;
- nhân viên nhìn là biết hôm nay sân nào ai đá, đã cọc chưa;
- chủ sân thấy doanh thu và mức lấp đầy;
- giảng viên thấy rõ các khái niệm database đang hoạt động trong một luồng thật.

## Positioning

**Không bao giờ đặt trùng giờ.** Database bảo đảm điều này: trigger chống chồng lấn (`THROW 50001`) và khóa `UPDLOCK, HOLDLOCK` trong transaction, nên frontend không phải tự kiểm tra. Hiện còn một kẽ hở khi khôi phục booking đã hủy, xem "Known issues" trong [CURRENT.md](CURRENT.md). Giá cũng do server tính từ `PRICING_RULES` (giờ cao điểm từ 17:00, giá cuối tuần khác ngày thường), không bao giờ lấy số tiền client gửi lên.

## Operating Context

- Lưới khung giờ 30 phút. Sân mở khoảng 06:00 đến 23:00. "Hôm nay" tính theo giờ `Asia/Ho_Chi_Minh`.
- Vòng đời booking: `PENDING` → `CONFIRMED` → `COMPLETED`, hoặc `CANCELLED` / `NO_SHOW`.
- Thanh toán chỉ được ghi nhận, không đi qua cổng thanh toán. Có thể đặt cọc 30% trước và trả phần còn lại sau. Phương thức: `CASH`, `BANK_TRANSFER`, `E_WALLET`, `CARD`.
- Địa chỉ sân mở bằng link Google Maps.
- Có hai chế độ chạy: API thật khi đã đăng nhập, và dữ liệu mẫu offline (`frontend/src/lib/data.ts`) khi không có backend. Cả hai đều phải chạy được, vì buổi demo có thể phải dùng chế độ offline.

## Capabilities and Constraints

**Đã có:**

- Đăng nhập: dev-fallback, chưa bật Clerk.
- Duyệt sân, có lọc theo giá và theo sân còn chỗ.
- Xem giờ trống theo ngày.
- Đặt sân kèm dịch vụ và đặt cọc.
- Danh sách "My bookings" và hủy booking.
- Tab quản trị: bảng booking có đổi trạng thái (STAFF/ADMIN), báo cáo doanh thu, top sân và top khách (chỉ ADMIN).

**Có trong spec nhưng chưa có trên UI:** đặt sân định kỳ hàng tuần, CRUD sân và bảng giá, lịch bảo trì, quản lý nhân viên, khuyến mãi, heatmap lấp đầy, hóa đơn và biên lai.

**Ràng buộc:**

- Stack đã chốt: React 19, TypeScript, Tailwind v4, FastAPI, SQL Server.
- Không có router. `Dashboard.tsx` giữ phần lớn state.
- Chỉ dùng theme sáng.
- Chữ trên UI giữ **tiếng Anh**. Tên sân, địa chỉ và tiền VND (`₫`) giữ dạng Việt Nam.

## Brand Commitments

- Tên sản phẩm: **BK-88 Stadium**. Hai sân của chính BK-88 đặt tên theo dạng "BK-88 Arena – Court N"; các sân khác giữ tên riêng, ví dụ "Sân Tao Đàn".
- Đã có logo (`frontend/src/Logo.tsx`) và favicon (`frontend/public/favicon.svg`).
- Chữ trên UI ngắn và trực tiếp, ví dụ "Never double-booked."

## Evidence on Hand

- Dữ liệu seed thật của dự án (`backend/sql/02_seed.sql`): 8 sân có tọa độ GPS, 112 quy tắc giá, 4 dịch vụ, 4 tài khoản mẫu và vài booking mẫu.
- Điểm đánh giá (`rating`) và số review trong `data.ts` là **dữ liệu mẫu, không phải review thật**. Không trình bày chúng như lời chứng thực khách hàng.
- Hiện **không có** testimonial, ảnh sân thật, khách hàng thật hay số liệu kinh doanh thật. Không được bịa ra.

## Product Principles

1. **Sự chắc chắn là sản phẩm.** Khung giờ đã hiện là trống thì phải đặt được. Khi bị từ chối, nói rõ lý do: trùng giờ, sân bảo trì, hay sai lưới giờ.
2. **Giá minh bạch.** Luôn cho thấy giá đến từ đâu (giờ cao điểm, cuối tuần, dịch vụ thêm, phần cọc) trước khi người dùng xác nhận.
3. **Mỗi vai trò thấy đúng việc của mình.** Khách thấy để đặt sân, nhân viên thấy để vận hành trong ngày, admin thấy để ra quyết định.
4. **Demo được trong mọi điều kiện.** Chế độ offline và chế độ live đều phải trọn vẹn, và lỗi kết nối phải được báo rõ thay vì làm hỏng màn hình.
5. **Phần database phải thấy được.** Các ràng buộc và báo cáo phía sau nên hiện ra thành trải nghiệm rõ ràng cho người dùng, không bị giấu đi.
