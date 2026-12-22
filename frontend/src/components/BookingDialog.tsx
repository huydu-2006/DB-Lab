import { useMemo, useState } from 'react'
import {
  DURATION_OPTIONS,
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  SLOT_MINUTES,
  getSlotStates,
  APP_TIME_ZONE,
  isFreeAt,
  isPrimeTime,
  priceWindow,
  sampleTakenSlots,
} from '../lib/booking'
import {
  formatCurrency,
  formatDate,
  formatDuration,
  formatTimeRange,
  shortCourtName,
  todayISOIn,
} from '../lib/format'
import { DEPOSIT_SHARE, PAYMENT_METHOD_OPTIONS } from '../lib/payments'
import { summarizeMaintenanceSlots } from '../lib/maintenance'
import type { Booking, PaymentMethod, Pitch } from '../lib/types'
import type { DayAvailability, Slot } from '../lib/booking'
import type { ApiMaintenance, ApiServiceItem } from '../lib/api'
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
  /** Every court, so the user can compare and switch without closing the dialog. */
  courts: readonly Pitch[]
  /** Free slots per court on `date`; a court without an entry is still loading. */
  availability: ReadonlyMap<number, DayAvailability>
  onSwitchCourt: (pitch: Pitch) => void
  date: string
  bookings: Booking[]
  nowHour: number
  /** Optional start time pre-selected from a quick-pick chip on a pitch plate. */
  initialStart?: string | null
  /** Optional duration pre-selected for a quick-pick chip (defaults to 1h). */
  initialDuration?: number
  /** True when the dialog reads the live API grid instead of the offline one. */
  live?: boolean
  /** Live API slot grid: undefined while loading, null when the fetch failed. */
  liveSlots?: Slot[] | null
  /** Offline mode: scheduled maintenance windows blocking slots with reasons. */
  maintenanceWindows?: readonly ApiMaintenance[]
  onRetrySlots?: () => void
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

type CellKind = 'start' | 'range' | 'free' | 'short' | 'taken' | 'maintenance'

const cellStyles: Record<CellKind, string> = {
  start: 'border-brand-strong bg-brand-strong font-semibold text-white',
  range: 'border-brand bg-brand-soft font-semibold text-brand-strong',
  free: 'border-brand-line bg-surface text-brand-strong hover:bg-brand-soft',
  short: 'cursor-not-allowed border-dashed border-line bg-surface text-ink-muted',
  taken: 'cursor-not-allowed border-line/70 bg-surface-muted text-ink-muted line-through',
  maintenance: 'cursor-not-allowed border-danger/40 bg-danger-soft text-danger',
}

const primeFreeStyle = 'border-prime-line bg-prime-soft/75 text-prime-ink hover:bg-prime-soft'

const GROUPS = [
  { name: 'Morning', until: 12 },
  { name: 'Afternoon', until: PRIME_START_HOUR },
  { name: 'Evening', until: 24 },
] as const

/** Split the day into morning, afternoon and evening, each with its hourly rate stated once. */
function slotGroups(slots: Slot[]) {
  let from = 0
  return GROUPS.map((group) => {
    const inGroup = slots.filter((slot) => {
      const hour = Number(slot.start.slice(0, 2))
      return hour >= from && hour < group.until
    })
    from = group.until
    const prices = [...new Set(inGroup.map((slot) => slot.price))].sort((a, b) => a - b)
    const rate =
      prices.length === 0
        ? ''
        : prices.length === 1
          ? `${formatCurrency(prices[0])}/h`
          : `${formatCurrency(prices[0])}–${formatCurrency(prices[prices.length - 1])}/h`
    const prime = group.until === 24
    return { name: prime ? 'Evening · prime time' : group.name, rate, prime, slots: inGroup }
  }).filter((group) => group.slots.length > 0)
}

