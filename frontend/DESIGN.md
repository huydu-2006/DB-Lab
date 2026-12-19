---
name: BK-88 Stadium
description: Đặt sân bóng theo khung giờ chắc chắn; mỗi booking là một vé vào sân.
colors:
  brand: "#3346e0"
  brand-strong: "#2535c4"
  brand-deep: "#1a2594"
  brand-soft: "#e3e7fd"
  board: "#161d4a"
  board-muted: "#aeb6e6"
  canvas: "#eceff7"
  surface: "#ffffff"
  surface-muted: "#f3f5fb"
  ink: "#141a3a"
  ink-muted: "#525a7a"
  line: "#d8ddeb"
  line-strong: "#b6bdd6"
  stub: "#fde3d8"
  stub-line: "#f4b9a3"
  stub-ink: "#9a3412"
  prime-strong: "#e0a82e"
  prime-ink: "#6b4a00"
  danger: "#b4232c"
  danger-strong: "#8e1a22"
  danger-soft: "#fcebec"
typography:
  display:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 72"
  headline:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 72"
  title:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
    fontVariation: "'wdth' 72"
  figure:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.01em"
    fontFeature: "tnum"
    fontVariation: "'wdth' 72"
  body:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: "tnum"
  label:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
    letterSpacing: "0.06em"
  wordmark:
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
    letterSpacing: "0.08em"
    fontVariation: "'wdth' 72"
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
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.brand-deep}"
  button-primary-disabled:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
  button-primary-small:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "0 16px"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.danger-strong}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.xl}"
    padding: "0 14px"
    height: "44px"
  select:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 36px 0 12px"
    height: "40px"
  input-filter:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  segment:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  segment-selected:
    backgroundColor: "{colors.board}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "40px"
  header-band:
    backgroundColor: "{colors.board}"
    textColor: "{colors.surface}"
    padding: "14px 24px"
  nav-tab:
    textColor: "{colors.board-muted}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  nav-tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  ticket:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  ticket-stub:
    backgroundColor: "{colors.stub}"
    textColor: "{colors.stub-ink}"
    rounded: "{rounded.xl}"
    padding: "14px 16px"
    width: "160px"
  ticket-field-label:
    textColor: "{colors.ink-muted}"
    typography: "{typography.label}"
  pitch-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "16px"
  stat-strip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    padding: "16px 20px"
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
  badge-outline:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
  slot-free:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "40px"
  slot-free-hover:
    backgroundColor: "{colors.brand-soft}"
  slot-start:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    height: "40px"
  slot-range:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.lg}"
    height: "40px"
  slot-taken:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.lg}"
    height: "40px"
  day-strip-free:
    backgroundColor: "#3346e04d"
    height: "12px"
  day-strip-booked:
    backgroundColor: "{colors.ink}"
    height: "12px"
  day-strip-started:
    backgroundColor: "{colors.surface-muted}"
    height: "12px"
  stamp-issued:
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  stamp-void:
    textColor: "{colors.danger}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.3xl}"
    padding: "20px 24px"
    width: "672px"
---

# Design System: BK-88 Stadium

## Overview

**Creative North Star: "The Matchday Ticket"**

Mỗi booking là một vé vào sân. Ứng dụng được "in" như vé trận đấu: dải header màu mực in xanh đen, giấy vé trắng nằm trên nền in bảo an xanh nhạt, cuống vé màu cá hồi có hoa văn guilloche, đường xé đục lỗ và số serie. Người dùng chọn giờ và nhìn tấm vé tự điền: ngày, giờ bóng lăn, tên sân, giá tách theo khung giờ. Khi xác nhận, chính hộp thoại trở thành tấm vé đã phát hành: con dấu ISSUED, số serie lấy từ database và trạng thái thật (Pending cho tới khi quầy xác nhận). Booking sau đó nằm trong My bookings dưới dạng tấm vé đó; vé đã hủy hoặc no-show bị đóng dấu VOID.

