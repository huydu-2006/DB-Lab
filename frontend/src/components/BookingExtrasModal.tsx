import { apiBookingToBooking, type ApiBooking, type ApiServiceItem } from '../lib/api'
import { availableServicesForBooking, canAddBookingServices } from '../lib/bookingEdits'
import { formatCurrency, formatDate, formatTimeRange } from '../lib/format'
import { AddServiceForm } from './AddServiceForm'
import { Modal } from './ui/Modal'
import { StatStrip } from './ui/StatStrip'
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'

type BookingExtrasModalProps = {
  booking: ApiBooking | null
  services: readonly ApiServiceItem[]
  submitting: boolean
  error: string | null
  onAddService: (booking: ApiBooking, serviceId: number, quantity: number) => Promise<boolean>
  onClose: () => void
}

/**
 * Staff & Admin modal for inspecting attached matchday extras and adding
 * additional services to PENDING or CONFIRMED bookings.
 */
export function BookingExtrasModal({
  booking,
  services,
  submitting,
  error,
  onAddService,
  onClose,
}: BookingExtrasModalProps) {
  if (!booking) return null

  const mapped = apiBookingToBooking(booking)
  const editable = canAddBookingServices(booking.status)
  const addable = availableServicesForBooking(services, booking.services)
  const hiddenCount = services.length - addable.length

  return (
    <Modal
      open
      onClose={onClose}
      title={`Extras · BK-${booking.booking_id}`}
      description={`${booking.field_name} · ${booking.user_name} · ${formatDate(mapped.date)}, ${formatTimeRange(mapped.startTime, mapped.durationHours)}`}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusMark status={booking.status} />
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className={buttonClass('secondary', 'md')}
          >
            Close
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <StatStrip
          className="grid-cols-2 sm:grid-cols-3"
          items={[
            { label: 'Pitch fee', value: formatCurrency(booking.pitch_amount) },
            {
              label: 'Extras',
              value: formatCurrency(booking.service_amount),
              hint:
                booking.services.length === 1
                  ? '1 item'
                  : `${booking.services.length} items`,
            },
            {
              label: 'Total',
              value: formatCurrency(booking.total_amount),
              hint: `Paid ${formatCurrency(booking.paid_amount)}`,
              wide: true,
            },
          ]}
        />

        <section aria-labelledby={`extras-list-heading-${booking.booking_id}`}>
          <h3 id={`extras-list-heading-${booking.booking_id}`} className="field-label">
            On this booking
          </h3>
          <div className="mt-2 rounded-[2px] border border-line bg-surface p-3.5">
            {booking.services.length === 0 ? (
              <p className="py-1 font-serif text-sm italic text-ink-muted">
                No extras added yet.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {booking.services.map((line) => (
                  <li
                    key={line.id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        {line.quantity}× {line.name}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {formatCurrency(line.unit_price)} / {line.unit.toLowerCase()}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
                      {formatCurrency(line.subtotal)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {editable ? (
          <section
            aria-labelledby={`extras-add-heading-${booking.booking_id}`}
            className="rounded-[2px] border border-line bg-plate-tint p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id={`extras-add-heading-${booking.booking_id}`} className="field-label">
                Add matchday extra
              </h3>
              {hiddenCount > 0 && addable.length > 0 && (
                <span className="text-xs text-ink-muted">
                  Already-added services are hidden
                </span>
              )}
            </div>
            <div className="mt-3">
              <AddServiceForm
                idPrefix={`staff-extras-${booking.booking_id}`}
                availableServices={addable}
                submitting={submitting}
                error={error}
                onSubmit={(serviceId, quantity) =>
                  onAddService(booking, serviceId, quantity)
                }
              />
            </div>
          </section>
        ) : (
          <p className="border-y border-line py-2.5 font-serif text-sm italic text-ink-muted">
            Extras can only be added to pending or confirmed bookings.
          </p>
        )}
      </div>
    </Modal>
  )
}
