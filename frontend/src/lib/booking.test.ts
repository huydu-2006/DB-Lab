import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  DURATION_OPTIONS,
  PRIME_SURCHARGE,
  availableStarts,
  bookingDates,
  buildSlots,
  canCancelBooking,
  durationLimit,
  findConflict,
  freeSlotCount,
  getSlotStates,
  hasAvailability,
  isPast,
  longestFit,
  quickStartOptions,
  sampleTakenSlots,
  summarizeDay,
  summarizeDayRates,
  isPrimeTime,
  priceBooking,
  priceRanges,
  priceWindow,
  slotPrice,
} from './booking'
import type { SlotState } from './booking'
import { pitches } from './data'
import type { Booking, Pitch } from './types'

const TODAY = '2026-11-07'
const TOMORROW = '2026-11-08'

beforeAll(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 7, 10, 0, 0))
})

afterAll(() => {
  vi.useRealTimers()
})

const court1 = pitches.find((pitch) => pitch.id === 1) as Pitch
const court3 = pitches.find((pitch) => pitch.id === 3) as Pitch
const court5 = pitches.find((pitch) => pitch.id === 5) as Pitch

function booking(overrides: Partial<Booking> & Pick<Booking, 'pitchId' | 'startTime' | 'endTime'>): Booking {
  return {
    id: 'BK-TEST',
    pitchName: 'Test pitch',
    address: 'Test address',
    date: TODAY,
    durationHours: 1,
    pricePerHour: 280_000,
    total: 280_000,
    createdAt: '2026-11-07T00:00:00.000Z',
    ...overrides,
  }
}

describe('buildSlots', () => {
  it('covers every 30-minute start between opening and closing', () => {
    const slots = buildSlots(court1)
    expect(slots[0]).toBe('06:00')
    expect(slots.at(-1)).toBe('22:30')
    expect(slots).toHaveLength(34)
  })

  it('omits a final slot that would run past closing', () => {
    expect(buildSlots({ ...court1, openAt: '21:00', closeAt: '21:45' })).toEqual(['21:00'])
  })

  it('respects non-round opening hours', () => {
    const pitch: Pitch = { ...court1, openAt: '06:30', closeAt: '21:00' }
    const slots = buildSlots(pitch)
    expect(slots[0]).toBe('06:30')
    expect(slots.at(-1)).toBe('20:30')
    expect(slots).toHaveLength(29)
  })
})

describe('slotPrice', () => {
  it('charges the base rate before prime time', () => {
    expect(slotPrice(court1, '16:30')).toBe(280_000)
  })

  it('applies the prime-time surcharge from 17:00', () => {
    expect(isPrimeTime('16:30')).toBe(false)
    expect(isPrimeTime('17:00')).toBe(true)
    expect(slotPrice(court1, '17:00')).toBe(
      Math.round((280_000 * (1 + PRIME_SURCHARGE)) / 1000) * 1000,
    )
  })
})

describe('getSlotStates', () => {
  it('marks taken and past slots on today', () => {
    const slots = getSlotStates(court1, TODAY, [], 10)
    const byStart = new Map(slots.map((slot) => [slot.start, slot.state]))
    expect(byStart.get('09:00')).toBe('past')
    expect(byStart.get('10:00')).toBe('free')
    expect(byStart.get('18:00')).toBe('taken')
    expect(byStart.get('20:00')).toBe('free')
  })

  it('ignores today-only taken slots on other dates', () => {
    const slots = getSlotStates(court1, TOMORROW, [], 10)
    expect(slots.every((slot) => slot.state === 'free')).toBe(true)
  })

  it('layers app bookings over the pitch schedule', () => {
    const slots = getSlotStates(
      court1,
      TOMORROW,
      [booking({ pitchId: 1, date: TOMORROW, startTime: '20:00', endTime: '21:30' })],
      10,
    )
    const byStart = new Map(slots.map((slot) => [slot.start, slot.state]))
    expect(byStart.get('19:30')).toBe('free')
    expect(byStart.get('20:00')).toBe('taken')
    expect(byStart.get('20:30')).toBe('taken')
    expect(byStart.get('21:00')).toBe('taken')
    expect(byStart.get('21:30')).toBe('free')
  })

  it('ignores bookings on other pitches and dates', () => {
    const booked = booking({ pitchId: 2, startTime: '20:00', endTime: '21:00' })
    expect(freeSlotCount(court1, TOMORROW, [booked], 10)).toBe(34)
    expect(
      freeSlotCount(court1, TOMORROW, [{ ...booked, pitchId: 1, date: '2026-11-09' }], 10),
    ).toBe(34)
  })

  it('ignores cancelled and no-show bookings', () => {
    const cancelled = booking({ pitchId: 1, date: TOMORROW, startTime: '10:00', endTime: '11:00', status: 'CANCELLED' })
    const noShow = booking({ pitchId: 1, date: TOMORROW, startTime: '12:00', endTime: '13:00', status: 'NO_SHOW' })
    expect(freeSlotCount(court1, TOMORROW, [cancelled, noShow], 10)).toBe(34)
  })
})

