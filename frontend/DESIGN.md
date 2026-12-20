---
name: BK-88 Stadium
description: Editorial grounds lexicon with bordered colour plates for reliable football pitch booking.
world: rw-lexicon-shoulder-and-plate
colors:
  canvas: "#f6f3eb"
  surface: "#ffffff"
  plate-tint: "#fbfaf7"
  surface-muted: "#ece8dd"
  ink: "#161b18"
  ink-muted: "#525a55"
  line: "#d5d0c3"
  line-strong: "#9a968a"
  brand: "#18794e"
  brand-strong: "#156a42"
  brand-deep: "#0f4f31"
  brand-soft: "#e2f4ea"
  brand-line: "#9bd8bc"
  prime-strong: "#c88212"
  prime-soft: "#fdf4df"
  prime-line: "#e5c57a"
  prime-ink: "#7c4b00"
  danger: "#b4232c"
  danger-strong: "#8e1a22"
  danger-soft: "#fbeceb"
typography:
  display:
    fontFamily: "Source Serif 4, Georgia, Times New Roman, serif"
    fontSize: "3.75rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Source Serif 4, Georgia, Times New Roman, serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Source Serif 4, Georgia, Times New Roman, serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  figure:
    fontFamily: "Source Serif 4, Georgia, Times New Roman, serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  body:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: "tnum"
  label:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "0.07em"
  wordmark:
    fontFamily: "Public Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 800
    letterSpacing: "0.09em"
rounded:
  xs: "1px"
  sm: "2px"
  md: "3px"
  lg: "4px"
  xl: "8px"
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
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.brand-strong}"
  button-primary-disabled:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
  button-primary-small:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 12px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.danger-strong}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "0 14px"
    height: "44px"
  select:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 36px 0 12px"
    height: "40px"
  header-bar:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    padding: "14px 24px"
  nav-tab:
    textColor: "{colors.ink-muted}"
  nav-tab-active:
    textColor: "{colors.ink}"
  shoulder-filter:
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.lg}"
    padding: "0 10px"
    height: "36px"
  shoulder-filter-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "0 10px"
    height: "36px"
  pitch-plate:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
  plate-color-frame:
    backgroundColor: "{colors.plate-tint}"
    rounded: "{rounded.md}"
    padding: "14px"
  booking-plate:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
  booking-plate-shoulder:
    backgroundColor: "{colors.canvas}"
    rounded: "{rounded.lg}"
    padding: "14px 16px"
    width: "176px"
  stat-strip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    padding: "16px 20px"
  status-pill-available:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  status-pill-full:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    padding: "2px 8px"
  quick-slot-free:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.md}"
    padding: "0 8px"
  quick-slot-prime:
    backgroundColor: "{colors.prime-soft}"
    textColor: "{colors.prime-ink}"
    rounded: "{rounded.md}"
    padding: "0 8px"
  slot-start:
    backgroundColor: "{colors.brand-strong}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "40px"
  slot-range:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.md}"
    height: "40px"
  slot-taken:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.md}"
    height: "40px"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px 24px"
    width: "672px"
---

# Design System: BK-88 Stadium

## Overview

**Creative North Star: "Grounds Lexicon & Plate"**

BK-88 Stadium is set like an editorial grounds lexicon with bordered colour plates. All navigation chrome, sticky headers, guide-word rules, shoulder filter rails, and resting primary controls stay strictly engraving black on warm uncoated paper so the working interface stays calm across long evening booking sessions and full-day front-desk shifts. Stadium colour enters exclusively inside bordered availability plates, slot grids, and status marks: turf green signals open standard hours and confirmation, floodlight amber marks prime hours from 17:00 onward and pending records, and vermilion is reserved strictly for errors, cancellations, and no-shows.

Every pitch is a crisp white bordered plate holding a tinted interior availability frame where the 30-minute `DayStrip` and quick-start slot chips live. Every booking is recorded as a `BookingPlate`: a monochrome left shoulder column carrying the day, kick-off window, and database serial (`BK-xxxx`), separated by a crisp hairline from the body. Cancelled and no-show plates drop the theatrical tilted rubber stamp in favour of calm editorial strikethroughs in vermilion ink.

The system explicitly replaces the former **Matchday Ticket** look (navy header, ultramarine actions, salmon guilloche stubs), and continues to reject generic green-and-white sports-SaaS templates and dark neon betting aesthetics.

