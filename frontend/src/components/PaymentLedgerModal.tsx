import { useState } from 'react'
import { apiBookingToBooking, type ApiBooking, type ApiPayment } from '../lib/api'
import { formatCurrency, formatDate, formatTimeRange } from '../lib/format'
import {
  PAYABLE_BOOKING_STATUSES,
  PAYMENT_METHOD_OPTIONS,
  canRecordPayment,
  canRefundPayment,
  chooseSettlementPaymentType,
  computeBalanceDue,
  defaultRefundMethod,
  describeBookingPayment,
  findPendingDeposit,
  paymentMethodLabel,
  paymentTypeLabel,
  validatePaymentAmount,
} from '../lib/payments'
import type { PaymentMethod } from '../lib/types'
import { PaymentHistoryList } from './PaymentHistoryList'
import { Field, Select, inputClass, inputErrorClass } from './ui/Field'
import { AlertIcon } from './ui/Icons'
import { Modal } from './ui/Modal'
import { StatStrip } from './ui/StatStrip'
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'

type PaymentLedgerModalProps = {
  booking: ApiBooking | null
  role: string
  payments: readonly ApiPayment[] | undefined
  loading: boolean
  error: string | null
  submitting: boolean
  actionError: string | null
  onRetry: () => void
  onConfirmDeposit: (booking: ApiBooking) => Promise<void>
  onRecordPayment: (
    booking: ApiBooking,
    input: {
      amount: number
      payment_type: 'FULL' | 'REMAINDER'
      payment_method: PaymentMethod
    },
  ) => Promise<boolean>
  onRefund: (
    booking: ApiBooking,
    input: {
      amount: number
      payment_method: PaymentMethod
    },
  ) => Promise<boolean>
  onViewInvoice?: (bookingId: number) => void
  onClose: () => void
}

const FINAL_STATUSES = new Set(['CANCELLED', 'NO_SHOW'])