Bảng màu cam kết toàn phần: mọi bề mặt là mực in (`board`), giấy vé (`surface`) hoặc nền tint (`canvas`), không có xám trung tính. Ultramarine là màu của hành động, lựa chọn giờ đặt và "còn trống". Mực `board` đánh dấu lựa chọn trong các công tắc xem (segmented control). Cá hồi chỉ sống trên cuống vé. Vàng marigold chỉ đánh dấu giờ cao điểm. Đỏ thẫm chỉ dành cho lỗi và hủy. Mật độ vừa phải, viết cho màn hình máy tính trước: khách đặt sân buổi tối và lễ tân quét bảng booking ở quầy.

Hệ thống bác bỏ hai hướng: giao diện sports-SaaS xanh lá trên nền trắng (giao diện cũ đã bị thay), và giao diện sân vận động tối màu, neon, kiểu cá cược.

**Key Characteristics:**
- Booking hiển thị như vé: cuống guilloche, đường xé đứt nét có hai lỗ đục, nhãn trường in hoa nhỏ phía trên giá trị, số serie "Nº".
- Một họ chữ duy nhất, Archivo variable tự host: bản hẹp đậm (độ rộng 72%, weight 800) cho tiêu đề, con số và ngày trên cuống; bản thường cho chữ thân.
- Mọi con số dùng chữ số đều cột (`tabular-nums` đặt trên `body`).
- Header là dải mực `board` dính đỉnh trang, mép dưới đục lỗ răng cưa như vé xé.
- Trạng thái booking là một ký hiệu trong ô cố định: tròn đặc, tròn rỗng, tròn gạch chéo.
- Mỗi sân in ngày của nó thành một dải ô 30 phút (`DayStrip`): trống là ultramarine nhạt, đã đặt là mực, đã qua là giấy nhạt, giờ cao điểm gạch chân marigold.
- Con dấu cao su xoay nghiêng đóng lên thân vé: ISSUED khi phát hành, VOID khi hủy.
- Chỉ theme sáng.

## Colors

Mực in xanh đen trên giấy vé trắng và nền tint bảo an, một màu ultramarine cho hành động, cùng hai màu in phụ có nhiệm vụ riêng: cá hồi cho cuống vé và marigold cho giờ cao điểm.

### Primary
- **Ticket Ultramarine** (`brand-strong`): nền mọi nút chính (Book, Confirm booking, Sign in, Confirm và Mark played ở quầy), ô giờ bắt đầu đang chọn, nút thời lượng đang chọn, chữ trên pill "15h free", ký hiệu trạng thái Pending/Confirmed và con dấu ISSUED (chữ và viền 2px). Cũng là màu outline focus chung.
- **Bright Ultramarine** (`brand`): viền các ô thuộc khoảng giờ đã chọn, viền hover của ô trống, viền input khi focus, chấm trong pill "free", thanh màu toast thành công. Ở độ phủ 30% là ô "còn trống" của `DayStrip`. Không dùng làm nền cho chữ nhỏ.
- **Deep Ultramarine** (`brand-deep`): hover của nút chính và của link. Tối đi một bậc để chữ trắng vẫn trên 10:1.
- **Ultramarine Wash** (`brand-soft`): nền pill "free", ô giờ trong khoảng đã chọn, hover ô trống, `::selection`, ô icon của empty state.

### Secondary
- **Stub Salmon** (`stub`) cùng **Guilloche Line** (`stub-line`): nền và nét hoa văn của cuống vé, chỉ qua utility `guilloche`. Không dùng ở chỗ nào khác.
- **Stub Rust** (`stub-ink`): chữ nhãn trên cuống (thứ, "Time") và số serie "Nº", kể cả cột Serial của bảng admin.

### Tertiary
- **Marigold Tick** (`prime-strong`): vạch 3px đánh dấu giờ cao điểm (từ 17:00) ở mép trên ô giờ, cạnh nhãn nhóm "Evening · prime time", trong legend và trong dòng giá "Prime time" của tấm vé; vạch 2px gạch chân đoạn cao điểm của `DayStrip`. Luôn đi cùng chữ hoặc legend, không bao giờ một mình mang nghĩa.
- **Marigold Ink** (`prime-ink`): chữ "17:00" dưới dải `DayStrip`, đặt đúng chỗ đoạn cao điểm bắt đầu. Bản tối của marigold để chữ nhỏ đủ tương phản trên giấy vé.

