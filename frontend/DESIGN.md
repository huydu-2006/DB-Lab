---
name: BK-88 Stadium
description: Editorial grounds lexicon with bordered colour plates for reliable football pitch booking.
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
    fontFamily: "Source Serif 4, Georgia, Times New Roman, serif"
    fontSize: "1.25rem"
    fontWeight: 700
    letterSpacing: "-0.025em"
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
    rounded: "{rounded.sm}"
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
    rounded: "{rounded.sm}"
    padding: "0 12px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.surface-muted}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "40px"
  button-danger-hover:
    backgroundColor: "{colors.danger-strong}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 14px"
    height: "44px"
  select:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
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
    height: "36px"
  shoulder-filter-active:
    textColor: "{colors.ink}"
    height: "36px"
  pitch-plate:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "20px"
  plate-color-frame:
    backgroundColor: "{colors.plate-tint}"
    padding: "14px"
  booking-plate:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "20px"
  booking-plate-shoulder:
    backgroundColor: "{colors.canvas}"
    padding: "14px 16px"
    width: "176px"
  stat-strip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
    padding: "16px 20px"
  status-pill-available:
    textColor: "{colors.brand-strong}"
  status-pill-full:
    textColor: "{colors.ink-muted}"
  quick-slot-free:
    textColor: "{colors.brand-strong}"
    padding: "0 6px"
  quick-slot-prime:
    textColor: "{colors.prime-ink}"
    padding: "0 6px"
  free-time:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.sm}"
    height: "36px"
  free-time-active:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-strong}"
    rounded: "{rounded.sm}"
    height: "36px"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "20px 24px"
    width: "672px"
---

# Design System: BK-88 Stadium

## How to use this document

- **The frontmatter is normative.** Its colors, type, radii, spacing and component values match the `@theme` tokens in `src/index.css` and the primitives in `src/components/ui/`. If they disagree, fix whichever is wrong in the same commit; never leave them apart.
- **The prose explains the rules** behind the tokens: what each color may mean, where it may appear, and the named rules and Do's and Don'ts that keep the look consistent.
- **Refinements keep this identity.** A different look, a dark theme or a new accent color is a redesign and needs the user's request; a redesign rewrites this file instead of patching it.
- **Before finishing UI work,** go through the checklist in "Checking UI work" at the end.

## Overview

**Creative North Star: "Grounds Lexicon & Plate"**

BK-88 Stadium is set like an editorial grounds lexicon with bordered colour plates. All navigation chrome, sticky headers, guide-word rules, shoulder filter rails, and resting primary controls stay strictly engraving black on warm uncoated paper so the working interface stays calm across long evening booking sessions and full-day front-desk shifts. Stadium colour enters exclusively inside bordered availability plates, slot grids, and status marks: turf green signals open standard hours and confirmation, floodlight amber marks prime hours from 17:00 onward and pending records, and vermilion is reserved strictly for errors, cancellations, and no-shows.

Every pitch is a crisp white bordered plate holding a tinted interior availability frame where the `DayStrip` and the `Jump to` start links live. Every booking is recorded as a `BookingPlate`: a monochrome left shoulder column carrying the day, kick-off window, and database serial (`BK-xxxx`), separated by a crisp hairline from the body. Cancelled and no-show plates drop the theatrical tilted rubber stamp in favour of calm editorial strikethroughs in vermilion ink.

The system explicitly replaces the former **Matchday Ticket** look (navy header, ultramarine actions, salmon guilloche stubs), and continues to reject generic green-and-white sports-SaaS templates and dark neon betting aesthetics.

