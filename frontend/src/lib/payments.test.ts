import { describe, expect, it } from 'vitest'
import type { ApiBooking, ApiPayment } from './api'
import {
  applyOfflinePayment,
  bookingNumericId,
  canRecordPayment,
  canRefundPayment,
  chooseSettlementPaymentType,
  computeBalanceDue,
  computePaidAmount,
  defaultRefundMethod,
  describeBookingPayment,
  failPendingPayments,
  formatPaymentTimestamp,
  parsePaymentAmount,
  seedSamplePayments,
  syncApiBookingWithPayments,
  syncBookingWithPayments,
  validatePaymentAmount,
} from './payments'
import type { Booking } from './types'

const baseBooking: ApiBooking = {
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

describe('describeBookingPayment', () => {
  it('shows Deposit pending instead of Unpaid when a pending deposit exists', () => {
    const summary = describeBookingPayment({
      bookingStatus: 'PENDING',
      totalAmount: 483_000,
      paidAmount: 0,
      pendingDepositAmount: 144_900,
    })
    expect(summary.tone).toBe('pending')
    expect(summary.label).toContain('Deposit pending')
    expect(summary.label).toContain('144.900')
  })

  it('distinguishes unpaid, partially paid, and settled bookings', () => {
    expect(describeBookingPayment({ bookingStatus: 'CONFIRMED', totalAmount: 483_000, paidAmount: 0 })).toEqual({
      label: 'Unpaid',
      tone: 'unpaid',
    })
    const partial = describeBookingPayment({ bookingStatus: 'CONFIRMED', totalAmount: 483_000, paidAmount: 144_900 })
    expect(partial.tone).toBe('partial')
    expect(partial.label).toContain('144.900')
    expect(partial.label).toContain('338.100')

    expect(describeBookingPayment({ bookingStatus: 'CONFIRMED', totalAmount: 483_000, paidAmount: 483_000 })).toEqual({
      label: 'Paid in full',
      tone: 'paid',
    })
  })

  it('shows no debt or pending deposit on cancelled and no-show bookings', () => {
    const base = { totalAmount: 322_000, pendingDepositAmount: 96_600 }
    for (const bookingStatus of ['CANCELLED', 'NO_SHOW']) {
      expect(describeBookingPayment({ ...base, bookingStatus, paidAmount: 0 }).label).toBe('Nothing due')
      expect(describeBookingPayment({ ...base, bookingStatus, paidAmount: 96_600 }).label).toBe(
        'Paid 96.600 ₫',
      )
    }
  })
})

describe('payment arithmetic and permissions', () => {
  it('sums settled inflows, subtracts refunds, and ignores pending/failed rows', () => {
    const ledger: ApiPayment[] = [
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
        amount: 338_100,
        payment_type: 'REMAINDER',
        payment_method: 'CASH',
        payment_status: 'PAID',
        paid_at: '2026-12-22T10:00:00',
      },
      {
        id: 3,
        booking_id: 1001,
        amount: 100_000,
        payment_type: 'REFUND',
        payment_method: 'CASH',
        payment_status: 'PAID',
        paid_at: '2026-12-22T11:00:00',
      },
      {
        id: 4,
        booking_id: 1001,
        amount: 50_000,
        payment_type: 'DEPOSIT',
        payment_method: 'CASH',
        payment_status: 'FAILED',
        paid_at: null,
      },
    ]
    expect(computePaidAmount(ledger)).toBe(383_000)
    expect(computeBalanceDue(483_000, 383_000)).toBe(100_000)
    expect(defaultRefundMethod(ledger)).toBe('CASH')
  })

  it('picks FULL when settling from zero and REMAINDER otherwise', () => {
    expect(chooseSettlementPaymentType(0, 483_000, 483_000)).toBe('FULL')
    expect(chooseSettlementPaymentType(0, 200_000, 483_000)).toBe('REMAINDER')
    expect(chooseSettlementPaymentType(144_900, 338_100, 338_100)).toBe('REMAINDER')
  })

  it('enforces booking status rules for recording payments and ADMIN-only refunds', () => {
    expect(canRecordPayment('PENDING', 483_000)).toBe(true)
    expect(canRecordPayment('CONFIRMED', 100_000)).toBe(true)
    expect(canRecordPayment('COMPLETED', 100_000)).toBe(true)
    expect(canRecordPayment('CONFIRMED', 0)).toBe(false)
    expect(canRecordPayment('CANCELLED', 483_000)).toBe(false)
    expect(canRecordPayment('NO_SHOW', 483_000)).toBe(false)

    expect(canRefundPayment('ADMIN', 144_900)).toBe(true)
    expect(canRefundPayment('ADMIN', 0)).toBe(false)
    expect(canRefundPayment('CUSTOMER', 144_900)).toBe(false)
  })

  it('validates entered VND amounts against remaining or refundable limits', () => {
    expect(parsePaymentAmount('')).toBeNull()
    expect(parsePaymentAmount('0')).toBeNull()
    expect(parsePaymentAmount('-50000')).toBeNull()
    expect(parsePaymentAmount('12.345')).toBeNull()
    expect(parsePaymentAmount('338100')).toBe(338_100)

    expect(validatePaymentAmount('500000', 338_100, 'record').error).toContain('remaining balance')
    expect(validatePaymentAmount('200000', 144_900, 'refund').error).toContain(
      'refundable paid balance',
    )
    expect(validatePaymentAmount('338100', 338_100, 'record')).toEqual({
      amount: 338_100,
      error: null,
    })
  })
})