function RecordPaymentForm({
  booking,
  balanceDue,
  hasPendingDeposit,
  submitting,
  onSubmit,
}: {
  booking: ApiBooking
  balanceDue: number
  hasPendingDeposit: boolean
  submitting: boolean
  onSubmit: (input: {
    amount: number
    payment_type: 'FULL' | 'REMAINDER'
    payment_method: PaymentMethod
  }) => Promise<boolean>
}) {
  const [amountInput, setAmountInput] = useState(String(balanceDue))
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [fieldError, setFieldError] = useState<string | null>(null)

  const previewValidation = validatePaymentAmount(amountInput, balanceDue, 'record')
  const paymentType = chooseSettlementPaymentType(
    booking.paid_amount,
    previewValidation.amount ?? balanceDue,
    balanceDue,
  )
  const closesPendingDeposit =
    hasPendingDeposit && previewValidation.amount === balanceDue

  const handleSubmit = async () => {
    const validated = validatePaymentAmount(amountInput, balanceDue, 'record')
    if (validated.error || validated.amount === null) {
      setFieldError(validated.error)
      return
    }
    setFieldError(null)
    await onSubmit({
      amount: validated.amount,
      payment_type: chooseSettlementPaymentType(
        booking.paid_amount,
        validated.amount,
        balanceDue,
      ),
      payment_method: method,
    })
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit()
      }}
      className="rounded-[2px] border border-line bg-plate-tint p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="field-label">Record payment</h3>
        <span className="text-xs text-ink-muted">
          Recorded as <span className="font-semibold text-ink">{paymentTypeLabel(paymentType)}</span>
        </span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field
          label="Amount (₫)"
          htmlFor={`record-amount-${booking.booking_id}`}
          hint={`Remaining balance: ${formatCurrency(balanceDue)}`}
          error={fieldError ?? undefined}
        >
          <input
            id={`record-amount-${booking.booking_id}`}
            name="paymentAmount"
            type="number"
            inputMode="numeric"
            min="1"
            max={balanceDue}
            step="1"
            disabled={submitting}
            value={amountInput}
            onChange={(event) => {
              setAmountInput(event.target.value)
              setFieldError(null)
            }}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={`record-amount-${booking.booking_id}-message`}
            className={`${inputClass} ${fieldError ? inputErrorClass : ''}`}
          />
        </Field>

        <Field label="Payment method" htmlFor={`record-method-${booking.booking_id}`}>
          <Select
            id={`record-method-${booking.booking_id}`}
            name="paymentMethod"
            value={method}
            disabled={submitting}
            onChange={(event) => setMethod(event.target.value as PaymentMethod)}
          >
            {PAYMENT_METHOD_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {closesPendingDeposit && (
        <p className="mt-2.5 text-xs text-ink-muted">
          Collecting the full remaining balance will close the customer&apos;s pending deposit request.
        </p>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className={`${buttonClass('primary', 'md')} w-full sm:w-auto`}
        >
          {submitting ? 'Saving…' : 'Record payment'}
        </button>
      </div>
    </form>
  )
}

function RefundSection({
  booking,
  payments,
  submitting,
  onSubmit,
}: {
  booking: ApiBooking
  payments: readonly ApiPayment[] | undefined
  submitting: boolean
  onSubmit: (input: { amount: number; payment_method: PaymentMethod }) => Promise<boolean>
}) {
  const [step, setStep] = useState<'idle' | 'form' | 'confirm'>('idle')
  const [amountInput, setAmountInput] = useState(String(booking.paid_amount))
  const [methodOverride, setMethodOverride] = useState<PaymentMethod | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)

  const method = methodOverride ?? defaultRefundMethod(payments ?? [])
  const validated = validatePaymentAmount(amountInput, booking.paid_amount, 'refund')

  const reviewRefund = () => {
    const check = validatePaymentAmount(amountInput, booking.paid_amount, 'refund')
    if (check.error || check.amount === null) {
      setFieldError(check.error)
      return
    }
    setFieldError(null)
    setStep('confirm')
  }

  const confirmRefund = async () => {
    const check = validatePaymentAmount(amountInput, booking.paid_amount, 'refund')
    if (check.error || check.amount === null) {
      setFieldError(check.error)
      setStep('form')
      return
    }
    const ok = await onSubmit({ amount: check.amount, payment_method: method })
    if (ok) setStep('idle')
  }

  return (
    <section aria-labelledby={`refund-heading-${booking.booking_id}`} className="border-t border-line pt-4">
      {step === 'idle' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 id={`refund-heading-${booking.booking_id}`} className="field-label">
              Refund · Admin
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Up to {formatCurrency(booking.paid_amount)} paid can be refunded.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setAmountInput(String(booking.paid_amount))
              setFieldError(null)
              setStep('form')
            }}
            className={`${buttonClass('secondary', 'sm')} hover:border-danger/50 hover:text-danger focus-visible:outline-danger`}
          >
            Refund
          </button>
        </div>
      )}

      {step === 'form' && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            reviewRefund()
          }}
          className="rounded-[2px] border border-line bg-surface p-4"
        >
          <h3 id={`refund-heading-${booking.booking_id}`} className="field-label">
            Issue a refund
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field
              label="Refund amount (₫)"
              htmlFor={`refund-amount-${booking.booking_id}`}
              hint={`Refundable balance: ${formatCurrency(booking.paid_amount)}`}
              error={fieldError ?? undefined}
            >
              <input
                id={`refund-amount-${booking.booking_id}`}
                name="refundAmount"
                type="number"
                inputMode="numeric"
                min="1"
                max={booking.paid_amount}
                step="1"
                disabled={submitting}
                value={amountInput}
                onChange={(event) => {
                  setAmountInput(event.target.value)
                  setFieldError(null)
                }}
                aria-invalid={Boolean(fieldError)}
                aria-describedby={`refund-amount-${booking.booking_id}-message`}
                className={`${inputClass} ${fieldError ? inputErrorClass : ''}`}
              />
            </Field>

            <Field label="Refund method" htmlFor={`refund-method-${booking.booking_id}`}>
              <Select
                id={`refund-method-${booking.booking_id}`}
                name="refundMethod"
                value={method}
                disabled={submitting}
                onChange={(event) => setMethodOverride(event.target.value as PaymentMethod)}
              >
                {PAYMENT_METHOD_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setFieldError(null)
                setStep('idle')
              }}
              className={buttonClass('secondary', 'sm')}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`${buttonClass('secondary', 'sm')} hover:border-danger/50 hover:text-danger focus-visible:outline-danger`}
            >
              Continue to confirm
            </button>
          </div>
        </form>
      )}

      {step === 'confirm' && validated.amount !== null && (
        <div
          role="region"
          aria-labelledby={`refund-heading-${booking.booking_id}`}
          className="rounded-[2px] border border-danger/40 bg-danger-soft p-4"
        >
          <h3 id={`refund-heading-${booking.booking_id}`} className="field-label text-danger">
            Confirm refund
          </h3>
          <p className="mt-1.5 text-sm font-medium text-ink">
            Refund {formatCurrency(validated.amount)} via {paymentMethodLabel(method)} for BK-
            {booking.booking_id}?
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            This records a refund entry, reduces the booking&apos;s paid balance, and deducts from
            reported revenue.
          </p>
          <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStep('form')}
              className={buttonClass('secondary', 'sm')}
            >
              Back
            </button>
            <button
              type="button"
              autoFocus
              disabled={submitting}
              onClick={() => void confirmRefund()}
              className={buttonClass('danger', 'sm')}
            >
              {submitting ? 'Refunding…' : 'Yes, issue refund'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/**
 * Admin payment workbench for a single booking:
 * summary figures, pending deposit verification, history, Record payment, and Admin Refund.
 */
export function PaymentLedgerModal({
  booking,
  role,
  payments,
  loading,
  error,
  submitting,
  actionError,
  onRetry,
  onConfirmDeposit,
  onRecordPayment,
  onRefund,
  onViewInvoice,
  onClose,
}: PaymentLedgerModalProps) {
  if (!booking) return null

  const mapped = apiBookingToBooking(booking)
  const voided = FINAL_STATUSES.has(booking.status)
  const balanceDue = voided ? 0 : computeBalanceDue(booking.total_amount, booking.paid_amount)
  const pendingFromHistory = payments ? findPendingDeposit(payments) : null
  const pendingAmount = pendingFromHistory?.amount ?? booking.pending_deposit_amount ?? 0
  const pendingMethod = pendingFromHistory?.payment_method ?? booking.pending_deposit_method ?? null
  const hasPendingDeposit = pendingAmount > 0 && !voided
  const summary = describeBookingPayment({
    bookingStatus: booking.status,
    totalAmount: booking.total_amount,
    paidAmount: booking.paid_amount,
    pendingDepositAmount: hasPendingDeposit ? pendingAmount : 0,
  })
  const canRecord = canRecordPayment(booking.status, balanceDue)
  const canRefund = canRefundPayment(role, booking.paid_amount)

  const breakdownHint =
    booking.service_amount > 0
      ? `Pitch ${formatCurrency(booking.pitch_amount)} + Extras ${formatCurrency(booking.service_amount)}`
      : 'Pitch fee'

  return (
    <Modal
      open
      onClose={onClose}
      title={`Payments · BK-${booking.booking_id}`}
      description={`${booking.field_name} · ${booking.user_name} · ${formatDate(mapped.date)}, ${formatTimeRange(mapped.startTime, mapped.durationHours)}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <StatusMark status={booking.status} />
            <span
              className={
                summary.tone === 'pending'
                  ? 'font-medium text-prime-ink'
                  : summary.tone === 'paid'
                    ? 'font-medium text-brand-strong'
                    : 'text-ink-muted'
              }
            >
              {summary.label}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {onViewInvoice && (
              <button
                type="button"
                onClick={() => onViewInvoice(booking.booking_id)}
                disabled={submitting}
                className={buttonClass('secondary', 'md')}
              >
                Invoice
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={buttonClass('secondary', 'md')}
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <StatStrip
          className="grid-cols-2 sm:grid-cols-3"
          items={[
            { label: 'Total', value: formatCurrency(booking.total_amount), hint: breakdownHint },
            { label: 'Paid', value: formatCurrency(booking.paid_amount), hint: 'net settled' },
            {
              label: 'Remaining',
              value: formatCurrency(balanceDue),
              hint: voided
                ? 'nothing to collect'
                : balanceDue === 0 && booking.paid_amount > 0
                  ? 'settled in full'
                  : hasPendingDeposit
                    ? 'deposit awaiting check'
                    : 'balance due',
              wide: true,
            },
          ]}
        />

        {actionError && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {actionError}
          </p>
        )}

        {hasPendingDeposit && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-prime-line bg-prime-soft/60 px-4 py-3">
            <div className="min-w-0">
              <p className="field-label text-prime-ink">Deposit awaiting verification</p>
              <p className="mt-0.5 text-sm font-medium text-ink">
                {formatCurrency(pendingAmount)}
                {pendingMethod ? ` · ${paymentMethodLabel(pendingMethod)}` : ''}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void onConfirmDeposit(booking)}
              className={buttonClass('primary', 'sm')}
            >
              {submitting ? 'Confirming…' : 'Confirm deposit'}
            </button>
          </div>
        )}

        <section aria-labelledby={`history-heading-${booking.booking_id}`}>
          <h3 id={`history-heading-${booking.booking_id}`} className="field-label">
            Payment history
          </h3>
          <div className="mt-2 rounded-[2px] border border-line bg-surface p-3.5">
            <PaymentHistoryList
              payments={payments}
              loading={loading}
              error={error}
              onRetry={onRetry}
            />
          </div>
        </section>

        {canRecord ? (
          <RecordPaymentForm
            key={`record-${booking.booking_id}-${balanceDue}`}
            booking={booking}
            balanceDue={balanceDue}
            hasPendingDeposit={hasPendingDeposit}
            submitting={submitting}
            onSubmit={(input) => onRecordPayment(booking, input)}
          />
        ) : balanceDue === 0 && PAYABLE_BOOKING_STATUSES.has(booking.status) ? (
          <p className="border-y border-line py-2.5 text-sm font-medium text-brand-strong">
            This booking is paid in full.
          </p>
        ) : (
          <p className="border-y border-line py-2.5 font-serif text-sm italic text-ink-muted">
            New payments cannot be recorded on cancelled or no-show bookings.
          </p>
        )}

        {canRefund && (
          <RefundSection
            key={`refund-${booking.booking_id}-${booking.paid_amount}`}
            booking={booking}
            payments={payments}
            submitting={submitting}
            onSubmit={(input) => onRefund(booking, input)}
          />
        )}
      </div>
    </Modal>
  )
}
