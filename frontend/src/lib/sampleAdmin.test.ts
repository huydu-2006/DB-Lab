import { describe, expect, it } from 'vitest'
import { pitches } from './data'
import { toDecimalHours } from './format'
import { sampleAdminBookings, samplePeriodReport, sampleReport, slotRuns } from './sampleAdmin'
import type { Booking } from './types'

const TODAY = '2026-11-07'

describe('slotRuns', () => {
  it('merges contiguous starts and splits at gaps', () => {
    expect(slotRuns(['18:30', '18:00', '18:15', '21:00'])).toEqual([
      { start: '18:00', end: '18:45', slots: ['18:00', '18:15', '18:30'] },
      { start: '21:00', end: '21:15', slots: ['21:00'] },
    ])
  })
})

describe('sampleAdminBookings', () => {
  const demoBooking: Booking = {
    id: 'BK-DEMO',
    pitchId: 1,
    pitchName: 'BK-88 Arena – Court 1',
    address: '88 Phan Đăng Lưu',
    date: TODAY,
    startTime: '09:00',
    endTime: '10:00',
    durationHours: 1,
    pricePerHour: 280_000,
    total: 280_000,
    createdAt: '2026-11-07T00:00:00.000Z',
  }

  it('turns taken slots into bookings priced like the slot grid', () => {
    const rows = sampleAdminBookings(pitches, [], TODAY, 10)
    const court1 = rows.find((row) => row.field_id === 1)
    // Court 1 has 18:00–20:00 taken: two prime hours at 322k.
    expect(court1).toMatchObject({ start_time: '18:00', end_time: '20:00', status: 'CONFIRMED' })
    expect(court1?.total_amount).toBe(2 * 322_000)
    expect(court1?.paid_amount).toBe(Math.round(court1!.total_amount * 0.3))
  })

  it('splits a fully booked day into games of at most 2 hours', () => {
    const rows = sampleAdminBookings(pitches, [], TODAY, 10)
    const hours = rows.map(
      (row) => toDecimalHours(row.end_time) - toDecimalHours(row.start_time),
    )
    expect(Math.max(...hours)).toBeLessThanOrEqual(2)
  })

  it('settles finished games: completed and paid, the odd no-show keeping its deposit', () => {
    const rows = sampleAdminBookings(pitches, [], TODAY, 23.5)
    expect(rows.every((row) => row.status === 'COMPLETED' || row.status === 'NO_SHOW')).toBe(true)
    expect(rows.some((row) => row.status === 'NO_SHOW')).toBe(true)
    for (const row of rows) {
      const settled = row.status === 'COMPLETED' ? row.total_amount : Math.round(row.total_amount * 0.3)
      expect(row.paid_amount).toBe(settled)
    }
  })

  it('builds a future day of confirmed and pending games for that date', () => {
    const rows = sampleAdminBookings(pitches, [], '2026-11-09', 23.5, TODAY)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.booking_date === '2026-11-09')).toBe(true)
    expect(new Set(rows.map((row) => row.status))).toEqual(new Set(['CONFIRMED', 'PENDING']))
  })

  it('adds the demo user bookings unpaid', () => {
    const rows = sampleAdminBookings(pitches, [demoBooking], TODAY, 10)
    const mine = rows.at(-1)
    expect(mine).toMatchObject({ user_name: 'You (demo account)', paid_amount: 0, total_amount: 280_000 })
  })

  it('keeps the serial printed on the user ticket, clear of the sample rows', () => {
    const rows = sampleAdminBookings(pitches, [{ ...demoBooking, id: 'BK-1001' }], TODAY, 10)
    expect(rows.at(-1)?.booking_id).toBe(1001)
    expect(rows.filter((row) => row.booking_id === 1001)).toHaveLength(1)
  })

  it('preserves extras and separates pitch_amount from service_amount on demo bookings', () => {
    const withExtras: Booking = {
      ...demoBooking,
      id: 'BK-1002',
      pitchAmount: 280_000,
      total: 380_000,
      services: [
        { serviceId: 2, name: 'Ball Rental', unit: 'MATCH', unitPrice: 50_000, quantity: 2, subtotal: 100_000 },
      ],
    }
    const rows = sampleAdminBookings(pitches, [withExtras], TODAY, 10)
    expect(rows.at(-1)).toMatchObject({
      booking_id: 1002,
      pitch_amount: 280_000,
      service_amount: 100_000,
      total_amount: 380_000,
    })
    expect(rows.at(-1)?.services).toHaveLength(1)
  })

  it('generates settled historical rows for past dates', () => {
    const rows = sampleAdminBookings(pitches, [], '2026-11-05', 10, TODAY)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.booking_date === '2026-11-05')).toBe(true)
    expect(rows.every((row) => row.status === 'COMPLETED' || row.status === 'NO_SHOW')).toBe(true)
  })

  it('includes walk-in rows on the admin schedule and excludes them from top_customers', () => {
    const walkIn = {
      booking_id: 3001,
      user_id: 0,
      user_name: 'Anh Nam',
      walk_in_name: 'Anh Nam',
      walk_in_phone: '0911222333',
      field_id: 1,
      field_name: 'BK-88 Arena – Court 1',
      booking_date: TODAY,
      start_time: '15:00',
      end_time: '16:00',
      status: 'CONFIRMED',
      pitch_amount: 280_000,
      service_amount: 0,
      total_amount: 280_000,
      paid_amount: 280_000,
      services: [],
    }
    const rows = sampleAdminBookings(pitches, [], TODAY, 10, TODAY, [walkIn])
    expect(rows.some((row) => row.booking_id === 3001 && row.walk_in_name === 'Anh Nam')).toBe(true)

    const report = sampleReport(rows, pitches, TODAY)
    expect(report.top_customers.some((c) => c.full_name === 'Anh Nam')).toBe(false)
    const period = samplePeriodReport(rows, pitches, TODAY, 7)
    expect(period.top_customers.some((c) => c.full_name === 'Anh Nam')).toBe(false)
  })
})

