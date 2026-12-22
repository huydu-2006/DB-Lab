import {
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  isPrimeTime,
  quickStartOptions,
  summarizeDay,
  summarizeDayRates,
  type SlotState,
} from '../lib/booking'
import { formatCurrency, formatDuration } from '../lib/format'
import type { Pitch } from '../lib/types'
import { StatusPill } from './ui/Badge'
import { PinIcon } from './ui/Icons'
import { DayStrip } from './DayStrip'
import { MapLink } from './MapLink'
import { buttonClass } from './ui/button'

type PitchCardProps = {
  pitch: Pitch
  /** Per-slot states for the selected date, in grid order. */
  states: SlotState[]
  /** Live mode: per-slot hourly rates for the selected date, in grid order. */
  prices?: number[]
  /** Render the street address on this plate. Omit when the page header shows one shared venue address. */
  showAddress?: boolean
  /** Live mode: the server's availability for this pitch has not arrived yet. */
  loading?: boolean
  onBook: (pitch: Pitch, initialStart?: string, initialDuration?: number) => void
}

export function PitchCard({
  pitch,
  states,
  prices,
  showAddress = true,
  loading = false,
  onBook,
}: PitchCardProps) {
  const day = summarizeDay(pitch, states)
  const rates = summarizeDayRates(pitch, prices)
  const available = !loading && day.freeHours > 0
  const allMaintenance =
    !loading &&
    !day.closed &&
    day.maintenanceHours > 0 &&
    states.length > 0 &&
    states.every((state) => state === 'past' || state === 'maintenance')
  const pill = loading
    ? 'Checking…'
    : day.closed
      ? 'Closed for today'
      : available
        ? `${formatDuration(day.freeHours)} free`
        : allMaintenance
          ? 'Under maintenance'
          : 'Fully booked'
  const surchargePct = Math.round(PRIME_SURCHARGE * 100)
  const evening =
    day.eveningFreeHours > 0
      ? rates.fromServer
        ? `${formatDuration(day.eveningFreeHours)} from ${PRIME_START_HOUR}:00 · ${formatCurrency(rates.primeRate)}/h`
        : `${formatDuration(day.eveningFreeHours)} from ${PRIME_START_HOUR}:00 (+${surchargePct}%)`
      : `Nothing from ${PRIME_START_HOUR}:00`
  const quickSlots = !loading && available ? quickStartOptions(pitch, states) : []

  return (
    <article
      className={`flex min-w-0 flex-1 flex-col rounded-[2px] p-[4px] ${
        available || loading ? 'plate-frame bg-surface' : 'plate-frame-muted bg-plate-tint'
      }`}
    >
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-xl text-ink">{pitch.name}</h3>
              <p className="mt-0.5 font-serif text-sm italic text-ink-muted">
                {pitch.type} · {pitch.surface} · {pitch.openAt}–{pitch.closeAt}
              </p>
            </div>
            <p className="shrink-0 pl-2 text-right">
              <span className="block font-display text-2xl leading-none text-ink">
                {formatCurrency(rates.standardRate)}
              </span>
              <span className="mt-1 block text-xs text-ink-muted">per hour</span>
            </p>
          </div>

          {showAddress && (
            <MapLink
              location={pitch}
              className="-mb-2 mt-1.5 flex min-h-11 items-center gap-1.5 text-sm text-ink-muted transition hover:text-brand-strong hover:underline sm:mb-0 sm:min-h-0"
            >
              <PinIcon className="size-3.5 shrink-0" />
              <span className="leading-snug sm:truncate">{pitch.address}</span>
            </MapLink>
          )}
        </div>

        {/* Full-bleed inlaid availability band inside the plate's inner hairline — no nested box. */}
        <div className="-mx-4 my-3.5 border-y border-line bg-plate-tint px-4 py-3.5 sm:-mx-5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StatusPill available={available} label={pill} />
            {!loading && !day.closed && (
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold">
                {day.maintenanceHours > 0 && (
                  <span className="text-danger">
                    {formatDuration(day.maintenanceHours)} maintenance
                  </span>
                )}
                <span className={day.eveningFreeHours > 0 ? 'text-prime-ink' : 'text-ink-muted'}>
                  {evening}
                </span>
              </span>
            )}
          </div>

          <div className="mt-3">
            {loading ? (
              <>
                <div
                  aria-hidden="true"
                  className="h-3.5 w-full animate-pulse rounded-[1px] bg-surface-muted motion-reduce:animate-none"
                />
                <p className="mt-1.5 text-xs text-ink-muted">Checking live availability…</p>
              </>
            ) : (
              <DayStrip
                pitch={pitch}
                states={states}
                label={`${pitch.openAt} to ${pitch.closeAt}: ${pill.toLowerCase()}${day.maintenanceHours > 0 ? `, ${formatDuration(day.maintenanceHours)} maintenance` : ''}${day.closed ? '' : `, ${evening.toLowerCase()}`}`}
              />
            )}
          </div>

          {quickSlots.length > 0 ? (
            <div
              className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line/70 pt-2"
              role="group"
              aria-label={`Quick start times for ${pitch.name}`}
            >
              <span className="text-xs text-ink-muted">Jump to</span>
              {quickSlots.map(({ start: slotStart, durationHours }) => {
                const prime = isPrimeTime(slotStart)
                return (
                  <button
                    key={slotStart}
                    type="button"
                    onClick={() => onBook(pitch, slotStart, durationHours)}
                    aria-label={`Book ${pitch.name} at ${slotStart} for ${formatDuration(durationHours)}${prime ? ', prime time' : ''}`}
                    className={`inline-flex min-h-11 items-center rounded-[2px] px-1.5 text-xs font-semibold tabular-nums underline underline-offset-4 transition sm:min-h-7 ${
                      prime
                        ? 'text-prime-ink decoration-prime-line hover:bg-prime-soft/70'
                        : 'text-brand-strong decoration-brand-line hover:bg-brand-soft/70'
                    }`}
                  >
                    {slotStart}
                  </button>
                )
              })}
            </div>
          ) : !loading ? (
            <p className="mt-2.5 border-t border-line/70 pt-2.5 font-serif text-sm italic text-ink-muted">
              {day.closed
                ? 'All slots today have passed. Pick tomorrow in Play on to book.'
                : allMaintenance
                  ? 'Scheduled for maintenance today. Try another date in Play on.'
                  : day.maintenanceHours > 0
                    ? 'Every 30-minute slot is booked or under maintenance. Try another date in Play on.'
                    : 'Every 30-minute slot is booked. Try another date in Play on.'}
            </p>
          ) : null}
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 pt-1">
          <p className="text-xs leading-relaxed text-ink-muted" aria-label="Amenities">
            {pitch.amenities.join(' · ')}
          </p>
          <button
            type="button"
            onClick={() => onBook(pitch)}
            disabled={!available}
            aria-label={`Book ${pitch.name}`}
            className={`${buttonClass('primary', 'md')} shrink-0`}
          >
            Book
          </button>
        </div>
      </div>
    </article>
  )
}
