import type {
  ApiBooking,
  ApiBookingLineService,
  ApiInvoice,
  ApiInvoicePayment,
  ApiPayment,
} from './api'
import { bookingPitchAmount } from './bookingEdits'
import { toDecimalHours } from './format'
import { computePaidAmount, nowVietnamISO } from './payments'
import type { Booking } from './types'

const VOID_STATUSES = new Set(['CANCELLED', 'NO_SHOW'])

export type InvoiceDocumentLabel = 'Receipt' | 'Invoice' | 'Voided record'

export function isVoidedInvoice(
  invoice: Pick<ApiInvoice, 'booking_status'>,
): boolean {
  return VOID_STATUSES.has(invoice.booking_status)
}

/**
 * Classifies the document printed from a booking's live financial state:
 * settled bookings print as a Receipt, open balances as an Invoice, and
 * cancelled/no-show bookings as a Voided record.
 */
export function invoiceDocumentLabel(
  invoice: Pick<ApiInvoice, 'booking_status' | 'paid_amount' | 'balance_due'>,
): InvoiceDocumentLabel {
  if (isVoidedInvoice(invoice)) return 'Voided record'
  if (invoice.balance_due <= 0 && invoice.paid_amount > 0) return 'Receipt'
  return 'Invoice'
}

/** Duration in decimal hours between "HH:MM" (or "HH:MM:SS") strings. */
export function invoiceDurationHours(startTime: string, endTime: string): number {
  const start = startTime.slice(0, 5)
  const end = endTime.slice(0, 5)
  return Math.max(0.25, Math.round((toDecimalHours(end) - toDecimalHours(start)) * 60) / 60)
}

/** Formats an ISO Vietnam timestamp ("2026-12-22T22:45:10") as "22 Dec 2026, 22:45". */
export function formatIssuedAt(iso: string): string {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!match) return iso
  const [, year, month, day, hour, minute] = match
  const dateLabel = new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(
    'en-GB',
    { day: 'numeric', month: 'short', year: 'numeric' },
  )
  return `${dateLabel}, ${hour}:${minute}`
}

function settledPayments(payments: readonly ApiPayment[], fallbackTime: string): ApiInvoicePayment[] {
  return payments
    .filter((entry) => entry.payment_status === 'PAID')
    .sort((a, b) => {
      const aTime = a.paid_at ?? ''
      const bTime = b.paid_at ?? ''
      return aTime.localeCompare(bTime) || a.id - b.id
    })
    .map((entry) => ({
      id: entry.id,
      amount: entry.amount,
      payment_type: entry.payment_type,
      payment_method: entry.payment_method,
      paid_at: entry.paid_at ?? fallbackTime,
    }))
}

/**
 * Offline mirror of GET /api/bookings/{id}/invoice for AdminDashboard rows.
 * Only PAID payments appear on the invoice; cancelled and no-show bookings have
 * balance_due = 0.
 */
export function buildOfflineInvoiceFromApiBooking(
  row: ApiBooking,
  payments: readonly ApiPayment[],
  address: string,
  issuedAt = nowVietnamISO(),
): ApiInvoice {
  const settled = settledPayments(payments, issuedAt)
  const paidAmount = payments.length > 0 ? computePaidAmount(payments) : row.paid_amount
  const voided = VOID_STATUSES.has(row.status)
  const balanceDue = voided ? 0 : Math.max(0, Math.round((row.total_amount - paidAmount) * 100) / 100)
  return {
    invoice_no: `BK-${row.booking_id}`,
    issued_at: issuedAt,
    booking_status: row.status,
    customer_name: row.user_name,
    customer_phone: row.walk_in_name ? (row.walk_in_phone ?? null) : null,
    pitch: row.field_name,
    address,
    booking_date: row.booking_date,
    start_time: row.start_time.slice(0, 5),
    end_time: row.end_time.slice(0, 5),
    pitch_amount: row.pitch_amount,
    services: row.services.map((line) => ({ ...line })),
    service_amount: row.service_amount,
    total_amount: row.total_amount,
    payments: settled,
    paid_amount: paidAmount,
    balance_due: balanceDue,
  }
}

/** Offline mirror of GET /api/bookings/{id}/invoice for customer MyBookings plates. */
export function buildOfflineInvoiceFromBooking(
  booking: Booking,
  payments: readonly ApiPayment[],
  customerName: string,
  customerPhone: string | null = null,
  issuedAt = nowVietnamISO(),
): ApiInvoice {
  const services: ApiBookingLineService[] = (booking.services ?? []).map((line, index) => ({
    id: index + 1,
    service_id: line.serviceId ?? index + 1,
    name: line.name,
    unit: line.unit ?? 'ITEM',
    quantity: line.quantity,
    unit_price: line.unitPrice ?? Math.round(line.subtotal / Math.max(line.quantity, 1)),
    subtotal: line.subtotal,
  }))
  const serviceAmount = services.reduce((sum, line) => sum + line.subtotal, 0)
  const pitchAmount = bookingPitchAmount(booking)
  const totalAmount = pitchAmount + serviceAmount
  const settled = settledPayments(payments, issuedAt)
  const paidAmount =
    payments.length > 0 ? computePaidAmount(payments) : (booking.paidAmount ?? 0)
  const status = booking.status ?? 'CONFIRMED'
  const voided = VOID_STATUSES.has(status)
  const balanceDue = voided ? 0 : Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100)
  return {
    invoice_no: booking.id,
    issued_at: issuedAt,
    booking_status: status,
    customer_name: customerName,
    customer_phone: customerPhone,
    pitch: booking.pitchName,
    address: booking.address,
    booking_date: booking.date,
    start_time: booking.startTime.slice(0, 5),
    end_time: booking.endTime.slice(0, 5),
    pitch_amount: pitchAmount,
    services,
    service_amount: serviceAmount,
    total_amount: totalAmount,
    payments: settled,
    paid_amount: paidAmount,
    balance_due: balanceDue,
  }
}
