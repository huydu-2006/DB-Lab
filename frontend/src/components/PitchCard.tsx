import {
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  buildSlots,
  isPrimeTime,
  summarizeDay,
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
  /** Live mode: the server's availability for this pitch has not arrived yet. */
  loading?: boolean
  onBook: (pitch: Pitch, initialStart?: string) => void
}

/** Pick up to 6 free start times, preferring evening prime slots when open. */
function quickFreeSlots(pitch: Pitch, states: SlotState[]): string[] {
  const starts = buildSlots(pitch)
  const free = starts.filter((_, index) => states[index] === 'free')
  const prime = free.filter(isPrimeTime)
  return (prime.length > 0 ? prime : free).slice(0, 6)
}

export function PitchCard({ pitch, states, loading = false, onBook }: PitchCardProps) {
  const day = summarizeDay(pitch, states)
  const available = !loading && day.freeHours > 0
  const pill = loading
    ? 'Checking…'
    : day.closed
      ? 'Closed for today'
      : available
        ? `${formatDuration(day.freeHours)} free`
        : 'Fully booked'
  const surchargePct = Math.round(PRIME_SURCHARGE * 100)
  const evening =
    day.eveningFreeHours > 0
      ? `${formatDuration(day.eveningFreeHours)} free from ${PRIME_START_HOUR}:00 · +${surchargePct}%`
      : `Nothing free from ${PRIME_START_HOUR}:00`
  const quickSlots = !loading && available ? quickFreeSlots(pitch, states) : []

  return (
    <article
      className={`flex min-w-0 flex-1 flex-col rounded-[4px] border-[1.5px] bg-surface p-4 sm:p-5 ${
        available || loading ? 'border-ink' : 'border-line-strong'
      }`}
    >
      <div className="border-b border-line pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-xl text-ink">{pitch.name}</h3>
            <p className="mt-1 text-xs font-medium text-ink-muted">
              {pitch.type} · {pitch.surface} · {pitch.openAt}–{pitch.closeAt}
            </p>
          </div>
          <p className="shrink-0 pl-2 text-right">
            <span className="block font-display text-2xl leading-none text-ink">
              {formatCurrency(pitch.pricePerHour)}
            </span>
            <span className="mt-1 block text-xs text-ink-muted">per hour</span>
          </p>
        </div>

        <MapLink
          location={pitch}
          className="-mb-2 mt-1.5 flex min-h-11 items-center gap-1.5 text-sm text-ink-muted transition hover:text-brand-strong hover:underline sm:mb-0 sm:min-h-0"
        >
          <PinIcon className="size-3.5 shrink-0" />
          <span className="leading-snug sm:truncate">{pitch.address}</span>
        </MapLink>
      </div>

      {/* Colour is quarantined inside this bordered availability plate frame. */}
      <div className="my-4 rounded-[3px] border border-line bg-plate-tint p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusPill available={available} label={pill} />
          {!loading && !day.closed && (
            <span
              className={`text-xs font-semibold ${day.eveningFreeHours > 0 ? 'text-prime-ink' : 'text-ink-muted'}`}
            >
              {evening}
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
              label={`${pitch.openAt} to ${pitch.closeAt}: ${pill.toLowerCase()}${day.closed ? '' : `, ${evening.toLowerCase()}`}`}
            />
          )}
        </div>

        {quickSlots.length > 0 ? (
          <div
            className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6"
            role="group"
            aria-label={`Quick start times for ${pitch.name}`}
          >
            {quickSlots.map((slotStart) => {
              const prime = isPrimeTime(slotStart)
              return (
                <button
                  key={slotStart}
                  type="button"
                  onClick={() => onBook(pitch, slotStart)}
                  aria-label={`Book ${pitch.name} at ${slotStart}${prime ? ', prime time' : ''}`}
                  className={`min-h-11 rounded-[3px] border px-2 text-xs font-semibold tabular-nums transition sm:min-h-7 ${
                    prime
                      ? 'border-prime-line bg-prime-soft/80 text-prime-ink hover:bg-prime-soft'
                      : 'border-brand-line bg-brand-soft/75 text-brand-strong hover:bg-brand-soft'
                  }`}
                >
                  {slotStart}
                </button>
              )
            })}
          </div>
        ) : !loading ? (
          <p className="mt-3 border-t border-line/70 pt-2.5 text-xs text-ink-muted">
            {day.closed
              ? 'All slots today have passed. Pick tomorrow in Play on to book.'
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
    </article>
  )
}
