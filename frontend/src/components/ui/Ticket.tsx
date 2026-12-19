import type { ReactNode } from 'react'

// The punched notches take the colour of whatever the ticket lies on.
const holeColor = {
  canvas: 'bg-canvas',
  surface: 'bg-surface',
  board: 'bg-board',
} as const

/**
 * A booking printed as an admission ticket: a security-tint stub, a dashed
 * tear line with a punched notch at each end, and the ticket body. The stub
 * sits on top on phones and on the left from `sm` up.
 */
export function Ticket({
  stub,
  children,
  on = 'canvas',
  className = '',
}: {
  stub: ReactNode
  children: ReactNode
  on?: keyof typeof holeColor
  className?: string
}) {
  const hole = `pointer-events-none absolute size-4 rounded-full ${holeColor[on]}`
  return (
    <div
      className={`flex flex-col rounded-xl border border-line bg-surface shadow-sm sm:flex-row ${className}`}
    >
      <div className="guilloche shrink-0 rounded-t-xl px-4 py-3.5 sm:w-40 sm:rounded-l-xl sm:rounded-tr-none">
        {stub}
      </div>
      <div className="relative min-w-0 flex-1 border-t-2 border-dashed border-line-strong p-4 sm:border-t-0 sm:border-l-2 sm:p-5">
        <span aria-hidden="true" className={`${hole} -left-[9px] -top-[9px]`} />
        <span
          aria-hidden="true"
          className={`${hole} -right-[9px] -top-[9px] sm:right-auto sm:top-auto sm:-bottom-[9px] sm:-left-[9px]`}
        />
        {children}
      </div>
    </div>
  )
}

/** A label above a value, the way fields are printed on a ticket. */
export function TicketField({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="field-label">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-ink">{children}</dd>
    </div>
  )
}
