import { PRIME_START_HOUR, PRIME_SURCHARGE, summarizeDay, type SlotState } from '../lib/booking'
import { formatCurrency, formatDuration } from '../lib/format'
import type { Pitch } from '../lib/types'
import { Badge, StatusPill } from './ui/Badge'
import { PinIcon } from './ui/Icons'
import { DayStrip } from './DayStrip'
import { MapLink } from './MapLink'
import { buttonClass } from './ui/button'
import { TicketField } from './ui/Ticket'

type PitchCardProps = {
  pitch: Pitch
  /** Per-slot states for the selected date, in grid order. */
  states: SlotState[]
  /** Live mode: the server's availability for this pitch has not arrived yet. */
  loading?: boolean
  onBook: (pitch: Pitch) => void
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
  const evening =
    day.eveningFreeHours > 0
      ? `${formatDuration(day.eveningFreeHours)} free from ${PRIME_START_HOUR}:00`
      : `Nothing free from ${PRIME_START_HOUR}:00`

  return (
    <article className="flex flex-col rounded-xl border border-line bg-surface shadow-sm">
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-xl text-ink">{pitch.name}</h3>
          <StatusPill available={available} label={pill} />
        </div>

        <MapLink
          location={pitch}
          className="mt-1 flex min-h-11 items-center gap-1.5 text-sm text-ink-muted transition hover:text-brand-deep hover:underline sm:min-h-0 sm:items-start -my-2 sm:my-0"
        >
          <PinIcon className="size-3.5 shrink-0 sm:mt-0.5" />
          <span className="truncate">{pitch.address}</span>
        </MapLink>

        <dl className="mt-3 grid grid-cols-3 gap-3 border-y border-line py-3">
          <TicketField label="Format">{pitch.type}</TicketField>
          <TicketField label="Surface">{pitch.surface}</TicketField>
          <TicketField label="Open">
            {pitch.openAt}–{pitch.closeAt}
          </TicketField>
        </dl>

        <div className="mt-3">
          {loading ? (
            <p className="text-xs text-ink-muted">Checking live availability…</p>
          ) : (
            <>
              <DayStrip
                pitch={pitch}
                states={states}
                label={`${pitch.openAt} to ${pitch.closeAt}: ${pill.toLowerCase()}${day.closed ? '' : `, ${evening.toLowerCase()}`}`}
              />
              {!day.closed && <p className="mt-1 text-xs font-medium text-ink">{evening}</p>}
            </>
          )}
        </div>

        <ul className="mb-4 mt-3 flex flex-wrap gap-1.5" aria-label="Amenities">
          {pitch.amenities.map((amenity) => (
            <li key={amenity}>
              <Badge tone="outline">{amenity}</Badge>
            </li>
          ))}
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-3">
          <p>
            <span className="font-display text-2xl text-ink">{formatCurrency(pitch.pricePerHour)}</span>
            <span className="block text-xs text-ink-muted">
              per hour · from {PRIME_START_HOUR}:00 +{Math.round(PRIME_SURCHARGE * 100)}%
            </span>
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
