import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import Logo from '../Logo'
import type { ApiInvoice } from '../lib/api'
import { formatCurrency, formatDate, formatDuration } from '../lib/format'
import {
  formatIssuedAt,
  invoiceDocumentLabel,
  invoiceDurationHours,
  isVoidedInvoice,
} from '../lib/invoice'
import {
  formatPaymentTimestamp,
  paymentMethodLabel,
  paymentTypeLabel,
} from '../lib/payments'
import { AlertIcon } from './ui/Icons'
import { Modal } from './ui/Modal'
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'

type InvoiceModalProps = {
  open: boolean
  invoice: ApiInvoice | null
  loading: boolean
  error: string | null
  onRetry?: () => void
  onClose: () => void
}

/**
 * Printable invoice / receipt sheet styled in Grounds Lexicon & Plate.
 * Rendered inside the modal on screen and portalled directly to document.body
 * as the sole visible document when printing (@media print).
 */
export function InvoiceSheet({ invoice }: { invoice: ApiInvoice }) {
  const docLabel = invoiceDocumentLabel(invoice)
  const voided = isVoidedInvoice(invoice)
  const durationHours = invoiceDurationHours(invoice.start_time, invoice.end_time)
  const startHHMM = invoice.start_time.slice(0, 5)
  const endHHMM = invoice.end_time.slice(0, 5)
  const effectiveHourly = Math.round(invoice.pitch_amount / durationHours)

  return (
    <article
      aria-label={`${docLabel} ${invoice.invoice_no}`}
      className={`rounded-[2px] p-[4px] ${
        voided ? 'plate-frame-muted bg-plate-tint' : 'plate-frame bg-surface'
      }`}
    >
      <div className="p-4 sm:p-6 print:p-6">
        <header className="flex flex-col justify-between gap-4 border-b-2 border-ink pb-4 sm:flex-row sm:items-start print:flex-row print:items-start">
          <div className="min-w-0">
            <Logo />
            {invoice.address && (
              <p className="mt-1.5 text-xs text-ink-muted">{invoice.address}</p>
            )}
          </div>
          <div className="shrink-0 sm:text-right print:text-right">
            <p className="field-label">{docLabel}</p>
            <p
              className={`mt-0.5 font-display text-2xl tabular-nums text-ink ${
                voided ? 'line-through decoration-danger/70' : ''
              }`}
            >
              {invoice.invoice_no}
            </p>
            <p className="mt-1 text-xs tabular-nums text-ink-muted">
              Issued {formatIssuedAt(invoice.issued_at)}
            </p>
          </div>
        </header>

        <section
          aria-label="Booking details"
          className="grid gap-4 border-b border-line py-4 sm:grid-cols-2 print:grid-cols-2"
        >
          <div className="min-w-0">
            <p className="field-label">Customer</p>
            <p className="mt-1 text-sm font-semibold text-ink">{invoice.customer_name}</p>
            {invoice.customer_phone && (
              <p className="mt-0.5 text-sm tabular-nums text-ink-muted">
                {invoice.customer_phone}
              </p>
            )}
          </div>
          <div className="min-w-0 sm:text-right print:text-right">
            <p className="field-label">Court &amp; schedule</p>
            <p
              className={`mt-1 font-display text-lg text-ink ${
                voided ? 'line-through decoration-danger/70' : ''
              }`}
            >
              {invoice.pitch}
            </p>
            <p className="mt-0.5 text-sm tabular-nums text-ink-muted">
              {formatDate(invoice.booking_date)} · {startHHMM} – {endHHMM} (
              {formatDuration(durationHours)})
            </p>
            <div className="mt-1.5 sm:flex sm:justify-end print:flex print:justify-end">
              <StatusMark status={invoice.booking_status} />
            </div>
          </div>
        </section>

        <section aria-label="Charges" className="border-b border-line py-4">
          <h3 className="field-label">Charges</h3>

          {/* Stacked rows on phones (< sm); ruled 4-column table on desktop and print. */}
          <ul className="mt-2.5 divide-y divide-line sm:hidden print:hidden">
            <li className="flex items-start justify-between gap-3 py-2.5 first:pt-0">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">Pitch hire · {invoice.pitch}</p>
                <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                  {formatDuration(durationHours)} · avg {formatCurrency(effectiveHourly)}/h
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
                {formatCurrency(invoice.pitch_amount)}
              </span>
            </li>
            {invoice.services.map((line) => (
              <li
                key={line.id}
                className="flex items-start justify-between gap-3 py-2.5 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{line.name}</p>
                  <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                    {line.quantity} × {formatCurrency(line.unit_price)} / {line.unit.toLowerCase()}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
                  {formatCurrency(line.subtotal)}
                </span>
              </li>
            ))}
          </ul>

          <table className="mt-2.5 hidden w-full border-collapse text-sm sm:table print:table">
            <thead>
              <tr className="border-b-2 border-ink text-left [&>th]:field-label">
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3 text-right">Rate</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-line/70">
                <td className="py-2.5 pr-3">
                  <span className="font-medium text-ink">Pitch hire · {invoice.pitch}</span>
                  <span className="block text-xs tabular-nums text-ink-muted">
                    {formatDate(invoice.booking_date)} · {startHHMM} – {endHHMM}
                  </span>
                </td>
                <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-ink-muted">
                  {formatDuration(durationHours)}
                </td>
                <td className="whitespace-nowrap py-2.5 pr-3 text-right tabular-nums text-ink-muted">
                  {formatCurrency(effectiveHourly)}/h
                </td>
                <td className="whitespace-nowrap py-2.5 text-right font-semibold tabular-nums text-ink">
                  {formatCurrency(invoice.pitch_amount)}
                </td>
              </tr>
              {invoice.services.map((line) => (
                <tr key={line.id} className="border-b border-line/70">
                  <td className="py-2.5 pr-3 font-medium text-ink">{line.name}</td>
                  <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-ink-muted">
                    {line.quantity} {line.unit.toLowerCase()}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-right tabular-nums text-ink-muted">
                    {formatCurrency(line.unit_price)}
                  </td>
                  <td className="whitespace-nowrap py-2.5 text-right font-semibold tabular-nums text-ink">
                    {formatCurrency(line.subtotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="mt-4 ml-auto flex max-w-xs flex-col gap-1.5 text-sm tabular-nums">
            {invoice.service_amount > 0 && (
              <>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">Pitch fee</dt>
                  <dd className="text-ink">{formatCurrency(invoice.pitch_amount)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-muted">Matchday extras</dt>
                  <dd className="text-ink">{formatCurrency(invoice.service_amount)}</dd>
                </div>
              </>
            )}
            <div className="flex items-baseline justify-between gap-4 border-t border-ink pt-2">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-display text-lg text-ink">
                {formatCurrency(invoice.total_amount)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Paid (settled)</dt>
              <dd className="font-medium text-ink">{formatCurrency(invoice.paid_amount)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2">
              <dt className="font-semibold text-ink">Balance due</dt>
              <dd
                className={
                  !voided && invoice.balance_due <= 0 && invoice.paid_amount > 0
                    ? 'font-semibold text-brand-strong'
                    : 'font-display text-lg text-ink'
                }
              >
                {formatCurrency(invoice.balance_due)}
              </dd>
            </div>
          </dl>

          {voided && (
            <p className="mt-2 text-right font-serif text-xs italic text-ink-muted">
              Voided booking — no further balance is collected.
            </p>
          )}
        </section>

        <section aria-label="Settled payments" className="pt-4">
          <h3 className="field-label">Settled payments</h3>
          {invoice.payments.length === 0 ? (
            <p className="mt-2 font-serif text-sm italic text-ink-muted">
              No settled payments recorded yet.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {invoice.payments.map((payment) => {
                const isRefund = payment.payment_type === 'REFUND'
                return (
                  <li
                    key={payment.id}
                    className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink">
                        {paymentTypeLabel(payment.payment_type)}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {paymentMethodLabel(payment.payment_method)} ·{' '}
                        {formatPaymentTimestamp(payment.paid_at, 'PAID')}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 whitespace-nowrap font-semibold tabular-nums ${
                        isRefund ? 'text-danger' : 'text-ink'
                      }`}
                    >
                      {isRefund ? '−' : ''}
                      {formatCurrency(payment.amount)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <footer className="mt-5 border-t border-line pt-3 text-xs text-ink-muted">
          BK-88 Arena{invoice.address ? ` · ${invoice.address}` : ''} · Live record for{' '}
          {invoice.invoice_no}.
        </footer>
      </div>
    </article>
  )
}

export function InvoiceModal({
  open,
  invoice,
  loading,
  error,
  onRetry,
  onClose,
}: InvoiceModalProps) {
  useEffect(() => {
    if (!open || !invoice) return
    document.body.classList.add('invoice-print-mode')
    return () => {
      document.body.classList.remove('invoice-print-mode')
    }
  }, [open, invoice])

  if (!open) return null

  const docLabel = invoice ? invoiceDocumentLabel(invoice) : 'Invoice'
  const title = invoice ? `${docLabel} · ${invoice.invoice_no}` : 'Invoice'
  const description = invoice
    ? `${invoice.pitch} · ${invoice.customer_name}`
    : 'Printable booking summary and settled payments'

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={title}
        description={description}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-ink-muted">
              {invoice ? (
                invoice.balance_due <= 0 && !isVoidedInvoice(invoice) && invoice.paid_amount > 0 ? (
                  <span className="font-medium text-brand-strong">Paid in full</span>
                ) : isVoidedInvoice(invoice) ? (
                  <span>Voided booking</span>
                ) : (
                  <span className="tabular-nums">
                    Balance due: <strong className="text-ink">{formatCurrency(invoice.balance_due)}</strong>
                  </span>
                )
              ) : null}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`${buttonClass('secondary', 'md')} flex-1 sm:flex-none`}
              >
                Close
              </button>
              <button
                type="button"
                disabled={loading || !invoice}
                onClick={() => window.print()}
                className={`${buttonClass('primary', 'md')} flex-1 sm:flex-none`}
              >
                Print / Save PDF
              </button>
            </div>
          </div>
        }
      >
        {loading ? (
          <div aria-busy="true" className="flex flex-col gap-3 py-2">
            <span className="sr-only">Loading invoice…</span>
            <div className="h-16 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
            <div className="h-32 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
            <div className="h-20 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
          </div>
        ) : error ? (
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
        ) : invoice ? (
          <InvoiceSheet invoice={invoice} />
        ) : null}
      </Modal>

      {invoice &&
        createPortal(
          <div className="hidden print:block">
            <InvoiceSheet invoice={invoice} />
          </div>,
          document.body,
        )}
    </>
  )
}