describe('applyOfflinePayment lifecycle', () => {
  it('completes book -> deposit request -> confirm deposit -> settle remainder -> admin refund', () => {
    const now = '2026-12-22T09:15:00'

    // 1. Customer requests 30% deposit (PENDING)
    const step1 = applyOfflinePayment(
      [],
      baseBooking,
      { payment_type: 'DEPOSIT', payment_method: 'BANK_TRANSFER' },
      'CUSTOMER',
      now,
    )
    expect(step1.payment).toMatchObject({
      payment_type: 'DEPOSIT',
      payment_method: 'BANK_TRANSFER',
      payment_status: 'PENDING',
      amount: 144_900,
      paid_at: null,
    })
    expect(computePaidAmount(step1.payments)).toBe(0)

    // Repeat customer request is idempotent
    const repeat = applyOfflinePayment(
      step1.payments,
      baseBooking,
      { payment_type: 'DEPOSIT', payment_method: 'CASH' },
      'CUSTOMER',
      now,
    )
    expect(repeat.payments).toHaveLength(1)

    // 2. Admin confirms the pending deposit in place
    const step2 = applyOfflinePayment(
      step1.payments,
      baseBooking,
      { payment_type: 'DEPOSIT' },
      'ADMIN',
      '2026-12-22T09:30:00',
    )
    expect(step2.payments).toHaveLength(1)
    expect(step2.payment).toMatchObject({
      id: step1.payment.id,
      payment_status: 'PAID',
      amount: 144_900,
      payment_method: 'BANK_TRANSFER',
      paid_at: '2026-12-22T09:30:00',
    })
    expect(computePaidAmount(step2.payments)).toBe(144_900)

    // Duplicate deposit is rejected
    expect(() =>
      applyOfflinePayment(
        step2.payments,
        baseBooking,
        { payment_type: 'DEPOSIT', amount: 144_900, payment_method: 'CASH' },
        'ADMIN',
      ),
    ).toThrow('already been paid')

    // 3. Admin records remainder to settle in full
    const step3 = applyOfflinePayment(
      step2.payments,
      { ...baseBooking, status: 'CONFIRMED' },
      { payment_type: 'REMAINDER', amount: 338_100, payment_method: 'CASH' },
      'ADMIN',
      '2026-12-22T20:30:00',
    )
    expect(step3.payments).toHaveLength(2)
    expect(computePaidAmount(step3.payments)).toBe(483_000)
    expect(computeBalanceDue(baseBooking.total_amount, computePaidAmount(step3.payments))).toBe(0)

    // Customers cannot issue refunds
    expect(() =>
      applyOfflinePayment(
        step3.payments,
        { ...baseBooking, status: 'COMPLETED' },
        { payment_type: 'REFUND', amount: 483_000, payment_method: 'CASH' },
        'CUSTOMER',
      ),
    ).toThrow('Only an admin')

    // 4. Admin issues full refund (allowed even if booking is CANCELLED)
    const step4 = applyOfflinePayment(
      step3.payments,
      { ...baseBooking, status: 'CANCELLED' },
      { payment_type: 'REFUND', amount: 483_000, payment_method: 'BANK_TRANSFER' },
      'ADMIN',
      '2026-12-22T21:00:00',
    )
    expect(step4.payments).toHaveLength(3)
    expect(step4.payment).toMatchObject({
      payment_type: 'REFUND',
      payment_status: 'PAID',
      amount: 483_000,
      payment_method: 'BANK_TRANSFER',
    })
    expect(computePaidAmount(step4.payments)).toBe(0)

    // 5. After a full refund, a new deposit request is allowed again on PENDING/CONFIRMED
    const step5 = applyOfflinePayment(
      step4.payments,
      { ...baseBooking, status: 'CONFIRMED' },
      { payment_type: 'DEPOSIT', payment_method: 'CASH' },
      'CUSTOMER',
      '2026-12-22T21:15:00',
    )
    expect(step5.payment).toMatchObject({
      payment_type: 'DEPOSIT',
      payment_status: 'PENDING',
      payment_method: 'CASH',
      amount: 144_900,
    })
  })

  it('closes a pending deposit as FAILED when an admin collects the full balance directly', () => {
    const requested = applyOfflinePayment(
      [],
      baseBooking,
      { payment_type: 'DEPOSIT', payment_method: 'BANK_TRANSFER' },
      'CUSTOMER',
    )
    const settled = applyOfflinePayment(
      requested.payments,
      baseBooking,
      { payment_type: 'FULL', amount: 483_000, payment_method: 'CASH' },
      'ADMIN',
      '2026-12-22T18:00:00',
    )
    expect(settled.payments[0].payment_status).toBe('FAILED')
    expect(settled.payments[1]).toMatchObject({
      payment_type: 'FULL',
      payment_status: 'PAID',
      amount: 483_000,
    })
    expect(computePaidAmount(settled.payments)).toBe(483_000)
  })

  it('marks pending deposits FAILED on cancellation and syncs booking views', () => {
    const requested = applyOfflinePayment(
      [],
      baseBooking,
      { payment_type: 'DEPOSIT', payment_method: 'BANK_TRANSFER' },
      'CUSTOMER',
    )
    const syncedPending = syncApiBookingWithPayments(baseBooking, requested.payments)
    expect(syncedPending.paid_amount).toBe(0)
    expect(syncedPending.pending_deposit_amount).toBe(144_900)
    expect(syncedPending.pending_deposit_method).toBe('BANK_TRANSFER')

    const cancelled = failPendingPayments(requested.payments)
    expect(cancelled[0].payment_status).toBe('FAILED')

    const customerBooking: Booking = {
      id: 'BK-1001',
      pitchId: 1,
      pitchName: baseBooking.field_name,
      address: '88 Phan Đăng Lưu',
      date: baseBooking.booking_date,
      startTime: '19:00',
      endTime: '20:30',
      durationHours: 1.5,
      pricePerHour: 322_000,
      total: 483_000,
      paidAmount: 0,
      pendingDepositAmount: 144_900,
      pendingDepositMethod: 'BANK_TRANSFER',
      createdAt: '2026-12-22T09:00:00Z',
    }
    const syncedCancelled = syncBookingWithPayments(customerBooking, cancelled)
    expect(syncedCancelled.paidAmount).toBe(0)
    expect(syncedCancelled.pendingDepositAmount).toBeUndefined()
    expect(bookingNumericId(customerBooking)).toBe(1001)
  })
})

