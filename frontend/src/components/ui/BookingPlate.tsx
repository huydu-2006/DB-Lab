import type { ReactNode } from 'react'

/**
 * A booking printed as a double-ruled lexicon plate: a monochrome shoulder
 * column holding the date, kick-off window and serial, separated by a crisp
 * hairline from the record body. The shoulder sits on top on phones and left
 * from `sm`. `p-[4px]` keeps the inner panels clear of the inset double rule.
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
      className={`rounded-[2px] p-[4px] ${
        struck ? 'plate-frame-muted bg-plate-tint' : 'plate-frame bg-surface'
      } ${className}`}
    >
      <div className="flex flex-col sm:flex-row">
        <div
          className={`shrink-0 border-b border-line px-4 py-3.5 sm:w-44 sm:border-b-0 sm:border-r ${
            struck ? 'bg-surface-muted/60' : 'bg-canvas/70'
          }`}
        >
          {shoulder}
        </div>
        <div className="min-w-0 flex-1 p-4 sm:p-5">{children}</div>
      </div>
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