**Key Characteristics:**
- Strictly monochrome chrome (`canvas`, `ink`, `ink-muted`, hairline rules) paired with colour quarantined inside bordered data plates and state marks.
- Live **Guide-Words Bar** beneath the header names the first and last court currently in view, the active date, and the DB-lock / offline-demo mode.
- Sticky **Left Shoulder Filter Rail** (`252px` on `lg+`) holds date, search, format index with live counts, free-time index with live counts, rate index, sort, and plate legend.
- Paired self-hosted variable typography: **Source Serif 4** (`font-display`) for headings, pitch names, and key figures; **Public Sans** for UI controls, body copy, and tabular data.
- Crisp `1.5px` engraving-ink plate borders (`4px` radius), flat paper elevation (no card hover lifts), and consistent `44px` minimum mobile touch targets below `sm`.
- Light theme only.

## Colors

Engraving black on warm uncoated lexicon paper carries the entire frame, while three semantic stadium pigments live strictly inside bordered data plates and state indicators.

### Primary
- **Turf Green** (`brand`): open standard-hour cells in `DayStrip`, active status dot, range selection borders in `BookingDialog`, and success toast bar.
- **Deep Turf** (`brand-strong`): hover state of primary `ink` buttons, selected start-slot fill in `BookingDialog`, text of open status pills and standard quick-start chips, and `Confirmed` mark.
- **Forest Turf** (`brand-deep`): reserved darker step for pressed or high-contrast turf accents.
- **Turf Wash** (`brand-soft`): tint fill for open `StatusPill`, standard quick-start chips, selected range slots in `BookingDialog`, and success toast icon frame.
- **Turf Rule** (`brand-line`): hairline `1px` border around standard quick-start chips, open `StatusPill`, and available standard slot cells in `BookingDialog`.

### Secondary
- **Floodlight Amber** (`prime-strong`): open prime-time cells (`17:00+`) in `DayStrip`, `2px` prime underline beneath evening strip columns, and the group marker beside `Evening · prime time` in `BookingDialog`.
- **Amber Wash** (`prime-soft`): tint fill for prime-time quick-start chips and open prime cells in `BookingDialog`.
- **Amber Rule** (`prime-line`): hairline `1px` border on prime-time badges, chips, and open prime cells.
- **Amber Ink** (`prime-ink`): accessible dark amber text for `17:00` axis labels, evening availability summaries, prime quick-start chips, `Pending` `StatusMark`, and prime price subtotals.

### Neutral
- **Uncoated Paper** (`canvas`): global page ground, sticky header, guide-words bar, `StatStrip` cells, `BookingPlate` shoulder column, modal footer tint, and `EmptyState` icon box.
- **Plate Stock** (`surface`): bordered pitch plates, booking plates, ledger panels, modal panels, login form plate, inputs, selects, and secondary buttons.
- **Plate Tint** (`plate-tint`): subtle inner frame fill inside `PitchCard`, `BookingDialog` slot grid, recorded booking summary box, and `SampleBookingPlate` preview.
- **Pale Stock** (`surface-muted`): mobile nav track, login mode-switch track, disabled primary button fill, past cells in `DayStrip`, taken slot cells, fully-booked `StatusPill`, hover fill for shoulder filters and secondary buttons.
- **Engraving Ink** (`ink`): primary text, serif headings, resting primary button fill, active shoulder filter and segmented-control fill, `1.5px` plate borders, `2px` header/table bottom rules, booked cells in `DayStrip`, `Completed` mark, and brand mark box.
- **Faded Ink** (`ink-muted`): secondary copy, guide-words text, uppercase `field-label`, inactive nav tabs, addresses, amenities list, and subtle timestamps.
- **Hairline Rule** (`line`): interior `1px` dividers, plate shoulder separator, `StatStrip` cell gutters, table row rules, and outline badges.
- **Strong Rule** (`line-strong`): borders of inputs, selects, secondary buttons, inactive scope toggles, fully-booked pitch plates, and custom scrollbars.

### Feedback
- **Vermilion** (`danger`): inline errors, `Cancel booking` hover border/text, `Yes, cancel it` / `Yes` danger button fill, `Cancelled` and `No-show` marks, strikethrough rules on voided booking plates, and error toast accents.
- **Deep Vermilion** (`danger-strong`): hover fill of danger buttons.
- **Vermilion Wash** (`danger-soft`): inline error banner and error toast icon frame background.

