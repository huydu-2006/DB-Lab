import { Badge } from './ui/Badge'
import { useMemo, useState } from 'react'
import {
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  getSlotStates,
  APP_TIME_ZONE,
  isPrimeTime,
  longestFit,
  priceWindow,
  sampleTakenSlots,
  startProblem,
} from '../lib/booking'
import {
  formatCurrency,
  formatDate,
  formatDuration,
  formatTimeRange,
  todayISOIn,
} from '../lib/format'
import { DEPOSIT_SHARE, PAYMENT_METHOD_OPTIONS } from '../lib/payments'
import type { Booking, PaymentMethod, Pitch } from '../lib/types'
import type { Slot } from '../lib/booking'
import type { ApiMaintenance, ApiServiceItem } from '../lib/api'
import { TimePicker } from './TimePicker'
import { AlertIcon } from './ui/Icons'
import { StatusMark } from './ui/StatusMark'
import { BookingPlate, PlateField } from './ui/BookingPlate'
import { Select } from './ui/Field'
import { Modal } from './ui/Modal'
import { QuantityInput } from './ui/QuantityInput'
import { buttonClass } from './ui/button'

export type BookingExtra = { serviceId: number; quantity: number }
export type BookingPayment = { deposit: boolean; method: PaymentMethod }
/** A booking the server (or the offline demo) has just accepted. */
export type IssuedTicket = {
  serial: string
  start: string
  durationHours: number
  total: number
  /** As stored: PENDING until the desk confirms it. */
  status: string
  /** Optional deposit requested when creating the booking. */
  depositAmount?: number
  /** Optional follow-up note when an extra or deposit failed after booking creation. */
  warning?: string
}

type BookingDialogProps = {
  pitch: Pitch | null
  date: string
  bookings: Booking[]
  nowHour: number
  /** Optional start time pre-selected from a quick-pick chip on a pitch plate. */
  initialStart?: string | null
  /** True when the dialog reads the live API grid instead of the offline one. */
  live?: boolean
  /** Live API slot grid: undefined while loading, null when the fetch failed. */
  liveSlots?: Slot[] | null
  /** Offline mode: scheduled maintenance windows blocking slots with reasons. */
  maintenanceWindows?: readonly ApiMaintenance[]
  onRetrySlots?: () => void
  /** The player changed the time, so the last refusal no longer applies. */
  onClearError: () => void
  /** Add-on services (live mode only). */
  services?: ApiServiceItem[]
  submitting?: boolean
  apiError?: string | null
  /** Set once the booking is confirmed: the dialog shows the recorded plate. */
  issued?: IssuedTicket | null
  onViewBookings?: () => void
  onClose: () => void
  onConfirm: (
    pitch: Pitch,
    start: string,
    durationHours: number,
    extras: BookingExtra[],
    payment: BookingPayment,
  ) => void
}

