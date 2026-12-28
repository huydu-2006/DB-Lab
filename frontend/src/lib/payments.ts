import { APP_TIME_ZONE } from './booking'
import { formatCurrency } from './format'
import type { ApiBooking, ApiPayment } from './api'
import type { Booking, PaymentMethod, PaymentStatus, PaymentType } from './types'

export const DEPOSIT_SHARE = 0.3

export const PAYMENT_METHOD_OPTIONS: readonly (readonly [PaymentMethod, string])[] = [
  ['CASH', 'Cash'],
  ['BANK_TRANSFER', 'Bank transfer'],
]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
}

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  DEPOSIT: 'Deposit',
  FULL: 'Full payment',
  REMAINDER: 'Remainder',
  REFUND: 'Refund',
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDING: 'Pending',
  PAID: 'Paid',
  FAILED: 'Failed',
}

export const PAYABLE_BOOKING_STATUSES = new Set(['PENDING', 'CONFIRMED', 'COMPLETED'])

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method as PaymentMethod] ?? method
}

export function paymentTypeLabel(type: string): string {
  return PAYMENT_TYPE_LABELS[type as PaymentType] ?? type
}

export function paymentStatusLabel(status: string): string {
  return PAYMENT_STATUS_LABELS[status as PaymentStatus] ?? status
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

/** Net paid total from payment records (PAID inflows minus PAID refunds). */
export function computePaidAmount(payments: readonly ApiPayment[]): number {
  let sum = 0
  for (const payment of payments) {
    if (payment.payment_status !== 'PAID') continue
    sum += payment.payment_type === 'REFUND' ? -payment.amount : payment.amount
  }
  return Math.max(0, roundMoney(sum))
}

export function findPendingDeposit(payments: readonly ApiPayment[]): ApiPayment | null {
  return (
    payments.find(
      (payment) =>
        payment.payment_type === 'DEPOSIT' && payment.payment_status === 'PENDING',
    ) ?? null
  )
}

export function computeBalanceDue(totalAmount: number, paidAmount: number): number {
  return Math.max(0, roundMoney(totalAmount - paidAmount))
}

export function canRecordPayment(bookingStatus: string, balanceDue: number): boolean {
  return PAYABLE_BOOKING_STATUSES.has(bookingStatus) && balanceDue > 0
}

export function canRefundPayment(role: string, paidAmount: number): boolean {
  return role === 'ADMIN' && paidAmount > 0
}

/** Mirrors backend settlement types: FULL when paying the entire amount at once from zero. */
export function chooseSettlementPaymentType(
  paidAmount: number,
  amount: number,
  balanceDue: number,
): 'FULL' | 'REMAINDER' {
  return paidAmount <= 0 && amount === balanceDue ? 'FULL' : 'REMAINDER'
}

/** Default refund method matches the most recent settled inflow, falling back to cash. */
export function defaultRefundMethod(payments: readonly ApiPayment[]): PaymentMethod {
  for (let index = payments.length - 1; index >= 0; index -= 1) {
    const entry = payments[index]
    if (
      entry.payment_status === 'PAID' &&
      entry.payment_type !== 'REFUND' &&
      entry.payment_method in PAYMENT_METHOD_LABELS
    ) {
      return entry.payment_method as PaymentMethod
    }
  }
  return 'CASH'
}

export function parsePaymentAmount(raw: string): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value <= 0) return null
  if (Math.round(value * 100) !== value * 100) return null
  return value
}

export function validatePaymentAmount(
  raw: string,
  maxAmount: number,
  kind: 'record' | 'refund',
): { amount: number | null; error: string | null } {
  const amount = parsePaymentAmount(raw)
  if (amount === null) {
    return { amount: null, error: 'Enter a positive amount in VND.' }
  }
  if (amount > maxAmount) {
    const label = kind === 'refund' ? 'refundable paid balance' : 'remaining balance'
    return {
      amount: null,
      error: `Amount exceeds the ${label} (${formatCurrency(maxAmount)}).`,
    }
  }
  return { amount, error: null }
}

export type BookingPaymentSummary = {
  label: string
  tone: 'pending' | 'paid' | 'partial' | 'unpaid'
}