**Key Characteristics:**
- Strictly monochrome chrome (`canvas`, `ink`, `ink-muted`, hairline rules) paired with colour quarantined inside inlaid availability bands, slot grids, and state marks.
- **Guide-Words Bar** beneath the header tells the user one useful thing per tab: how many courts have free time, their next match, or the opening hours. Plain words only, never database terms or serial ranges.
- Sticky **Left Shoulder Filter Rail** (`252px` on `lg+`) uses hairline-underlined index rows (bold `2px` ink underline when active, zero black blocks on desktop) with live tabular counts.
- Paired self-hosted variable typography: **Source Serif 4** upright (`600–700`, `font-display`) for headings, pitch names, and key figures, **Source Serif 4 italic** (`400–600`) for pitch taxonomy and quiet editorial notes, and **Public Sans** for UI controls, body copy, and tabular data.
- Double-hairline lexicon plate borders (`plate-frame` / `plate-frame-muted`, `2px` radius), flat paper elevation (no card hover lifts), unboxed engraved `Logo` (`BK-88 | STADIUM`), unboxed square-mark `StatusPill`, and `44px` minimum mobile touch targets below `sm`.
- Light theme only.

## Colors

Engraving black on warm uncoated lexicon paper carries the entire frame, while three semantic stadium pigments live strictly inside bordered data plates and state indicators.

### Primary
- **Turf Green** (`brand`): open standard hours in `DayBar`, active status dot, border of the chosen free time in `TimePicker`, and success toast bar.
- **Deep Turf** (`brand-strong`): hover state of primary `ink` buttons, text of free times in `TimePicker`, of open status pills and standard `Jump to` links, and `Confirmed` mark.
- **Forest Turf** (`brand-deep`): darker step, not used at the moment.
- **Turf Wash** (`brand-soft`): tint fill for `brand` badges, the chosen free time in `TimePicker`, the success toast icon frame, and the hover of standard `Jump to` links and free times.
- **Turf Rule** (`brand-line`): hairline `1px` border of `brand` badges and free-time buttons in `TimePicker`, short standard gaps in `DayBar`, and the underline of standard `Jump to` links.

### Secondary
- **Floodlight Amber** (`prime-strong`): open prime time (`17:00+`) in `DayBar`, and the `2px` underline beneath the evening in `DayStrip`.
- **Amber Wash** (`prime-soft`): tint fill for `prime` badges and the hover of prime `Jump to` links.
- **Amber Rule** (`prime-line`): hairline `1px` border on `prime` badges, short prime gaps in `DayBar`, and the underline of prime `Jump to` links.
- **Amber Ink** (`prime-ink`): accessible dark amber text for `17:00` axis labels, evening availability summaries, prime `Jump to` links, `Pending` `StatusMark`, and prime price subtotals.

### Neutral
- **Uncoated Paper** (`canvas`): global page ground, sticky header, guide-words bar, `StatStrip` cells, `BookingPlate` shoulder column, modal footer tint, and `EmptyState` icon box.
- **Plate Stock** (`surface`): bordered pitch plates, booking plates, ledger panels, modal panels, login form plate, inputs, selects, and secondary buttons.
- **Plate Tint** (`plate-tint`): subtle inner frame fill inside `PitchCard`, the `TimePicker` frame, recorded booking summary box, and the ground of the login `GroundPlan`.
- **Pale Stock** (`surface-muted`): mobile nav track, login mode-switch track, disabled primary button fill, past time in `DayBar`, fully-booked `StatusPill`, hover fill for shoulder filters and secondary buttons.
- **Engraving Ink** (`ink`): primary text, serif headings, resting primary button fill, active shoulder filter and segmented-control fill, `1px` plate borders, `2px` header/table bottom rules, booked time in `DayBar`, `Completed` mark, and the `Logo` ball mark.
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

**The Fixed-Meaning Pigment Rule.** Turf green means open standard time, selected booking range, or confirmed. Floodlight amber means prime time (`17:00+`) or pending desk confirmation. Vermilion means error, conflict, cancellation, or no-show. One exception: in the login `GroundPlan` turf green is a picture of the turf, not a status.

## Typography

**Display Font:** Source Serif 4 variable (self-hosted upright `600–700` + italic `400–600`, Vietnamese + latin-ext + latin subsets)
**Body Font:** Public Sans variable (self-hosted, weights 400–800, Vietnamese + latin-ext + latin subsets)

