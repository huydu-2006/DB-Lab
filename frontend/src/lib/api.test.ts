import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiUnavailableError, apiBookingToBooking, authApi, type ApiBooking } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('local sign-in configuration', () => {
  it('describes disabled dev authentication without asking the user to sign up', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      Response.json({ status: 'ok', auth_mode: 'disabled' }),
    ))
    await expect(authApi.requireDevAuth()).rejects.toThrow('DEV_AUTH_ENABLED=true')
  })

  it('detects a missing Clerk frontend key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      Response.json({ status: 'ok', auth_mode: 'clerk' }),
    ))
    await expect(authApi.requireDevAuth()).rejects.toThrow('VITE_CLERK_PUBLISHABLE_KEY')
  })

  it('allows configured dev auth and preserves the error used for offline demo', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(
      Response.json({ status: 'ok', auth_mode: 'dev-fallback' }),
    ).mockRejectedValueOnce(new TypeError('Network unavailable'))
    vi.stubGlobal('fetch', fetch)
    await expect(authApi.requireDevAuth()).resolves.toBeUndefined()
    await expect(authApi.requireDevAuth()).rejects.toBeInstanceOf(ApiUnavailableError)
  })
})

const sampleApiBooking: ApiBooking = {
  booking_id: 42,
  user_id: 3,
  user_name: 'Nguyen Van A',
  field_id: 1,
  field_name: 'BK-88 Arena – Court 1',
  booking_date: '2026-12-26',
  start_time: '18:00:00',
  end_time: '19:30:00',
  status: 'PENDING',
  pitch_amount: 525_000,
  service_amount: 140_000,
  total_amount: 665_000,
  paid_amount: 157_500,
  services: [
    {
      id: 1,
      service_id: 1,
      name: 'Ball Rental',
      unit: 'ball',
      quantity: 2,
      unit_price: 50_000,
      subtotal: 100_000,
    },
    {
      id: 2,
      service_id: 2,
      name: 'Bottled Water',
      unit: 'bottle',
      quantity: 4,
      unit_price: 10_000,
      subtotal: 40_000,
    },
  ],
}

describe('apiBookingToBooking', () => {
  it('preserves coordinates, paid amount, and ordered services', () => {
    const mapped = apiBookingToBooking(sampleApiBooking, {
      address: '88 Phan Đăng Lưu, Bình Thạnh',
      lat: 10.8012,
      lng: 106.6951,
    })

    expect(mapped).toMatchObject({
      id: 'BK-42',
      dbId: 42,
      status: 'PENDING',
      pitchId: 1,
      pitchName: 'BK-88 Arena – Court 1',
      address: '88 Phan Đăng Lưu, Bình Thạnh',
      lat: 10.8012,
      lng: 106.6951,
      startTime: '18:00',
      endTime: '19:30',
      durationHours: 1.5,
      pricePerHour: 350_000,
      pitchAmount: 525_000,
      total: 665_000,
      paidAmount: 157_500,
      services: [
        {
          serviceId: 1,
          name: 'Ball Rental',
          unit: 'ball',
          unitPrice: 50_000,
          quantity: 2,
          subtotal: 100_000,
        },
        {
          serviceId: 2,
          name: 'Bottled Water',
          unit: 'bottle',
          unitPrice: 10_000,
          quantity: 4,
          subtotal: 40_000,
        },
      ],
    })
  })

  it('still accepts a plain address string', () => {
    const mapped = apiBookingToBooking(sampleApiBooking, '88 Phan Đăng Lưu, Bình Thạnh')
    expect(mapped.address).toBe('88 Phan Đăng Lưu, Bình Thạnh')
    expect(mapped.lat).toBeUndefined()
    expect(mapped.lng).toBeUndefined()
  })

  it('maps pending deposit amount and method onto the customer Booking model', () => {
    const mapped = apiBookingToBooking({
      ...sampleApiBooking,
      paid_amount: 0,
      pending_deposit_amount: 157_500,
      pending_deposit_method: 'BANK_TRANSFER',
    })
    expect(mapped.paidAmount).toBe(0)
    expect(mapped.pendingDepositAmount).toBe(157_500)
    expect(mapped.pendingDepositMethod).toBe('BANK_TRANSFER')
  })
})
