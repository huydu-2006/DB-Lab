// Booking status as a mark in a fixed cell: filled holds, hollow is waiting,
// struck is off. Colour repeats what the shape already says.
const marks: Record<string, { label: string; shape: 'filled' | 'hollow' | 'struck'; tone: string }> = {
  PENDING: { label: 'Pending', shape: 'hollow', tone: 'text-brand-strong' },
  CONFIRMED: { label: 'Confirmed', shape: 'filled', tone: 'text-brand-strong' },
  COMPLETED: { label: 'Completed', shape: 'filled', tone: 'text-ink' },
  NO_SHOW: { label: 'No-show', shape: 'struck', tone: 'text-danger' },
  CANCELLED: { label: 'Cancelled', shape: 'struck', tone: 'text-danger' },
}

export function StatusMark({ status }: { status: string }) {
  const mark = marks[status] ?? { label: status, shape: 'hollow' as const, tone: 'text-ink-muted' }
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${mark.tone}`}>
      <svg viewBox="0 0 12 12" aria-hidden="true" className="size-3 shrink-0">
        <circle
          cx="6"
          cy="6"
          r="4.5"
          fill={mark.shape === 'filled' ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {mark.shape === 'struck' && (
          <path d="M1.5 10.5 10.5 1.5" stroke="currentColor" strokeWidth="1.5" />
        )}
      </svg>
      {mark.label}
    </span>
  )
}
