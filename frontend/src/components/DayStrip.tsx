import { PRIME_START_HOUR, buildSlots, isPrimeTime, type SlotState } from '../lib/booking'
import type { Pitch } from '../lib/types'

function cellTone(start: string, state: SlotState): string {
  if (state === 'taken') return 'bg-ink'
  if (state === 'maintenance') return 'bg-danger'
  if (state === 'past') return 'bg-surface-muted'
  return isPrimeTime(start) ? 'bg-prime-strong' : 'bg-brand'
}

/**
 * A pitch's day printed inside a bordered plate: one bar per 30-minute slot,
 * turf green when open standard hours, floodlight amber when open prime time,
 * ink when booked, vermilion when under maintenance, muted when already started.
 * States come in buildSlots order.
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
            <span className={`h-3.5 rounded-[1px] ${cellTone(start, states[index] ?? 'past')}`} />
            <span className={`h-0.5 ${isPrimeTime(start) ? 'bg-prime-strong' : ''}`} />
          </span>
        ))}
      </div>
      <div className="relative mt-1 h-4 text-xs tabular-nums text-ink-muted">
        <span className="absolute left-0">{pitch.openAt}</span>
        {primeLeft !== null && primeLeft > 18 && primeLeft < 82 && (
          <span
            className="absolute -translate-x-1/2 font-semibold text-prime-ink"
            style={{ left: `${primeLeft}%` }}
          >
            {PRIME_START_HOUR}:00
          </span>
        )}
        <span className="absolute right-0">{pitch.closeAt}</span>
      </div>
    </div>
  )
}
