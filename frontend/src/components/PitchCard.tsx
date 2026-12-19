import { formatCurrency } from '../lib/format'
import type { Pitch } from '../lib/types'
import { Badge, StatusPill } from './ui/Badge'
import { CalendarIcon, PinIcon } from './ui/Icons'
import { MapLink } from './MapLink'
import { buttonClass } from './ui/button'
import { TicketField } from './ui/Ticket'

type PitchCardProps = {
  pitch: Pitch
  freeSlots: number
  totalSlots: number
  /** Live mode: the server's slot count for this pitch has not arrived yet. */
  loading?: boolean
  onBook: (pitch: Pitch) => void
}

export function PitchCard({ pitch, freeSlots, totalSlots, loading = false, onBook }: PitchCardProps) {
  const available = !loading && freeSlots > 0

  return (
    <article className="flex flex-col rounded-xl border border-line bg-surface shadow-sm">
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-xl text-ink">{pitch.name}</h3>
          <StatusPill
            available={available}
            label={loading ? 'Checking…' : available ? `${freeSlots} of ${totalSlots} slots free` : 'Fully booked'}
          />
        </div>

        <MapLink
          location={pitch}
          className="mt-1 flex items-start gap-1.5 text-sm text-ink-muted transition hover:text-brand-deep hover:underline"
        >
          <PinIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>{pitch.address}</span>
        </MapLink>

        <dl className="mt-3 grid grid-cols-3 gap-3 border-y border-line py-3">
          <TicketField label="Format">{pitch.type}</TicketField>
          <TicketField label="Open">
            {pitch.openAt}–{pitch.closeAt}
          </TicketField>
          <TicketField label="Surface">{pitch.surface}</TicketField>
        </dl>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {pitch.amenities.slice(0, 3).map((amenity) => (
            <Badge key={amenity} tone="outline">
              {amenity}
            </Badge>
          ))}
          {pitch.amenities.length > 3 && (
            <Badge tone="outline">+{pitch.amenities.length - 3}</Badge>
          )}
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="font-display text-2xl text-ink">{formatCurrency(pitch.pricePerHour)}</p>
            <p className="mt-0.5 text-xs text-ink-muted">per hour, standard rate</p>
          </div>
          <button
            type="button"
            onClick={() => onBook(pitch)}
            disabled={!available}
            aria-label={`Book ${pitch.name}`}
            className={`${buttonClass('primary', 'md')} shrink-0`}
          >
            <CalendarIcon className="size-4" />
            Book
          </button>
        </div>
      </div>
    </article>
  )
}