describe('sampleReport', () => {
  it('sums paid amounts and excludes cancelled bookings', () => {
    const rows = sampleAdminBookings(pitches, [], TODAY, 23.5)
    const paid = rows.reduce((sum, row) => sum + row.paid_amount, 0)
    expect(sampleReport(rows, pitches, TODAY).total_revenue).toBe(paid)

    const [first, ...rest] = rows
    const withCancel = [{ ...first, status: 'CANCELLED' }, ...rest]
    const report = sampleReport(withCancel, pitches, TODAY)
    expect(report.total_revenue).toBe(paid - first.paid_amount)
    expect(report.status_counts.CANCELLED).toBe(1)
  })
})

describe('samplePeriodReport', () => {
  it('reconciles daily revenue sums and utilization across 7, 30, and 90-day windows', () => {
    const anchorRows = sampleAdminBookings(pitches, [], TODAY, 15)
    const r7 = samplePeriodReport(anchorRows, pitches, TODAY, 7)
    const r30 = samplePeriodReport(anchorRows, pitches, TODAY, 30)
    const r90 = samplePeriodReport(anchorRows, pitches, TODAY, 90)

    expect(r7.from_date).toBe('2026-11-01')
    expect(r7.to_date).toBe(TODAY)
    expect(r30.from_date).toBe('2026-10-09')
    expect(r90.from_date).toBe('2026-08-10')

    for (const report of [r7, r30, r90]) {
      const sumDays = report.revenue_by_day.reduce((sum, entry) => sum + entry.revenue, 0)
      const sumFields = report.revenue_by_field.reduce((sum, entry) => sum + entry.revenue, 0)
      expect(report.total_revenue).toBe(sumDays)
      expect(report.total_revenue).toBe(sumFields)
      expect(report.utilization.length).toBeGreaterThan(0)
      for (const court of report.utilization) {
        expect(court.avg_utilization_pct).toBeGreaterThan(0)
        expect(court.avg_utilization_pct).toBeLessThanOrEqual(100)
        expect(court.booked_hours).toBeGreaterThan(0)
      }
    }
    // Idle days and idle courts count as 0%, as in GET /api/reports/revenue.
    const [court] = pitches
    const quiet = samplePeriodReport([], [{ ...court, takenSlots: [] }], TODAY, 7)
    expect(quiet.utilization).toEqual([
      { field_id: court.id, name: court.name, avg_utilization_pct: 0, booked_hours: 0 },
    ])
    expect(r90.total_revenue).toBeGreaterThan(r30.total_revenue)
    expect(r30.total_revenue).toBeGreaterThan(r7.total_revenue)
  })

  it('reflects live offline payment mutations on the anchor date immediately', () => {
    const anchorRows = sampleAdminBookings(pitches, [], TODAY, 10)
    const before = samplePeriodReport(anchorRows, pitches, TODAY, 7)
    const boosted = anchorRows.map((row, index) =>
      index === 0 ? { ...row, paid_amount: row.paid_amount + 200_000 } : row,
    )
    const after = samplePeriodReport(boosted, pitches, TODAY, 7)
    expect(after.total_revenue - before.total_revenue).toBe(200_000)
  })
})
