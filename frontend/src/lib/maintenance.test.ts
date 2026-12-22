import { describe, expect, it } from 'vitest'
import type { ApiBooking, ApiMaintenance } from './api'
import { getSlotStates, priceWindow, summarizeDay } from './booking'
import { pitches } from './data'
import {
  applyOfflineCreateMaintenance,
  applyOfflineDeleteMaintenance,
  findSlotMaintenance,
  formatMaintenanceWindow,
  maintenanceLifecycle,
  seedSampleMaintenance,
  slotOverlapsMaintenance,
  summarizeMaintenanceSlots,
  validateMaintenanceDraft,
} from './maintenance'

const TODAY = '2026-12-22'
const TOMORROW = '2026-12-23'

const sampleWindow: ApiMaintenance = {
  id: 9001,
  field_id: 1,
  field_name: 'BK-88 Arena – Court 1',
  start_datetime: `${TOMORROW}T08:00:00`,
  end_datetime: `${TOMORROW}T12:00:00`,
  description: 'Line repainting',
  cost: 350_000,
}

describe('slot overlap and maintenance grouping', () => {
  it('detects half-open single-day and multi-day maintenance overlaps cleanly', () => {
    expect(slotOverlapsMaintenance(TOMORROW, '07:30', '08:00', sampleWindow)).toBe(false)
    expect(slotOverlapsMaintenance(TOMORROW, '08:00', '08:30', sampleWindow)).toBe(true)
    expect(slotOverlapsMaintenance(TOMORROW, '11:30', '12:00', sampleWindow)).toBe(true)
    expect(slotOverlapsMaintenance(TOMORROW, '12:00', '12:30', sampleWindow)).toBe(false)

    const overnight = {
      start_datetime: `${TODAY}T20:00:00`,
      end_datetime: `${TOMORROW}T08:00:00`,
    }
    expect(slotOverlapsMaintenance(TOMORROW, '06:00', '06:30', overnight)).toBe(true)
    expect(slotOverlapsMaintenance(TOMORROW, '08:00', '08:30', overnight)).toBe(false)
    expect(findSlotMaintenance(1, TOMORROW, '09:00', '09:30', [sampleWindow])).toEqual(sampleWindow)
    expect(findSlotMaintenance(2, TOMORROW, '09:00', '09:30', [sampleWindow])).toBeNull()
  })

  it('separates maintenance slots with reasons from taken slots in getSlotStates', () => {
    const court1 = pitches[0]
    const slots = getSlotStates(court1, TOMORROW, [], 9, ['18:00', '18:30'], [sampleWindow])
    const byStart = new Map(slots.map((slot) => [slot.start, slot]))

    expect(byStart.get('07:30')?.state).toBe('free')
    expect(byStart.get('08:00')).toMatchObject({ state: 'maintenance', reason: 'Line repainting' })
    expect(byStart.get('11:30')).toMatchObject({ state: 'maintenance', reason: 'Line repainting' })
    expect(byStart.get('12:00')?.state).toBe('free')
    expect(byStart.get('18:00')).toMatchObject({ state: 'taken' })
    expect(byStart.get('18:00')?.reason).toBeUndefined()

    // Booking into maintenance fails priceWindow; touching boundary succeeds
    expect(priceWindow(slots, '07:30', 1)).toBeNull()
    expect(priceWindow(slots, '12:00', 1)).not.toBeNull()

    const summary = summarizeDay(
      court1,
      slots.map((slot) => slot.state),
    )
    expect(summary.maintenanceHours).toBe(4)

    const notices = summarizeMaintenanceSlots(slots)
    expect(notices).toEqual([{ start: '08:00', end: '12:00', reason: 'Line repainting' }])
  })
})