/** One-line payment summary shown on admin rows and customer booking plates. */
export function describeBookingPayment(input: {
  bookingStatus: string
  totalAmount: number
  paidAmount: number
  pendingDepositAmount?: number
}): BookingPaymentSummary {
  // Cancelled and no-show bookings owe nothing, as on their invoice.
  if (!PAYABLE_BOOKING_STATUSES.has(input.bookingStatus)) {
    return input.paidAmount > 0
      ? { label: `Paid ${formatCurrency(input.paidAmount)}`, tone: 'partial' }
      : { label: 'Nothing due', tone: 'unpaid' }
  }
  if (input.pendingDepositAmount && input.pendingDepositAmount > 0) {
    return {
      label: `Deposit pending · ${formatCurrency(input.pendingDepositAmount)}`,
      tone: 'pending',
    }
  }
  if (input.paidAmount <= 0) {
    return { label: 'Unpaid', tone: 'unpaid' }
  }
  if (input.paidAmount >= input.totalAmount) {
    return { label: 'Paid in full', tone: 'paid' }
  }
  const balanceDue = computeBalanceDue(input.totalAmount, input.paidAmount)
  return {
    label: `Paid ${formatCurrency(input.paidAmount)} · ${formatCurrency(balanceDue)} due`,
    tone: 'partial',
  }
}

