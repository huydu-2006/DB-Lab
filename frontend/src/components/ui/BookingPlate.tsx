import type { ReactNode } from 'react'

/**
 * A booking printed as a bordered lexicon plate: a monochrome shoulder column
 * holding the date, kick-off window and serial, separated by a crisp hairline
 * from the record body. The shoulder sits on top on phones and left from `sm`.
 */
export function BookingPlate({
  shoulder,
  children,
  struck = false,
  className = '',
}: {
  shoulder: ReactNode
  children: ReactNode
  struck?: boolean
  className?: string
}) {
  return (
    <div
      className={`flex flex-col rounded-[4px] border-[1.5px] sm:flex-row ${
        struck ? 'border-line-strong bg-plate-tint' : 'border-ink bg-surface'
      } ${className}`}
    >
      <div
        className={`shrink-0 border-b border-line px-4 py-3.5 sm:w-44 sm:border-b-0 sm:border-r ${
          struck ? 'bg-surface-muted/60' : 'bg-canvas/70'
        }`}
      >
        {shoulder}
      </div>
      <div className="min-w-0 flex-1 p-4 sm:p-5">{children}</div>
    </div>
  )
}

/** A label above a value, printed inside a booking plate. */
export function PlateField({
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