### Neutral
- **Board Ink** (`board`): dải header, panel trái của màn đăng nhập, và nền của lựa chọn đang bật trong segmented control (Format ở Find a pitch, Sign in/Sign up, Today/All dates của quầy). Chữ trên nó là trắng.
- **Board Haze** (`board-muted`): chữ phụ trên nền `board` (tab chưa chọn, vai trò người dùng, chú thích).
- **Security Tint** (`canvas`): nền trang, xanh periwinkle rất nhạt; cũng là nền các ô stat strip.
- **Ticket Stock** (`surface`): vé, card, modal, input, nút phụ.
- **Pale Stock** (`surface-muted`): ô giờ đã có người, ô đã bắt đầu của `DayStrip`, nền nút chính khi disabled, track của nav mobile và công tắc đăng nhập, hover của nút phụ, pill "Fully booked", footer modal.
- **Printing Ink** (`ink`): chữ chính, tiêu đề, con số, và ô "đã đặt" của `DayStrip`.
- **Faded Ink** (`ink-muted`): chữ phụ, nhãn trường, địa chỉ, chú thích.
- **Hairline** (`line`): mọi viền 1px của card, input, vé và đường chia trong card.
- **Strong Rule** (`line-strong`): đường xé đứt nét của vé, đường kẻ trên dưới stat strip và thanh lọc Find a pitch, kẻ đầu bảng admin, viền đứt nét empty state, thanh cuộn.

### Feedback
- **Crimson** (`danger`): thông báo lỗi, nút hủy booking và nút "Yes" xác nhận No-show/Cancelled ở quầy, ký hiệu No-show/Cancelled, con dấu VOID, viền input lỗi. **Deep Crimson** (`danger-strong`) là hover của nút hủy; **Crimson Wash** (`danger-soft`) là nền khối báo lỗi.

### Named Rules
**The Total Palette Rule.** Mọi bề mặt là mực (`board`), giấy vé (`surface`/`surface-muted`) hoặc tint (`canvas`). Không thêm xám trung tính, không dùng màu Tailwind thô hay mã hex ngoài token trong `index.css`.

**The Stub Only Rule.** Cá hồi và hoa văn guilloche chỉ xuất hiện trên cuống vé (`Ticket`). Không dùng chúng làm nền card, badge hay trang trí.

**The Ultramarine Means Go Rule.** Ultramarine chỉ mang nghĩa "bấm để đặt/xác nhận", "đang chọn" (giờ bắt đầu, khoảng giờ, thời lượng của booking đang soạn) và "còn trống". Marigold chỉ mang nghĩa "giờ cao điểm". Đỏ thẫm chỉ mang nghĩa lỗi hoặc hủy.

**The Board Selects Rule.** Lựa chọn trong một công tắc xem (lọc, phạm vi, chế độ form) là nền `board` chữ trắng; lựa chọn chưa bật là viền `line` trên `surface`. Ultramarine không dùng cho các công tắc này, để nó vẫn chỉ có nghĩa "đặt".

## Typography

**Display Font:** Archivo variable, độ rộng 72%, weight 800 (utility `font-display`)
**Body Font:** Archivo variable, độ rộng thường (với `ui-sans-serif, system-ui, sans-serif`)

**Character:** một họ chữ, hai giọng. Bản hẹp đậm, khoảng chữ khép (-0.01em), line-height 1.05 là giọng in trên vé: tiêu đề, con số, ngày trên cuống. Bản thường là chữ thân dễ đọc. Font tự host ba subset (latin, latin-ext, vietnamese) để dấu tiếng Việt trong tên sân và ký hiệu ₫ hiển thị đúng. Đoạn văn đặt `text-wrap: pretty`, tiêu đề h1–h3 đặt `text-wrap: balance` (trong `index.css`).