/** Current Vietnam timestamp as "YYYY-MM-DDTHH:MM:SS" without relying on the host timezone. */
export function nowVietnamISO(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}:${get('second')}`
}

/** Formats a Vietnam-time ISO timestamp stored by the API into "22 Dec, 09:15". */
export function formatPaymentTimestamp(paidAt: string | null, status: string): string {
  if (!paidAt) {
    if (status === 'PENDING') return 'Awaiting desk verification'
    if (status === 'FAILED') return 'Not completed'
    return '—'
  }
  const match = paidAt.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!match) return paidAt
  const [, year, month, day, hour, minute] = match
  const dateLabel = new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(
    'en-GB',
    { day: 'numeric', month: 'short' },
  )
  return `${dateLabel}, ${hour}:${minute}`
}

/** Numeric key shared between a Booking ("BK-1001" or dbId) and its payment ledger. */
export function bookingNumericId(booking: Pick<Booking, 'id' | 'dbId'>): number | null {
  if (booking.dbId !== undefined) return booking.dbId
  const parsed = Number(booking.id.replace(/^BK-/i, ''))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

/** Builds initial payment history rows for offline sample bookings. */
export function seedSamplePayments(rows: readonly ApiBooking[]): Record<number, ApiPayment[]> {
  const ledger: Record<number, ApiPayment[]> = {}
  for (const row of rows) {
    const baseId = row.booking_id * 100
    if (row.pending_deposit_amount && row.pending_deposit_amount > 0) {
      ledger[row.booking_id] = [
        {
          id: baseId + 1,
          booking_id: row.booking_id,
          amount: row.pending_deposit_amount,
          payment_type: 'DEPOSIT',
          payment_method: row.pending_deposit_method ?? 'BANK_TRANSFER',
          payment_status: 'PENDING',
          paid_at: null,
        },
      ]
      continue
    }

    if (row.paid_amount >= row.total_amount && row.total_amount > 0) {
      const deposit = Math.round(row.pitch_amount * DEPOSIT_SHARE)
      if (deposit > 0 && deposit < row.total_amount) {
        ledger[row.booking_id] = [
          {
            id: baseId + 1,
            booking_id: row.booking_id,
            amount: deposit,
            payment_type: 'DEPOSIT',
            payment_method: 'BANK_TRANSFER',
            payment_status: 'PAID',
            paid_at: `${row.booking_date}T08:15:00`,
          },
          {
            id: baseId + 2,
            booking_id: row.booking_id,
            amount: computeBalanceDue(row.total_amount, deposit),
            payment_type: 'REMAINDER',
            payment_method: 'CASH',
            payment_status: 'PAID',
            paid_at: `${row.booking_date}T${row.end_time.slice(0, 5)}:00`,
          },
        ]
      } else {
        ledger[row.booking_id] = [
          {
            id: baseId + 1,
            booking_id: row.booking_id,
            amount: row.paid_amount,
            payment_type: 'FULL',
            payment_method: 'CASH',
            payment_status: 'PAID',
            paid_at: `${row.booking_date}T${row.end_time.slice(0, 5)}:00`,
          },
        ]
      }
      continue
    }

    if (row.paid_amount > 0) {
      ledger[row.booking_id] = [
        {
          id: baseId + 1,
          booking_id: row.booking_id,
          amount: row.paid_amount,
          payment_type: 'DEPOSIT',
          payment_method: 'BANK_TRANSFER',
          payment_status: 'PAID',
          paid_at: `${row.booking_date}T08:30:00`,
        },
      ]
      continue
    }

    ledger[row.booking_id] = []
  }
  return ledger
}

/**
 * Applies a payment action in offline mode using the exact business rules of
 * POST /api/payments (backend/app/routers/payments.py).
 */
export function applyOfflinePayment(
  existing: readonly ApiPayment[],
  booking: Pick<ApiBooking, 'booking_id' | 'status' | 'total_amount' | 'pitch_amount'>,
  input: {
    payment_type: PaymentType
    amount?: number
    payment_method?: PaymentMethod
  },
  actorRole: string,
  nowISO = nowVietnamISO(),
): { payments: ApiPayment[]; payment: ApiPayment } {
  const isDeposit = input.payment_type === 'DEPOSIT'
  const isRefund = input.payment_type === 'REFUND'
  const isCustomer = actorRole === 'CUSTOMER'

  if ((isCustomer && !isDeposit) || (isRefund && actorRole !== 'ADMIN')) {
    throw new Error('Only an admin can record this payment type')
  }

  const allowedStatuses = isCustomer
    ? new Set(['PENDING', 'CONFIRMED'])
    : PAYABLE_BOOKING_STATUSES
  if (!isRefund && !allowedStatuses.has(booking.status)) {
    throw new Error(`Cannot record a payment on a booking with status ${booking.status}`)
  }

  const paid = computePaidAmount(existing)
  const pending = findPendingDeposit(existing)
  if (isCustomer && pending) {
    return { payments: [...existing], payment: pending }
  }

  const balance = computeBalanceDue(booking.total_amount, paid)
  let amount = input.amount
  let method = input.payment_method

  if (isDeposit) {
    // A fully refunded deposit no longer counts, so a new one is allowed.
    if (
      paid > 0 &&
      existing.some(
        (entry) => entry.payment_type === 'DEPOSIT' && entry.payment_status === 'PAID',
      )
    ) {
      throw new Error('A deposit has already been paid')
    }
    if (isCustomer) {
      amount = Math.round(booking.pitch_amount * DEPOSIT_SHARE)
    } else if (pending) {
      if (amount === undefined) amount = pending.amount
      if (method === undefined) method = pending.payment_method as PaymentMethod
    }
  }

  if (!method) {
    throw new Error('A payment method is required')
  }
  if (amount === undefined || amount <= 0) {
    throw new Error('A positive amount is required')
  }

  const limit = isRefund ? paid : balance
  if (amount > limit) {
    const label = isRefund ? 'refundable amount' : 'outstanding balance'
    throw new Error(`Amount exceeds the ${label} (${formatCurrency(limit)})`)
  }

  const nextStatus: PaymentStatus = isCustomer ? 'PENDING' : 'PAID'
  const paidAt = isCustomer ? null : nowISO

  if (pending && isDeposit) {
    const updated: ApiPayment = {
      ...pending,
      amount,
      payment_method: method,
      payment_status: nextStatus,
      paid_at: paidAt,
    }
    return {
      payments: existing.map((entry) => (entry.id === pending.id ? updated : entry)),
      payment: updated,
    }
  }

  const nextId =
    existing.reduce((max, entry) => Math.max(max, entry.id), booking.booking_id * 100) + 1
  const created: ApiPayment = {
    id: nextId,
    booking_id: booking.booking_id,
    amount,
    payment_type: input.payment_type,
    payment_method: method,
    payment_status: nextStatus,
    paid_at: paidAt,
  }

  const shouldClosePending =
    Boolean(pending) && !isRefund && !isDeposit && amount === balance
  const base = shouldClosePending
    ? existing.map((entry) =>
        entry.id === pending!.id ? { ...entry, payment_status: 'FAILED' } : entry,
      )
    : [...existing]

  return {
    payments: [...base, created],
    payment: created,
  }
}

/** Mirrors booking cancellation and no-show: any pending deposit request becomes FAILED. */
export function failPendingPayments(existing: readonly ApiPayment[]): ApiPayment[] {
  return existing.map((entry) =>
    entry.payment_status === 'PENDING' ? { ...entry, payment_status: 'FAILED' } : entry,
  )
}

export function syncApiBookingWithPayments(
  row: ApiBooking,
  payments: readonly ApiPayment[] | undefined,
): ApiBooking {
  if (!payments) return row
  const paidAmount = computePaidAmount(payments)
  const pending = findPendingDeposit(payments)
  return {
    ...row,
    paid_amount: paidAmount,
    pending_deposit_amount: pending ? pending.amount : 0,
    pending_deposit_method: pending ? (pending.payment_method as PaymentMethod) : null,
  }
}

export function syncBookingWithPayments(
  booking: Booking,
  payments: readonly ApiPayment[] | undefined,
): Booking {
  if (!payments) return booking
  const paidAmount = computePaidAmount(payments)
  const pending = findPendingDeposit(payments)
  return {
    ...booking,
    paidAmount,
    pendingDepositAmount: pending ? pending.amount : undefined,
    pendingDepositMethod: pending ? (pending.payment_method as PaymentMethod) : null,
  }
}
