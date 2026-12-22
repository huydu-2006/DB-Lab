import {
  PRIME_START_HOUR,
  bookableRuns,
  buildSlots,
  isPrimeTime,
  type SlotState,
} from '../lib/booking'
import type { Pitch } from '../lib/types'

function tones(starts: string[], states: readonly SlotState[]): string[] {
  const bookable = new Set<number>()
  for (const { from, to } of bookableRuns(states)) {
    for (let index = from; index < to; index += 1) bookable.add(index)
  }
  return starts.map((start, index) => {
    const state = states[index] ?? 'past'
    if (state === 'taken') return 'bg-ink'
    if (state === 'maintenance') return 'bg-danger'
    if (state === 'past') return 'bg-surface-muted'
    if (isPrimeTime(start)) return bookable.has(index) ? 'bg-prime-strong' : 'bg-prime-line'
    return bookable.has(index) ? 'bg-brand' : 'bg-brand-line'
  })
}

/**
 * The day as one bar drawn to scale: turf green when open standard hours,
 * floodlight amber when open prime time, ink when booked, vermilion when under
 * maintenance, muted when already past. A free gap too short to book is pale.
 * Hairlines mark the hours.
 */
export function DayBar({ starts, states }: { starts: string[]; states: readonly SlotState[] }) {
  const segments: { tone: string; start: string; slots: number }[] = []
  tones(starts, states).forEach((tone, index) => {
    const last = segments[segments.length - 1]
    if (last?.tone === tone) last.slots += 1
    else segments.push({ tone, start: starts[index], slots: 1 })
  })
  return (
    <div className="relative flex h-full overflow-hidden rounded-[1px]">
      {segments.map((segment) => (
        <span
          key={segment.start}
          className={segment.tone}
          style={{ width: `${(segment.slots / starts.length) * 100}%` }}
        />
      ))}
      {starts.map((start, index) =>
        index > 0 && start.endsWith(':00') ? (
          <span
            key={start}
            className="absolute inset-y-0 w-px bg-surface/50"
            style={{ left: `${(index / starts.length) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  )
}

/** A pitch's day printed inside a bordered plate. States come in buildSlots order. */
export function DayStrip({ pitch, states, label }: { pitch: Pitch; states: SlotState[]; label: string }) {
  const starts = buildSlots(pitch)
  const primeIndex = starts.findIndex(isPrimeTime)
  const primeLeft = primeIndex < 0 ? null : (primeIndex / starts.length) * 100

  return (
    <div role="img" aria-label={label}>
      <div className="h-3.5">
        <DayBar starts={starts} states={states} />
      </div>
      {primeLeft !== null && (
        <div className="mt-0.5 h-0.5 bg-prime-strong" style={{ marginLeft: `${primeLeft}%` }} />
      )}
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