export function BookingDialog({
  pitch,
  courts,
  availability,
  onSwitchCourt,
  date,
  bookings,
  nowHour,
  initialStart = null,
  initialDuration = 1,
  live = false,
  liveSlots,
  maintenanceWindows = [],
  onRetrySlots,
  services,
  submitting = false,
  apiError,
  issued,
  onViewBookings,
  onClose,
  onConfirm,
}: BookingDialogProps) {
  const [start, setStart] = useState<string | null>(initialStart ?? null)
  const [durationHours, setDurationHours] = useState<number>(initialDuration)
  const [showErrors, setShowErrors] = useState(false)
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

  const quote = start === null ? null : priceWindow(slots, start, durationHours)
  const primeSlotRate = quote?.slots.find((slot) => isPrimeTime(slot.start))?.price

  // --- why the current selection cannot be booked --------------------------
  let conflictMessage: string | null = null
  if (!slotsLoading && !slotsFailed) {
    if (start === null) {
      conflictMessage = 'Pick a start time to continue.'
    } else if (!quote) {
      const startIndex = slots.findIndex((slot) => slot.start === start)
      const needed = Math.round((durationHours * 60) / SLOT_MINUTES)
      const windowSlots = startIndex >= 0 ? slots.slice(startIndex, startIndex + needed) : []
      const blocked = windowSlots.find((slot) => slot.state !== 'free')
      if (blocked?.state === 'past') {
        conflictMessage = 'That slot has already started today.'
      } else if (blocked?.state === 'maintenance') {
        conflictMessage = blocked.reason
          ? `Slot ${blocked.start} is closed for maintenance (${blocked.reason}). Pick another start time.`
          : `Slot ${blocked.start} is closed for maintenance. Pick another start time.`
      } else if (blocked?.state === 'taken') {
        conflictMessage = `Slot ${blocked.start} is already booked. Pick another start time.`
      } else {
        conflictMessage = `${formatDuration(durationHours)} from ${start} does not fit before the next booking or closing time (${pitch.closeAt}).`
      }
    }
  }

  const extras: BookingExtra[] = Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([serviceId, quantity]) => ({
      serviceId: Number(serviceId),
      quantity,
    }))
  const extrasTotal = extras.reduce((sum, extra) => {
    const service = services?.find((item) => item.id === extra.serviceId)
    return sum + (service ? service.unitPrice * extra.quantity : 0)
  }, 0)
  const pitchTotal = quote?.total ?? 0
  const grandTotal = pitchTotal + extrasTotal
  const depositAmount = payDeposit ? Math.round(pitchTotal * DEPOSIT_SHARE) : 0

  const bookable = slots.filter((slot) => slot.state !== 'past')
  const pastCount = slots.length - bookable.length
  const freeCount = bookable.filter((slot) => slot.state === 'free').length
  const maintenanceSummary = summarizeMaintenanceSlots(bookable)
  const rangeStarts = new Set(quote?.slots.map((slot) => slot.start) ?? [])
  const fits = (slotStart: string, hours = durationHours) =>
    priceWindow(slots, slotStart, hours) !== null
  const hasShortSlots = bookable.some(
    (slot) => slot.state === 'free' && !fits(slot.start),
  )
  const canConfirm = quote !== null && !submitting && !slotsLoading && !slotsFailed

  const cellKind = (slot: Slot): CellKind => {
    if (slot.start === start && quote) return 'start'
    if (rangeStarts.has(slot.start)) return 'range'
    if (slot.state === 'maintenance') return 'maintenance'
    if (slot.state !== 'free') return 'taken'
    return fits(slot.start) ? 'free' : 'short'
  }

  const cellLabel = (slot: Slot, kind: CellKind) => {
    if (kind === 'start') return `${slot.start}, selected start`
    if (kind === 'range') return `${slot.start}, included in your booking`
    if (kind === 'maintenance')
      return slot.reason
        ? `${slot.start}, under maintenance: ${slot.reason}`
        : `${slot.start}, under maintenance`
    if (kind === 'taken') return `${slot.start}, already booked`
    if (kind === 'short')
      return `${slot.start}, not enough time for ${formatDuration(durationHours)}`
    return `${slot.start}, available${isPrimeTime(slot.start) ? ', prime time' : ''}, ${formatCurrency(slot.price)} per hour`
  }

  const chooseDuration = (hours: number) => {
    setDurationHours(hours)
    // A start that no longer fits would leave a selection that cannot be booked.
    if (start !== null && !fits(start, hours)) setStart(null)
  }

  const submit = () => {
    if (!canConfirm || start === null) {
      setShowErrors(true)
      return
    }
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
            ) : start !== null ? (
              <p className="text-sm font-medium text-danger">Selection cannot be booked</p>
            ) : (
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
        <section aria-labelledby="court-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="court-heading" className="field-label">
              Court
            </h3>
            <p className="text-xs text-ink-muted">
              {start === null
                ? 'Free time on this day'
                : `Free for ${formatTimeRange(start, durationHours)}?`}
            </p>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {courts.map((court) => {
              const active = court.id === pitch.id
              const entry = availability.get(court.id)
              const free =
                entry !== undefined &&
                (start === null
                  ? entry.free > 0
                  : isFreeAt(court, entry.states, start, durationHours))
              const label = !entry
                ? 'Checking…'
                : entry.free === 0
                  ? 'Fully booked'
                  : start === null
                    ? `${formatDuration((entry.free * SLOT_MINUTES) / 60)} free`
                    : free
                      ? 'Free'
                      : 'Not free'
              return (
                <button
                  key={court.id}
                  type="button"
                  aria-pressed={active}
                  disabled={submitting || (!active && entry?.free === 0)}
                  onClick={() => {
                    if (!active) onSwitchCourt(court)
                  }}
                  className={`flex min-h-14 flex-col justify-center rounded-[2px] border px-2.5 py-1.5 text-left transition disabled:cursor-not-allowed ${
                    active
                      ? 'border-ink bg-ink text-white'
                      : 'border-line-strong bg-surface text-ink enabled:hover:border-ink disabled:border-line disabled:bg-surface-muted'
                  }`}
                >
                  <span className="text-sm font-semibold">
                    {shortCourtName(court.name)}
                    <span className={`font-normal ${active ? 'text-white/80' : 'text-ink-muted'}`}>
                      {' '}
                      · {court.type}
                    </span>
                  </span>
                  <span
                    className={`flex items-center gap-1.5 text-xs ${
                      active
                        ? 'text-white'
                        : free
                          ? 'font-semibold text-brand-strong'
                          : 'text-ink-muted'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-2 shrink-0 rounded-[1px] ${!free ? 'bg-line-strong' : active ? 'bg-brand-line' : 'bg-brand'}`}
                    />
                    {label}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        <section aria-labelledby="duration-heading">
          <h3 id="duration-heading" className="field-label">
            Duration
          </h3>
          <div className="mt-2 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            {DURATION_OPTIONS.map((option) => {
              const active = option === durationHours
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseDuration(option)}
                  className={
                    active
                      ? 'h-11 rounded-[2px] bg-ink px-3.5 text-sm font-semibold text-white transition sm:h-9'
                      : 'h-11 rounded-[2px] border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink-muted transition hover:border-ink hover:text-ink sm:h-9'
                  }
                >
                  {formatDuration(option)}
                </button>
              )
            })}
          </div>
        </section>

        <section aria-labelledby="slots-heading" aria-busy={slotsLoading}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="slots-heading" className="field-label">
              Start time
            </h3>
            {!slotsLoading && !slotsFailed && (
              <p className="text-xs text-ink-muted">
                <span className="font-semibold text-ink">{freeCount}</span> of{' '}
                {bookable.length} slots free
              </p>
            )}
          </div>

          {slotsLoading ? (
            <div className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3">
              <p className="text-sm text-ink-muted">Loading live availability…</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6" aria-hidden="true">
                {Array.from({ length: 12 }, (_, index) => (
                  <span
                    key={index}
                    className="h-11 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none"
                  />
                ))}
              </div>
            </div>
          ) : slotsFailed ? (
            <div
              role="alert"
              className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
            >
              <span className="flex items-start gap-2">
                <AlertIcon className="mt-0.5 size-4 shrink-0" />
                Could not load live availability, so no slots are shown.
              </span>
              {onRetrySlots && (
                <button
                  type="button"
                  onClick={onRetrySlots}
                  className="h-11 rounded-[2px] border border-danger/30 bg-surface px-3 text-sm font-semibold text-danger transition hover:bg-danger-soft focus-visible:outline-danger sm:h-9"
                >
                  Try again
                </button>
              )}
            </div>
          ) : (
            <div className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3">
              {pastCount > 0 && (
                <p className="mb-2.5 text-xs text-ink-muted">
                  {pastCount} earlier slots today have already started and are hidden.
                </p>
              )}
              {maintenanceSummary.length > 0 && (
                <div className="mb-3 rounded-[2px] border border-danger/30 bg-danger-soft/75 px-3 py-2 text-xs text-ink">
                  <p className="font-semibold text-danger">Scheduled maintenance on this date</p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {maintenanceSummary.map((item) => (
                      <li
                        key={`${item.start}-${item.end}-${item.reason}`}
                        className="tabular-nums"
                      >
                        <span className="font-semibold text-ink">
                          {item.start} – {item.end}
                        </span>
                        {' · '}
                        <span className="text-ink-muted">{item.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-col gap-3">
                {slotGroups(bookable).map((group) => (
                  <div key={group.name} role="group" aria-label={`${group.name}, ${group.rate}`}>
                    <p className="flex items-center gap-2 text-xs text-ink-muted">
                      {group.prime && (
                        <span aria-hidden="true" className="h-[3px] w-3 rounded-[1px] bg-prime-strong" />
                      )}
                      <span className="font-semibold text-ink">{group.name}</span>
                      <span>{group.rate}</span>
                    </p>
                    <div className="mt-1 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                      {group.slots.map((slot) => {
                        const kind = cellKind(slot)
                        const selectable = kind === 'free' || kind === 'start' || kind === 'range'
                        const visualClass =
                          kind === 'free' && group.prime ? primeFreeStyle : cellStyles[kind]
                        return (
                          <button
                            key={slot.start}
                            type="button"
                            disabled={!selectable || submitting}
                            aria-pressed={kind === 'start'}
                            aria-label={cellLabel(slot, kind)}
                            title={
                              kind === 'maintenance'
                                ? (slot.reason ?? 'Scheduled maintenance')
                                : undefined
                            }
                            onClick={() => {
                              setStart(slot.start)
                              setShowErrors(false)
                            }}
                            className={`h-11 rounded-[2px] border text-sm font-medium tabular-nums transition sm:h-9 ${visualClass}`}
                          >
                            {slot.start}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-2.5 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] border border-brand-line bg-surface" /> Free
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] border border-prime-line bg-prime-soft" />{' '}
                  {live
                    ? `Prime ${PRIME_START_HOUR}:00+`
                    : `Prime ${PRIME_START_HOUR}:00+ (+${Math.round(PRIME_SURCHARGE * 100)}%)`}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] border border-brand bg-brand-soft" />{' '}
                  Your booking
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] bg-surface-muted" /> Booked
                </span>
                {maintenanceSummary.length > 0 && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-[2px] border border-danger/40 bg-danger-soft" />{' '}
                    Maintenance
                  </span>
                )}
                {hasShortSlots && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-[2px] border border-dashed border-line bg-surface" />{' '}
                    Too short for {formatDuration(durationHours)}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        {services && services.length > 0 && (
          <section aria-labelledby="extras-heading">
            <h3 id="extras-heading" className="field-label">
              Matchday extras
            </h3>
            <ul className="mt-2 flex flex-col gap-2">
              {services.map((service) => {
                const quantity = quantities[service.id] ?? 0
                return (
                  <li
                    key={service.id}
                    className="flex items-center justify-between gap-3 rounded-[2px] border border-line bg-surface px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{service.name}</p>
                      <p className="text-xs text-ink-muted">
                        {formatCurrency(service.unitPrice)} / {service.unit.toLowerCase()} ·{' '}
                        {service.stock} in stock
                      </p>
                    </div>
                    <QuantityInput
                      id={`booking-extra-${service.id}`}
                      itemName={service.name}
                      value={quantity}
                      min={0}
                      max={service.stock}
                      disabled={submitting}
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

        {apiError && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {apiError}
          </p>
        )}

        {conflictMessage && !apiError && (showErrors || start !== null) && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {conflictMessage}
          </p>
        )}
      </div>
    </Modal>
  )
}
