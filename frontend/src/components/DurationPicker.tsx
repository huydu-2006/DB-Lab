import { DURATION_OPTIONS, durationLimit, longestFit, type Slot } from '../lib/booking'
import { endTimeOf, formatDuration } from '../lib/format'

/** How long to play. Once a start is chosen, lengths that do not fit from it are disabled and the reason is shown. */
export function DurationPicker({
  id,
  slots,
  start,
  value,
  disabled = false,
  onChange,
}: {
  id: string
  slots: Slot[]
  start: string | null
  value: number
  disabled?: boolean
  onChange: (hours: number) => void
}) {
  const longest = start === null ? null : longestFit(slots, start)
  const limit = start === null || longest === null ? null : durationLimit(slots, start)

  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={id} className="field-label">
          Duration
        </h3>
        <p aria-live="polite" className="text-xs text-ink-muted">
          {limit && longest !== null && `${limit}, so ${formatDuration(longest)} is the longest`}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {DURATION_OPTIONS.map((option) => {
          const active = option === value
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              disabled={disabled || (longest !== null && option > longest)}
              onClick={() => onChange(option)}
              className={`flex h-12 flex-col items-center justify-center rounded-[2px] border text-sm transition disabled:cursor-not-allowed ${
                active
                  ? 'border-ink bg-ink font-semibold text-white'
                  : 'border-line-strong bg-surface font-medium text-ink enabled:hover:border-ink disabled:border-line disabled:bg-surface-muted disabled:text-ink-muted'
              }`}
            >
              {formatDuration(option)}
              {start !== null && (longest === null || option <= longest) && (
                <span className={`text-xs font-normal ${active ? 'text-white/80' : 'text-ink-muted'}`}>
                  until {endTimeOf(start, option)}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