**Character:** Editorial authority paired with crisp utility legibility. **Source Serif 4** (`font-display`) carries page titles, pitch names, booking dates, and monetary figures with tight negative tracking (`-0.02em`), while **Public Sans** handles navigation, shoulder filters, forms, tables, and tabular numeric columns (`tabular-nums` set on `body`). Both include the full Vietnamese subset so pitch names (`Thống Nhất`, `Phan Đăng Lưu`, `Cửu Long`, `Rạch Miễu`, `Sân Kỳ Hòa`) and the `₫` currency symbol render natively with zero fallback.

### Hierarchy
- **Display** (Source Serif 4, 700, `2.25rem` → `3rem` → `3.75rem`, line-height `1.05`, tracking `-0.02em`): hero statement on the login spread (`Bring the team. We’ve got the pitch.`).
- **Headline** (Source Serif 4, 700, `1.875rem` → `2.25rem`, line-height `1.12`, tracking `-0.02em`): sentence-case tab titles (`Find a pitch`, `My bookings`, `Admin & revenue`) and login form title (`Sign in`).
- **Title** (Source Serif 4, 700, `1.25rem`, line-height `1.12`, tracking `-0.02em`): pitch names on plates, booking plate titles, ledger panel headings (`Bookings`, `Top customers`), and `My bookings` section headings (`Upcoming`, `Played & cancelled`).
- **Figure** (Source Serif 4, 700, `1.5rem`–`1.875rem`, `tabular-nums`): hourly rate on pitch plates, `StatStrip` KPIs, booking dates on plate shoulders, and dialog grand total.
- **Body** (Public Sans, 400–500, `0.875rem`, line-height `1.43`, `tabular-nums`): addresses, descriptions, table cells, inputs, and field values.
- **Label** (Public Sans, 700, `0.75rem`, uppercase, tracking `0.07em`, `ink-muted`; utility `field-label`): uppercase labels above filter groups, table column headers, `PlateField` keys, and guide-words bar entries.
- **Wordmark** (`Logo`): `BK-88` in Source Serif 4 (`1.25rem`, `ink`), a `1px` rule, then `STADIUM` in Public Sans (700, `0.75rem`, uppercase, tracking `0.16em`, `ink-muted`).

### Named Rules
**The Sentence-Case Serif Rule.** Display headings, pitch names, and section titles stay sentence case in Source Serif 4 — never forced uppercase. Only micro labels (`field-label`), the guide-words bar, and the `BK-88 STADIUM` wordmark use uppercase tracking.

**The No-Kicker Rule.** Never place an eyebrow or kicker line above a heading. Place metadata (`5-a-side · Artificial turf · 06:00–23:00`) cleanly *below* the heading.

**The Scoreboard Numerals Rule.** All currency values, hours, counts, and serials use `tabular-nums` (enabled globally on `body`).

## Layout

- Centered container up to `80rem` (`max-w-7xl`) with `24px` horizontal padding (`px-6`).
- **Sticky Monochrome Header:** top bar (`Logo`, underline text tabs, signed-in user/role, secondary `Sign out` button) plus a `1px`-ruled **Guide-Words Bar** with that line on the left, the chosen day and opening hours in the middle (`Find a pitch`, `md+`), and `Connecting…` or `Demo mode · sample data` on the right only when the live API is not in use. Bottom rule is `2px solid ink`. Below `sm` the header scrolls away and only the section tabs (`Pitches`, `Bookings`, `Admin`) stick to the top, so they stay in reach on long pages.
- **Find a pitch (`lg+`):** two-column editorial spread `lg:grid-cols-[252px_1fr]` with `32px` gap. The sticky monochrome left shoulder rail (`border-r`, `24px` right padding) holds `Play on`, `Search`, `Pitch format` index with counts, `Free time` index with counts, `Rate` index, `Sort`, and `Reset filters`. The colour legend (`DayLegend`) is one row under the page heading, directly above the plates, at every width. It lists only the colours the visible day bars use. On `< lg`, the rail stacks above the plates with `Play on` and `Search` side by side, and secondary filters collapse behind `"More filters: rate, free time, sort"`.
- **Pitch Plate Grid:** single column below `xl`, two equal-height columns at `xl+` (`gap-5`), each `<li>` carrying `min-w-0` so long Vietnamese addresses truncate cleanly with zero horizontal overflow at `390px`.
- **My bookings:** single column up to `56rem` (`max-w-4xl`) with its desktop heading rule matched to the same width, opening with a hairline `StatStrip`, optional Search/Sort from 4+ bookings, then `Upcoming` and `Played & cancelled` lists of `BookingPlate` rows.
- **Admin & revenue:** full container width with `StatStrip` (ADMIN only), bordered `Bookings` ledger panel (stacked hairline rows below `md`, ruled table on `md+`), and `Top customers` hairline list (ADMIN only).
- **Login:** two-column light spread (`md:grid-cols-[1.05fr_1fr]`) divided by a vertical `1px` rule — left panel carries `Logo`, serif hero, two or three plain sentences for players (no database terms) with the venue `MapLink`, and the framed `GroundPlan` (hidden below `md`, so the form comes first on phones); right panel centres the bordered sign-in plate. The plate holds the local form or, when Clerk is configured, Clerk's own form restyled with the same inputs, buttons and serif title (`appearance` in `ClerkAuth.tsx`).
- **Spacing Rhythm:** `4px` base step; tight `6–8px` in chip/control groups, `14–20px` inside plates, `24–32px` between major columns and sections.

