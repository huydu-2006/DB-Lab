import { describe, expect, it } from 'vitest'
import { apiBookingToBooking, type ApiBooking } from './api'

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
      total: 665_000,
      paidAmount: 157_500,
      services: [
        { name: 'Ball Rental', quantity: 2, subtotal: 100_000 },
        { name: 'Bottled Water', quantity: 4, subtotal: 40_000 },
      ],
    })
  })

  it('still accepts a plain address string', () => {
    const mapped = apiBookingToBooking(sampleApiBooking, '88 Phan Đăng Lưu, Bình Thạnh')
    expect(mapped.address).toBe('88 Phan Đăng Lưu, Bình Thạnh')
    expect(mapped.lat).toBeUndefined()
    expect(mapped.lng).toBeUndefined()
  })
})
