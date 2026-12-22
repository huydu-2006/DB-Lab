import type { ApiPayment } from '../lib/api'
import { formatCurrency } from '../lib/format'
import {
  formatPaymentTimestamp,
  paymentMethodLabel,
  paymentStatusLabel,
  paymentTypeLabel,
} from '../lib/payments'
import { Badge } from './ui/Badge'
import { AlertIcon } from './ui/Icons'

type PaymentHistoryListProps = {
  payments: readonly ApiPayment[] | undefined
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  emptyMessage?: string
}

function statusBadge(payment: ApiPayment): {
  tone: 'brand' | 'prime' | 'danger' | 'neutral'
  label: string
} {
  if (payment.payment_status === 'PAID' && payment.payment_type === 'REFUND') {
    return { tone: 'danger', label: 'Refunded' }
  }
  if (payment.payment_status === 'PAID') {
    return { tone: 'brand', label: paymentStatusLabel('PAID') }
  }
  if (payment.payment_status === 'PENDING') {
    return { tone: 'prime', label: paymentStatusLabel('PENDING') }
  }
  return { tone: 'neutral', label: paymentStatusLabel(payment.payment_status) }
}

/**
 * Hairline-ruled payment ledger list shared by Staff/Admin and Customers.
 * Covers loading, error, empty, and settled/pending/refunded rows.
 */
export function PaymentHistoryList({
  payments,
  loading = false,
  error = null,
  onRetry,
  emptyMessage = 'No payments recorded yet.',
}: PaymentHistoryListProps) {
  if (loading) {
    return (
      <div aria-busy="true" aria-live="polite" className="flex flex-col gap-2 py-1">
        <span className="sr-only">Loading payment history…</span>
        <div className="h-11 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
        <div className="h-11 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
      >
        <span className="flex items-start gap-2">
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {error}
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="h-11 rounded-[2px] border border-danger/30 bg-surface px-3 text-sm font-semibold text-danger transition hover:bg-danger-soft focus-visible:outline-danger sm:h-9"
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  if (!payments || payments.length === 0) {
    return (
      <p className="py-1 font-serif text-sm italic text-ink-muted">{emptyMessage}</p>
    )
  }

  return (
    <ul className="divide-y divide-line">
      {payments.map((payment) => {
        const badge = statusBadge(payment)
        const isRefund = payment.payment_type === 'REFUND'
        const isFailed = payment.payment_status === 'FAILED'
        const isPending = payment.payment_status === 'PENDING'
        const amountClass = isFailed
          ? 'text-ink-muted line-through'
          : isRefund
            ? 'font-semibold text-danger'
            : isPending
              ? 'font-medium text-prime-ink'
              : 'font-semibold text-ink'
        return (
          <li
            key={payment.id}
            className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-ink">
                  {paymentTypeLabel(payment.payment_type)}
                </span>
                <Badge tone={badge.tone}>{badge.label}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-ink-muted">
                {paymentMethodLabel(payment.payment_method)} ·{' '}
                {formatPaymentTimestamp(payment.paid_at, payment.payment_status)}
              </p>
            </div>
            <span className={`shrink-0 whitespace-nowrap text-sm tabular-nums ${amountClass}`}>
              {isRefund && !isFailed ? `−${formatCurrency(payment.amount)}` : formatCurrency(payment.amount)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
