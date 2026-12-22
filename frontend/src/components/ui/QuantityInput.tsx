import { useState } from 'react'

const stepClass =
  'size-11 shrink-0 rounded-[2px] border border-line-strong bg-surface text-ink-muted transition hover:border-ink hover:bg-surface-muted disabled:opacity-40 sm:size-10'

/** Whole-number quantity: type it or step it. Always reports a value between `min` and `max`. */
export function QuantityInput({
  id,
  itemName,
  value,
  min,
  max,
  disabled = false,
  onChange,
}: {
  id: string
  itemName: string
  value: number
  min: number
  max: number
  disabled?: boolean
  onChange: (next: number) => void
}) {
  // Lets the field stay empty while a new number is being typed.
  const [cleared, setCleared] = useState(false)

  const change = (next: number) => onChange(Math.max(min, Math.min(max, next)))

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        onClick={() => change(value - 1)}
        aria-label={`Remove one ${itemName}`}
        disabled={value <= min || disabled}
        className={stepClass}
      >
        −
      </button>
      <input
        id={id}
        name={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Quantity of ${itemName}, up to ${max}`}
        value={cleared ? '' : value}
        disabled={disabled}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, '')
          setCleared(digits === '')
          change(Number(digits))
        }}
        onBlur={() => setCleared(false)}
        className="h-11 w-14 rounded-[2px] border border-line-strong bg-surface px-1 text-center text-sm font-semibold tabular-nums text-ink transition focus-visible:border-ink disabled:opacity-40 sm:h-10"
      />
      <button
        type="button"
        onClick={() => change(value + 1)}
        aria-label={`Add one ${itemName}`}
        disabled={value >= max || disabled}
        className={stepClass}
      >
        +
      </button>
    </div>
  )
}