describe('seedSamplePayments and timestamp formatting', () => {
  it('seeds deposit + remainder for completed rows and pending deposit for pending rows', () => {
    const rows: ApiBooking[] = [
      { ...baseBooking, booking_id: 2000, status: 'COMPLETED', paid_amount: 483_000 },
      {
        ...baseBooking,
        booking_id: 2001,
        status: 'PENDING',
        paid_amount: 0,
        pending_deposit_amount: 144_900,
        pending_deposit_method: 'BANK_TRANSFER',
      },
      { ...baseBooking, booking_id: 2002, status: 'PENDING', paid_amount: 0 },
    ]
    const seeded = seedSamplePayments(rows)
    expect(seeded[2000]).toHaveLength(2)
    expect(computePaidAmount(seeded[2000])).toBe(483_000)
    expect(seeded[2001]).toHaveLength(1)
    expect(seeded[2001][0].payment_status).toBe('PENDING')
    expect(seeded[2002]).toEqual([])
  })

  it('formats Vietnam ISO timestamps and empty status fallbacks', () => {
    expect(formatPaymentTimestamp('2026-12-22T09:15:30', 'PAID')).toBe('22 Dec, 09:15')
    expect(formatPaymentTimestamp(null, 'PENDING')).toBe('Awaiting desk verification')
    expect(formatPaymentTimestamp(null, 'FAILED')).toBe('Not completed')
  })
})
