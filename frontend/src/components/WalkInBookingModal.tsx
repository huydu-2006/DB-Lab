import { useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  fieldsApi,
  type ApiBooking,
  type ApiMaintenance,
} from '../lib/api'
import {
  APP_TIME_ZONE,
  DURATION_OPTIONS,
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  SLOT_MINUTES,
  bookingDates,
  isPrimeTime,
  priceWindow,
  sampleTakenSlots,
  type Slot,
} from '../lib/booking'
import {
  getWalkInSlotStates,
  isRunningSlot,
  validateWalkInDraft,
  type ValidatedWalkInPayload,
} from '../lib/desk'
import {
  formatCurrency,
  formatDate,
  formatDuration,
  formatRelativeDate,
  formatTimeRange,
  nowHourIn,
  todayISOIn,
} from '../lib/format'
import type { Booking, Pitch } from '../lib/types'
import { Badge } from './ui/Badge'
import { BookingPlate, PlateField } from './ui/BookingPlate'
import { Field, Select, inputClass, inputErrorClass } from './ui/Field'
import { AlertIcon } from './ui/Icons'
import { Modal } from './ui/Modal'
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'

type WalkInBookingModalProps = {
  pitches: readonly Pitch[]
  /** Preferred booking date; falls back to today if outside the 14-day window (e.g. a past day). */
  initialDate: string
  /** Live API token; null runs offline demo availability & creation. */
  token: string | null
  offlineContext?: {
    bookings: readonly Booking[]
    walkIns: readonly ApiBooking[]
    maintenance: readonly ApiMaintenance[]
  }
  onUnauthorized?: () => void
  onCreate: (payload: ValidatedWalkInPayload) => Promise<ApiBooking>
  onOpenPayments?: (bookingId: number) => void
  onOpenExtras?: (bookingId: number) => void
  onClose: () => void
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

function summarizeMaintenance(slots: Slot[]): { start: string; end: string; reason: string }[] {
  const runs: { start: string; end: string; reason: string }[] = []
  for (const slot of slots) {
    if (slot.state !== 'maintenance') continue
    const reason = slot.reason ?? 'Scheduled maintenance'
    const last = runs[runs.length - 1]
    if (last && last.end === slot.start && last.reason === reason) {
      last.end = slot.end
    } else {
      runs.push({ start: slot.start, end: slot.end, reason })
    }
  }
  return runs
}

function walkInErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    if (error.detail.toLowerCase().includes('maintenance')) {
      return `${error.detail}. Pick another time or court.`
    }
    return 'That slot is already taken. The database blocked the overlap; pick another start time.'
  }
  return error instanceof Error ? error.message : 'Could not record the walk-in booking.'
}