### Hierarchy
- **Display** (800, 3rem → 4.5rem từ `md`, line-height 0.95, in hoa): chỉ dùng cho tiêu đề hero trên panel `board` của màn đăng nhập.
- **Headline** (800, 2.25rem → 3rem từ `sm`, in hoa): tiêu đề mỗi tab ("Find a pitch", "My bookings"). Tiêu đề form đăng nhập ("Sign in") dùng 1.875rem in hoa.
- **Title** (800, 1.25rem–1.5rem): tên sân trên card và vé, tiêu đề modal, tiêu đề mục (in hoa khi là tiêu đề mục như "Upcoming"; mục lịch sử "Played & cancelled" dùng `ink-muted`).
- **Figure** (800, 1.5rem → 1.875rem từ `sm`): số liệu stat strip, giá theo giờ ở chân card (1.5rem), tổng tiền, ngày trên cuống vé (1.875rem) và khung giờ (1.125rem). Con dấu ISSUED/VOID cũng in bằng giọng này: 1.125rem, in hoa, tracking rộng.
- **Body** (400–500, 0.875rem): hầu hết chữ, gồm địa chỉ, mô tả, input, giá trị trường trên vé (500).
- **Label** (600, 0.75rem, in hoa, tracking 0.06em, `ink-muted`; utility `field-label`): nhãn trường in trên vé, nhãn stat strip, đầu cột bảng admin, nhãn control ("Format", "Rate", "Free time", "Sort", "Start time"). Nhãn nhóm giờ trong dialog ("Morning", "Afternoon", "Evening · prime time") là 12px semibold `ink`, không in hoa, giá nhóm `ink-muted` cạnh bên. Trên cuống vé nhãn đổi sang `stub-ink`.
- **Wordmark** (800 hẹp, 1.125rem, in hoa, tracking 0.08em, trắng): chỉ dùng cho "BK-88 Stadium" trong logo trên dải `board`.

### Named Rules
**The Ticket Field Rule.** Thông tin dạng trường (định dạng sân, giờ mở cửa, thời lượng, trạng thái, tổng) được in như trên vé: nhãn `field-label` ở trên, giá trị ở dưới cách 2px. Dùng `TicketField`, không tự ghép lại.

**The Scoreboard Numerals Rule.** Mọi giá tiền, giờ, số slot và số liệu báo cáo dùng chữ số đều cột (đã đặt trên `body`); con số nổi bật dùng `font-display`.

## Layout

- Container chính tối đa 72rem (`max-w-6xl`), căn giữa, lề ngang 24px, khoảng trên dưới 32px.
- Header dính đỉnh: dải `board` cao ~64px (logo, tab, người dùng, Sign out), mép dưới là hàng răng cưa đục lỗ 6px (bán kính lỗ 3px, chu kỳ 12px) để lộ nền trang.
- Đầu trang: tiêu đề Headline và mô tả ở trái, ô chọn ngày "Play on" ở phải (xuống dòng khi hẹp). Find a pitch không có stat strip: ngay dưới là thanh lọc rồi lưới sân. My bookings và Staff & revenue vẫn mở bằng stat strip.
- Thanh lọc Find a pitch in thẳng lên nền, không phải card: kẻ `line-strong` trên và dưới, đệm dọc 16px. Một cột ở mobile, một hàng canh đáy từ `lg`: segmented Format (4 ô), Search, rồi Rate, Free time và Sort. Dưới `lg` ba select cuối nằm sau link "More filters". Dòng "Showing x of y" nằm dưới thanh; tiêu đề "Pitches" chỉ dành cho screen reader.
- Lưới card sân: 1 cột → 2 cột (`sm`) → 3 cột (`lg`), cách nhau 16px.
- Stat strip: một hàng 3 ô kẻ hairline; ô tiền tệ chiếm trọn hàng trên mobile.
- My bookings: cột vé tối đa 48rem (`max-w-3xl`), hai mục "Upcoming" và "Played & cancelled". Search và Sort chỉ hiện khi có từ 4 booking.
- Vé: cuống nằm trên ở mobile, nằm trái (rộng 160px) từ `sm`. Tổng tiền canh phải, sát lề phải của vé.
- Lưới slot trong modal: chia ba nhóm Morning, Afternoon, "Evening · prime time", mỗi nhóm một nhãn và một mức giá; trong nhóm 4 cột, 6 cột từ `sm`, khoảng cách 8px, nhóm cách nhau 16px.
- Màn đăng nhập: hai cột từ `md` (panel `board` có vé mẫu xoay -2°, và form trên `canvas`); mobile chỉ còn form, vé mẫu nằm dưới.
- Nhịp khoảng cách theo bước 4px: 4–8px trong cụm nhỏ, 12–16px trong card, 24–32px giữa khối lớn.
- Dưới `sm`: nav chuyển thành segmented control trong trang, modal trượt lên từ đáy, mọi control có vùng chạm 44px.

