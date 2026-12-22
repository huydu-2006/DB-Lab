import { describe, expect, it } from 'vitest'
import type { ApiBooking, ApiMaintenance } from './api'
import { pitches } from './data'
import {
  applyOfflineCreateWalkIn,
  getWalkInSlotStates,
  isRunningSlot,
  isWalkInBooking,
  matchesAdminBookingQuery,
  validateWalkInDraft,
  walkInRowsToBlockingBookings,
} from './desk'
import type { Pitch } from './types'

const TODAY = '2026-12-22'
const TOMORROW = '2026-12-23'
const court1 = pitches.find((pitch) => pitch.id === 1) as Pitch

function makeRow(overrides: Partial<ApiBooking> = {}): ApiBooking {
  return {
    booking_id: 3001,
    user_id: 0,
    user_name: 'Anh Nam',
    walk_in_name: 'Anh Nam',
    walk_in_phone: '0911 222 333',
    field_id: 1,
    field_name: 'BK-88 Arena – Court 1',
    booking_date: TODAY,
    start_time: '17:00',
    end_time: '18:00',
    status: 'CONFIRMED',
    pitch_amount: 322_000,
    service_amount: 0,
    total_amount: 322_000,
    paid_amount: 0,
    services: [],
    ...overrides,
  }
}

describe('isWalkInBooking', () => {
  it('detects walk-in rows by walk_in_name', () => {
    expect(isWalkInBooking(makeRow())).toBe(true)
    expect(isWalkInBooking(makeRow({ walk_in_name: null }))).toBe(false)
    expect(isWalkInBooking(makeRow({ walk_in_name: '   ' }))).toBe(false)
  })
})

describe('matchesAdminBookingQuery', () => {
  const row = makeRow()

  it('matches guest name, phone (formatted or digits), serial, pitch, and date', () => {
    expect(matchesAdminBookingQuery(row, '')).toBe(true)
    expect(matchesAdminBookingQuery(row, 'anh nam')).toBe(true)
    expect(matchesAdminBookingQuery(row, '0911222333')).toBe(true)
    expect(matchesAdminBookingQuery(row, '0911 222')).toBe(true)
    expect(matchesAdminBookingQuery(row, 'BK-3001')).toBe(true)
    expect(matchesAdminBookingQuery(row, '3001')).toBe(true)
    expect(matchesAdminBookingQuery(row, 'Court 1')).toBe(true)
    expect(matchesAdminBookingQuery(row, '22 Dec')).toBe(true)
    expect(matchesAdminBookingQuery(row, '2026-12-22')).toBe(true)
  })

  it('rejects non-matching queries', () => {
    expect(matchesAdminBookingQuery(row, 'Court 5')).toBe(false)
    expect(matchesAdminBookingQuery(row, '0988777666')).toBe(false)
    expect(matchesAdminBookingQuery(row, 'BK-9999')).toBe(false)
  })
})

describe('getWalkInSlotStates & isRunningSlot', () => {
  it('keeps the currently running slot free for walk-ins while hiding finished ones', () => {
    // At 17:15 (17.25), 16:00–17:00 is past, 17:00–18:00 is running & free!
    const slots = getWalkInSlotStates(court1, TODAY, [], [], 17.25, TODAY, [])
    const byStart = new Map(slots.map((slot) => [slot.start, slot]))
    expect(byStart.get('16:00')?.state).toBe('past')
    expect(byStart.get('17:00')?.state).toBe('free')
    expect(isRunningSlot(byStart.get('17:00')!, TODAY, TODAY, 17.25)).toBe(true)
    expect(isRunningSlot(byStart.get('18:00')!, TODAY, TODAY, 17.25)).toBe(false)
  })

  it('marks active walk-ins as taken and ignores cancelled/no-show walk-ins', () => {
    const active = makeRow({ start_time: '15:00', end_time: '16:00', status: 'CONFIRMED' })
    const cancelled = makeRow({
      booking_id: 3002,
      start_time: '16:00',
      end_time: '17:00',
      status: 'CANCELLED',
    })
    const slots = getWalkInSlotStates(court1, TODAY, [], [active, cancelled], 10, TODAY, [])
    const byStart = new Map(slots.map((slot) => [slot.start, slot.state]))
    expect(byStart.get('15:00')).toBe('taken')
    expect(byStart.get('16:00')).toBe('free')
    expect(walkInRowsToBlockingBookings([active, cancelled])).toHaveLength(1)
  })

  it('marks maintenance slots separately with their reason', () => {
    const maint: ApiMaintenance[] = [
      {
        id: 1,
        field_id: 1,
        field_name: court1.name,
        start_datetime: `${TOMORROW}T14:00:00`,
        end_datetime: `${TOMORROW}T15:00:00`,
        description: 'Floodlight check',
        cost: 0,
      },
    ]
    const slots = getWalkInSlotStates(court1, TOMORROW, [], [], 10, TODAY, [], maint)
    const slot = slots.find((item) => item.start === '14:00')
    expect(slot?.state).toBe('maintenance')
    expect(slot?.reason).toBe('Floodlight check')
  })
})

