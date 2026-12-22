import { useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  fieldsApi,
  type ApiBooking,
  type ApiMaintenance,
} from '../lib/api'
import {
  APP_TIME_ZONE,
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  bookingDates,
  isPrimeTime,
  longestFit,
  priceWindow,
  sampleTakenSlots,
  startProblem,
  type Slot,
} from '../lib/booking'
import {
  getWalkInSlotStates,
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
import { TimePicker } from './TimePicker'
import { Badge } from './ui/Badge'
import { BookingPlate, PlateField } from './ui/BookingPlate'
import { Field, Select, inputClass, inputErrorClass } from './ui/Field'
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
  const [wantedHours, setWantedHours] = useState<number>(1)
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

  // Same rule as BookingDialog: shorten to what fits from this start, never drop the start.
  const durationHours =
    (start === null ? null : longestFit(slots, start, wantedHours)) ?? wantedHours
  const quote = start === null ? null : priceWindow(slots, start, durationHours)
  const primeSlotRate = quote?.slots.find((slot) => isPrimeTime(slot.start))?.price
  const slotConflict =
    slotsLoading || slotsFailed || start === null ? null : startProblem(slots, start)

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
            {(formError ?? slotConflict) && (
              <p role="alert" className="text-sm font-medium text-danger">
                {formError ?? slotConflict}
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
            ) : start !== null ? null : (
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

        <TimePicker
          id="walkin-time"
          slots={slots}
          start={start}
          hours={durationHours}
          live={live}
          loading={slotsLoading}
          failed={slotsFailed}
          disabled={submitting}
          onRetry={() => setSlotsReload((count) => count + 1)}
          onStart={(next) => {
            setStart(next)
            setFormError(null)
          }}
          onHours={(hours) => {
            setWantedHours(hours)
            setFormError(null)
          }}
        />

      </form>
    </Modal>
  )
}
