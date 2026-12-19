---
name: BK-88 Stadium
description: Đặt sân bóng theo khung giờ chắc chắn, không bao giờ trùng lịch.
colors:
  brand: "#16a34a"
  brand-strong: "#15803d"
  brand-soft: "#dcfce7"
  brand-deep: "#166534"
  canvas: "#f7faf8"
  surface: "#ffffff"
  surface-muted: "#eef4f0"
  ink: "#10231a"
  ink-muted: "#4f675a"
  line: "#dfe8e2"
  danger: "#b91c1c"
  danger-strong: "#991b1b"
  danger-soft: "#fef2f2"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "-0.025em"
  figure:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.4
    fontFeature: "tnum"
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
  overline:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
    letterSpacing: "0.025em"
  wordmark:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    letterSpacing: "0.18em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  3xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.brand-deep}"
  button-primary-large:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "0 20px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.lg}"
    padding: "8px 14px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "0 14px"
    height: "44px"
  select:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 36px 0 12px"
    height: "40px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.2xl}"
    padding: "16px"
  stat-strip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    rounded: "{rounded.2xl}"
    padding: "16px 20px"
  badge-neutral:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
  badge-brand:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
  badge-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
  status-pill-available:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  status-pill-full:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.full}"
    padding: "4px 10px"
  nav-segment:
    backgroundColor: "{colors.surface-muted}"
    rounded: "{rounded.xl}"
    padding: "4px"
  nav-segment-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
  slot-free:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "44px"
  slot-range:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.lg}"
    height: "44px"
  slot-free-hover:
    backgroundColor: "{colors.brand-soft}"
  slot-selected:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    height: "44px"
  slot-taken:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.lg}"
    height: "44px"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.3xl}"
    padding: "20px 24px"
    width: "672px"
---

# Design System: BK-88 Stadium

## Overview

**Creative North Star: "The Clear Fixture Board"**

BK-88 Stadium giống một bảng lịch thi đấu được dán ở quầy sân: thông tin chia thành các ô rõ ràng, khung giờ là nhân vật chính, và nhìn qua là biết giờ nào trống, giờ nào đã có người. Giao diện không cố gây ấn tượng. Nó cố cho người xem cảm giác **chắc chắn**: giá hiện rõ, trạng thái rõ, và khung giờ trống thì đặt được.

Màu nền trắng ngả xanh rất nhạt như mặt bảng dưới nắng sớm. Màu xanh cỏ được dành cho hành động chính và cho tín hiệu "còn trống". Mọi thứ khác là xanh rêu trầm và đường kẻ phấn mảnh. Mật độ thông tin ở mức vừa: đủ thoáng để khách đặt sân không bị ngợp, đủ dày để lễ tân quét nhanh một bảng booking trên màn hình máy tính.

Component mang cảm giác **thân thiện, chắc chắn**: bo góc mềm, bóng đổ rất nhẹ, nút chính xanh đậm và có phản hồi khi nhấn. Không dùng dark mode. Không dùng hiệu ứng phô trương. Không bắt chước app cá cược thể thao.

**Key Characteristics:**
- Khung giờ và con số (giá, số slot trống) là nội dung trung tâm, luôn dùng chữ số đều cột (`tabular-nums`).
- Một màu nhấn duy nhất là xanh cỏ, mang hai nghĩa: "hành động" và "còn trống".
- Bề mặt trắng trên nền mist xanh nhạt, viền phấn 1px, bóng đổ nhỏ.
- Bo góc tăng dần theo kích thước: badge 6px, nút 8px, input 12px, card 16px, modal 24px.
- Chỉ theme sáng, font hệ thống, không có webfont.

## Colors

Bảng màu là một sân cỏ dưới ánh sáng ban ngày: xanh cỏ cho hành động, xanh rêu trầm cho chữ, trắng phấn cho bề mặt.

### Primary
- **Deep Turf Green** (`brand-strong`): màu của mọi nút hành động chính (Book, Confirm booking, Sign in), khung giờ đang chọn, chữ trên badge thương hiệu và ô logo. Đây là màu đặt sân.
- **Fresh Turf Green** (`brand`): chấm "Available", thanh tỷ lệ slot trống, viền focus của input và viền các ô thuộc khoảng giờ đã chọn. Không dùng làm nền cho chữ trắng (chỉ 3.3:1).
- **Deep Turf Green** (`brand-deep`): trạng thái hover của nút chính và của link. Tối đi một bậc thay vì sáng lên, để chữ trắng vẫn đạt 7:1.
- **Pale Turf Wash** (`brand-soft`): nền của badge thương hiệu, pill "x free", toast thành công và hover của ô slot trống.

