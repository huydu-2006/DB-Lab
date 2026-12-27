import { describe, expect, it } from 'vitest'
import type { ApiBooking, ApiPayment, ApiServiceItem } from './api'
import {
  applyOfflineAddService,
  availableServicesForBooking,
  bookingPitchAmount,
  canAddBookingServices,
  canCustomerAddBookingServices,
  canRequestDeposit,
  expectedDepositAmount,
  restoreOfflineServiceStock,
  syncApiBookingWithServices,
  syncBookingWithServices,
  validateServiceAddition,
} from './bookingEdits'
import type { Booking } from './types'

const catalogue: ApiServiceItem[] = [
  { id: 1, name: 'Bottled Water', unit: 'BOTTLE', unitPrice: 10_000, stock: 20, isActive: true, isConsumable: true },
  { id: 2, name: 'Ball Rental', unit: 'MATCH', unitPrice: 50_000, stock: 5, isActive: true, isConsumable: false },
  { id: 3, name: 'Bibs / Vests', unit: 'MATCH', unitPrice: 20_000, stock: 0, isActive: true, isConsumable: false },
  { id: 4, name: 'Referee', unit: 'MATCH', unitPrice: 300_000, stock: 2, isActive: true, isConsumable: false },
]

const baseApiBooking: ApiBooking = {
  booking_id: 1001,
  user_id: 1,
  user_name: 'Nguyen Van A',
  field_id: 1,
  field_name: 'BK-88 Arena – Court 1',
  booking_date: '2026-12-26',
  start_time: '19:00',
  end_time: '20:30',
  status: 'PENDING',
  pitch_amount: 483_000,
  service_amount: 0,
  total_amount: 483_000,
  paid_amount: 0,
  services: [],
}

const baseCustomerBooking: Booking = {
  id: 'BK-1001',
  dbId: 1001,
  status: 'PENDING',
  pitchId: 1,
  pitchName: 'BK-88 Arena – Court 1',
  address: '88 Phan Đăng Lưu',
  date: '2026-12-26',
  startTime: '19:00',
  endTime: '20:30',
  durationHours: 1.5,
  pricePerHour: 322_000,
  pitchAmount: 483_000,
  total: 483_000,
  paidAmount: 0,
  services: [],
  createdAt: '2026-12-22',
}

describe('service editing eligibility and filtering', () => {
  it('allows adding services only on PENDING and CONFIRMED bookings', () => {
    expect(canAddBookingServices('PENDING')).toBe(true)
    expect(canAddBookingServices('CONFIRMED')).toBe(true)
    expect(canAddBookingServices('COMPLETED')).toBe(false)
    expect(canAddBookingServices('CANCELLED')).toBe(false)
    expect(canAddBookingServices('NO_SHOW')).toBe(false)
  })

  it('blocks customers from adding services once their match has ended', () => {
    expect(
      canCustomerAddBookingServices(
        { status: 'CONFIRMED', date: '2026-12-26', endTime: '20:30' },
        '2026-12-26',
        20.0,
      ),
    ).toBe(true)
    expect(
      canCustomerAddBookingServices(
        { status: 'CONFIRMED', date: '2026-12-26', endTime: '20:30' },
        '2026-12-26',
        20.5,
      ),
    ).toBe(false)
    expect(
      canCustomerAddBookingServices(
        { status: 'PENDING', date: '2026-12-25', endTime: '20:30' },
        '2026-12-26',
        10.0,
      ),
    ).toBe(false)
    expect(
      canCustomerAddBookingServices(
        { status: 'COMPLETED', date: '2026-12-27', endTime: '20:30' },
        '2026-12-26',
        10.0,
      ),
    ).toBe(false)
  })

  it('hides services already on the booking by id or name', () => {
    const remaining = availableServicesForBooking(catalogue, [
      { serviceId: 1, name: 'Bottled Water' },
      { service_id: 4, name: 'Referee' },
    ])
    expect(remaining.map((item) => item.id)).toEqual([2, 3])

    // Name fallback when serviceId is omitted
    const byName = availableServicesForBooking(catalogue, [{ name: 'ball rental' }])
    expect(byName.map((item) => item.id)).toEqual([1, 3, 4])

    // Empty when all services are already attached
    expect(availableServicesForBooking(catalogue, catalogue.map((s) => ({ serviceId: s.id, name: s.name })))).toEqual([])
  })

  it('validates duplicates, out-of-stock items, and invalid quantities', () => {
    expect(validateServiceAddition(undefined, 1, [])).toContain('Choose a service')
    expect(
      validateServiceAddition(catalogue[0], 1, [{ serviceId: 1, name: 'Bottled Water' }]),
    ).toContain('already on the booking')
    expect(validateServiceAddition(catalogue[2], 1, [])).toContain('out of stock')
    expect(validateServiceAddition(catalogue[1], 6, [])).toContain('5 left')
    expect(validateServiceAddition(catalogue[1], 0, [])).toContain('at least 1')
    expect(validateServiceAddition(catalogue[1], 1.5, [])).toContain('at least 1')
    expect(validateServiceAddition(catalogue[1], 2, [])).toBeNull()
  })
})