export function BookingDialog({
  pitch,
  date,
  bookings,
  nowHour,
  initialStart = null,
  live = false,
  liveSlots,
  maintenanceWindows = [],
  onRetrySlots,
  onClearError,
  services,
  submitting = false,
  apiError,
  issued,
  onViewBookings,
  onClose,
  onConfirm,
}: BookingDialogProps) {
  const [start, setStart] = useState<string | null>(initialStart ?? null)
  const [wantedHours, setWantedHours] = useState<number>(1)
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [payDeposit, setPayDeposit] = useState(true)
  const [method, setMethod] = useState<PaymentMethod>('CASH')

  const slotsLoading = live && liveSlots === undefined
  const slotsFailed = live && liveSlots === null
  const slots = useMemo(
    () =>
      live
        ? (liveSlots ?? [])
        : pitch
          ? getSlotStates(
              pitch,
              date,
              bookings,
              nowHour,
              sampleTakenSlots(pitch, date, todayISOIn(APP_TIME_ZONE)),
              maintenanceWindows,
            )
          : [],
    [live, liveSlots, pitch, date, bookings, nowHour, maintenanceWindows],
  )

  if (!pitch) return null

  if (issued) {
    return (
      <Modal
        open
        onClose={onClose}
        title={pitch.name}
        description={
          issued.status === 'PENDING'
            ? `Booking recorded · ${formatDate(date)}`
            : `Booking confirmed · ${formatDate(date)}`
        }
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className={buttonClass('secondary', 'lg')}>
              Book another
            </button>
            <button
              type="button"
              autoFocus
              onClick={onViewBookings ?? onClose}
              className={buttonClass('primary', 'lg')}
            >
              View in My bookings
            </button>
          </div>
        }
      >
        <section aria-label="Your booking record" aria-live="polite">
          <BookingPlate
            shoulder={
              <div className="flex items-end justify-between gap-3 sm:block">
                <div>
                  <p className="field-label">{formatDate(date).split(' ')[0]}</p>
                  <p className="font-display text-2xl text-ink">
                    {formatDate(date).split(' ').slice(1).join(' ')}
                  </p>
                  <p className="mt-2 field-label">Time</p>
                  <p className="text-base font-bold tabular-nums text-ink">
                    {formatTimeRange(issued.start, issued.durationHours)}
                  </p>
                </div>
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted sm:mt-3">
                  {issued.serial}
                </p>
              </div>
            }
          >
            <p className="font-display text-xl text-ink">{pitch.name}</p>
            <p className="mt-0.5 text-sm text-ink-muted">{pitch.address}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[2px] border border-line bg-plate-tint p-3">
              <PlateField label="Status">
                <StatusMark status={issued.status} />
              </PlateField>
              <PlateField label="Total">{formatCurrency(issued.total)}</PlateField>
              {issued.depositAmount !== undefined && issued.depositAmount > 0 && (
                <PlateField label="Payment" className="col-span-2">
                  <span className="text-prime-ink">
                    Deposit pending · {formatCurrency(issued.depositAmount)}
                  </span>
                </PlateField>
              )}
            </dl>
          </BookingPlate>
          <p className="mt-4 text-sm text-ink-muted">
            No other team can book {pitch.name} from{' '}
            {formatTimeRange(issued.start, issued.durationHours).replace(' – ', ' to ')}
            {live ? ': the stadium database refuses any overlapping booking.' : '.'}{' '}
            {issued.status === 'PENDING'
              ? 'The desk confirms it; quote the serial when you arrive.'
              : 'Quote the serial at the desk when you arrive.'}
          </p>
          {issued.warning && (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
            >
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              <span>
                {issued.warning} Open My bookings to add extras or send your deposit request.
              </span>
            </p>
          )}
        </section>
      </Modal>
    )
  }

  // Shortened to what fits from this start; the wanted length returns when another start has room for it.
  const durationHours =
    (start === null ? null : longestFit(slots, start, wantedHours)) ?? wantedHours
  const quote = start === null ? null : priceWindow(slots, start, durationHours)
  const primeSlotRate = quote?.slots.find((slot) => isPrimeTime(slot.start))?.price

  // Shown in the footer, which stays in view wherever the form is scrolled.
  const problem =
    apiError ??
    (slotsLoading || slotsFailed || start === null ? null : startProblem(slots, start))

  const extras: BookingExtra[] = (services ?? []).flatMap((service) => {
    const quantity = Math.min(quantities[service.id] ?? 0, service.stock)
    return quantity > 0 ? [{ serviceId: service.id, quantity }] : []
  })
  const extrasTotal = extras.reduce((sum, extra) => {
    const service = services?.find((item) => item.id === extra.serviceId)
    return sum + (service ? service.unitPrice * extra.quantity : 0)
  }, 0)
  const pitchTotal = quote?.total ?? 0
  const grandTotal = pitchTotal + extrasTotal
  const depositAmount = payDeposit ? Math.round(pitchTotal * DEPOSIT_SHARE) : 0

  const canConfirm = quote !== null && !submitting && !slotsLoading && !slotsFailed

  const submit = () => {
    if (!canConfirm || start === null) return
    onConfirm(pitch, start, durationHours, extras, {
      deposit: payDeposit,
      method,
    })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={pitch.name}
      description={`${formatDate(date)} · ${pitch.type} · ${pitch.surface}`}
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0" aria-live="polite">
            {problem && (
              <p role="alert" className="text-sm font-medium text-danger">
                {problem}
              </p>
            )}
            {slotsLoading ? (
              <p className="text-sm text-ink-muted">Loading live availability…</p>
            ) : slotsFailed ? (
              <p className="text-sm text-ink-muted">Live availability unavailable.</p>
            ) : quote && start !== null ? (
              <>
                <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-ink">
                  <span>
                    {formatTimeRange(start, durationHours)} · {formatDuration(durationHours)}
                  </span>
                  <span className="font-display text-xl text-ink">
                    {formatCurrency(grandTotal)}
                  </span>
                </p>
                <p className="text-xs text-ink-muted">
                  {quote.primeHours > 0 && quote.standardHours > 0
                    ? `Includes ${formatDuration(quote.standardHours)} standard + ${formatDuration(quote.primeHours)} prime`
                    : quote.primeHours > 0
                      ? live && primeSlotRate !== undefined
                        ? `Prime rate from ${PRIME_START_HOUR}:00 · ${formatCurrency(primeSlotRate)}/h`
                        : `Prime rate from ${PRIME_START_HOUR}:00 (+${Math.round(PRIME_SURCHARGE * 100)}%)`
                      : 'Standard rate'}
                  {depositAmount > 0 ? ` · Deposit ${formatCurrency(depositAmount)}` : ''}
                </p>
              </>
            ) : start !== null ? null : (
              <p className="text-sm text-ink-muted">No start time selected yet.</p>
            )}
          </div>
          <div className="flex gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={`${buttonClass('secondary', 'lg')} flex-1 sm:flex-none`}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!canConfirm}
              className={`${buttonClass('primary', 'lg')} flex-1 sm:flex-none`}
            >
              {submitting
                ? 'Saving…'
                : depositAmount > 0
                  ? 'Book and request deposit'
                  : 'Confirm booking'}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <TimePicker
          id="booking-time"
          slots={slots}
          start={start}
          hours={durationHours}
          live={live}
          loading={slotsLoading}
          failed={slotsFailed}
          disabled={submitting}
          onRetry={onRetrySlots}
          onStart={(next) => {
            setStart(next)
            onClearError()
          }}
          onHours={(next) => {
            setWantedHours(next)
            onClearError()
          }}
        />

        {services && services.length > 0 && (
          <section aria-labelledby="extras-heading">
            <h3 id="extras-heading" className="field-label">
              Matchday extras
            </h3>
            <ul className="mt-2 flex flex-col gap-2">
              {services.map((service) => {
                const quantity = Math.min(quantities[service.id] ?? 0, service.stock)
                return (
                  <li
                    key={service.id}
                    className="flex items-center justify-between gap-3 rounded-[2px] border border-line bg-surface px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{service.name}</p>
                      <p className="text-xs text-ink-muted">
                        {formatCurrency(service.unitPrice)} / {service.unit.toLowerCase()}
                        {service.stock > 0 && ` · ${service.stock} in stock`}
                      </p>
                      {service.stock <= 0 && <Badge className="mt-1">Out of stock</Badge>}
                    </div>
                    <QuantityInput
                      id={`booking-extra-${service.id}`}
                      itemName={service.name}
                      value={quantity}
                      min={0}
                      max={service.stock}
                      disabled={submitting || service.stock <= 0}
                      onChange={(next) =>
                        setQuantities((current) => ({ ...current, [service.id]: next }))
                      }
                    />
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section aria-label="Deposit request">
          <div className="flex flex-wrap items-center gap-3 rounded-[2px] border border-line bg-canvas/60 px-3 py-2.5">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                id="booking-pay-deposit"
                name="payDeposit"
                type="checkbox"
                checked={payDeposit}
                onChange={(event) => setPayDeposit(event.target.checked)}
                className="size-4 rounded-[2px] border-line-strong accent-brand-strong"
              />
              Request a {Math.round(DEPOSIT_SHARE * 100)}% deposit for desk confirmation
            </label>
            <label htmlFor="booking-payment-method" className="flex items-center gap-2 text-sm text-ink-muted">
              Method
              <Select
                id="booking-payment-method"
                name="paymentMethod"
                value={method}
                compact
                disabled={!payDeposit}
                onChange={(event) => setMethod(event.target.value as PaymentMethod)}
                className="w-40"
              >
                {PAYMENT_METHOD_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </section>

        <section aria-label="Price breakdown">
          {quote ? (
            <dl className="flex flex-col gap-1.5 border-y border-line py-3 text-sm">
              {quote.standardHours > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">
                    Standard rate · {formatDuration(quote.standardHours)}
                  </dt>
                  <dd className="tabular-nums">{formatCurrency(quote.standardSubtotal)}</dd>
                </div>
              )}
              {quote.primeHours > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="inline-flex items-center gap-1.5 text-ink-muted">
                    <span aria-hidden="true" className="h-[3px] w-3 rounded-[1px] bg-prime-strong" />
                    Prime time from {PRIME_START_HOUR}:00 · {formatDuration(quote.primeHours)}
                  </dt>
                  <dd className="font-medium tabular-nums text-prime-ink">
                    {formatCurrency(quote.primeSubtotal)}
                  </dd>
                </div>
              )}
              {extrasTotal > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-muted">Extras ({extras.length})</dt>
                  <dd className="tabular-nums">{formatCurrency(extrasTotal)}</dd>
                </div>
              )}
              {depositAmount > 0 && (
                <div className="flex justify-between gap-3 text-ink-muted">
                  <dt>Deposit now ({Math.round(DEPOSIT_SHARE * 100)}% of pitch)</dt>
                  <dd className="tabular-nums">{formatCurrency(depositAmount)}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="border-y border-line py-2.5 font-serif text-sm italic text-ink-muted">
              {slotsLoading
                ? 'Loading live server rates…'
                : 'Pick a start time to calculate the server rate.'}
            </p>
          )}
        </section>

      </div>
    </Modal>
  )
}