### Named Rules
**The Colour Quarantine Rule.** Headers, guide-words bars, navigation tabs, shoulder filters, and resting primary buttons stay engraving black on uncoated paper. Turf green, floodlight amber, and vermilion appear only inside bordered plates, slot grids, status marks, alerts, toasts, and primary hover confirmation.

**The Engraving Paper Rule.** Every surface belongs to the paper/ink ramp (`canvas`, `surface`, `plate-tint`, `surface-muted`, `ink`, `ink-muted`, `line`, `line-strong`). Never introduce raw Tailwind grays or hardcoded hex values in TSX.

**The Fixed-Meaning Pigment Rule.** Turf green means open standard time, selected booking range, or confirmed. Floodlight amber means prime time (`17:00+`, `+15%`) or pending desk confirmation. Vermilion means error, conflict, cancellation, or no-show.

## Typography

**Display Font:** Source Serif 4 variable (self-hosted, weights 600–700, Vietnamese + latin-ext + latin subsets)
**Body Font:** Public Sans variable (self-hosted, weights 400–800, Vietnamese + latin-ext + latin subsets)

**Character:** Editorial authority paired with crisp utility legibility. **Source Serif 4** (`font-display`) carries page titles, pitch names, booking dates, and monetary figures with tight negative tracking (`-0.02em`), while **Public Sans** handles navigation, shoulder filters, forms, tables, and tabular numeric columns (`tabular-nums` set on `body`). Both include the full Vietnamese subset so pitch names (`Thống Nhất`, `Phan Đăng Lưu`, `Cửu Long`, `Rạch Miễu`, `Sân Kỳ Hòa`) and the `₫` currency symbol render natively with zero fallback.

### Hierarchy
- **Display** (Source Serif 4, 700, `2.25rem` → `3rem` → `3.75rem`, line-height `1.05`, tracking `-0.02em`): hero statement on the login spread (`Never double-booked.`).
- **Headline** (Source Serif 4, 700, `1.875rem` → `2.25rem`, line-height `1.12`, tracking `-0.02em`): sentence-case tab titles (`Find a pitch`, `My bookings`, `Staff & revenue`) and login form title (`Sign in`).
- **Title** (Source Serif 4, 700, `1.25rem`, line-height `1.12`, tracking `-0.02em`): pitch names on plates, booking plate titles, ledger panel headings (`Bookings`, `Top customers`), and `My bookings` section headings (`Upcoming`, `Played & cancelled`).
- **Figure** (Source Serif 4, 700, `1.5rem`–`1.875rem`, `tabular-nums`): hourly rate on pitch plates, `StatStrip` KPIs, booking dates on plate shoulders, and dialog grand total.
- **Body** (Public Sans, 400–500, `0.875rem`, line-height `1.43`, `tabular-nums`): addresses, descriptions, table cells, inputs, and field values.
- **Label** (Public Sans, 700, `0.75rem`, uppercase, tracking `0.07em`, `ink-muted`; utility `field-label`): uppercase labels above filter groups, table column headers, `PlateField` keys, and guide-words bar entries.
- **Wordmark** (Public Sans, 800, `1rem`, uppercase, tracking `0.09em`, `ink`): `BK-88 STADIUM` in the monochrome `Logo`.

### Named Rules
**The Sentence-Case Serif Rule.** Display headings, pitch names, and section titles stay sentence case in Source Serif 4 — never forced uppercase. Only micro labels (`field-label`), the guide-words bar, and the `BK-88 STADIUM` wordmark use uppercase tracking.

**The No-Kicker Rule.** Never place an eyebrow or kicker line above a heading. Place metadata (`5-a-side · Artificial turf · 06:00–23:00`) cleanly *below* the heading.

**The Scoreboard Numerals Rule.** All currency values, hours, counts, and serials use `tabular-nums` (enabled globally on `body`).

## Layout