describe('validateMaintenanceDraft and lifecycle formatting', () => {
  it('validates court, date, time order, cost, and trims descriptions', () => {
    expect(
      validateMaintenanceDraft({
        fieldId: 1,
        date: TOMORROW,
        startTime: '12:00',
        endTime: '12:00',
        description: '',
        cost: '',
      }),
    ).toEqual({ error: 'End time must be after start time.' })

    expect(
      validateMaintenanceDraft({
        fieldId: 1,
        date: TOMORROW,
        startTime: '08:00',
        endTime: '10:00',
        description: '',
        cost: '-5000',
      }),
    ).toEqual({ error: 'Cost must be a non-negative VND amount.' })

    expect(
      validateMaintenanceDraft({
        fieldId: 1,
        date: TOMORROW,
        startTime: '08:00',
        endTime: '10:00',
        description: '  Turf brushing  ',
        cost: '250000',
      }),
    ).toEqual({
      field_id: 1,
      start_datetime: `${TOMORROW}T08:00:00`,
      end_datetime: `${TOMORROW}T10:00:00`,
      description: 'Turf brushing',
      cost: 250_000,
    })
  })

  it('classifies maintenance lifecycle and formats same-day vs multi-day ranges', () => {
    expect(maintenanceLifecycle(sampleWindow, `${TOMORROW}T07:59:00`)).toBe('upcoming')
    expect(maintenanceLifecycle(sampleWindow, `${TOMORROW}T09:00:00`)).toBe('active')
    expect(maintenanceLifecycle(sampleWindow, `${TOMORROW}T12:00:00`)).toBe('past')
    expect(formatMaintenanceWindow(sampleWindow.start_datetime, sampleWindow.end_datetime, TODAY)).toBe(
      'Tomorrow · 08:00 – 12:00',
    )
  })
})

describe('offline maintenance CRUD and booking overlap guard', () => {
  const activeBooking: ApiBooking = {
    booking_id: 2001,
    user_id: 1,
    user_name: 'FC Bình Thạnh',
    field_id: 1,
    field_name: 'BK-88 Arena – Court 1',
    booking_date: TOMORROW,
    start_time: '18:00',
    end_time: '19:30',
    status: 'CONFIRMED',
    pitch_amount: 483_000,
    service_amount: 0,
    total_amount: 483_000,
    paid_amount: 144_900,
    services: [],
  }

  it('rejects maintenance overlapping PENDING/CONFIRMED bookings and allows free or cancelled windows', () => {
    expect(() =>
      applyOfflineCreateMaintenance([], [activeBooking], {
        field_id: 1,
        field_name: 'BK-88 Arena – Court 1',
        start_datetime: `${TOMORROW}T19:00:00`,
        end_datetime: `${TOMORROW}T21:00:00`,
        description: 'Floodlight repair',
        cost: 0,
      }),
    ).toThrow('BK-2001')

    // Touching boundary after booking ends succeeds
    const created = applyOfflineCreateMaintenance([], [activeBooking], {
      field_id: 1,
      field_name: 'BK-88 Arena – Court 1',
      start_datetime: `${TOMORROW}T19:30:00`,
      end_datetime: `${TOMORROW}T21:00:00`,
      description: 'Floodlight repair',
      cost: 120_000,
    })
    expect(created.windows).toHaveLength(1)
    expect(created.created.description).toBe('Floodlight repair')

    // Cancelled bookings do not block maintenance
    const overCancelled = applyOfflineCreateMaintenance(
      [],
      [{ ...activeBooking, status: 'CANCELLED' }],
      {
        field_id: 1,
        field_name: 'BK-88 Arena – Court 1',
        start_datetime: `${TOMORROW}T18:00:00`,
        end_datetime: `${TOMORROW}T19:30:00`,
        description: 'Emergency patch',
        cost: 0,
      },
    )
    expect(overCancelled.windows).toHaveLength(1)

    // Delete removes the window cleanly
    expect(applyOfflineDeleteMaintenance(created.windows, created.created.id)).toEqual([])
  })

  it('seeds a conflict-free upcoming sample maintenance window on Court 3', () => {
    const seeded = seedSampleMaintenance(pitches, TODAY)
    expect(seeded).toHaveLength(1)
    expect(seeded[0].field_id).toBe(3)
    expect(seeded[0].start_datetime).toBe(`${TOMORROW}T13:00:00`)
    expect(seeded[0].description).toBeTruthy()
  })
})
