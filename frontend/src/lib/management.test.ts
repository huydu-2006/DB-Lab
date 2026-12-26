import { describe, expect, it } from 'vitest'
import type { ApiBooking, ApiPriceRuleInput } from './api'
import { pitches } from './data'
import {
  applyOfflineCreateField,
  applyOfflineReplacePricing,
  applyOfflineUpdateField,
  buildStandardPriceRules,
  evaluateOfflineSlotPrices,
  extractCourtNumber,
  formatCourtName,
  nextCourtNumber,
  offlineFieldToPitch,
  pitchToApiField,
  validateFieldDraft,
  validatePricingRules,
  validateProfileDraft,
} from './management'

const TODAY = '2026-12-22'
const TOMORROW = '2026-12-23'

describe('court name and field validation helpers', () => {
  it('parses court numbers, computes next number, and formats with en-dash', () => {
    expect(extractCourtNumber('BK-88 Arena – Court 8')).toBe('8')
    expect(nextCourtNumber(pitches.map(pitchToApiField))).toBe(9)
    expect(formatCourtName(9)).toBe('BK-88 Arena – Court 9')
  })

  it('validates court draft fields against backend GridTime and price rules', () => {
    const valid = validateFieldDraft({
      courtNumber: '9',
      fieldType: '5v5',
      surfaceType: 'ARTIFICIAL_TURF',
      basePrice: '280000',
      amenities: ['FLOODLIGHTS', 'PARKING', 'FLOODLIGHTS'],
      openTime: '06:00',
      closeTime: '23:00',
      status: 'ACTIVE',
    })
    expect(valid).toEqual({
      name: 'BK-88 Arena – Court 9',
      field_type: '5v5',
      surface_type: 'ARTIFICIAL_TURF',
      base_price_per_hour: 280_000,
      amenities: ['FLOODLIGHTS', 'PARKING'],
      open_time: '06:00',
      close_time: '23:00',
      status: 'ACTIVE',
    })

    expect(
      'error' in
        validateFieldDraft({
          courtNumber: '0',
          fieldType: '5v5',
          surfaceType: 'ARTIFICIAL_TURF',
          basePrice: '280000',
          amenities: [],
          openTime: '06:00',
          closeTime: '23:00',
          status: 'ACTIVE',
        }),
    ).toBe(true)

    expect(
      'error' in
        validateFieldDraft({
          courtNumber: '9',
          fieldType: '5v5',
          surfaceType: 'ARTIFICIAL_TURF',
          basePrice: '280000',
          amenities: [],
          openTime: '22:00',
          closeTime: '20:00',
          status: 'ACTIVE',
        }),
    ).toBe(true)

    expect(
      'error' in
        validateFieldDraft({
          courtNumber: '9',
          fieldType: '5v5',
          surfaceType: 'ARTIFICIAL_TURF',
          basePrice: '500',
          amenities: [],
          openTime: '06:00',
          closeTime: '23:00',
          status: 'ACTIVE',
        }),
    ).toBe(true)
  })
})

describe('validatePricingRules and buildStandardPriceRules', () => {
  it('generates 14 non-overlapping weekday/weekend standard rules matching backend tiers', () => {
    const rules = buildStandardPriceRules(1, 200_000, '06:00', '22:00')
    expect(rules).toHaveLength(14)
    expect(validatePricingRules(rules)).toBeNull()

    const byKey = new Map(rules.map((r) => [`${r.day_of_week}-${r.start_time}`, r.price_per_hour]))
    expect(byKey.get('1-06:00')).toBe(200_000)
    expect(byKey.get('1-17:00')).toBe(230_000)
    expect(byKey.get('0-06:00')).toBe(220_000)
    expect(byKey.get('6-17:00')).toBe(250_000)
  })

  it('rejects overlapping windows on the same day while allowing adjacent windows', () => {
    const base: ApiPriceRuleInput = {
      day_of_week: 1,
      start_time: '06:00',
      end_time: '12:00',
      price_per_hour: 200_000,
      label: 'OFF_PEAK',
    }
    expect(
      validatePricingRules([base, { ...base, start_time: '12:00', end_time: '17:00' }]),
    ).toBeNull()
    expect(
      validatePricingRules([base, { ...base, start_time: '11:30', end_time: '14:00' }]),
    ).toContain('overlap')
    expect(
      validatePricingRules([{ ...base, start_time: '14:00', end_time: '14:00' }]),
    ).toContain('after start time')
  })
})

