import { PRIME_START_HOUR, buildSlots, isPrimeTime, type SlotState } from '../lib/booking'
import type { Pitch } from '../lib/types'

// Bookings print in ink so they stand out; free time is a pale ultramarine field.
const cell: Record<SlotState, string> = {
  free: 'bg-brand/30',
  taken: 'bg-ink',
  past: 'bg-surface-muted',
}

/**
 * A pitch's day printed as a strip: one cell per 30-minute slot, pale
 * ultramarine where it is free, ink where it is booked, blank once started, with the
 * prime-time stretch underlined in marigold. States come in buildSlots order.
 */
export function DayStrip({ pitch, states, label }: { pitch: Pitch; states: SlotState[]; label: string }) {
  const starts = buildSlots(pitch)
  const primeIndex = starts.findIndex(isPrimeTime)
  const primeLeft = primeIndex < 0 ? null : (primeIndex / starts.length) * 100

  return (
    <div role="img" aria-label={label}>
      <div className="flex gap-px">
        {starts.map((start, index) => (
          <span key={start} className="flex flex-1 flex-col gap-0.5">
            <span className={`h-3 rounded-[1px] ${cell[states[index] ?? 'past']}`} />
            <span className={`h-0.5 ${isPrimeTime(start) ? 'bg-prime-strong' : ''}`} />
          </span>
        ))}
      </div>
      <div className="relative mt-1 h-4 text-xs text-ink-muted tabular-nums">
        <span className="absolute left-0">{pitch.openAt}</span>
        {primeLeft !== null && primeLeft > 18 && primeLeft < 82 && (
          <span className="absolute -translate-x-1/2 text-prime-ink" style={{ left: `${primeLeft}%` }}>
            {PRIME_START_HOUR}:00
          </span>
        )}
        <span className="absolute right-0">{pitch.closeAt}</span>
      </div>
    </div>
  )
}