## Elevation & Depth

Flat as printed reference stock. Hierarchy comes from warm-paper-to-white tonal steps and crisp `1px` engraving-ink borders, not drop shadows. Cards, pitch plates, booking plates, ledger panels, inputs, and secondary buttons sit completely flat with zero hover lift.

### Shadow Vocabulary
- **Float** (`0 10px 15px -3px ink/10%`): `Toast` notifications only.
- **Overlay** (`0 25px 50px -12px ink/15%`): `Modal` dialog over `ink/35%` backdrop with `2px` blur.

### Named Rules
**The Flat Plate Rule.** Pitch plates, booking plates, inputs, and buttons carry zero resting drop shadows and never lift on hover. Only floating overlays (`Modal`, `Toast`) cast soft shadows.

## Shapes

Sharp editorial geometry matching printed lexicon plates:
- `1px` (`rounded-[1px]`): `DayStrip` slot bars, `StatusPill` square registration mark, and legend swatches.
- `2px` (`rounded-[2px]`): **core system radius** — double-hairline `plate-frame` plates (`PitchCard`, `BookingPlate`, `AdminDashboard` ledger panels, `Login` form plate), `Badge`, `Modal` (desktop), `Toast`, `EmptyState`, buttons, inputs, selects, duration toggles, and slot cells.
- `6px` (`rounded-t-md`): bottom-sheet modal top corners on mobile (`< sm`).
- `9999px`: `StatusMark` circles.

Borders follow a printed-plate grammar: **`plate-frame`** (`1px solid ink` outer rule + `3px` paper gutter + `1px line` inner hairline) frames active plates, modals use `1px solid ink`, interior inlaid bands and table dividers use `1px` rules (`line` / `line-strong`), and **`2px solid ink`** closes the sticky header, underlines active shoulder filters on `lg+`, and heads the admin table.

Icons use `1.6px` round-capped stroke on a `24px` viewBox (`14–16px` display). They appear only where functional (map pin, search, calendar, alert, toast, empty state, modal close, password reveal); navigation tabs and `Book` buttons stay text-only.

## Components

### Buttons
Decisive, flat engraving-ink controls via `buttonClass()` (`components/ui/button.ts`).
- **Shape:** `2px` radius across `sm` (`36px`), `md` (`40px`), and `lg` (`44px`). Every button grows to `44px` minimum height below `sm`.
- **Primary:** solid `ink` fill, white text, transitions to `brand-strong` on hover (confirming action in turf green without breaking the monochrome resting frame); `translate-y-px` on press; disabled switches to `surface-muted` fill, `ink-muted` text, `1px line` ring.
- **Secondary:** `surface` fill, `1px line-strong` border, `ink` text; hovers to `ink` border and `surface-muted` fill.
- **Danger:** `danger` fill, white text, hovers to `danger-strong`, `danger` focus outline. Reserved strictly for confirming cancellation or no-show.
- **Link:** `ink` text with `line-strong` underline (`4px` offset), transitions to `brand-strong` on hover.

