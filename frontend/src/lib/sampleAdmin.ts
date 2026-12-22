import { SLOT_MINUTES, sampleTakenSlots, slotPrice } from './booking'
import { addDays, endTimeOf, toDecimalHours } from './format'
import type { ApiBooking, ApiReport } from './api'
import type { Booking, Pitch } from './types'

// Offline stand-in for the admin API, so the demo can show the booking
// lifecycle and the revenue report without SQL Server. The UI labels all of it
// as sample data.

// Invented teams; the admin page labels every row here as sample data.
const SAMPLE_TEAMS = ['FC Bình Thạnh', 'Sài Gòn Old Boys', 'Kỹ sư Bách Khoa', 'Hội đá thứ Năm']
const DEMO_USER_ID = 1
const DEMO_USER_NAME = 'You (demo account)'
const MAX_GAME_SLOTS = 120 / SLOT_MINUTES

/** Groups sorted "HH:MM" slot starts into contiguous [start, end) runs. */
export function slotRuns(starts: string[]): { start: string; end: string; slots: string[] }[] {
  const sorted = [...starts].sort()
  const runs: { start: string; end: string; slots: string[] }[] = []
  for (const start of sorted) {
    const last = runs[runs.length - 1]
    if (last && last.end === start) {
      last.slots.push(start)
      last.end = endTimeOf(start, SLOT_MINUTES / 60)
    } else {
      runs.push({ start, end: endTimeOf(start, SLOT_MINUTES / 60), slots: [start] })
    }
  }
  return runs
}

function pitchAmount(pitch: Pitch, slots: string[]): number {
  return slots.reduce(
    (sum, start) => sum + Math.round(slotPrice(pitch, start) * (SLOT_MINUTES / 60)),
    0,
  )
}

/**
 * Today's taken slots on the sample pitches become bookings for sample teams;
 * the demo user's own offline bookings are added on top.
 */
export function sampleAdminBookings(
  pitches: Pitch[],
  bookings: Booking[],
  date: string,
  nowHour: number,
  today = date,
  walkIns: readonly ApiBooking[] = [],
): ApiBooking[] {
  const rows: ApiBooking[] = []
  let teamIndex = 0
  for (const pitch of pitches) {
    // A fully booked day is one long run; split it into games of up to 2 hours.
    const games = slotRuns(sampleTakenSlots(pitch, date, today)).flatMap((run) =>
      Array.from({ length: Math.ceil(run.slots.length / MAX_GAME_SLOTS) }, (_, index) => {
        const slots = run.slots.slice(index * MAX_GAME_SLOTS, (index + 1) * MAX_GAME_SLOTS)
        return {
          start: slots[0],
          end: endTimeOf(slots[slots.length - 1], SLOT_MINUTES / 60),
          slots,
        }
      }),
    )
    for (const run of games) {
      const amount = pitchAmount(pitch, run.slots)
      const finished = date < today || (date === today && toDecimalHours(run.end) <= nowHour)
      const pending = !finished && teamIndex % 3 === 2
      // One finished game in six is a no-show: the team forfeits its 30% deposit.
      const noShow = finished && teamIndex % 6 === 5
      const team = teamIndex % SAMPLE_TEAMS.length
      const pendingDeposit = pending && teamIndex % 2 === 0 ? Math.round(amount * 0.3) : 0
      rows.push({
        // Kept clear of the BK-1001… serials the offline demo issues to the user.
        booking_id: 2000 + rows.length,
        user_id: 900 + team,
        user_name: SAMPLE_TEAMS[team],
        field_id: pitch.id,
        field_name: pitch.name,
        booking_date: date,
        start_time: run.start,
        end_time: run.end,
        status: noShow ? 'NO_SHOW' : finished ? 'COMPLETED' : pending ? 'PENDING' : 'CONFIRMED',
        pitch_amount: amount,
        service_amount: 0,
        total_amount: amount,
        // Completed games are settled; confirmed ones and no-shows carry a 30% deposit.
        paid_amount:
          finished && !noShow ? amount : pending ? 0 : Math.round(amount * 0.3),
        pending_deposit_amount: pendingDeposit,
        pending_deposit_method: pendingDeposit > 0 ? 'BANK_TRANSFER' : null,
        services: [],
      })
      teamIndex += 1
    }
  }
  for (const booking of bookings) {
    const services = (booking.services ?? []).map((line, index) => ({
      id: index + 1,
      service_id: line.serviceId ?? index + 1,
      name: line.name,
      unit: line.unit ?? 'ITEM',
      quantity: line.quantity,
      unit_price: line.unitPrice ?? Math.round(line.subtotal / Math.max(line.quantity, 1)),
      subtotal: line.subtotal,
    }))
    const serviceAmount = services.reduce((sum, line) => sum + line.subtotal, 0)
    const pitchAmount = booking.pitchAmount ?? Math.max(0, booking.total - serviceAmount)
    rows.push({
      // The desk sees the same serial that is printed on the user's ticket.
      booking_id: Number(booking.id.slice(3)) || 5000 + rows.length,
      user_id: DEMO_USER_ID,
      user_name: DEMO_USER_NAME,
      field_id: booking.pitchId,
      field_name: booking.pitchName,
      booking_date: booking.date,
      start_time: booking.startTime,
      end_time: booking.endTime,
      status: booking.status ?? 'CONFIRMED',
      pitch_amount: pitchAmount,
      service_amount: serviceAmount,
      total_amount: pitchAmount + serviceAmount,
      paid_amount: booking.paidAmount ?? 0,
      pending_deposit_amount: booking.pendingDepositAmount ?? 0,
      pending_deposit_method: booking.pendingDepositMethod ?? null,
      services,
    })
  }
  for (const walkIn of walkIns) {
    rows.push({
      ...walkIn,
      services: walkIn.services.map((line) => ({ ...line })),
    })
  }
  return rows
}