## Elevation & Depth

Phẳng như giấy in. Phân tầng bằng màu: giấy vé trắng trên nền tint, viền hairline 1px. Card, vé, input và nút phụ có một bóng `shadow-sm` mỏng để giấy hơi tách khỏi nền; stat strip và thanh lọc Find a pitch in thẳng lên nền, không có bóng. Bóng lớn chỉ dành cho lớp nổi.

### Shadow Vocabulary
- **Paper** (`shadow-sm`): vé, card sân, panel admin, input đăng nhập, nút phụ, ô chọn ngày.
- **Ink glow** (`shadow-sm` nhuộm `brand-strong` 30%): nút chính.
- **Float** (`shadow-lg` nhuộm `ink` 10%): toast.
- **Overlay** (`shadow-2xl` nhuộm `ink` 20%): modal, trên lớp nền `ink` 35% làm mờ 2px.

### Named Rules
**The Flat Paper Rule.** Giấy vé nằm phẳng. Card và vé không nhấc lên khi hover; chỉ toast và modal được nổi. Không chồng nhiều lớp bóng.

## Shapes

Góc bo vừa và tăng theo kích thước: badge và con dấu 6px, nút nhỏ, tab, segment, select, ô lọc và ô giờ 8px, vé, card sân, input đăng nhập và nút vừa/lớn 12px, panel admin 16px, modal 24px. Pill trạng thái bo tròn hoàn toàn. Ô của `DayStrip` gần như vuông (1px).

Hình học riêng của hệ thống là **vé**: đường xé đứt nét 2px `line-strong` giữa cuống và thân, hai lỗ đục tròn 16px ở hai đầu đường xé mang màu của nền bên dưới (`canvas`, `surface` hoặc `board`), và hàng răng cưa đục lỗ ở mép dưới header. Viền thường luôn là 1px `line`; đường đứt nét chỉ dành cho đường xé, ô giờ "quá ngắn" và empty state. Viền 2px liền chỉ dành cho con dấu cao su, luôn xoay -6°.

Icon nét mảnh 1.6px, đầu nét tròn, khung 24px, hiển thị 14–16px. Icon chỉ có mặt khi mang chức năng (ghim bản đồ, ô tìm kiếm, lịch, cảnh báo, toast, empty state); nút Book và tab header không có icon.

## Components

### Buttons
Chắc chắn, in rõ: nhìn là biết bấm được.
- **Shape:** 8px ở cỡ `sm` (cao 36px), 12px ở cỡ `md` (40px) và `lg` (44px). Dưới `sm` mọi nút cao 44px.
- **Primary:** nền `brand-strong`, chữ trắng semibold 14px, bóng Ink glow. Hover `brand-deep`; khi nhấn dịch xuống 1px; disabled chuyển nền `surface-muted`, chữ `ink-muted`, viền vòng 1px `line` và mất bóng.
- **Secondary:** nền `surface`, viền `line`, chữ `ink-muted` medium, bóng Paper. Hover nền `surface-muted`, chữ `ink`.
- **Danger:** nền `danger`, chữ trắng, hover `danger-strong`, outline focus màu `danger`. Chỉ dùng xác nhận hủy hoặc No-show.
- **Link:** chữ `brand-strong` medium, hover `brand-deep` và gạch chân.
- **Focus (mọi control):** outline 2px `brand-strong`, cách 2px, khai báo một lần trong `index.css`. Trên dải `board` outline đổi sang trắng.
- **Toggle thời lượng:** dạng secondary khi chưa chọn, nền `brand-strong` chữ trắng khi đã chọn, dùng `aria-pressed`.
- **Segmented control:** các nút bo 8px, cao 40px (44px dưới `sm`), chữ 14px semibold, `aria-pressed`. Chưa chọn: viền `line` trên `surface`, chữ `ink-muted`, hover viền `line-strong`. Đã chọn: nền `board`, chữ trắng (xem The Board Selects Rule). Dùng cho Format, Sign in/Sign up và Today/All dates.
- Luôn lấy class từ `buttonClass()` trong `components/ui/button.ts`.