describe('isPast', () => {
  it('only applies to today', () => {
    expect(isPast('09:00', TODAY, 10)).toBe(true)
    expect(isPast('10:00', TODAY, 10)).toBe(false)
    expect(isPast('09:00', TOMORROW, 10)).toBe(false)
  })
})

describe('findConflict', () => {
  it('accepts a free window', () => {
    expect(findConflict(court1, TOMORROW, '09:00', 2, [], 10)).toBeNull()
  })

  it('rejects a window that starts in the past', () => {
    expect(findConflict(court1, TODAY, '09:00', 1, [], 10)).toEqual({ kind: 'past' })
  })

  it('rejects a window that runs past closing time', () => {
    expect(findConflict(court1, TOMORROW, '22:00', 2, [], 10)).toEqual({
      kind: 'closing',
      start: '22:00',
    })
  })

  it('allows a window that ends exactly at closing time', () => {
    expect(findConflict(court1, TOMORROW, '22:00', 1, [], 10)).toBeNull()
  })

  it('reports the first taken slot inside the window', () => {
    expect(findConflict(court1, TODAY, '17:00', 2, [], 10)).toEqual({
      kind: 'taken',
      start: '18:00',
    })
  })

  it('reports a taken slot from an app booking', () => {
    const existing = booking({
      pitchId: 1,
      date: TOMORROW,
      startTime: '20:00',
      endTime: '21:00',
    })
    expect(findConflict(court1, TOMORROW, '19:00', 3, [existing], 10)).toEqual({
      kind: 'taken',
      start: '20:00',
    })
    expect(findConflict(court1, TOMORROW, '21:00', 1, [existing], 10)).toBeNull()
  })

  it('rejects every start on a fully booked pitch', () => {
    expect(hasAvailability(court5, TODAY, [], 10)).toBe(false)
    expect(availableStarts(court5, TODAY, 0.5, [], 10)).toEqual([])
  })
})

describe('availableStarts', () => {
  it('shrinks as the duration grows', () => {
    const short = availableStarts(court1, TODAY, 0.5, [], 10)
    const long = availableStarts(court1, TODAY, 3, [], 10)
    expect(long.length).toBeGreaterThan(0)
    expect(long.length).toBeLessThan(short.length)
    expect(long).not.toContain('17:00')
  })

  it('is empty for durations longer than the opening window', () => {
    expect(availableStarts(court1, TOMORROW, 24, [], 10)).toEqual([])
  })

  it('returns starts in chronological order', () => {
    const starts = availableStarts(court3, TODAY, 1, [], 10)
    expect([...starts].sort()).toEqual(starts)
  })
})

describe('priceBooking', () => {
  it('prices an off-peak window at the base rate', () => {
    const breakdown = priceBooking(court1, '09:00', 2)
    expect(breakdown).toMatchObject({
      standardHours: 2,
      primeHours: 0,
      standardSubtotal: 560_000,
      surcharge: 0,
      total: 560_000,
    })
  })

  it('splits a window that crosses into prime time', () => {
    const breakdown = priceBooking(court1, '16:00', 2)
    expect(breakdown.standardHours).toBe(1)
    expect(breakdown.primeHours).toBe(1)
    expect(breakdown.standardSubtotal).toBe(280_000)
    expect(breakdown.primeSubtotal).toBeGreaterThan(280_000)
    expect(breakdown.surcharge).toBe(breakdown.primeSubtotal - 280_000)
    expect(breakdown.total).toBe(breakdown.standardSubtotal + breakdown.primeSubtotal)
  })

  it('prices a fully prime window', () => {
    const breakdown = priceBooking(court1, '18:00', 1.5)
    expect(breakdown.standardHours).toBe(0)
    expect(breakdown.primeHours).toBe(1.5)
    expect(breakdown.total).toBe(breakdown.primeSubtotal)
  })

  it('matches the sum of the individual slot prices', () => {
    const start = '16:30'
    const duration = 2
    const slots = getSlotStates(court1, TOMORROW, [], 10)
    const index = slots.findIndex((slot) => slot.start === start)
    const expected = slots
      .slice(index, index + duration * 2)
      .reduce((sum, slot) => sum + slot.price / 2, 0)
    expect(priceBooking(court1, start, duration).total).toBe(expected)
  })

  it('handles half-hour durations', () => {
    const breakdown = priceBooking(court1, '09:00', 0.5)
    expect(breakdown.standardHours).toBe(0.5)
    expect(breakdown.total).toBe(140_000)
  })
})

