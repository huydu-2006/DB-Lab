import type { ReactNode } from 'react'

export type Stat = {
  label: string
  /** The figure, set in the display face. Omit when the hint carries the content. */
  value?: ReactNode
  hint?: ReactNode
  /** Takes the full row on phones, for long values such as money. */
  wide?: boolean
}

/** Figures ruled in hairlines straight on the ground, so the summary never outweighs the task below it. */
export function StatStrip({ items, className = 'grid-cols-3' }: { items: Stat[]; className?: string }) {
  return (
    <dl
      className={`grid gap-px border-y border-line-strong bg-line-strong ${className}`}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={`min-w-0 bg-canvas px-3 py-3 sm:px-5 sm:py-4 ${item.wide ? 'col-span-2 sm:col-span-1' : ''}`}
        >
          <dt className="field-label">{item.label}</dt>
          <dd className="mt-1">
            {item.value !== undefined && (
              <span className="block font-display text-2xl text-ink sm:text-3xl">{item.value}</span>
            )}
            {item.hint && <span className="mt-1 block text-xs text-ink-muted">{item.hint}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
