import { useState } from 'react'
import type { ApiServiceItem } from '../lib/api'
import { validateServiceAddition } from '../lib/bookingEdits'
import { formatCurrency } from '../lib/format'
import { Field, Select } from './ui/Field'
import { AlertIcon } from './ui/Icons'
import { buttonClass } from './ui/button'

type AddServiceFormProps = {
  /** Unique suffix for input/select IDs so multiple expanded plates never collide. */
  idPrefix: string
  availableServices: readonly ApiServiceItem[]
  submitting?: boolean
  error?: string | null
  onSubmit: (serviceId: number, quantity: number) => Promise<boolean>
  onCancel?: () => void
}

/**
 * Shared add-service control used by both Customers (MyBookings) and Staff/Admin (BookingExtrasModal).
 * Only receives services not yet attached to the booking, preventing duplicate-service 409 conflicts.
 */
export function AddServiceForm({
  idPrefix,
  availableServices,
  submitting = false,
  error = null,
  onSubmit,
  onCancel,
}: AddServiceFormProps) {
  const [chosenId, setChosenId] = useState<number | null>(null)
  const [rawQuantity, setRawQuantity] = useState(1)
  const [fieldError, setFieldError] = useState<string | null>(null)

  if (availableServices.length === 0) {
    return (
      <p className="font-serif text-sm italic text-ink-muted">
        All available extras are already on this booking.
      </p>
    )
  }

  const selected =
    availableServices.find((service) => service.id === chosenId) ??
    availableServices.find((service) => service.stock > 0) ??
    availableServices[0]
  const maxQuantity = Math.max(1, selected.stock)
  const quantity = Math.min(Math.max(1, rawQuantity), maxQuantity)
  const inStock = selected.stock > 0
  const displayedError = fieldError ?? error

  const handleSubmit = async () => {
    const validationError = validateServiceAddition(selected, quantity, undefined)
    if (validationError) {
      setFieldError(validationError)
      return
    }
    setFieldError(null)
    const ok = await onSubmit(selected.id, quantity)
    if (ok) {
      setRawQuantity(1)
      setChosenId(null)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit()
      }}
      className="flex flex-col gap-3"
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Service" htmlFor={`${idPrefix}-service`}>
          <Select
            id={`${idPrefix}-service`}
            name="serviceId"
            value={String(selected.id)}
            disabled={submitting}
            onChange={(event) => {
              setChosenId(Number(event.target.value))
              setRawQuantity(1)
              setFieldError(null)
            }}
          >
            {availableServices.map((service) => (
              <option key={service.id} value={service.id} disabled={service.stock <= 0}>
                {service.name} · {formatCurrency(service.unitPrice)} /{' '}
                {service.unit.toLowerCase()}
                {service.stock <= 0 ? ' (out of stock)' : ` (${service.stock} left)`}
              </option>
            ))}
          </Select>
        </Field>

        <div className="flex flex-col gap-1.5">
          <span id={`${idPrefix}-qty-label`} className="text-sm font-medium text-ink">
            Quantity
          </span>
          <div
            role="group"
            aria-labelledby={`${idPrefix}-qty-label`}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              disabled={!inStock || quantity <= 1 || submitting}
              aria-label={`Decrease quantity of ${selected.name}`}
              onClick={() => {
                setRawQuantity((current) => Math.max(1, current - 1))
                setFieldError(null)
              }}
              className="size-11 rounded-[2px] border border-line-strong bg-surface text-ink-muted transition hover:border-ink hover:bg-surface-muted disabled:opacity-40 sm:size-10"
            >
              −
            </button>
            <output
              aria-live="polite"
              aria-label={`${quantity} ${selected.name}`}
              className="min-w-8 text-center text-sm font-semibold tabular-nums text-ink"
            >
              {inStock ? quantity : 0}
            </output>
            <button
              type="button"
              disabled={!inStock || quantity >= selected.stock || submitting}
              aria-label={`Increase quantity of ${selected.name}`}
              onClick={() => {
                setRawQuantity((current) => Math.min(selected.stock, current + 1))
                setFieldError(null)
              }}
              className="size-11 rounded-[2px] border border-line-strong bg-surface text-ink-muted transition hover:border-ink hover:bg-surface-muted disabled:opacity-40 sm:size-10"
            >
              +
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-2.5 text-sm">
        <span className="text-ink-muted">
          {inStock
            ? `${quantity} × ${selected.name} · ${selected.stock} in stock`
            : `${selected.name} is out of stock`}
        </span>
        {inStock && (
          <span className="font-semibold tabular-nums text-ink">
            +{formatCurrency(selected.unitPrice * quantity)}
          </span>
        )}
      </div>

      {displayedError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
        >
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {displayedError}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className={buttonClass('secondary', 'sm')}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={!inStock || submitting}
          className={buttonClass('primary', 'sm')}
        >
          {submitting ? 'Adding…' : 'Add to booking'}
        </button>
      </div>
    </form>
  )
}
