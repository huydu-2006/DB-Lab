import type { MouseEvent } from 'react'
import {
  MAX_BOOKING_HOURS,
  MIN_BOOKING_HOURS,
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  SLOT_HOURS,
  SLOT_MINUTES,
  bookableRuns,
  bookableStarts,
  durationLimit,
  longestFit,
  tidierStart,
  type Slot,
} from '../lib/booking'
import { endTimeOf, formatCurrency, formatDuration } from '../lib/format'
import { summarizeMaintenanceSlots } from '../lib/maintenance'
import { DayBar } from './DayStrip'
import { Select } from './ui/Field'
import { AlertIcon } from './ui/Icons'

const QUICK_HOURS = [1, 1.5, 2]
const MINUTES = Array.from({ length: 60 / SLOT_MINUTES }, (_, index) =>
  String(index * SLOT_MINUTES).padStart(2, '0'),
)

const stepClass =
  'size-11 shrink-0 rounded-[2px] border border-line-strong bg-surface text-ink-muted transition hover:border-ink hover:bg-surface-muted disabled:opacity-40 sm:size-10'

/** "420.000 ₫/h", or "420.000–483.000 ₫/h" when the rate varies within the period. */
function rateOf(slots: Slot[]): string {
  const prices = slots.map((slot) => slot.price)
  const low = Math.min(...prices)
  const high = Math.max(...prices)
  return low === high
    ? `${formatCurrency(low)}/h`
    : `${formatCurrency(low)}–${formatCurrency(high)}/h`
}

/**
 * Any quarter-hour start and any length from 1h to 3h. The day bar and the free
 * times fill in a start; the selects fine-tune it. Used by both booking dialogs.
 */