describe('offline field and pricing mutations', () => {
  const initialFields = pitches.map(pitchToApiField)
  const initialPricing = Object.fromEntries(
    pitches.map((p) => [p.id, buildStandardPriceRules(p.id, p.pricePerHour, p.openAt, p.closeAt)]),
  )

  it('creates a new court with standard rules and blocks duplicate court names', () => {
    const created = applyOfflineCreateField(initialFields, initialPricing, {
      name: 'BK-88 Arena – Court 9',
      field_type: '5v5',
      surface_type: 'ARTIFICIAL_TURF',
      base_price_per_hour: 240_000,
      amenities: ['FLOODLIGHTS', 'CAFE'],
      open_time: '06:00',
      close_time: '22:00',
    })
    expect(created.field.name).toBe('BK-88 Arena – Court 9')
    expect(created.field.status).toBe('ACTIVE')
    expect(created.pricingByField[created.field.id]).toHaveLength(14)

    expect(() =>
      applyOfflineCreateField(created.fields, created.pricingByField, {
        name: 'BK-88 Arena – Court 9',
        field_type: '5v5',
        surface_type: 'ARTIFICIAL_TURF',
        base_price_per_hour: 240_000,
        amenities: [],
        open_time: '06:00',
        close_time: '22:00',
      }),
    ).toThrow(/already exists/)
  })

  it('scales pricing rules on base price update and blocks deactivation while bookings conflict', () => {
    const activeBooking: ApiBooking = {
      booking_id: 50,
      user_id: 1,
      user_name: 'Ron Smith',
      field_id: 1,
      field_name: 'BK-88 Arena – Court 1',
      booking_date: TOMORROW,
      start_time: '18:00',
      end_time: '19:00',
      status: 'CONFIRMED',
      pitch_amount: 322_000,
      service_amount: 0,
      total_amount: 322_000,
      paid_amount: 0,
      services: [],
    }

    // Cannot deactivate or close before 19:00 while booking exists
    expect(() =>
      applyOfflineUpdateField(
        initialFields,
        initialPricing,
        [activeBooking],
        1,
        { status: 'INACTIVE' },
        TODAY,
        10,
      ),
    ).toThrow(/1 upcoming booking/)

    expect(() =>
      applyOfflineUpdateField(
        initialFields,
        initialPricing,
        [activeBooking],
        1,
        { close_time: '18:30' },
        TODAY,
        10,
      ),
    ).toThrow(/1 upcoming booking/)

    // Scaling base price works and updates rules proportionally
    const scaled = applyOfflineUpdateField(
      initialFields,
      initialPricing,
      [activeBooking],
      1,
      { base_price_per_hour: 350_000 },
      TODAY,
      10,
    )
    expect(scaled.field.basePricePerHour).toBe(350_000)
    const monOffPeak = scaled.pricingByField[1].find(
      (r) => r.day_of_week === 1 && r.start_time === '06:00',
    )
    expect(monOffPeak?.price_per_hour).toBe(350_000)

    // Replacing pricing rules evaluates cleanly for a date
    const replaced = applyOfflineReplacePricing(scaled.pricingByField, 1, [
      {
        day_of_week: 3, // Wed 2026-12-23
        start_time: '06:00',
        end_time: '23:00',
        price_per_hour: 410_000,
        label: 'PEAK',
      },
    ])
    const prices = evaluateOfflineSlotPrices(pitches[0], TOMORROW, replaced.rules)
    expect(prices?.[0]).toBe(410_000)
  })
})

describe('validateProfileDraft', () => {
  it('trims values, converts blank optional fields to null, and rejects empty names', () => {
    expect(
      validateProfileDraft({ fullName: '  Ron Smith ', phone: ' 0900000003 ', teamName: '  ' }),
    ).toEqual({
      full_name: 'Ron Smith',
      phone: '0900000003',
      team_name: null,
    })
    expect('error' in validateProfileDraft({ fullName: ' ', phone: '', teamName: '' })).toBe(true)
    expect(
      'error' in
        validateProfileDraft({
          fullName: 'Ron Smith',
          phone: '123456789012345678901',
          teamName: '',
        }),
    ).toBe(true)
  })

  it('refuses text that is not a phone number', () => {
    const refused = (phone: string) =>
      'error' in validateProfileDraft({ fullName: 'Ron Smith', phone, teamName: '' })
    expect(['abc', '1234567', '+', '0901 abc 567', '09--01234567'].map(refused)).toEqual(
      Array(5).fill(true),
    )
    expect(['', '0901234567', '+84 901 234 567', '0901.234.567'].map(refused)).toEqual(
      Array(4).fill(false),
    )
  })
})

describe('offlineFieldToPitch', () => {
  it('keeps the sample bookings of catalogue courts and starts new courts empty', () => {
    expect(pitches.map(pitchToApiField).map(offlineFieldToPitch)).toEqual(pitches)
    const added = { ...pitchToApiField(pitches[0]), id: 99 }
    expect(offlineFieldToPitch(added).takenSlots).toEqual([])
  })
})
