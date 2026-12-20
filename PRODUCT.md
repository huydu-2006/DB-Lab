# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

There are three roles. All of them use the app mainly on a **computer**. Mobile only needs to work; it is not a priority.

- **Customer (CUSTOMER):** a player or team captain in Ho Chi Minh City. They compare pitches, see free times by date, book a slot, add services (ball, bibs, water, referee), pay a deposit and keep track of their bookings.
- **Staff (STAFF):** a receptionist or pitch coordinator at the front desk. They look at the day's schedule and change booking statuses: check-in, completed, no-show.
- **Administrator (ADMIN):** the owner or manager of the venue. They look at revenue and at the pitches and customers that bring in the most, and manage booking statuses.

The app is judged in **two equally important contexts**:

- **Grading for the Database Lab course:** the demo must run smoothly, and the database design must be visible through the product: the trigger that blocks overlapping bookings, transactions, analytical reports.
- **As a real product** for a football venue.

## Product Purpose

BK-88 Stadium is a web app for booking and managing 5-, 7- and 11-a-side football pitches. It replaces holding a pitch by phone or text message with an accurate availability schedule: customers book for themselves, and the venue manages bookings, payments and revenue in one place.

Success means:

- a customer can book a slot in a few steps and is never double-booked;
- staff can see at a glance who is playing on which pitch today and whether they have paid a deposit;
- the owner can see revenue and occupancy;
- the lecturer can clearly see the database concepts at work in a real flow.

## Positioning

**Never double-booked.** The database guarantees this: an overlap trigger (`THROW 50001`) and `UPDLOCK, HOLDLOCK` locks inside the transaction, so the frontend does not have to check for itself. There is currently one gap, when a cancelled booking is restored; see "Known issues" in [CURRENT.md](CURRENT.md). Prices are also computed by the server from `PRICING_RULES` (prime time from 17:00, weekend prices different from weekdays), and an amount sent by the client is never used.

## Operating Context

- Slots are on a 30-minute grid. Pitches open from about 06:00 to 23:00. "Today" follows `Asia/Ho_Chi_Minh` time.
- Booking lifecycle: `PENDING` → `CONFIRMED` → `COMPLETED`, or `CANCELLED` / `NO_SHOW`.
- Payments are only recorded; they do not go through a payment gateway. A customer can pay a 30% deposit first and the rest later. Methods: `CASH`, `BANK_TRANSFER`, `E_WALLET`, `CARD`.
- Pitch addresses open through a Google Maps link.
- The app runs in two modes: the live API when signed in, and offline sample data (`frontend/src/lib/data.ts`) when there is no backend. Both must work, because the demo may have to use offline mode.

## Capabilities and Constraints

**Built:**

- Sign-in: dev-fallback; Clerk is not switched on yet.
- Browsing pitches, with filters for price and for pitches that still have free slots.
- Free times by date.
- Booking a pitch with services and a deposit.
- The "My bookings" list, and cancelling a booking.
- The admin tab: a booking table with status changes (STAFF/ADMIN), and a revenue report, top pitches and top customers (ADMIN only).

**In the spec but not in the UI yet:** weekly recurring bookings, creating and editing pitches and prices, maintenance schedules, staff management, promotions, an occupancy heatmap, invoices and receipts.

**Constraints:**

- The stack is final: React 19, TypeScript, Tailwind v4, FastAPI, SQL Server.
- There is no router. `Dashboard.tsx` holds most of the state.
- Light theme only.
- UI text stays in **English**. Pitch names, addresses and VND amounts (`₫`) keep their Vietnamese form.

## Brand Commitments

- Product name: **BK-88 Stadium**. BK-88's own two pitches are named "BK-88 Arena – Court N"; the others keep their own names, for example "Sân Tao Đàn".
- There is a logo (`frontend/src/Logo.tsx`) and a favicon (`frontend/public/favicon.svg`).
- UI text is short and direct, for example "Never double-booked."

## Evidence on Hand

- The project's real seed data (`backend/sql/02_seed.sql`): 8 pitches with GPS coordinates, 112 pricing rules, 4 services, 4 sample accounts and a few sample bookings.
- The ratings (`rating`) and review counts in `data.ts` are **sample data, not real reviews**. Do not present them as customer endorsements.
- There are currently **no** testimonials, real pitch photos, real customers or real business figures. Do not make any up.

## Product Principles

1. **Certainty is the product.** A slot shown as free must be bookable. When a booking is refused, say exactly why: the time is taken, the pitch is under maintenance, or the time is off the slot grid.
2. **Transparent prices.** Always show where a price comes from (prime time, weekend, extra services, deposit) before the user confirms.
3. **Each role sees its own work.** Customers see what they need to book, staff see what they need to run the day, and admins see what they need to make decisions.
4. **It can be demonstrated in any conditions.** Offline mode and live mode must both be complete, and a connection error must be reported clearly instead of breaking the screen.
5. **The database must be visible.** The constraints and reports behind the app should show up as a clear experience for the user, not stay hidden.