/** Revenue report computed from sample rows, shaped like GET /api/reports/revenue. */
export function sampleReport(rows: ApiBooking[], pitches: Pitch[], today: string): ApiReport {
  const counted = rows.filter((row) => row.status !== 'CANCELLED')
  const totalRevenue = counted.reduce((sum, row) => sum + row.paid_amount, 0)

  const byField = new Map<number, { revenue: number; paid: number; hours: number }>()
  for (const row of counted) {
    const entry = byField.get(row.field_id) ?? { revenue: 0, paid: 0, hours: 0 }
    entry.revenue += row.paid_amount
    if (row.paid_amount > 0) entry.paid += 1
    if (row.booking_date === today) {
      entry.hours += toDecimalHours(row.end_time) - toDecimalHours(row.start_time)
    }
    byField.set(row.field_id, entry)
  }

  const byCustomer = new Map<number, ApiReport['top_customers'][number]>()
  for (const row of rows) {
    if (row.walk_in_name) continue
    const entry = byCustomer.get(row.user_id) ?? {
      user_id: row.user_id,
      full_name: row.user_name,
      total_bookings: 0,
      lifetime_value: 0,
      cancellations: 0,
      no_shows: 0,
    }
    entry.total_bookings += 1
    if (row.status === 'CANCELLED') entry.cancellations += 1
    else entry.lifetime_value += row.paid_amount
    if (row.status === 'NO_SHOW') entry.no_shows += 1
    byCustomer.set(row.user_id, entry)
  }

  const statusCounts: Record<string, number> = {}
  for (const row of rows) statusCounts[row.status] = (statusCounts[row.status] ?? 0) + 1

  return {
    from_date: today,
    to_date: today,
    total_revenue: totalRevenue,
    revenue_by_day: [{ date: today, revenue: totalRevenue }],
    revenue_by_field: pitches
      .map((pitch) => ({
        field_id: pitch.id,
        name: pitch.name,
        field_type: pitch.type,
        revenue: byField.get(pitch.id)?.revenue ?? 0,
        paid_bookings: byField.get(pitch.id)?.paid ?? 0,
      }))
      .filter((field) => field.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue),
    utilization: pitches.map((pitch) => {
      const open = toDecimalHours(pitch.closeAt) - toDecimalHours(pitch.openAt)
      const hours = byField.get(pitch.id)?.hours ?? 0
      return {
        field_id: pitch.id,
        name: pitch.name,
        avg_utilization_pct: open > 0 ? Math.round((hours / open) * 100) : 0,
        booked_hours: hours,
      }
    }),
    top_customers: [...byCustomer.values()]
      .sort((a, b) => b.lifetime_value - a.lifetime_value)
      .slice(0, 5),
    status_counts: statusCounts,
  }
}

/**
 * Multi-day offline stand-in for GET /api/reports/revenue?days=7|30|90.
 * Synthesizes deterministic historical days from the sample pitch schedules
 * while keeping `anchorDate` driven by the live-mutated `anchorRows` so status
 * and payment updates in offline mode immediately update the report.
 */