export function WalkInBookingModal({
  pitches,
  initialDate,
  token,
  offlineContext,
  onUnauthorized,
  onCreate,
  onOpenPayments,
  onOpenExtras,
  onClose,
}: WalkInBookingModalProps) {
  const today = todayISOIn(APP_TIME_ZONE)
  const nowHour = nowHourIn(APP_TIME_ZONE)
  const dates = useMemo(() => bookingDates(today), [today])
  const defaultDate = dates.includes(initialDate) ? initialDate : today

  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [fieldId, setFieldId] = useState<number>(() => pitches[0]?.id ?? 1)
  const [bookingDate, setBookingDate] = useState<string>(defaultDate)
  const [durationHours, setDurationHours] = useState<number>(1)
  const [start, setStart] = useState<string | null>(null)
  const [slotsReload, setSlotsReload] = useState(0)
  const [liveGrid, setLiveGrid] = useState<{ key: string; slots: Slot[] | null } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [created, setCreated] = useState<ApiBooking | null>(null)

  const live = token !== null
  const pitch = pitches.find((item) => item.id === fieldId) ?? pitches[0] ?? null
  const activeFieldId = pitch?.id ?? fieldId
  const gridKey = `${activeFieldId}:${bookingDate}:${slotsReload}`

  useEffect(() => {
    if (!live || !pitch || created) return
    let cancelled = false
    void (async () => {
      try {
        const res = await fieldsApi.fieldAvailability(activeFieldId, bookingDate, {
          includeRunning: true,
        })
        if (cancelled) return
        setLiveGrid({
          key: gridKey,
          slots: res.slots.map((slot) => ({
            start: slot.start.slice(0, 5),
            end: slot.end.slice(0, 5),
            state: slot.state,
            price: slot.price_per_hour,
            ...(slot.reason ? { reason: slot.reason } : {}),
          })),
        })
      } catch {
        if (!cancelled) setLiveGrid({ key: gridKey, slots: null })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [live, pitch, activeFieldId, bookingDate, gridKey, created])

  const slotsLoading = live && liveGrid?.key !== gridKey
  const slotsFailed = live && liveGrid?.key === gridKey && liveGrid.slots === null

  const slots = useMemo<Slot[]>(() => {
    if (live) {
      return liveGrid?.key === gridKey ? (liveGrid.slots ?? []) : []
    }
    if (!pitch) return []
    return getWalkInSlotStates(
      pitch,
      bookingDate,
      offlineContext?.bookings ?? [],
      offlineContext?.walkIns ?? [],
      nowHour,
      today,
      sampleTakenSlots(pitch, bookingDate, today),
      offlineContext?.maintenance ?? [],
    )
  }, [live, liveGrid, gridKey, pitch, bookingDate, offlineContext, nowHour, today])

  if (!pitch) return null

  if (created) {
    const startHHMM = created.start_time.slice(0, 5)
    const endHHMM = created.end_time.slice(0, 5)
    const [sh, sm] = startHHMM.split(':').map(Number)
    const [eh, em] = endHHMM.split(':').map(Number)
    const hours = Math.max(0.5, (eh * 60 + em - (sh * 60 + sm)) / 60)
    const [weekday, ...dayMonth] = formatDate(created.booking_date).split(' ')

    return (
      <Modal
        open
        onClose={onClose}
        title="Walk-in booking recorded"
        description={`${created.field_name} · ${formatDate(created.booking_date)}`}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} className={buttonClass('secondary', 'lg')}>
              Done
            </button>
            {onOpenExtras && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenExtras(created.booking_id)
                }}
                className={buttonClass('secondary', 'lg')}
              >
                Add extras
              </button>
            )}
            {onOpenPayments && (
              <button
                type="button"
                autoFocus
                onClick={() => {
                  onClose()
                  onOpenPayments(created.booking_id)
                }}
                className={buttonClass('primary', 'lg')}
              >
                Record payment
              </button>
            )}
          </div>
        }
      >
        <section aria-label="Recorded walk-in booking" aria-live="polite">
          <BookingPlate
            shoulder={
              <div className="flex items-end justify-between gap-3 sm:block">
                <div>
                  <p className="field-label">{weekday}</p>
                  <p className="font-display text-2xl text-ink">{dayMonth.join(' ')}</p>
                  <p className="mt-2 field-label">Time</p>
                  <p className="text-base font-bold tabular-nums text-ink">
                    {formatTimeRange(startHHMM, hours)}
                  </p>
                </div>
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted sm:mt-3">
                  BK-{created.booking_id}
                </p>
              </div>
            }
          >
            <p className="font-display text-xl text-ink">{created.field_name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink">
              <span className="font-medium">{created.user_name}</span>
              <Badge tone="neutral">Walk-in</Badge>
              {created.walk_in_phone && (
                <span className="tabular-nums text-ink-muted">{created.walk_in_phone}</span>
              )}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[2px] border border-line bg-plate-tint p-3 sm:grid-cols-3">
              <PlateField label="Status">
                <StatusMark status={created.status} />
              </PlateField>
              <PlateField label="Total">{formatCurrency(created.total_amount)}</PlateField>
              <PlateField label="Payment">Unpaid</PlateField>
            </dl>
          </BookingPlate>
          <p className="mt-4 text-sm text-ink-muted">
            Confirmed immediately for {created.user_name}. You can add matchday extras or collect
            cash / bank transfer right away from the desk ledger.
          </p>
        </section>
      </Modal>
    )
  }

  const quote = start === null ? null : priceWindow(slots, start, durationHours)
  const primeSlotRate = quote?.slots.find((slot) => isPrimeTime(slot.start))?.price
  const bookable = slots.filter((slot) => slot.state !== 'past')
  const pastCount = slots.length - bookable.length
  const freeCount = bookable.filter((slot) => slot.state === 'free').length
  const hasRunningSlot = bookable.some((slot) =>
    isRunningSlot(slot, bookingDate, today, nowHour),
  )
  const maintenanceSummary = summarizeMaintenance(bookable)
  const hasMaintenanceSlots = maintenanceSummary.length > 0
  const rangeStarts = new Set(quote?.slots.map((slot) => slot.start) ?? [])

  const fits = (slotStart: string, hours = durationHours) =>
    priceWindow(slots, slotStart, hours) !== null
  const hasShortSlots = bookable.some((slot) => slot.state === 'free' && !fits(slot.start))

  let slotConflict: string | null = null
  if (!slotsLoading && !slotsFailed && start !== null && !quote) {
    const startIndex = slots.findIndex((slot) => slot.start === start)
    const needed = Math.round((durationHours * 60) / SLOT_MINUTES)
    const windowSlots = startIndex >= 0 ? slots.slice(startIndex, startIndex + needed) : []
    const blocked = windowSlots.find((slot) => slot.state !== 'free')
    if (blocked?.state === 'past') {
      slotConflict = 'That slot has already finished.'
    } else if (blocked?.state === 'maintenance') {
      slotConflict = `Slot ${blocked.start} is closed for maintenance${blocked.reason ? ` (${blocked.reason})` : ''}.`
    } else if (blocked?.state === 'taken') {
      slotConflict = `Slot ${blocked.start} is already booked. Pick another start time.`
    } else {
      slotConflict = `${formatDuration(durationHours)} from ${start} does not fit before closing time (${pitch.closeAt}).`
    }
  }

  const cellKind = (slot: Slot): CellKind => {
    if (slot.start === start && quote) return 'start'
    if (rangeStarts.has(slot.start)) return 'range'
    if (slot.state === 'maintenance') return 'maintenance'
    if (slot.state !== 'free') return 'taken'
    return fits(slot.start) ? 'free' : 'short'
  }

  const cellLabel = (slot: Slot, kind: CellKind) => {
    const running = isRunningSlot(slot, bookingDate, today, nowHour)
    if (kind === 'start') return `${slot.start}, selected start`
    if (kind === 'range') return `${slot.start}, included in this booking`
    if (kind === 'maintenance') {
      return `${slot.start}, closed for maintenance${slot.reason ? `: ${slot.reason}` : ''}`
    }
    if (kind === 'taken') return `${slot.start}, already booked`
    if (kind === 'short') {
      return `${slot.start}, not enough time for ${formatDuration(durationHours)}`
    }
    return `${slot.start}, ${running ? 'in progress, available for walk-in' : 'available'}${isPrimeTime(slot.start) ? ', prime time' : ''}, ${formatCurrency(slot.price)} per hour`
  }

  const chooseDuration = (hours: number) => {
    setDurationHours(hours)
    setFormError(null)
    if (start !== null && !fits(start, hours)) setStart(null)
  }

  const submit = async () => {
    const validated = validateWalkInDraft({
      fieldId: activeFieldId,
      bookingDate,
      startTime: start,
      durationHours,
      guestName,
      guestPhone,
      today,
    })
    if ('error' in validated) {
      if (guestName.trim().length === 0) setNameError(validated.error)
      else setFormError(validated.error)
      return
    }
    if (!quote) {
      setFormError(slotConflict ?? 'Pick a free start time to continue.')
      return
    }

    setNameError(null)
    setFormError(null)
    setSubmitting(true)
    try {
      const result = await onCreate(validated)
      setCreated(result)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      setFormError(walkInErrorMessage(cause))
      if (live) setSlotsReload((count) => count + 1)
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit =
    !submitting && !slotsLoading && !slotsFailed && quote !== null && guestName.trim().length > 0

  return (
    <Modal
      open
      onClose={onClose}
      title="New walk-in booking"
      description="Desk booking for a guest without an account · confirmed immediately"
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
                    {formatCurrency(quote.total)}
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
                  {' · Confirmed at desk'}
                </p>
              </>
            ) : start !== null ? (
              <p className="text-sm font-medium text-danger">Selection cannot be booked</p>
            ) : (
              <p className="text-sm text-ink-muted">Enter guest details and pick a start time.</p>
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
              onClick={() => void submit()}
              disabled={!canSubmit}
              className={`${buttonClass('primary', 'lg')} flex-1 sm:flex-none`}
            >
              {submitting ? 'Saving…' : 'Create walk-in'}
            </button>
          </div>
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="flex flex-col gap-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Guest name" htmlFor="walkin-guest-name" error={nameError ?? undefined}>
            <input
              id="walkin-guest-name"
              name="walkInGuestName"
              type="text"
              autoComplete="off"
              maxLength={150}
              placeholder="e.g. Anh Nam"
              value={guestName}
              disabled={submitting}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'walkin-guest-name-message' : undefined}
              onChange={(event) => {
                setGuestName(event.target.value)
                setNameError(null)
                setFormError(null)
              }}
              className={`${inputClass} ${nameError ? inputErrorClass : ''}`}
            />
          </Field>

          <Field
            label="Phone (optional)"
            htmlFor="walkin-guest-phone"
            hint="For desk follow-up or phone bookings"
          >
            <input
              id="walkin-guest-phone"
              name="walkInGuestPhone"
              type="tel"
              autoComplete="off"
              maxLength={20}
              placeholder="e.g. 0911 222 333"
              value={guestPhone}
              disabled={submitting}
              onChange={(event) => {
                setGuestPhone(event.target.value)
                setFormError(null)
              }}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Court" htmlFor="walkin-field">
            <Select
              id="walkin-field"
              name="walkInField"
              value={String(activeFieldId)}
              disabled={submitting}
              onChange={(event) => {
                setFieldId(Number(event.target.value))
                setStart(null)
                setFormError(null)
              }}
            >
              {pitches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.type})
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Date" htmlFor="walkin-date">
            <Select
              id="walkin-date"
              name="walkInDate"
              value={bookingDate}
              disabled={submitting}
              onChange={(event) => {
                setBookingDate(event.target.value)
                setStart(null)
                setFormError(null)
              }}
            >
              {dates.map((value) => (
                <option key={value} value={value}>
                  {formatRelativeDate(value, today)}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <section aria-labelledby="walkin-duration-heading">
          <h3 id="walkin-duration-heading" className="field-label">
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
                  disabled={submitting}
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

        <section aria-labelledby="walkin-slots-heading" aria-busy={slotsLoading}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="walkin-slots-heading" className="field-label">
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
              <button
                type="button"
                onClick={() => setSlotsReload((count) => count + 1)}
                className="h-11 rounded-[2px] border border-danger/30 bg-surface px-3 text-sm font-semibold text-danger transition hover:bg-danger-soft focus-visible:outline-danger sm:h-9"
              >
                Try again
              </button>
            </div>
          ) : bookable.length === 0 ? (
            <p className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3 font-serif text-sm italic text-ink-muted">
              Every slot on this date has finished. Pick tomorrow or another date above.
            </p>
          ) : (
            <div className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3">
              {(pastCount > 0 || hasRunningSlot) && (
                <p className="mb-2.5 text-xs text-ink-muted">
                  {pastCount > 0 && `${pastCount} finished slots today are hidden. `}
                  {hasRunningSlot && 'Includes the slot currently in progress for walk-in check-in.'}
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
                        <span
                          aria-hidden="true"
                          className="h-[3px] w-3 rounded-[1px] bg-prime-strong"
                        />
                      )}
                      <span className="font-semibold text-ink">{group.name}</span>
                      <span>{group.rate}</span>
                    </p>
                    <div className="mt-1 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                      {group.slots.map((slot) => {
                        const kind = cellKind(slot)
                        const selectable =
                          kind === 'free' || kind === 'start' || kind === 'range'
                        const visualClass =
                          kind === 'free' && group.prime ? primeFreeStyle : cellStyles[kind]
                        const running = isRunningSlot(slot, bookingDate, today, nowHour)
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
                                : running && kind === 'free'
                                  ? 'Slot in progress — bookable for walk-ins'
                                  : undefined
                            }
                            onClick={() => {
                              setStart(slot.start)
                              setFormError(null)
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
                  <span className="size-2.5 rounded-[2px] border border-brand-line bg-surface" />{' '}
                  Free
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] border border-prime-line bg-prime-soft" />{' '}
                  {live
                    ? `Prime ${PRIME_START_HOUR}:00+`
                    : `Prime ${PRIME_START_HOUR}:00+ (+${Math.round(PRIME_SURCHARGE * 100)}%)`}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] border border-brand bg-brand-soft" />{' '}
                  Selected
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[2px] bg-surface-muted" /> Booked
                </span>
                {hasMaintenanceSlots && (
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

        {(formError || slotConflict) && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {formError ?? slotConflict}
          </p>
        )}
      </form>
    </Modal>
  )
}
