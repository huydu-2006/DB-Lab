import { describe, expect, it } from 'vitest'
import type { ApiBooking, ApiPayment } from './api'
import {
  buildOfflineInvoiceFromApiBooking,
  buildOfflineInvoiceFromBooking,
  formatIssuedAt,
  invoiceDocumentLabel,
  invoiceDurationHours,
  isVoidedInvoice,
} from './invoice'
import type { Booking } from './types'

const sampleRow: ApiBooking = {
  booking_id: 42,
  user_id: 3,
  user_name: 'Anh Nam',
  walk_in_name: 'Anh Nam',
  walk_in_phone: '0911222333',
  field_id: 1,
  field_name: 'BK-88 Arena – Court 1',
  booking_date: '2026-12-23',
  start_time: '17:15',
  end_time: '18:45',
  status: 'CONFIRMED',
  pitch_amount: 483_000,
  service_amount: 70_000,
  total_amount: 553_000,
  paid_amount: 144_900,
  services: [
    {
      id: 1,
      service_id: 2,
      name: 'Ball Rental',
      unit: 'MATCH',
      quantity: 1,
      unit_price: 50_000,
      subtotal: 50_000,
    },
    {
      id: 2,
      service_id: 1,
      name: 'Bottled Water',
      unit: 'BOTTLE',
      quantity: 2,
      unit_price: 10_000,
      subtotal: 20_000,
    },
  ],
}

const samplePayments: ApiPayment[] = [
  {
    id: 1,
    booking_id: 42,
    amount: 144_900,
    payment_type: 'DEPOSIT',
    payment_method: 'BANK_TRANSFER',
    payment_status: 'PENDING',
    paid_at: null,
  },
  {
    id: 2,
    booking_id: 42,
    amount: 144_900,
    payment_type: 'DEPOSIT',
    payment_method: 'CASH',
    payment_status: 'PAID',
    paid_at: '2026-12-22T09:15:00',
  },
  {
    id: 3,
    booking_id: 42,
    amount: 50_000,
    payment_type: 'REMAINDER',
    payment_method: 'CASH',
    payment_status: 'FAILED',
    paid_at: null,
  },
]

describe('invoice helpers', () => {
  it('classifies receipts, open invoices, and voided records', () => {
    expect(
      invoiceDocumentLabel({ booking_status: 'COMPLETED', paid_amount: 553_000, balance_due: 0 }),
    ).toBe('Receipt')
    expect(
      invoiceDocumentLabel({ booking_status: 'CONFIRMED', paid_amount: 144_900, balance_due: 408_100 }),
    ).toBe('Invoice')
    expect(
      invoiceDocumentLabel({ booking_status: 'PENDING', paid_amount: 0, balance_due: 553_000 }),
    ).toBe('Invoice')
    expect(
      invoiceDocumentLabel({ booking_status: 'CANCELLED', paid_amount: 0, balance_due: 0 }),
    ).toBe('Voided record')
    expect(isVoidedInvoice({ booking_status: 'NO_SHOW' })).toBe(true)
    expect(isVoidedInvoice({ booking_status: 'CONFIRMED' })).toBe(false)
  })

  it('computes quarter-hour durations and formats Vietnam issue timestamps', () => {
    expect(invoiceDurationHours('17:15', '18:45')).toBe(1.5)
    expect(invoiceDurationHours('17:15:00', '18:30:00')).toBe(1.25)
    expect(formatIssuedAt('2026-12-22T22:45:10')).toBe('22 Dec 2026, 22:45')
  })
})

describe('buildOfflineInvoiceFromApiBooking', () => {
  it('keeps only PAID payments, preserves walk-in phone, and computes balance due', () => {
    const invoice = buildOfflineInvoiceFromApiBooking(
      sampleRow,
      samplePayments,
      'A1 Lê Thanh Nghị, Bạch Mai, Hà Nội',
      '2026-12-22T22:45:10',
    )

    expect(invoice).toMatchObject({
      invoice_no: 'BK-42',
      issued_at: '2026-12-22T22:45:10',
      booking_status: 'CONFIRMED',
      customer_name: 'Anh Nam',
      customer_phone: '0911222333',
      pitch: 'BK-88 Arena – Court 1',
      address: 'A1 Lê Thanh Nghị, Bạch Mai, Hà Nội',
      pitch_amount: 483_000,
      service_amount: 70_000,
      total_amount: 553_000,
      paid_amount: 144_900,
      balance_due: 408_100,
    })
    expect(invoice.payments).toEqual([
      {
        id: 2,
        amount: 144_900,
        payment_type: 'DEPOSIT',
        payment_method: 'CASH',
        paid_at: '2026-12-22T09:15:00',
      },
    ])
  })

  it('sets balance_due to 0 on cancelled or no-show bookings and handles refunds', () => {
    const withRefund: ApiPayment[] = [
      ...samplePayments,
      {
        id: 4,
        booking_id: 42,
        amount: 144_900,
        payment_type: 'REFUND',
        payment_method: 'CASH',
        payment_status: 'PAID',
        paid_at: '2026-12-22T11:00:00',
      },
    ]
    const invoice = buildOfflineInvoiceFromApiBooking(
      { ...sampleRow, status: 'CANCELLED' },
      withRefund,
      'A1 Lê Thanh Nghị, Bạch Mai, Hà Nội',
      '2026-12-22T22:45:10',
    )
    expect(invoice.paid_amount).toBe(0)
    expect(invoice.balance_due).toBe(0)
    expect(invoice.payments).toHaveLength(2)
  })
})

describe('buildOfflineInvoiceFromBooking', () => {
  it('builds a matching customer receipt from Booking + settled payments', () => {
    const booking: Booking = {
      id: 'BK-1001',
      pitchId: 1,
      pitchName: 'BK-88 Arena – Court 1',
      address: 'A1 Lê Thanh Nghị, Bạch Mai, Hà Nội',
      date: '2026-12-23',
      startTime: '18:00',
      endTime: '19:30',
      durationHours: 1.5,
      pricePerHour: 322_000,
      pitchAmount: 483_000,
      total: 533_000,
      paidAmount: 533_000,
      status: 'CONFIRMED',
      services: [
        {
          serviceId: 2,
          name: 'Ball Rental',
          unit: 'MATCH',
          unitPrice: 50_000,
          quantity: 1,
          subtotal: 50_000,
        },
      ],
      createdAt: '2026-12-22T09:00:00Z',
    }
    const payments: ApiPayment[] = [
      {
        id: 10,
        booking_id: 1001,
        amount: 533_000,
        payment_type: 'FULL',
        payment_method: 'BANK_TRANSFER',
        payment_status: 'PAID',
        paid_at: '2026-12-22T12:00:00',
      },
    ]

    const invoice = buildOfflineInvoiceFromBooking(
      booking,
      payments,
      'Ron Smith',
      '0900000003',
      '2026-12-22T22:45:10',
    )
    expect(invoice.invoice_no).toBe('BK-1001')
    expect(invoice.customer_name).toBe('Ron Smith')
    expect(invoice.customer_phone).toBe('0900000003')
    expect(invoice.pitch_amount).toBe(483_000)
    expect(invoice.service_amount).toBe(50_000)
    expect(invoice.total_amount).toBe(533_000)
    expect(invoice.paid_amount).toBe(533_000)
    expect(invoice.balance_due).toBe(0)
    expect(invoiceDocumentLabel(invoice)).toBe('Receipt')
  })
})