- Centered container up to `80rem` (`max-w-7xl`) with `24px` horizontal padding (`px-6`).
- **Sticky Monochrome Header:** top bar (`Logo`, underline text tabs, signed-in user/role, secondary `Sign out` button) plus a `1px`-ruled **Guide-Words Bar** naming the visible court span, date/timezone (`ICT`), and `Live DB lock` / `Offline demo · sample data`. Bottom rule is `2px solid ink`.
- **Find a pitch (`lg+`):** two-column editorial spread `lg:grid-cols-[252px_1fr]` with `32px` gap. The sticky monochrome left shoulder rail (`border-r`, `24px` right padding) holds `Play on`, `Search`, `Pitch format` index with counts, `Free time` index with counts, `Rate` index, `Sort`, `Reset filters`, and `Plate legend`. On `< lg`, the rail stacks above the plates and secondary filters collapse behind `"More filters: rate, free time, sort"`.
- **Pitch Plate Grid:** single column below `xl`, two equal-height columns at `xl+` (`gap-5`), each `<li>` carrying `min-w-0` so long Vietnamese addresses truncate cleanly with zero horizontal overflow at `390px`.
- **My bookings:** single column up to `56rem` (`max-w-4xl`) with its desktop heading rule matched to the same width, opening with a hairline `StatStrip`, optional Search/Sort from 4+ bookings, then `Upcoming` and `Played & cancelled` lists of `BookingPlate` rows.
- **Staff & revenue:** full container width with `StatStrip` (ADMIN only), bordered `Bookings` ledger panel (stacked hairline rows below `md`, ruled table on `md+`), and `Top customers` hairline list (ADMIN only).
- **Login:** two-column light spread (`md:grid-cols-[1.05fr_1fr]`) divided by a vertical `1px` rule — left panel carries `Logo`, serif hero, short DB-guarantee copy, and flat `SampleBookingPlate`; right panel centres the bordered sign-in plate.
- **Spacing Rhythm:** `4px` base step; tight `6–8px` in chip/control groups, `14–20px` inside plates, `24–32px` between major columns and sections.

## Elevation & Depth

Flat as printed reference stock. Hierarchy comes from warm-paper-to-white tonal steps and crisp `1.5px` engraving-ink borders, not drop shadows. Cards, pitch plates, booking plates, ledger panels, inputs, and secondary buttons sit completely flat with zero hover lift.

### Shadow Vocabulary
- **Float** (`0 10px 15px -3px ink/10%`): `Toast` notifications only.
- **Overlay** (`0 25px 50px -12px ink/15%`): `Modal` dialog over `ink/35%` backdrop with `2px` blur.

### Named Rules
**The Flat Plate Rule.** Pitch plates, booking plates, inputs, and buttons carry zero resting drop shadows and never lift on hover. Only floating overlays (`Modal`, `Toast`) cast soft shadows.

## Shapes

Sharp editorial geometry matching printed lexicon plates:
- `1px` (`rounded-[1px]`): `DayStrip` slot bars and legend swatches.
- `2px` (`rounded-[2px]`): tiny dialog legend squares and checkboxes.
- `3px` (`rounded-[3px]`): interior colour plate frame, `Badge`, `StatusPill`, quick-start slot chips, dialog slot cells, mobile segmented active pill, and toast icon box.
- `4px` (`rounded-[4px]`): **core system radius** — `PitchCard`, `BookingPlate`, ledger panels, `Modal` (desktop), `Toast`, `EmptyState`, buttons, inputs, selects, shoulder filter items, and logo mark.
- `8px` (`rounded-t-lg`): bottom-sheet modal top corners on mobile (`< sm`).
- `9999px`: `StatusPill` dot and `StatusMark` circles.

Borders follow a strict two-weight grammar: **`1.5px solid ink`** frames primary plates, modals, toasts, and ledger panels; **`1px`** rules (`line` / `line-strong`) divide interior frames, form controls, and table rows; **`2px solid ink`** closes the sticky header and heads the admin table.

Icons use `1.6px` round-capped stroke on a `24px` viewBox (`14–16px` display). They appear only where functional (map pin, search, calendar, alert, toast, empty state, modal close, password reveal); navigation tabs and `Book` buttons stay text-only.

## Components

### Buttons
Decisive, flat engraving-ink controls via `buttonClass()` (`components/ui/button.ts`).
- **Shape:** `4px` radius across `sm` (`36px`), `md` (`40px`), and `lg` (`44px`). Every button grows to `44px` minimum height below `sm`.
- **Primary:** solid `ink` fill, white text, transitions to `brand-strong` on hover (confirming action in turf green without breaking the monochrome resting frame); `translate-y-px` on press; disabled switches to `surface-muted` fill, `ink-muted` text, `1px line` ring.
- **Secondary:** `surface` fill, `1px line-strong` border, `ink` text; hovers to `ink` border and `surface-muted` fill.
- **Danger:** `danger` fill, white text, hovers to `danger-strong`, `danger` focus outline. Reserved strictly for confirming cancellation or no-show.
- **Link:** `ink` text with `line-strong` underline (`4px` offset), transitions to `brand-strong` on hover.