export function TimePicker({
  id,
  slots,
  start,
  hours,
  live,
  loading,
  failed,
  disabled = false,
  onRetry,
  onStart,
  onHours,
}: {
  id: string
  /** The whole day in grid order, past slots included. */
  slots: Slot[]
  start: string | null
  /** The length being booked, already shortened to what fits from `start`. */
  hours: number
  live: boolean
  loading: boolean
  failed: boolean
  disabled?: boolean
  onRetry?: () => void
  onStart: (start: string) => void
  onHours: (hours: number) => void
}) {
  const heading = (
    <h3 id={`${id}-heading`} className="field-label">
      Time
    </h3>
  )

  if (loading) {
    return (
      <section aria-labelledby={`${id}-heading`} aria-busy="true">
        {heading}
        <div className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3">
          <p className="text-sm text-ink-muted">Loading live availability…</p>
          <div
            aria-hidden="true"
            className="mt-2 h-11 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none"
          />
        </div>
      </section>
    )
  }

  if (failed) {
    return (
      <section aria-labelledby={`${id}-heading`}>
        {heading}
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
        >
          <span className="flex items-start gap-2">
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            Could not load live availability, so no times are shown.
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
      </section>
    )
  }

  const starts = slots.map((slot) => slot.start)
  const states = slots.map((slot) => slot.state)
  const runs = bookableRuns(states)
  const bookable = bookableStarts(states)
  const bookableTimes = new Set(bookable.map((index) => starts[index]))
  const maintenance = summarizeMaintenanceSlots(slots)
  const standard = slots.filter((slot) => slot.start < `${PRIME_START_HOUR}:00`)
  const prime = slots.filter((slot) => slot.start >= `${PRIME_START_HOUR}:00`)

  const freeSlots = states.filter((state) => state === 'free').length
  const legend = [
    ['bg-brand', 'Free'],
    ['bg-prime-strong', 'Free, prime'],
    ...(freeSlots > runs.reduce((sum, run) => sum + run.to - run.from, 0)
      ? [['bg-prime-line', `Under ${formatDuration(MIN_BOOKING_HOURS)}, too short`]]
      : []),
    ...(states.includes('taken') ? [['bg-ink', 'Booked']] : []),
    ...(maintenance.length > 0 ? [['bg-danger', 'Maintenance']] : []),
  ]

  const startIndex = start === null ? -1 : starts.indexOf(start)
  const longest = start === null ? null : longestFit(slots, start)
  const limit = start === null || longest === null ? null : durationLimit(slots, start)
  const tidier = start === null || longest === null ? null : tidierStart(slots, start, hours)
  const most = start === null ? MAX_BOOKING_HOURS : (longest ?? MIN_BOOKING_HOURS)

  const [hour, minute] = start?.split(':') ?? ['', '']
  const hourOptions = [...new Set([...bookableTimes].map((time) => time.slice(0, 2)))]
  if (hour !== '' && !hourOptions.includes(hour)) hourOptions.push(hour)
  hourOptions.sort()

  const pickHour = (next: string) => {
    const wanted = `${next}:${minute}`
    const first = [...bookableTimes].find((time) => time.startsWith(`${next}:`))
    const picked = bookableTimes.has(wanted) ? wanted : first
    if (picked) onStart(picked)
  }

  const pickOnBar = (event: MouseEvent<HTMLDivElement>) => {
    if (disabled || bookable.length === 0) return
    const bar = event.currentTarget.getBoundingClientRect()
    const clicked = Math.floor(((event.clientX - bar.left) / bar.width) * slots.length)
    const nearest = bookable.reduce((best, index) =>
      Math.abs(index - clicked) < Math.abs(best - clicked) ? index : best,
    )
    onStart(starts[nearest])
  }

  if (runs.length === 0) {
    return (
      <section aria-labelledby={`${id}-heading`}>
        {heading}
        <p className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3 font-serif text-sm italic text-ink-muted">
          No free time of {formatDuration(MIN_BOOKING_HOURS)} or more is left on this date. Pick
          another date.
        </p>
      </section>
    )
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        {heading}
        <p className="flex flex-wrap gap-x-3 text-xs tabular-nums text-ink-muted">
          {standard.length > 0 && <span>Standard {rateOf(standard)}</span>}
          {prime.length > 0 && (
            <span className="font-semibold text-prime-ink">
              From {PRIME_START_HOUR}:00 {rateOf(prime)}
              {live ? '' : ` (+${Math.round(PRIME_SURCHARGE * 100)}%)`}
            </span>
          )}
        </p>
      </div>

      <div className="mt-2 rounded-[2px] border border-line bg-plate-tint p-3">
        {maintenance.length > 0 && (
          <div className="mb-3 rounded-[2px] border border-danger/30 bg-danger-soft/75 px-3 py-2 text-xs text-ink">
            <p className="font-semibold text-danger">Scheduled maintenance on this date</p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {maintenance.map((item) => (
                <li key={`${item.start}-${item.end}-${item.reason}`} className="tabular-nums">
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

        {/* A pointer shortcut only: the free times and the selects below do the same by keyboard. */}
        <div
          aria-hidden="true"
          data-testid={`${id}-bar`}
          onClick={pickOnBar}
          className={`relative h-11 ${disabled ? '' : 'cursor-pointer'}`}
        >
          <DayBar starts={starts} states={states} />
          {startIndex >= 0 && longest !== null && (
            <span
              className="absolute -inset-y-1 rounded-[2px] border-2 border-ink bg-surface/85"
              style={{
                left: `${(startIndex / slots.length) * 100}%`,
                width: `${(hours / SLOT_HOURS / slots.length) * 100}%`,
              }}
            />
          )}
        </div>
        <div aria-hidden="true" className="relative mt-1.5 h-4 text-xs tabular-nums text-ink-muted">
          {starts.map((time, index) =>
            time.endsWith(':00') && Number(time.slice(0, 2)) % 3 === 0 ? (
              <span
                key={time}
                className={`absolute ${index === 0 ? '' : '-translate-x-1/2'}`}
                style={{ left: `${(index / slots.length) * 100}%` }}
              >
                {time}
              </span>
            ) : null,
          )}
        </div>

        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
          {legend.map(([tone, label]) => (
            <li key={label} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`size-2.5 rounded-[1px] ${tone}`} />
              {label}
            </li>
          ))}
        </ul>

        <p id={`${id}-free`} className="mt-3 text-xs text-ink-muted">
          Free times. Tap one, then set the exact start below.
        </p>
        <div role="group" aria-labelledby={`${id}-free`} className="mt-1.5 flex flex-wrap gap-1.5">
          {runs.map((run) => {
            const from = starts[run.from]
            const to = slots[run.to - 1].end
            const active = startIndex >= run.from && startIndex < run.to
            return (
              <button
                key={from}
                type="button"
                aria-pressed={active}
                aria-label={`Free ${from} to ${to}`}
                disabled={disabled}
                onClick={() => onStart(from)}
                className={`h-11 rounded-[2px] border px-3 text-sm font-medium tabular-nums transition sm:h-9 ${
                  active
                    ? 'border-brand bg-brand-soft font-semibold text-brand-strong'
                    : 'border-brand-line bg-surface text-brand-strong hover:bg-brand-soft'
                }`}
              >
                {from} – {to}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr] sm:gap-x-6">
        <div role="group" aria-labelledby={`${id}-start`}>
          <p id={`${id}-start`} className="field-label">
            Start
          </p>
          <div className="mt-1.5 flex items-center gap-1.5">
            <Select
              id={`${id}-hour`}
              aria-label="Start hour"
              value={hour}
              disabled={disabled}
              onChange={(event) => pickHour(event.target.value)}
              className="w-20 tabular-nums"
            >
              {start === null && (
                <option value="" disabled>
                  Hour
                </option>
              )}
              {hourOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
            <span aria-hidden="true" className="font-semibold text-ink">
              :
            </span>
            <Select
              id={`${id}-minute`}
              aria-label="Start minute"
              value={minute}
              disabled={disabled || start === null}
              onChange={(event) => onStart(`${hour}:${event.target.value}`)}
              className="w-20 tabular-nums"
            >
              {start === null && <option value="">Min</option>}
              {MINUTES.map((option) => (
                <option
                  key={option}
                  value={option}
                  disabled={!bookableTimes.has(`${hour}:${option}`)}
                >
                  {option}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div role="group" aria-labelledby={`${id}-length`}>
          <p id={`${id}-length`} className="field-label">
            Duration
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-label={`${SLOT_MINUTES} minutes shorter`}
              disabled={disabled || hours <= MIN_BOOKING_HOURS}
              onClick={() => onHours(hours - SLOT_HOURS)}
              className={stepClass}
            >
              −
            </button>
            <output className="min-w-12 text-center text-sm font-semibold tabular-nums text-ink">
              {formatDuration(hours)}
            </output>
            <button
              type="button"
              aria-label={`${SLOT_MINUTES} minutes longer`}
              disabled={disabled || hours >= most}
              onClick={() => onHours(hours + SLOT_HOURS)}
              className={stepClass}
            >
              +
            </button>
            <span className="ml-1 flex gap-1.5">
              {QUICK_HOURS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={option === hours}
                  disabled={disabled || option > most}
                  onClick={() => onHours(option)}
                  className={`h-11 min-w-11 rounded-[2px] border px-2 text-sm tabular-nums transition disabled:cursor-not-allowed sm:h-10 ${
                    option === hours
                      ? 'border-ink bg-ink font-semibold text-white'
                      : 'border-line-strong bg-surface font-medium text-ink enabled:hover:border-ink disabled:border-line disabled:bg-surface-muted disabled:text-ink-muted'
                  }`}
                >
                  {formatDuration(option)}
                </button>
              ))}
            </span>
          </div>
        </div>
      </div>

      <div aria-live="polite" className="mt-2 flex flex-col gap-2 text-sm text-ink-muted">
        {start !== null && longest !== null && (
          <p>
            <span className="font-semibold tabular-nums text-ink">
              {start} to {endTimeOf(start, hours)}
            </span>
            {limit ? `. ${limit}, so ${formatDuration(longest)} is the longest from ${start}.` : ''}
          </p>
        )}
        {tidier !== null && (
          <p className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-line bg-canvas/60 px-3 py-2">
            <span>This leaves a gap too short for another game.</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onStart(tidier)}
              className="h-11 rounded-[2px] border border-line-strong bg-surface px-3 text-sm font-semibold text-ink transition hover:border-ink sm:h-9"
            >
              Start at {tidier}
            </button>
          </p>
        )}
      </div>
    </section>
  )
}