describe('priceWindow', () => {
  const grid = () => getSlotStates(court1, TOMORROW, [], 10)

  it('charges each 30-minute slot half its hourly rate', () => {
    const quote = priceWindow(grid(), '09:00', 2)
    expect(quote?.total).toBe(560_000)
    expect(quote?.slots).toHaveLength(4)
  })

  it('agrees with priceBooking, so the quote and the saved total match', () => {
    for (const [start, duration] of [['09:00', 2], ['16:30', 2], ['18:00', 1.5]] as const) {
      expect(priceWindow(grid(), start, duration)?.total).toBe(
        priceBooking(court1, start, duration).total,
      )
    }
  })

  it('splits standard and prime hours across 17:00', () => {
    const quote = priceWindow(grid(), '16:30', 2)
    expect(quote?.standardHours).toBe(0.5)
    expect(quote?.primeHours).toBe(1.5)
    expect(quote?.standardSubtotal).toBe(140_000)
    expect(quote?.total).toBe((quote?.standardSubtotal ?? 0) + (quote?.primeSubtotal ?? 0))
  })

  it('returns null for windows that hit a taken slot or run past closing', () => {
    const taken = getSlotStates(court1, TOMORROW, [
      booking({ pitchId: 1, date: TOMORROW, startTime: '10:00', endTime: '11:00' }),
    ], 10)
    expect(priceWindow(taken, '09:30', 1)).toBeNull()
    expect(priceWindow(grid(), court1.closeAt === '23:00' ? '22:00' : '22:30', 2)).toBeNull()
    expect(priceWindow(grid(), '05:00', 1)).toBeNull()
  })
})

describe('priceRanges', () => {
  it('partitions pitches without overlap', () => {
    const low = pitches.filter((pitch) => priceRanges.low(pitch.pricePerHour))
    const mid = pitches.filter((pitch) => priceRanges.mid(pitch.pricePerHour))
    const high = pitches.filter((pitch) => priceRanges.high(pitch.pricePerHour))
    expect(low.length + mid.length + high.length).toBe(pitches.length)
  })

  it('treats the boundaries as inclusive for the mid range', () => {
    expect(priceRanges.mid(300_000)).toBe(true)
    expect(priceRanges.mid(500_000)).toBe(true)
    expect(priceRanges.low(300_000)).toBe(false)
    expect(priceRanges.high(500_000)).toBe(false)
  })
})

describe('bookingDates', () => {
  it('returns a fortnight starting today', () => {
    const dates = bookingDates(TODAY)
    expect(dates).toHaveLength(14)
    expect(dates[0]).toBe(TODAY)
    expect(dates[1]).toBe(TOMORROW)
    expect(dates.at(-1)).toBe('2026-11-20')
  })
})

describe('duration options', () => {
  it('are all multiples of the 30-minute slot', () => {
    for (const option of DURATION_OPTIONS) {
      expect((option * 60) % 30).toBe(0)
    }
  })
})

describe('summarizeDay', () => {
  it('counts free and evening hours from per-slot states', () => {
    // Court 1 runs 06:00-23:00: 34 slots, 12 of them from 17:00. 18:00 is taken.
    const states = buildSlots(court1).map((start): SlotState => (start === '18:00' ? 'taken' : 'free'))
    const day = summarizeDay(court1, states)
    expect(states).toHaveLength(34)
    expect(day.freeHours).toBe(16.5)
    expect(day.eveningFreeHours).toBe(5.5)
    expect(day.closed).toBe(false)
  })

  it('reports a pitch whose slots have all started as closed', () => {
    const states = buildSlots(court1).map((): SlotState => 'past')
    expect(summarizeDay(court1, states)).toEqual({
      freeHours: 0,
      eveningFreeHours: 0,
      maintenanceHours: 0,
      closed: true,
    })
    expect(summarizeDay(court1, []).closed).toBe(false)
  })
})

describe('sampleTakenSlots', () => {
  it('keeps the catalogue slots today and shifts them whole hours on other days', () => {
    expect(sampleTakenSlots(court1, TODAY, TODAY)).toEqual(court1.takenSlots)
    const tomorrow = sampleTakenSlots(court1, TOMORROW, TODAY)
    expect(tomorrow.length).toBeGreaterThan(0)
    const shifts = tomorrow.map(
      (start, index) => Number(start.slice(0, 2)) - Number(court1.takenSlots[index].slice(0, 2)),
    )
    expect(new Set(shifts).size).toBe(1)
    expect(Math.abs(shifts[0])).toBeLessThanOrEqual(2)
  })

  it('never places a sample booking outside opening hours', () => {
    for (let day = 1; day < 14; day += 1) {
      const date = `2026-11-${String(7 + day).padStart(2, '0')}`
      for (const start of sampleTakenSlots(court1, date, TODAY)) {
        expect(buildSlots(court1)).toContain(start)
      }
    }
  })
})