### Chips / Badges
- **Badge** (`Badge`): bo 6px, chữ 12px medium, padding 4px 8px. Tone neutral, brand, danger và outline (viền `line`, dùng cho tiện ích sân).
- **Status pill** (`StatusPill`): bo tròn, chấm 6px phía trước, chữ 12px semibold. Giờ trống tính bằng giờ ("15h free") dùng tone `brand-soft`; "Fully booked", "Closed for today" (khi mọi slot đã bắt đầu) và "Checking…" dùng `surface-muted`.

### Cards / Containers
- **Corner Style:** 12px (card sân, vé), 16px (panel admin).
- **Background:** `surface` trên nền `canvas`.
- **Shadow Strategy:** Paper, không đổi khi hover.
- **Border:** 1px `line`.
- **Internal Padding:** 16px (card sân), 20px (thân vé từ `sm`).
- **Pitch card:** tên sân (Title) và status pill ở đầu, địa chỉ là `MapLink`, một hàng ba `TicketField` (Format, Surface, Open) kẹp giữa hai hairline, `DayStrip` của ngày đang chọn với dòng "4h free from 17:00" (12px medium `ink`), toàn bộ badge tiện ích (không gộp "+n"), rồi chân card trên hairline: giá theo giờ ở Figure kèm "per hour · from 17:00 +x%" bên trái, nút Book (không icon) bên phải.

### Inputs / Fields
- **Style:** input của form (`inputClass`, màn đăng nhập) nền trắng, viền `line`, bo 12px, cao 44px, bóng Paper. Control trong thanh lọc và thanh công cụ (ô Search, `Select`, select "Change…" của quầy) bo 8px, cao 40px (44px dưới `sm`), không bóng; select có chevron bên trong.
- **Label** (`Field`): 14px medium `ink` phía trên, cách 6px; gợi ý và lỗi 12px phía dưới.
- **Focus:** viền chuyển `brand` cùng outline chung.
- **Error:** viền `danger` 60%, outline focus `danger`, thông báo `role="alert"`.
- **Disabled:** nền `surface-muted` 60%, chữ `ink-muted`.

### Navigation
- Trên máy tính, tab nằm giữa dải `board`: tab chưa chọn chữ `board-muted`, hover nền trắng 10% chữ trắng; tab đang chọn là viên `surface` bo 8px, chữ `ink` semibold. Tab chỉ có chữ, không icon.
- Nút Sign out trên dải: viền trắng 25%, chữ trắng, hover nền trắng 10%.
- Dưới `sm`, nav là segmented control trên track `surface-muted` (bo 12px, padding 4px), tab đang chọn là viên trắng có `shadow-sm`.

### Ticket (Signature Component)
Trái tim của hệ thống: mọi booking được hiển thị bằng `Ticket` (`components/ui/Ticket.tsx`), ở My bookings, ở phần tóm tắt trực tiếp trong dialog đặt sân, ở vé đã phát hành sau khi xác nhận và ở vé mẫu của màn đăng nhập.
- **Cuống:** utility `guilloche` (nền `stub` và hoa văn sóng `stub-line`), rộng 160px từ `sm`. Thứ ở dạng `field-label` màu `stub-ink`, ngày ở Figure 1.875rem, nhãn "Time" rồi khung giờ ở Figure 1.125rem, và số serie "Nº" 12px semibold `stub-ink` luôn nằm trong cuống ở cả ba nơi dùng vé (My bookings, vé đã phát hành, vé mẫu đăng nhập).
- **Đường xé:** viền đứt nét 2px `line-strong`, hai lỗ đục 16px nhận prop `on` để mang màu nền bên dưới.
- **Thân:** tên sân Title, địa chỉ (`MapLink` khi có địa chỉ), các `TicketField`, tổng tiền Figure canh phải và hành động (Cancel) bên cạnh.
- **Trong dialog:** vé tự điền khi người dùng chọn giờ; dòng giá tách "Standard rate" và "Prime time from 17:00" (có vạch marigold), dòng Total có nhãn `field-label` và số Figure.
- **Vé đã phát hành:** khi xác nhận, dialog thay nội dung bằng tấm vé: tiêu đề phụ "Ticket issued" khi còn Pending ("Booking confirmed" khi đã xác nhận), con dấu ISSUED ở góc phải thân vé, số serie "Nº" trên cuống, rồi hai `TicketField` Status (`StatusMark` theo trạng thái thật) và Total, kèm một câu nói rõ database từ chối mọi booking trùng giờ.
- **Con dấu cao su:** chữ Figure 1.125rem in hoa tracking rộng, viền 2px, bo 6px, xoay -6°, `aria-hidden` (trạng thái thật đã có ở `StatusMark`). ISSUED dùng `brand-strong`; VOID dùng `danger` và cả vé đã hủy hoặc no-show mờ còn 70%.