### Chips / Badges / Status Pill
- **Badge** (`Badge`): `3px` radius, `12px` medium, tones `neutral`, `brand` (`brand-soft`/`brand-line`/`brand-strong`), `prime` (`prime-soft`/`prime-line`/`prime-ink`), `danger`, and `outline`.
- **StatusPill** (`StatusPill`): `3px` radius, `6px` dot, `12px` semibold; `brand-soft`/`brand-line`/`brand-strong` when slots are open, `surface-muted`/`line`/`ink-muted` when closed, checking, or fully booked.

### Pitch Plate (`PitchCard`)
- `1.5px solid ink` border (`border-line-strong` when fully booked, maintaining full text contrast), `4px` radius, `surface` fill, `p-4 sm:p-5`.
- Header: serif pitch name, spec line directly underneath (`type · surface · openAt–closeAt`), right-aligned serif hourly rate with breathing room, and full-width `MapLink` address below so long Vietnamese addresses wrap cleanly on mobile (`44px` minimum hit target) and truncate on `sm+`.
- Interior **Colour Frame** (`rounded-[3px] border border-line bg-plate-tint p-3.5`): top row (`StatusPill` + amber/muted evening summary dynamically computed from `PRIME_SURCHARGE`), `DayStrip` (or pulsing skeleton in live loading), and up to **6 quick-pick free start buttons** (3-col grid on mobile at `min-h-11`, 6-col on `sm+` at `min-h-7`) tinted turf green (standard) or floodlight amber (prime `17:00+`) that launch `BookingDialog` pre-selected on that time. When fully booked or closed for today, a quiet one-line status note sits inside the frame in place of chips.
- Footer: hairline middot amenities list (`Floodlights · Parking · Café`) paired with the single `Book` primary button.

### Booking Plate (`BookingPlate` — Signature Component)
Replaces the old ticket stub everywhere bookings appear: `MyBookings`, `BookingDialog` live price summary, `BookingDialog` recorded confirmation, and `SampleBookingPlate` on `Login`.
- Bordered `1.5px solid ink`, `4px` radius, flat `surface` stock.
- Left monochrome **shoulder column** (`bg-canvas/70`, `sm:w-44`, separated by `1px line` border): weekday (`field-label`), serif date, `Time` (`field-label`), bold tabular time range, and uppercase database serial (`BK-xxxx`).
- Right body: serif pitch name, `MapLink` (where address exists), `PlateField` (`dt` uppercase label + `dd` value) rows, and Cancel/Keep controls.
- Cancelled and no-show plates switch to `border-line-strong bg-plate-tint` with a `bg-surface-muted/60` shoulder while keeping all text and marks at full opacity (`>=4.5:1`), pairing vermilion-tinted strikethroughs (`line-through decoration-danger/70`) on pitch name and time range with no rotated stamp overlays.

### Day Strip (`DayStrip`)
- One `14px`-tall bar per 30-minute slot (`gap-px`, `1px` radius): **Standard free** `brand`, **Prime free (`17:00+`)** `prime-strong`, **Booked** `ink`, **Past** `surface-muted`, underlined by a `2px` `prime-strong` bar across prime columns.
- Axis labels: opening time, `17:00` in bold `prime-ink` when room permits, closing time. Wrapped in `role="img"` with full plain-English `aria-label`.

### Booking Dialog & Slot Grid (`BookingDialog`)
- `Modal` with `1.5px solid ink` border, `4px` desktop radius (`rounded-t-lg` bottom sheet on mobile), `ink` header rule, `canvas/70` footer.
- Duration toggles: monochrome `ink` active / `line-strong` hairline inactive (`4px` radius).
- **Quarantined Slot Grid Frame** (`bg-plate-tint border border-line rounded-[4px] p-3`): slots grouped into `Morning`, `Afternoon`, `Evening · prime time` with rate stated once per group.
  - **Free (standard):** `surface` fill, `brand-line` border, `brand-strong` text.
  - **Free (prime):** `prime-soft/75` fill, `prime-line` border, `prime-ink` text (prime time is signaled by the group marker and unselected amber border/tint — no one-sided bar inside the button).
  - **Start:** solid `brand-strong` fill, white text.
  - **Range:** `brand-soft` fill, `brand` border, `brand-strong` text.
  - **Too short:** dashed `line` border, `ink-muted`, disabled.
  - **Taken:** `surface-muted`, `ink-muted` (full contrast), line-through, disabled.