### Neutral
- **Morning Field Mist** (`canvas`): nền trang, ngả xanh rất nhẹ để bề mặt trắng nổi lên mà không cần bóng đậm.
- **Clean Board White** (`surface`): card, modal, header, input và nút phụ.
- **Sideline Sage** (`surface-muted`): track của segmented nav, ô icon trung tính, slot đã có người, footer modal.
- **Deep Pitch Ink** (`ink`): chữ chính và tiêu đề. Màu xanh đen thay cho đen thuần.
- **Faded Moss** (`ink-muted`): chữ phụ, nhãn, địa chỉ, chú thích, nút phụ ở trạng thái nghỉ.
- **Chalk Line** (`line`): mọi viền 1px, đường chia trong card, viền đứt nét của empty state.

### Feedback
- **Red Card** (`danger`): thông báo lỗi, nút hủy booking, viền input bị lỗi. Đủ tối để chữ 12px đạt AA trên nền trắng (6.5:1) và trên `danger-soft` (5.9:1). Luôn đi cùng **Red Card Wash** (`danger-soft`) làm nền cho khối báo lỗi. **Deep Red Card** (`danger-strong`) là hover của nút hủy.

### Named Rules
**The Green Means Go Rule.** Xanh cỏ chỉ mang hai nghĩa: "bấm vào đây để đặt hoặc xác nhận" và "còn trống". Không dùng nó cho trang trí, tiêu đề hay icon trung tính.

**The Red Card Rule.** Đỏ chỉ xuất hiện khi có lỗi hoặc hành động phá hủy (hủy booking). Không dùng đỏ để tạo cảm giác khẩn cấp hay khuyến mãi.

## Typography

**Body Font:** font hệ thống (`ui-sans-serif, system-ui, sans-serif`). Không tải webfont.

**Character:** một sans-serif trung tính, quen mắt trên mọi máy. Tiêu đề semibold, khoảng chữ hơi khép. Con số dùng chữ số đều cột để giá và giờ thẳng hàng như trên bảng tỉ số.

### Hierarchy
- **Display** (600, 1.875rem → 3rem từ màn md, line-height ~1.25): chỉ dùng cho tiêu đề hero ở màn đăng nhập.
- **Headline** (600, 1.875rem, tracking-tight): tiêu đề mỗi tab ("Find a pitch", "My bookings").
- **Title** (600, 1rem–1.125rem): tên sân trên card, tiêu đề modal, giá trên card.
- **Figure** (600, 1.25rem, 1.125rem trên mobile, tabular-nums): số liệu trong stat strip và báo cáo doanh thu.
- **Body** (400, 0.875rem): hầu hết chữ trong ứng dụng, gồm mô tả, địa chỉ và chữ trong input.
- **Label** (500, 0.75rem): badge, gợi ý dưới field, chú thích lưới slot, giá dạng "280k". Đây là cỡ chữ nhỏ nhất trong hệ thống; không dùng 10px.
- **Overline** (500, 0.75rem, uppercase, tracking-wide): tiêu đề cột bảng và nhãn nhóm nhỏ ("Sort", "Demo account").
- **Wordmark** (600, 0.875rem, uppercase, tracking 0.18em): chỉ dùng cho chữ "BK-88 Stadium" trong logo.

### Named Rules
**The Scoreboard Numerals Rule.** Mọi giá tiền, giờ, số slot và số liệu báo cáo đều dùng `tabular-nums`, để cột số thẳng hàng như bảng tỉ số.

## Layout

- Container chính rộng tối đa 72rem (`max-w-6xl`), căn giữa, lề ngang 24px, khoảng trên dưới 32px.
- Header dính ở đỉnh trang: nền trắng 85% kèm `backdrop-blur`, viền dưới 1px.
- Bộ lọc là một card ngang: lưới 2 cột (ô tìm kiếm và "Availability" chiếm trọn hàng), 5 cột ở `lg`.
- Lưới card sân: 1 cột → 2 cột (`sm`) → 3 cột (`lg`), khoảng cách 16px.
- Stat strip: một hàng 3 ô; ô tiền tệ chiếm trọn hàng trên mobile để số tiền không bị ngắt dòng.
- Lưới slot giờ trong modal: 4 cột, 5 cột từ `sm`, khoảng cách 8px.
- Nhịp khoảng cách theo bước 4px. Thường dùng: 4–8px trong cụm nhỏ, 12–16px giữa các phần trong card, 24px giữa các khối lớn.
- Màn hình chính là máy tính. Dưới `sm`, nav chuyển thành segmented control nằm trong trang và modal trượt lên từ đáy (`rounded-t-3xl`).

## Elevation & Depth

Phân tầng chủ yếu bằng màu nền: card trắng trên nền mist, cộng viền phấn 1px. Bóng đổ chỉ để đỡ bề mặt, không tạo cảm giác lơ lửng. Bóng lớn chỉ dành cho lớp nổi (toast, modal). Nút chính có bóng nhuộm xanh rất nhẹ.