### Status Mark
`StatusMark` (`components/ui/StatusMark.tsx`): ký hiệu tròn 12px nét 1.5px trong ô cố định, kèm chữ 14px medium. Tròn rỗng = Pending, tròn đặc = Confirmed/Completed, tròn gạch chéo = No-show/Cancelled. Màu (`brand-strong`, `ink`, `danger`) chỉ nhắc lại điều hình dạng đã nói. Dùng trong vé và trong bảng admin.

### Day Strip
`DayStrip` (`components/DayStrip.tsx`): ngày của một sân in thành một hàng ô 30 phút cao 12px, cách nhau 1px, theo đúng lưới slot.
- **Trống:** `brand` 30%. **Đã đặt:** `ink`. **Đã bắt đầu:** `surface-muted`.
- **Giờ cao điểm:** vạch `prime-strong` 2px dưới mỗi ô từ 17:00.
- **Nhãn:** giờ mở và đóng cửa ở hai đầu, "17:00" bằng `prime-ink` đặt đúng vị trí đoạn cao điểm (ẩn khi quá sát mép), 12px `ink-muted`, chữ số đều cột.
- Cả dải là một `role="img"` với `aria-label` nói giờ trống bằng chữ; màu không bao giờ là kênh duy nhất. Trên Find a pitch có legend ba mục (Free, Booked, Prime 17:00) đặt cạnh số lượng sân đang hiển thị.

### Slot Grid
Lưới ô giờ 30 phút trong `BookingDialog`, chia ba nhóm Morning, Afternoon và "Evening · prime time". Giá chỉ ghi một lần ở nhãn nhóm ("300.000 ₫/h"), không ghi trên từng ô.
- **Free:** nền trắng, viền `line`, giờ ở giữa. Hover viền `brand`, nền `brand-soft` 60%.
- **Start:** nền và viền `brand-strong`, chữ trắng.
- **Range:** nền `brand-soft`, viền `brand`, chữ `brand-strong`; người dùng luôn thấy trọn khoảng giờ đặt.
- **Too short:** viền đứt nét, không bấm được.
- **Taken:** nền `surface-muted` 70%, chữ mờ, gạch ngang, không bấm được.
- **Prime time:** vạch `prime-strong` 3px ở mép trên ô, cách hai bên 8px.
- Legend bên dưới (ô 10px và vạch marigold), mỗi ô có `aria-label` gồm giờ và trạng thái. Live mode hiện skeleton khi tải và khối lỗi có "Try again" khi lỗi.

### Stat Strip
`StatStrip` (`components/ui/StatStrip.tsx`): các ô số liệu in thẳng trên nền `canvas`, kẻ hairline `line-strong` ở trên, dưới và giữa các ô. Nhãn `field-label`, số Figure `ink`, gợi ý 12px `ink-muted`. Không icon, không màu nhấn. Dùng cho My bookings (Upcoming, Hours ahead, Total spend không tính vé đã hủy) và Staff & revenue (nhãn ghi theo ngày đang chọn, ví dụ "Revenue (today)").