export function samplePeriodReport(
  anchorRows: ApiBooking[],
  pitches: Pitch[],
  anchorDate: string,
  days: number,
): ApiReport {
  const span = Math.max(1, Math.floor(days))
  const fromDate = addDays(anchorDate, -(span - 1))
  const pitchOpenHours = new Map(
    pitches.map((pitch) => [
      pitch.id,
      Math.max(0.5, toDecimalHours(pitch.closeAt) - toDecimalHours(pitch.openAt)),
    ]),
  )

  const revenueByDay: { date: string; revenue: number }[] = []
  const byField = new Map<number, { revenue: number; paid: number }>()
  const utilByField = new Map<number, { pctSum: number; activeDays: number; bookedHours: number }>()
  const byCustomer = new Map<number, ApiReport['top_customers'][number]>()
  const statusCounts: Record<string, number> = {}
  let totalRevenue = 0

  for (let offset = span - 1; offset >= 0; offset -= 1) {
    const day = addDays(anchorDate, -offset)
    const dayRows =
      day === anchorDate
        ? anchorRows.filter((row) => row.booking_date === anchorDate)
        : sampleAdminBookings(pitches, [], day, 23.5, anchorDate)

    // Deterministic day-of-week demand multiplier for historical days so charts show realistic ebb/flow.
    const [year, month, dayNum] = day.split('-').map(Number)
    const dayOfWeek = new Date(year, month - 1, dayNum).getDay()
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
    const dayHoursByField = new Map<number, number>()
    let dayRevenue = 0

    for (const row of dayRows) {
      statusCounts[row.status] = (statusCounts[row.status] ?? 0) + 1

      // Mirror vw_customer_stats (excludes walk-in guests without an account).
      if (!row.walk_in_name) {
        const customer = byCustomer.get(row.user_id) ?? {
          user_id: row.user_id,
          full_name: row.user_name,
          total_bookings: 0,
          lifetime_value: 0,
          cancellations: 0,
          no_shows: 0,
        }
        customer.total_bookings += 1
        if (row.status === 'CANCELLED') customer.cancellations += 1
        else customer.lifetime_value += row.paid_amount
        if (row.status === 'NO_SHOW') customer.no_shows += 1
        byCustomer.set(row.user_id, customer)
      }

      // Mirror vw_revenue_daily: settled inflows (excluding cancelled rows in sample data).
      if (row.status !== 'CANCELLED' && row.paid_amount > 0) {
        const adjusted =
          day === anchorDate
            ? row.paid_amount
            : Math.round(row.paid_amount * (isWeekend ? 1.15 : 0.85 + ((row.field_id + offset) % 4) * 0.08))
        dayRevenue += adjusted
        const fieldEntry = byField.get(row.field_id) ?? { revenue: 0, paid: 0 }
        fieldEntry.revenue += adjusted
        fieldEntry.paid += 1
        byField.set(row.field_id, fieldEntry)
      }

      // Mirror vw_field_utilization: CONFIRMED and COMPLETED bookings only.
      if (row.status === 'CONFIRMED' || row.status === 'COMPLETED') {
        const hours = Math.max(
          0,
          toDecimalHours(row.end_time.slice(0, 5)) - toDecimalHours(row.start_time.slice(0, 5)),
        )
        dayHoursByField.set(row.field_id, (dayHoursByField.get(row.field_id) ?? 0) + hours)
      }
    }

    if (dayRevenue !== 0) {
      revenueByDay.push({ date: day, revenue: dayRevenue })
      totalRevenue += dayRevenue
    }

    for (const [fieldId, hours] of dayHoursByField) {
      const openHours = pitchOpenHours.get(fieldId) ?? 16
      const pct = Math.min(100, (hours / openHours) * 100)
      const entry = utilByField.get(fieldId) ?? { pctSum: 0, activeDays: 0, bookedHours: 0 }
      entry.pctSum += pct
      entry.activeDays += 1
      entry.bookedHours += hours
      utilByField.set(fieldId, entry)
    }
  }

  return {
    from_date: fromDate,
    to_date: anchorDate,
    total_revenue: totalRevenue,
    revenue_by_day: revenueByDay,
    revenue_by_field: pitches
      .map((pitch) => ({
        field_id: pitch.id,
        name: pitch.name,
        field_type: pitch.type,
        revenue: byField.get(pitch.id)?.revenue ?? 0,
        paid_bookings: byField.get(pitch.id)?.paid ?? 0,
      }))
      .filter((field) => field.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue),
    utilization: pitches
      .map((pitch) => {
        const stats = utilByField.get(pitch.id)
        const avgPct =
          stats && stats.activeDays > 0
            ? Math.round((stats.pctSum / stats.activeDays) * 100) / 100
            : 0
        return {
          field_id: pitch.id,
          name: pitch.name,
          avg_utilization_pct: avgPct,
          booked_hours: Math.round((stats?.bookedHours ?? 0) * 10) / 10,
        }
      })
      .filter((entry) => entry.booked_hours > 0)
      .sort((a, b) => b.avg_utilization_pct - a.avg_utilization_pct),
    top_customers: [...byCustomer.values()]
      .sort((a, b) => b.lifetime_value - a.lifetime_value)
      .slice(0, 5),
    status_counts: statusCounts,
  }
}
