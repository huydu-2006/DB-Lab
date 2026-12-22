import { useState } from 'react'
import type { ApiServiceItem } from '../lib/api'
import { validateServiceAddition } from '../lib/bookingEdits'
import { formatCurrency } from '../lib/format'
import { Field, Select } from './ui/Field'
import { AlertIcon } from './ui/Icons'
import { QuantityInput } from './ui/QuantityInput'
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
 * Shared add-service control used by both Customers (MyBookings) and Admins (BookingExtrasModal).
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

        <Field label="Quantity" htmlFor={`${idPrefix}-quantity`}>
          <QuantityInput
            id={`${idPrefix}-quantity`}
            itemName={selected.name}
            value={inStock ? quantity : 0}
            min={1}
            max={selected.stock}
            disabled={!inStock || submitting}
            onChange={(next) => {
              setRawQuantity(next)
              setFieldError(null)
            }}
          />
        </Field>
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
