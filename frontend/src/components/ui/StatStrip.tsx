import type { ReactNode } from 'react'

export type Stat = {
  label: string
  value: ReactNode
  hint?: ReactNode
  /** Takes the full row on phones, for long values such as money. */
  wide?: boolean
}

/** One flat board of figures, split by hairlines, so the summary never outweighs the task below it. */
export function StatStrip({ items, className = 'grid-cols-3' }: { items: Stat[]; className?: string }) {
  return (
    <dl
      className={`grid gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-sm ${className}`}
    >
      {items.map((item) => (
        <div
          key={item.label}
          className={`min-w-0 bg-surface px-3 py-3 sm:px-5 sm:py-4 ${item.wide ? 'col-span-2 sm:col-span-1' : ''}`}
        >
          <dt className="text-xs font-medium text-ink-muted">{item.label}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-ink sm:text-xl">
            {item.value}
            {item.hint && (
              <span className="mt-0.5 block text-xs font-normal text-ink-muted">{item.hint}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