- Sticky footer always displays the computed grand total and standard/prime split (plus deposit when enabled) alongside Cancel and Confirm. Live price breakdown and post-create confirmation both render inside `BookingPlate`. Confirmation reads `"Booking recorded"` when status is `PENDING` and `"Booking confirmed"` when already confirmed.

### Inputs & Shoulder Filters
- `inputClass`, `selectClass`, `selectCompactClass`: `4px` radius, `1px line-strong` border, flat `surface`, focuses to `ink` border + global monochrome `2px ink` focus outline (`::selection` uses `surface-muted`, caret uses `ink`).
- Shoulder filter rows (`Pitch format`, `Free time`, `Rate`): vertical monochrome index buttons on `lg+` with right-aligned tabular counts (`bg-ink text-white` when active, transparent with `surface-muted` hover when inactive).

### Status Mark (`StatusMark`)
- `12px` circular mark + `14px` medium text: **Pending** hollow `prime-ink`, **Confirmed** filled `brand-strong`, **Completed** filled `ink`, **No-show / Cancelled** struck `danger`.

### Stat Strip & Admin Ledger
- `StatStrip`: monochrome `canvas` cells divided by `1px line` gutters, framed top and bottom by `1px ink`.
- `AdminDashboard`: `1.5px solid ink` bordered white ledger panels (`p-5`), `ink` scope buttons (`Today`, `All dates`, `Pending (n)`), `2px solid ink` table header rule, tabular `BK-xxxx` serials in `ink`, inline `Confirm` / `Mark played` next-step primary button beside compact `Change…` select, inline danger confirmation for `No-show` / `Cancelled`, and stacked hairline rows below `md`.

### Feedback
- **Toast:** `1.5px solid ink`, `4px` radius, `surface` fill, `Float` shadow, `3px` icon tile (`info` monochrome `ink`, `success` turf green, `error` vermilion), `2px` bottom bar, auto-dismiss 4.5s (pauses on hover/focus).
- **EmptyState:** `1px dashed ink/40`, `4px` radius, `surface` fill, `48px` monochrome `canvas` icon box, serif sentence-case title.

## Do's and Don'ts

### Do:
- **Do** keep headers, guide-words bars, tabs, shoulder filters, and resting primary buttons strictly monochrome (`canvas`, `surface`, `ink`, `ink-muted`, `line`).
- **Do** quarantine turf green, floodlight amber, and vermilion inside bordered plates, slot grids, status marks, alerts, toasts, and primary button hover states.
- **Do** use `Source Serif 4` (`font-display`) in sentence case for headings, pitch names, dates, and monetary figures, and `Public Sans` with `tabular-nums` for UI copy and tables.
- **Do** use `BookingPlate` and `PlateField` for every booking summary, confirmation, and history entry.
- **Do** derive prime-time surcharge labels from `PRIME_SURCHARGE` (`+15%`), never hardcoded percentages.
- **Do** add `min-w-0` to grid and flex children holding truncating Vietnamese names or addresses so `390px` viewports stay overflow-free.
- **Do** give every interactive control below `sm` a `44px` minimum height (`min-h-11` / `h-11`).
- **Do** reuse `Badge`, `StatusPill`, `EmptyState`, `Field`, `Select`, `Modal`, `Toast`, `StatStrip`, `BookingPlate`, `StatusMark`, `DayStrip`, and `buttonClass()` before creating new primitives.

### Don't:
- **Don't** add dark mode or restore the former navy/ultramarine/salmon `Matchday Ticket` tokens or `guilloche` pattern.
- **Don't** place kickers or eyebrows above headings, or force serif headings to uppercase.
- **Don't** hardcode hex values or raw Tailwind colors in TSX.
- **Don't** use drop shadows or hover lifts on resting plates, cards, inputs, or buttons.
- **Don't** add decorative rotated rubber stamps (`ISSUED` / `VOID`); use `StatusMark` and clean vermilion strikethroughs for cancelled/no-show plates.
- **Don't** repeat the offline demo badge inside tab headers when the Guide-Words bar already displays `OFFLINE DEMO · SAMPLE DATA`.
- **Don't** add icons to header nav tabs or `Book` buttons.