### Chips / Badges / Status Cue
- **Badge** (`Badge`): `2px` radius, `12px` medium, tones `neutral`, `brand` (`brand-soft`/`brand-line`/`brand-strong`), `prime` (`prime-soft`/`prime-line`/`prime-ink`), `danger`, and `outline`.
- **StatusPill** (`StatusPill`): unboxed engraved status cue (`12px` semibold) with an `8px` square registration mark (`rounded-[1px]`): `bg-brand` + `text-brand-strong` when slots are open, `bg-line-strong` + `text-ink-muted` when closed, checking, or fully booked.

### Pitch Plate (`PitchCard`)
- Double-hairline `plate-frame` (`plate-frame-muted bg-plate-tint` when fully booked), `2px` radius, `p-[4px]` outer gutter around `p-4 sm:p-5`.
- Header: serif pitch name, **italic Source Serif 4** taxonomy line directly underneath (`type · surface · openAt–closeAt`), and right-aligned serif hourly rate (`price_per_hour` from the server in live mode, base rate offline) with breathing room. When all courts share one venue address (BK-88 Arena), the `MapLink` sits once beneath the `Find a pitch` heading; plates render a full-width `MapLink` address below the header whenever addresses differ (`44px` minimum hit target on mobile, truncating on `sm+`).
- Full-bleed **Inlaid Availability Band** (`-mx-4 sm:-mx-5 border-y border-line bg-plate-tint px-4 sm:px-5 py-3.5`, no nested box): top row (`StatusPill` + amber/muted evening summary showing the server's prime rate in live mode or `PRIME_SURCHARGE` offline), `DayStrip` (or pulsing skeleton in live loading), and up to **4 inline underlined `Jump to` start links** (`min-h-11` on mobile, `min-h-7` on `sm+`) coloured turf green (standard) or floodlight amber (prime `17:00+`) that launch `BookingDialog` pre-selected on that time for 1h. Links are at least an hour apart. When fully booked or closed for today, a quiet italic serif note sits inside the band in place of links.
- Footer: hairline middot amenities list (`Floodlights · Parking · Café`) paired with the single `Book` primary button.

### Booking Plate (`BookingPlate` — Signature Component)
Appears on `MyBookings` and `BookingDialog` post-create confirmation (`issued`).
- Double-hairline `plate-frame` (`plate-frame-muted bg-plate-tint` when `struck`), `2px` radius, `p-[4px]` outer gutter so the monochrome shoulder never paints over the inset hairline.
- Left monochrome **shoulder column** (`bg-canvas/70`, `sm:w-44`, separated by `1px line` border): weekday (`field-label`), serif date, `Time` (`field-label`), bold tabular time range, and uppercase database serial (`BK-xxxx`).
- Right body: serif pitch name, `MapLink` (where address exists), `PlateField` (`dt` uppercase label + `dd` value) rows, and Cancel/Keep controls.
- Cancelled and no-show plates use `plate-frame-muted bg-plate-tint` with a `bg-surface-muted/60` shoulder while keeping all text and marks at full opacity (`>=4.5:1`), pairing vermilion-tinted strikethroughs (`line-through decoration-danger/70`) on pitch name and time range with no rotated stamp overlays.

### Ground Plan (`GroundPlan`)
- Login only: a `plate-frame` colour plate with the eight courts drawn at relative size by format. `brand-strong` turf, `surface` lines, serif court number in the centre circle; natural grass gets `brand` mown stripes, artificial turf stays plain. Format names sit below the frame, under their column.

### Day Strip (`DayStrip`)
- One `14px`-tall bar for the whole day, drawn to scale (`DayBar`, `1px` radius, `surface/50` hairlines on the hours); neighbouring time in the same state is one segment: **Standard free** `brand`, **Prime free (`17:00+`)** `prime-strong`, **Booked** `ink`, **Maintenance** `danger`, **Past** `surface-muted`. A free gap under 1h is pale (`brand-line`, `prime-line`) because it cannot be booked. Underlined by a `2px` `prime-strong` bar across prime columns.
- Axis labels: opening time, `17:00` in bold `prime-ink` when room permits, closing time. Wrapped in `role="img"` with full plain-English `aria-label`.

### Booking Dialog & Time Picker (`BookingDialog`, `TimePicker`)
- `Modal` with `1px solid ink` border, `2px` desktop radius (`rounded-t-md` bottom sheet on mobile), `ink` header rule, `canvas/70` footer.
- Extras use `QuantityInput` (`components/ui/`): a `56px` number field between `−` and `+`, limited to the stock. `AddServiceForm` uses the same control.
- `TimePicker` is shared with `WalkInBookingModal`. It reads top to bottom:
  - **Time frame** (`bg-plate-tint border border-line rounded-[2px] p-3`): the maintenance notice when there is one (each window with its reason), then a `44px` `DayBar` with a three-hourly axis (six-hourly below `sm`, where the labels would touch) and the same `DayLegend`. The chosen time is a `surface/85` window with a `2px ink` border over the bar. Clicking the bar picks the nearest bookable start; it is a pointer shortcut and is hidden from assistive technology.
  - **Free times:** one button per bookable run (`06:00 – 16:45`), `brand-line` border, `brand-soft` fill when it holds the chosen start. This is the keyboard and touch way to pick a start.
  - **Start:** hour and minute selects. Minutes that cannot be booked are disabled.
  - **Duration:** `−` / `+` in 15-minute steps plus `1h`, `1h30`, `2h` buttons (`ink` when active). Lengths that do not fit are disabled and the sentence below says why. Changing the start never clears it; a length that no longer fits is shortened.
  - **Gap hint:** when the choice strands a gap under 1h, a quiet `canvas/60` row offers the nearest start that does not. It never blocks the booking.
- Refusals and conflicts appear in the footer in `danger`, so they stay in view, and clear when the time changes.
- Sticky footer holds the single authoritative computed grand total (`text-xl font-display`) and standard/prime split (plus deposit when enabled) alongside Cancel and Confirm. While composing, a clean hairline-ruled itemized `<dl>` sits below the time picker (zero duplicate total or redundant `BookingPlate`); once confirmed (`issued`), the dialog presents the authoritative double-ruled `BookingPlate`. Confirmation reads `"Booking recorded"` when status is `PENDING` and `"Booking confirmed"` when already confirmed.

### Inputs & Shoulder Filters
- `inputClass`, `selectClass`, `selectCompactClass`: `2px` radius, `1px line-strong` border, flat `surface`, focuses to `ink` border + global monochrome `2px ink` focus outline (`::selection` uses `surface-muted`, caret uses `ink`).
- Shoulder filter rows (`Pitch format`, `Free time`, `Rate`): hairline-underlined monochrome index rows on `lg+` (`border-b border-line`, active gets `border-b-2 border-ink font-bold text-ink` with bold count, zero solid black blocks) and compact `2px`-radius buttons on `< lg` (`h-11`).

### Status Mark (`StatusMark`)
- `12px` circular mark + `14px` medium text: **Pending** hollow `prime-ink`, **Confirmed** filled `brand-strong`, **Completed** filled `ink`, **No-show / Cancelled** struck `danger`.

### Stat Strip & Admin Ledger
- `StatStrip`: monochrome `canvas` cells divided by `1px line` gutters, framed top and bottom by `1px ink`.
- `AdminDashboard`: double-hairline `plate-frame` white ledger panels, `ink` scope buttons (`Today`, `All dates`, `Pending (n)`), `2px solid ink` table header rule, tabular `BK-xxxx` serials in `ink`, a right-aligned `Confirm` / `Mark played` next-step primary button beside one compact `Actions…` select (`Open`: Payments, Invoice, Extras; `Change status`), `Confirm deposit` under the amount only while a deposit is pending, inline danger confirmation for `No-show` / `Cancelled`, and stacked hairline rows below `md`.
- Daily revenue chart: drawn at real pixel size (one SVG unit is `1px`), so axis labels stay `12px` at every width; it shows fewer date labels when narrow and fills the height of its plate. Axis money is short: `500k ₫`, `1,5M ₫`.

### Feedback
- **Toast:** `1px solid ink`, `2px` radius, `surface` fill, `Float` shadow, `2px` icon tile (`info` monochrome `ink`, `success` turf green, `error` vermilion), `2px` bottom bar, auto-dismiss 4.5s (pauses on hover/focus).
- **EmptyState:** `1px dashed ink/40`, `2px` radius, `surface` fill, `48px` monochrome `canvas` icon box, serif sentence-case title.

## Do's and Don'ts

### Do:
- **Do** keep headers, guide-words bars, tabs, shoulder filters, and resting primary buttons strictly monochrome (`canvas`, `surface`, `ink`, `ink-muted`, `line`).
- **Do** quarantine turf green, floodlight amber, and vermilion inside bordered plates, slot grids, status marks, alerts, toasts, and primary button hover states.
- **Do** use `Source Serif 4` (`font-display`) in sentence case for headings, pitch names, dates, and monetary figures, and `Public Sans` with `tabular-nums` for UI copy and tables.
- **Do** use `BookingPlate` and `PlateField` for every booking summary, confirmation, and history entry.
- **Do** derive surcharge labels from data, never hardcoded percentages: the server's `price_per_hour` in live mode (weekend rates differ), `PRIME_SURCHARGE` (`+15%`) offline.
- **Do** add `min-w-0` to grid and flex children holding truncating Vietnamese names or addresses so `390px` viewports stay overflow-free.
- **Do** give every interactive control below `sm` a `44px` minimum height (`min-h-11` / `h-11`).
- **Do** reuse `Badge`, `StatusPill`, `EmptyState`, `Field`, `Select`, `Modal`, `Toast`, `StatStrip`, `BookingPlate`, `StatusMark`, `DayStrip`, `TimePicker`, `QuantityInput`, and `buttonClass()` before creating new primitives.

### Don't:
- **Don't** add dark mode or restore the former navy/ultramarine/salmon `Matchday Ticket` tokens or `guilloche` pattern.
- **Don't** place kickers or eyebrows above headings, or force serif headings to uppercase.
- **Don't** hardcode hex values or raw Tailwind colors in TSX.
- **Don't** use drop shadows or hover lifts on resting plates, cards, inputs, or buttons.
- **Don't** add decorative rotated rubber stamps (`ISSUED` / `VOID`); use `StatusMark` and clean vermilion strikethroughs for cancelled/no-show plates.
- **Don't** repeat the offline demo badge inside tab headers when the Guide-Words bar already displays `DEMO MODE · SAMPLE DATA`.
- **Don't** add icons to header nav tabs or `Book` buttons.

## Checking UI work

Run through this list with `npm run dev` open at 1440×900 (the main target) and 390×844, in offline demo mode and, when SQL Server is running, in live mode.

- **Tokens only.** This finds hard-coded hex values and raw Tailwind palette colors in TSX; it must print nothing:
  `grep -rnE "#[0-9a-fA-F]{3}\b|#[0-9a-fA-F]{6}\b|(bg|text|border|ring|fill|stroke)-(gray|slate|zinc|neutral|stone|red|green|blue|amber|emerald|yellow|orange)-[0-9]" src --include=*.tsx`
- **Colour Quarantine.** Header, guide-words bar, tabs, shoulder filters and resting buttons are monochrome; green, amber and vermilion appear only where the Colors section allows.
- **Contrast.** Body text and status text reach 4.5:1 against their background, large serif headings 3:1. Struck (cancelled, no-show) plates keep full-contrast text.
- **Touch and focus.** Every control is at least 44px tall below `sm`, and keyboard focus shows the `2px ink` outline.
- **No overflow at 390px.** Long Vietnamese names and addresses truncate or wrap; the page never scrolls sideways.
- **Numbers.** Money, times, counts and `BK-xxxx` serials are tabular; prices in live mode come from the server's `price_per_hour`.
- **States.** Loading, empty, error and fully-booked states are covered, not only the happy path.
- **Then** `npm run test`, `npm run lint` and `npm run build`.
