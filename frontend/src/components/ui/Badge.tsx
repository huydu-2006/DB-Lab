import type { ReactNode } from 'react'

export function Badge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode
  tone?: 'neutral' | 'brand' | 'prime' | 'danger' | 'outline'
  className?: string
}) {
  const tones = {
    neutral: 'bg-surface-muted text-ink-muted',
    brand: 'border border-brand-line bg-brand-soft text-brand-strong',
    prime: 'border border-prime-line bg-prime-soft text-prime-ink',
    danger: 'bg-danger-soft text-danger',
    outline: 'border border-line text-ink-muted',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 py-1 text-xs font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function StatusPill({
  available,
  label,
}: {
  available: boolean
  label?: string
}) {
  return (
    <span
      className={
        available
          ? 'inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-brand-strong'
          : 'inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ink-muted'
      }
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-[1px] ${available ? 'bg-brand' : 'bg-line-strong'}`}
      />
      {label ?? (available ? 'Available' : 'Fully booked')}
    </span>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[2px] border border-dashed border-ink/40 bg-surface px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-[2px] border border-line bg-canvas text-ink">
        {icon}
      </span>
      <p className="mt-4 font-display text-xl text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