### Admin Table
Bảng booking của nhân viên trong panel `surface` bo 16px: chữ 14px, đầu cột `field-label` trên đường kẻ 2px `line-strong`, cột đầu là serie "Nº BK-…" 12px semibold `stub-ink`, trạng thái bằng `StatusMark`. Trên điện thoại (`< md`), mỗi booking xếp thành hàng hairline để thấy đủ giờ, tiền, trạng thái và nút thao tác mà không phải cuộn ngang.
- **Lọc nhanh:** nút `Pending (n)` cạnh bộ đôi `Today / All dates` khi có booking đang chờ xử lý.
- **Hành động:** mỗi hàng tối đa một nút primary nhỏ cho bước kế tiếp (Confirm khi Pending; "Mark played" chỉ khi trận đã kết thúc), cạnh `Select` compact "Change…" cho các trạng thái còn lại.
- **Trạng thái cuối:** chọn No-show hoặc Cancelled thay ô hành động bằng câu hỏi tại chỗ "Mark no-show?" với nút danger "Yes" và nút secondary "Keep".
- **Top customers:** danh sách ngăn bằng hairline `divide-y`, số tiền và số no-show không bao giờ gãy dòng (`whitespace-nowrap`).

### Feedback
- **Toast:** card trắng bo 12px, bóng Float, ô icon 32px theo tone, thanh màu 2px ở đáy, tự ẩn sau 4.5 giây; dừng đếm khi hover hoặc focus, rời ra thì đếm lại từ đầu. Góc dưới phải trên máy tính, giữa đáy trên mobile.
- **Empty state:** viền đứt nét 2px `line-strong`, ô icon 48px `brand-soft`, tiêu đề Title in hoa, mô tả 14px, có thể kèm nút.
- **Inline error:** khối `danger-soft`, chữ `danger` 14px medium, bo 8–12px, có icon cảnh báo.

## Do's and Don'ts

### Do:
- **Do** dùng token màu trong `index.css` (`bg-surface`, `text-ink`, `bg-brand-strong`, `bg-board`, `text-stub-ink`…) thay vì mã hex hoặc màu Tailwind thô.
- **Do** hiển thị mọi booking bằng `Ticket`, và mọi thông tin dạng trường bằng `TicketField` hoặc `field-label`.
- **Do** dùng `font-display` cho tiêu đề, con số và ngày trên cuống; tiêu đề tab và tiêu đề mục viết in hoa.
- **Do** thể hiện trạng thái booking bằng `StatusMark`, và trạng thái slot bằng cả màu lẫn hình (gạch ngang, viền đứt nét, vạch marigold, legend, `aria-label`).
- **Do** dùng nền `board` chữ trắng cho lựa chọn đang bật của mọi segmented control (xem The Board Selects Rule).
- **Do** nói giờ trống bằng giờ ("15h free", "4h free from 17:00") và ghi giá một lần cho mỗi nhóm giờ.
- **Do** truyền prop `on` của `Ticket` đúng màu nền bên dưới để lỗ đục trông như thủng thật.
- **Do** giữ một nút primary `brand-strong` cho mỗi vùng hành động; hành động phụ dùng secondary.
- **Do** tái sử dụng `Badge`, `StatusPill`, `EmptyState`, `Field`, `Select`, `Modal`, `Toast`, `StatStrip`, `Ticket`, `StatusMark`, `DayStrip` và `buttonClass()` trong `components/ui/` và `components/` trước khi tạo cái mới.
- **Do** cho mọi control trên mobile vùng chạm tối thiểu 44px, và tắt chuyển động trang trí với `motion-reduce:`.
- **Do** chỉ hiển thị dữ liệu có thật và gắn nhãn "sample data" cho dữ liệu offline.

### Don't:
- **Don't** thêm dark mode. Nền tối duy nhất là dải `board` của header và panel đăng nhập.
- **Don't** quay lại giao diện sports-SaaS xanh lá trên nền trắng, và không làm giao diện sân vận động tối màu, neon, kiểu cá cược (không đếm ngược, không "chỉ còn 1 slot!").
- **Don't** dùng cá hồi hay guilloche ngoài cuống vé (xem The Stub Only Rule).
- **Don't** dùng ultramarine, marigold hay đỏ thẫm ngoài nghĩa đã định (xem The Ultramarine Means Go Rule).
- **Don't** thêm xám trung tính hay font thứ hai; Archivo là họ chữ duy nhất.
- **Don't** nhấc card hay vé lên khi hover, và không chồng nhiều lớp bóng (xem The Flat Paper Rule).
- **Don't** gắn icon trang trí lên nút hay tab, và không in giá lên từng ô giờ.
- **Don't** dùng ultramarine cho lựa chọn của công tắc xem; ultramarine để dành cho booking đang soạn.