### Shadow Vocabulary
- **Rest** (`shadow-sm`): card, input, nút phụ, stat strip.
- **Brand glow** (`shadow-sm` nhuộm `brand-strong` 25–30%): nút hành động chính.
- **Float** (`shadow-lg` nhuộm `ink` 10%): toast.
- **Overlay** (`shadow-2xl` nhuộm `ink` 20%): modal, trên lớp nền `ink` 35% làm mờ 2px.

### Named Rules
**The Flat Board Rule.** Bề mặt nằm phẳng trên bảng. Chỉ toast và modal mới được nổi lên; card không nhấc lên khi hover, vì chỉ nút trên card bấm được. Không chồng nhiều tầng bóng lên một card.

## Shapes

Góc bo mềm, và kích thước bo tăng theo kích thước phần tử: ô màu chú thích 4px, badge 6px, nút nhỏ và ô slot 8px, input và nút lớn 12px, card và stat strip 16px, modal 24px. Pill trạng thái và thanh tiến độ bo tròn hoàn toàn.

Viền luôn là 1px `line`. Empty state dùng viền đứt nét. Icon là nét mảnh 1.6px, đầu nét tròn, khung 24px, thường hiển thị ở 14–16px.

## Components

### Buttons
Thân thiện, chắc chắn: nhìn là biết bấm được, và có phản hồi khi nhấn.
- **Shape:** bo nhẹ, 8px ở nút cao 36px và 12px ở nút cao 40–44px.
- **Primary:** nền `brand-strong`, chữ trắng semibold 14px, bóng brand glow. Hover chuyển sang `brand-deep`. Khi nhấn, nút dịch xuống 1px. Khi disabled, nền chuyển xám (`ink-muted` 30–40%) và mất bóng.
- **Secondary:** nền `surface`, viền `line`, chữ `ink-muted` medium. Hover: nền `surface-muted`, chữ `ink`.
- **Focus (mọi control):** một outline 2px `brand-strong`, cách 2px, khai báo một lần trong `index.css` (`:focus-visible`). Hành động phá hủy dùng `focus-visible:outline-danger`. Không tự viết vòng `ring` riêng cho từng phần tử, và không dùng `outline-none`.
- **Danger:** nền `danger`, chữ trắng, chỉ dùng cho xác nhận hủy. Có biến thể viền: trắng, hover viền và chữ chuyển đỏ.
- **Toggle (chọn thời lượng):** dạng secondary khi chưa chọn, dạng primary khi đã chọn, dùng `aria-pressed`.

### Chips / Badges
- **Badge:** bo 6px, chữ 12px medium, padding 4px 8px. Có các tone neutral (`surface-muted`), brand (`brand-soft`), danger (`danger-soft`) và outline (viền `line`).
- **Status pill:** bo tròn hoàn toàn, có chấm tròn 6px phía trước. "Available" / "x free" dùng tone xanh, "Fully booked" dùng tone xám.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** `surface` trên nền `canvas`.
- **Shadow Strategy:** Rest, không đổi khi hover.
- **Border:** 1px `line`.
- **Internal Padding:** 16px (card sân, bộ lọc), 16px 20px (ô stat strip).
- **Pitch card:** tên sân và status pill ở đầu card. Loại sân, giờ mở cửa và mặt sân nằm chung một dòng meta 12px `ink-muted`. Không có dải trang trí phía trên.

### Inputs / Fields
- **Style:** nền trắng, viền `line`, bo 12px, cao 44px. Select và ô tìm kiếm trong bộ lọc bo 8px, cao 40px.
- **Label:** 14px medium `ink`, nằm trên input, cách 6px. Gợi ý và lỗi ở dưới, 12px.
- **Focus:** viền chuyển `brand` cùng outline focus chung.
- **Placeholder:** `ink-muted` 90% (≥4.5:1 trên nền trắng).
- **Error:** viền `danger` 60%, outline focus màu `danger`, thông báo lỗi `role="alert"` màu `danger`.
- **Disabled:** nền `surface-muted`, chữ `ink-muted`, con trỏ not-allowed.

### Navigation
- Segmented control nằm trên track `surface-muted` (bo 12px, padding 4px). Tab đang chọn là viên trắng bo 8px, chữ `ink` semibold, có `shadow-sm`. Tab chưa chọn là chữ `ink-muted`, hover chuyển `ink`. Mỗi tab có icon 16px.
- Trên máy tính, nav nằm giữa header, giữa logo và nút Sign out. Trên mobile, nav xuống dưới tiêu đề trang.

