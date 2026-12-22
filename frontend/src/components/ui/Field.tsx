import type { ChangeEvent, ReactNode } from 'react'

type FieldProps = {
  label: string
  /** Input id; the error/hint gets id `${htmlFor}-message` for aria-describedby. */
  htmlFor?: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className = '',
}: FieldProps) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={htmlFor && `${htmlFor}-message`} className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={htmlFor && `${htmlFor}-message`} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export const inputClass =
  'h-11 w-full rounded-[2px] border border-line-strong bg-surface px-3.5 text-sm text-ink transition placeholder:text-ink-muted/90 focus-visible:border-ink disabled:cursor-not-allowed disabled:bg-surface-muted/60 disabled:text-ink-muted'

export const inputErrorClass =
  'border-danger/60 focus-visible:border-danger focus-visible:outline-danger'

export const selectClass =
  'h-11 w-full appearance-none rounded-[2px] border border-line-strong bg-surface px-3 pr-9 text-sm text-ink transition focus-visible:border-ink disabled:cursor-not-allowed disabled:opacity-50 sm:h-10'

export const selectCompactClass =
  'h-11 w-full appearance-none rounded-[2px] border border-line-strong bg-surface px-2.5 pr-8 text-sm text-ink transition focus-visible:border-ink disabled:cursor-not-allowed disabled:opacity-50 sm:h-9'

export function SelectChevron({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-ink-muted ${compact ? 'right-2' : 'right-3'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5.5 8 4.5 4.5L14.5 8" />
    </svg>
  )
}

/** Wraps a native select so the chevron sits inside the field. */
export function Select({
  id,
  name,
  value,
  onChange,
  children,
  className = '',
  disabled = false,
  compact = false,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
}: {
  id?: string
  name?: string
  value: string
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void
  children: ReactNode
  className?: string
  disabled?: boolean
  compact?: boolean
  'aria-label'?: string
  'aria-invalid'?: boolean
}) {
  return (
    <div className={`relative ${className}`}>
      <select
        id={id}
        name={name ?? id}
        value={value}
        onChange={onChange}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        className={compact ? selectCompactClass : selectClass}
      >
        {children}
      </select>
      <SelectChevron compact={compact} />
    </div>
  )
}