describe('canCancelBooking', () => {
  const reservation = booking({ pitchId: 1, startTime: '10:00', endTime: '11:00', status: 'CONFIRMED' })

  it('allows cancellation before kickoff and blocks it from kickoff onward', () => {
    expect(canCancelBooking(reservation, TODAY, 9.99)).toBe(true)
    expect(canCancelBooking(reservation, TODAY, 10)).toBe(false)
    expect(canCancelBooking(reservation, TODAY, 10.5)).toBe(false)
    expect(canCancelBooking(reservation, TOMORROW, 8)).toBe(false)
  })

  it.each(['COMPLETED', 'CANCELLED', 'NO_SHOW'] as const)('blocks %s bookings', (status) => {
    expect(canCancelBooking({ ...reservation, status }, TODAY, 9)).toBe(false)
  })
})

describe('summarizeDayRates', () => {
  it('uses server slot prices when provided (including weekend surcharges)', () => {
    const starts = buildSlots(court1)
    const weekendPrices = starts.map((start) => (isPrimeTime(start) ? 350_000 : 308_000))
    expect(summarizeDayRates(court1, weekendPrices)).toEqual({
      standardRate: 308_000,
      primeRate: 350_000,
      fromServer: true,
    })
  })

  it('falls back to offline base and prime constants when prices are absent', () => {
    expect(summarizeDayRates(court1)).toEqual({
      standardRate: 280_000,
      primeRate: slotPrice(court1, '17:00'),
      fromServer: false,
    })
    expect(summarizeDayRates(court1, [])).toEqual({
      standardRate: 280_000,
      primeRate: slotPrice(court1, '17:00'),
      fromServer: false,
    })
  })
})

describe('quickStartOptions', () => {
  it('picks 1h when consecutive slots are free and 0.5h for isolated or closing slots', () => {
    const starts = buildSlots(court1)
    const states = starts.map((start): SlotState => {
      if (start === '17:00' || start === '17:30') return 'free'
      if (start === '19:00') return 'free'
      if (start === '22:30') return 'free'
      return 'taken'
    })
    expect(quickStartOptions(court1, states)).toEqual([
      { start: '17:00', durationHours: 1 },
      { start: '17:30', durationHours: 0.5 },
      { start: '19:00', durationHours: 0.5 },
      { start: '22:30', durationHours: 0.5 },
    ])
  })

  it('falls back to daytime free slots when no prime slots are open', () => {
    const starts = buildSlots(court1)
    const states = starts.map((start): SlotState =>
      start === '09:00' || start === '09:30' ? 'free' : 'taken',
    )
    expect(quickStartOptions(court1, states)).toEqual([
      { start: '09:00', durationHours: 1 },
      { start: '09:30', durationHours: 0.5 },
    ])
  })
})

describe('longestFit and durationLimit', () => {
  const grid = (blocked: Record<string, SlotState>) =>
    buildSlots(court1).map((start, index, starts) => ({
      start,
      end: starts[index + 1] ?? court1.closeAt,
      state: blocked[start] ?? ('free' as SlotState),
      price: 280_000,
    }))

  it('shortens to the time left before the next booking', () => {
    const slots = grid({ '18:00': 'taken' })
    expect(longestFit(slots, '17:00', 2)).toBe(1)
    expect(longestFit(slots, '17:30', 1)).toBe(0.5)
    expect(durationLimit(slots, '17:30')).toBe('Booked from 18:00')
  })

  it('keeps the wanted length when it fits', () => {
    const slots = grid({})
    expect(longestFit(slots, '10:00', 1)).toBe(1)
    expect(longestFit(slots, '10:00')).toBe(3)
    expect(durationLimit(slots, '10:00')).toBeNull()
  })

  it('stops at maintenance and closing time, and rejects a start that is taken', () => {
    const slots = grid({ '12:00': 'maintenance', '18:00': 'taken' })
    expect(durationLimit(slots, '11:00')).toBe('Maintenance from 12:00')
    expect(longestFit(slots, '22:30')).toBe(0.5)
    expect(durationLimit(slots, '22:30')).toBe('Court closes at 23:00')
    expect(longestFit(slots, '18:00')).toBeNull()
  })
})