### Slot Grid (Signature Component)
Đây là trái tim của "Fixture Board": lưới ô giờ 30 phút trong modal đặt sân.
- **Free:** nền trắng, viền `line`, giờ ở giữa, giá dạng "280k" cỡ 12px bên dưới. Hover: viền `brand`, nền `brand-soft` 60%.
- **Selected start:** nền `brand-strong`, chữ trắng, không bóng (ô slot nằm phẳng như các ô khác).
- **In range:** các ô còn lại của booking đã chọn: nền `brand-soft`, viền `brand`, chữ `brand-strong`. Người dùng luôn thấy trọn khoảng giờ mình đặt.
- **Too short:** ô trống nhưng không đủ chỗ cho thời lượng đang chọn: viền đứt nét, không có giá, không bấm được.
- **Taken:** nền `surface-muted` 70%, chữ mờ, gạch ngang, không bấm được.
- **Past:** ẩn khỏi lưới, thay bằng một dòng "N earlier slots today have already started".
- Live mode: khi đang tải hiện skeleton, khi lỗi hiện khối lỗi kèm "Try again". Không bao giờ hiện lưới tính từ dữ liệu offline thay cho dữ liệu live.
- Có chú thích (legend) bên dưới lưới bằng ô màu 10px, và mỗi ô có `aria-label` gồm giờ và trạng thái.
- Bảng giá bên dưới tách "Standard rate" và "Prime time from 17:00", để khách thấy giá đến từ đâu trước khi xác nhận.

### Stat Strip
- Một card 16px chứa các ô số liệu ngang hàng, ngăn bằng đường kẻ 1px `line` (không phải nhiều card rời). Nhãn 12px medium `ink-muted`, viết thường như câu. Số liệu figure `ink`, gợi ý 12px bên dưới. Không icon, không màu nhấn: phần tóm tắt không được nặng hơn nhiệm vụ chính bên dưới.
- Dùng chung component `StatStrip` (`components/ui/StatStrip.tsx`) cho Find a pitch, My bookings và Staff & revenue.

### Feedback
- **Toast:** card trắng bo 12px, bóng Float, ô icon 32px theo tone, thanh màu 2px ở đáy, tự ẩn sau 4.5 giây. Trên máy tính nằm góc dưới phải, trên mobile nằm giữa đáy.
- **Empty state:** viền đứt nét, ô icon 48px, tiêu đề semibold, mô tả 14px, có thể kèm một nút hành động.
- **Inline error:** khối `danger-soft`, chữ `danger` 14px medium, bo 8–12px, có icon cảnh báo.

## Do's and Don'ts

### Do:
- **Do** dùng token màu trong `index.css` (`bg-surface`, `text-ink`, `bg-brand`, `bg-danger-soft`…) thay vì mã hex hoặc màu Tailwind thô.
- **Do** dùng `tabular-nums` cho mọi con số: giá, giờ, số slot, doanh thu.
- **Do** giữ một nút primary `brand-strong` cho mỗi vùng hành động. Các hành động phụ dùng nút secondary.
- **Do** để outline focus chung trong `index.css` lo phần focus; chỉ đổi màu sang `danger` cho hành động phá hủy.
- **Do** chỉ hiển thị dữ liệu có thật: không có điểm sao hay số review khi chưa có hệ thống review, và luôn gắn nhãn "sample data" cho dữ liệu offline.
- **Do** tái sử dụng `Badge`, `StatusPill`, `Field`, `Select`, `Modal`, `Toast`, `EmptyState`, `StatStrip` và `buttonClass()` (primary, secondary, danger, link) trong `components/ui/` trước khi tạo cái mới. Không chép lại chuỗi class của nút.
- **Do** cho mọi control trên mobile vùng chạm tối thiểu 44px (`buttonClass` đã lo việc này với size `sm` và `md`).
- **Do** tắt chuyển động trang trí với `motion-reduce:` (skeleton nhấp nháy, thanh tiến độ).
- **Do** thể hiện trạng thái slot bằng cả màu lẫn hình (gạch ngang, legend, `aria-label`), không chỉ bằng màu.

### Don't:
- **Don't** thêm dark mode hay nền tối. Theme chỉ có chế độ sáng.
- **Don't** dùng gradient phô trương, chữ gradient, kính mờ tràn lan hay neon. `pitch-bg`, một gradient sân cỏ rất nhạt chỉ dùng ở hero đăng nhập, là ngoại lệ duy nhất.
- **Don't** làm giao diện giống app cá cược thể thao: không màu gắt, không nhấp nháy, không đồng hồ đếm ngược hay "chỉ còn 1 slot!" tạo khẩn cấp giả.
- **Don't** dùng xanh cỏ cho thứ không phải hành động hoặc "còn trống" (xem The Green Means Go Rule).
- **Don't** chồng nhiều lớp bóng hoặc dùng bóng lớn cho card ở trạng thái nghỉ (xem The Flat Board Rule).