describe('deposit retry eligibility and pitch-only calculation', () => {
  it('computes 30% deposit strictly from pitch fee even when extras are attached', () => {
    const withExtras: Booking = {
      ...baseCustomerBooking,
      pitchAmount: undefined,
      total: 583_000,
      services: [{ serviceId: 2, name: 'Ball Rental', quantity: 2, subtotal: 100_000 }],
    }
    expect(bookingPitchAmount(withExtras)).toBe(483_000)
    expect(expectedDepositAmount(withExtras)).toBe(144_900)
  })

  it('allows deposit retry only when unpaid PENDING/CONFIRMED with no active or prior paid deposit', () => {
    expect(canRequestDeposit(baseCustomerBooking)).toBe(true)
    expect(canRequestDeposit({ ...baseCustomerBooking, status: 'CONFIRMED' })).toBe(true)
    expect(canRequestDeposit({ ...baseCustomerBooking, status: 'COMPLETED' })).toBe(false)
    expect(canRequestDeposit({ ...baseCustomerBooking, status: 'CANCELLED' })).toBe(false)
    expect(canRequestDeposit({ ...baseCustomerBooking, paidAmount: 144_900 })).toBe(false)
    expect(
      canRequestDeposit({ ...baseCustomerBooking, pendingDepositAmount: 144_900 }),
    ).toBe(false)

    // Allowed when only a previous FAILED deposit exists
    const failedHistory: ApiPayment[] = [
      {
        id: 1,
        booking_id: 1001,
        amount: 144_900,
        payment_type: 'DEPOSIT',
        payment_method: 'BANK_TRANSFER',
        payment_status: 'FAILED',
        paid_at: null,
      },
    ]
    expect(canRequestDeposit(baseCustomerBooking, failedHistory)).toBe(true)

    // Allowed again after a previous deposit was fully refunded (net paid = 0)
    const refundedDepositHistory: ApiPayment[] = [
      {
        id: 1,
        booking_id: 1001,
        amount: 144_900,
        payment_type: 'DEPOSIT',
        payment_method: 'BANK_TRANSFER',
        payment_status: 'PAID',
        paid_at: '2026-12-22T09:00:00',
      },
      {
        id: 2,
        booking_id: 1001,
        amount: 144_900,
        payment_type: 'REFUND',
        payment_method: 'BANK_TRANSFER',
        payment_status: 'PAID',
        paid_at: '2026-12-22T10:00:00',
      },
    ]
    expect(canRequestDeposit(baseCustomerBooking, refundedDepositHistory)).toBe(true)

    // Still blocked when only partially refunded (net paid > 0)
    const partialRefundHistory: ApiPayment[] = [
      refundedDepositHistory[0],
      { ...refundedDepositHistory[1], amount: 50_000 },
    ]
    expect(canRequestDeposit(baseCustomerBooking, partialRefundHistory)).toBe(false)
  })
})

describe('applyOfflineAddService and stock restoration', () => {
  it('deducts stock, appends the line item, recalculates totals, and blocks duplicates', () => {
    const step1 = applyOfflineAddService(catalogue, baseApiBooking, 2, 2)
    expect(step1.catalogue.find((item) => item.id === 2)?.stock).toBe(3)
    expect(step1.serviceAmount).toBe(100_000)
    expect(step1.totalAmount).toBe(583_000)
    expect(step1.services).toHaveLength(1)

    const updatedApi = syncApiBookingWithServices(baseApiBooking, step1.services)
    expect(updatedApi.total_amount).toBe(583_000)
    expect(updatedApi.service_amount).toBe(100_000)

    // Duplicate service is rejected
    expect(() => applyOfflineAddService(step1.catalogue, updatedApi, 2, 1)).toThrow(
      'already on the booking',
    )

    // Adding a second distinct service succeeds
    const step2 = applyOfflineAddService(step1.catalogue, updatedApi, 1, 4)
    expect(step2.catalogue.find((item) => item.id === 1)?.stock).toBe(16)
    expect(step2.serviceAmount).toBe(140_000)
    expect(step2.totalAmount).toBe(623_000)

    // Syncs customer Booking cleanly while preserving pitchAmount
    const syncedCustomer = syncBookingWithServices(baseCustomerBooking, step2.services)
    expect(syncedCustomer.pitchAmount).toBe(483_000)
    expect(syncedCustomer.total).toBe(623_000)
    expect(syncedCustomer.services).toHaveLength(2)

    // Cancelling restores all service quantities back to stock
    const restored = restoreOfflineServiceStock(step2.catalogue, step2.services)
    expect(restored.find((item) => item.id === 2)?.stock).toBe(5)
    expect(restored.find((item) => item.id === 1)?.stock).toBe(20)
  })

  it.each([
    ['NO_SHOW', 20],
    ['COMPLETED', 16],
  ])('restores the correct stock for %s using the booking classification', (status, waterStock) => {
    const rental = applyOfflineAddService(catalogue, baseApiBooking, 2, 2)
    const booked = applyOfflineAddService(
      rental.catalogue, syncApiBookingWithServices(baseApiBooking, rental.services), 1, 4,
    )
    const edited = booked.catalogue.map((item) =>
      item.id === 2 ? { ...item, isActive: false, isConsumable: true } : item,
    )
    const restored = restoreOfflineServiceStock(edited, booked.services, status)
    expect(restored.map((item) => item.stock)).toEqual([waterStock, 5, 0, 2])
  })

  it('rejects adding services to completed/cancelled bookings or beyond stock', () => {
    expect(() =>
      applyOfflineAddService(catalogue, { ...baseApiBooking, status: 'COMPLETED' }, 1, 1),
    ).toThrow('pending or confirmed')
    expect(() => applyOfflineAddService(catalogue, baseApiBooking, 2, 10)).toThrow('5 left')
  })
})