describe('validateWalkInDraft', () => {
  it('trims guest name and normalizes empty phone to null', () => {
    expect(
      validateWalkInDraft({
        fieldId: 1,
        bookingDate: TODAY,
        startTime: '17:00',
        durationHours: 2,
        guestName: '  Anh Nam  ',
        guestPhone: '   ',
        today: TODAY,
      }),
    ).toEqual({
      field_id: 1,
      booking_date: TODAY,
      start_time: '17:00',
      duration_minutes: 120,
      walk_in: { name: 'Anh Nam', phone: null },
    })
  })

  it('accepts whole hours only', () => {
    for (const durationHours of [0.5, 1.5, 4]) {
      expect(
        validateWalkInDraft({
          fieldId: 1,
          bookingDate: TODAY,
          startTime: '17:00',
          durationHours,
          guestName: 'Anh Nam',
          guestPhone: '',
          today: TODAY,
        }),
      ).toEqual({ error: 'Choose 1h, 2h or 3h.' })
    }
  })

  it('rejects blank guest names, past dates, dates past 14 days, and missing start times', () => {
    expect(
      'error' in
        validateWalkInDraft({
          fieldId: 1,
          bookingDate: TODAY,
          startTime: '17:00',
          durationHours: 1,
          guestName: '  ',
          guestPhone: '',
          today: TODAY,
        }),
    ).toBe(true)

    expect(
      'error' in
        validateWalkInDraft({
          fieldId: 1,
          bookingDate: '2026-12-21',
          startTime: '17:00',
          durationHours: 1,
          guestName: 'Anh Nam',
          guestPhone: '',
          today: TODAY,
        }),
    ).toBe(true)

    expect(
      'error' in
        validateWalkInDraft({
          fieldId: 1,
          bookingDate: '2027-01-10',
          startTime: '17:00',
          durationHours: 1,
          guestName: 'Anh Nam',
          guestPhone: '',
          today: TODAY,
        }),
    ).toBe(true)

    expect(
      'error' in
        validateWalkInDraft({
          fieldId: 1,
          bookingDate: TODAY,
          startTime: null,
          durationHours: 1,
          guestName: 'Anh Nam',
          guestPhone: '',
          today: TODAY,
        }),
    ).toBe(true)
  })
})

describe('applyOfflineCreateWalkIn', () => {
  it('creates an immediately confirmed walk-in with BK-3001+ serial and blocks overlapping retries', () => {
    const validated = validateWalkInDraft({
      fieldId: court1.id,
      bookingDate: TODAY,
      startTime: '17:00',
      durationHours: 1,
      guestName: 'Anh Nam',
      guestPhone: '0911222333',
      today: TODAY,
    })
    if ('error' in validated) throw new Error(validated.error)

    // At 17:15, 17:00 is the running slot — allowed for walk-in!
    const created = applyOfflineCreateWalkIn({
      pitch: court1,
      payload: validated,
      bookings: [],
      existingWalkIns: [],
      nowHour: 17.25,
      today: TODAY,
      maintenanceWindows: [],
    })

    expect(created).toMatchObject({
      booking_id: 3001,
      status: 'CONFIRMED',
      user_name: 'Anh Nam',
      walk_in_name: 'Anh Nam',
      walk_in_phone: '0911222333',
      start_time: '17:00',
      end_time: '18:00',
      total_amount: 322_000,
      paid_amount: 0,
    })

    // Second booking overlapping the same slot fails with Slot conflict.
    expect(() =>
      applyOfflineCreateWalkIn({
        pitch: court1,
        payload: validated,
        bookings: [],
        existingWalkIns: [created],
        nowHour: 17.25,
        today: TODAY,
        maintenanceWindows: [],
      }),
    ).toThrow(/Slot conflict/)
  })
})
