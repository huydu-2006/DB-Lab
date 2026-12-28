import type { ApiBooking, ApiBookingLineService, ApiPayment, ApiServiceItem } from './api'
import { toDecimalHours } from './format'
import { DEPOSIT_SHARE, computePaidAmount } from './payments'
import type { Booking, BookingLineService } from './types'

export const SERVICE_EDITABLE_STATUSES = new Set(['PENDING', 'CONFIRMED'])

/** Matches POST /api/bookings/{id}/services: services can only be added to PENDING or CONFIRMED bookings. */
export function canAddBookingServices(status: string | undefined): boolean {
  return SERVICE_EDITABLE_STATUSES.has(status ?? 'CONFIRMED')
}

/**
 * Matches POST /api/bookings/{id}/services for customers:
 * only PENDING or CONFIRMED bookings whose match has not ended yet (Admin can still add post-match).
 */
export function canCustomerAddBookingServices(
  booking: Pick<Booking, 'status' | 'date' | 'endTime'>,
  today: string,
  nowHour: number,
): boolean {
  if (!canAddBookingServices(booking.status)) return false
  return (
    booking.date > today ||
    (booking.date === today && toDecimalHours(booking.endTime) > nowHour)
  )
}

/**
 * Returns catalogue services not yet attached to a booking.
 * Attached services are hidden because BOOKING_SERVICES enforces UQ_BOOKING_SERVICE (booking_id, service_id).
 */
export function availableServicesForBooking(
  catalogue: readonly ApiServiceItem[],
  attached: readonly { serviceId?: number; service_id?: number; name: string }[] | undefined,
): ApiServiceItem[] {
  if (!attached || attached.length === 0) return [...catalogue]
  const attachedIds = new Set<number>()
  const attachedNames = new Set<string>()
  for (const item of attached) {
    const id = item.serviceId ?? item.service_id
    if (id !== undefined) attachedIds.add(id)
    attachedNames.add(item.name.trim().toLowerCase())
  }
  return catalogue.filter(
    (service) =>
      !attachedIds.has(service.id) &&
      !attachedNames.has(service.name.trim().toLowerCase()),
  )
}

export function validateServiceAddition(
  service: ApiServiceItem | undefined,
  quantity: number,
  attached: readonly { serviceId?: number; service_id?: number; name: string }[] | undefined,
): string | null {
  if (!service) return 'Choose a service to add.'
  const alreadyAttached = attached?.some(
    (item) =>
      (item.serviceId ?? item.service_id) === service.id ||
      item.name.trim().toLowerCase() === service.name.trim().toLowerCase(),
  )
  if (alreadyAttached) {
    return 'This service is already on the booking.'
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return 'Enter a quantity of at least 1.'
  }
  if (service.stock <= 0) {
    return `${service.name} is currently out of stock.`
  }
  if (quantity > service.stock) {
    return `Insufficient stock for ${service.name} (${service.stock} left).`
  }
  return null
}

/** Computes the pitch portion of a booking so deposit previews match the server (30% of pitch_amount). */
export function bookingPitchAmount(booking: Pick<Booking, 'total' | 'pitchAmount' | 'services'>): number {
  if (booking.pitchAmount !== undefined) return booking.pitchAmount
  const extrasTotal = (booking.services ?? []).reduce((sum, line) => sum + line.subtotal, 0)
  return Math.max(0, booking.total - extrasTotal)
}

export function expectedDepositAmount(
  booking: Pick<Booking, 'total' | 'pitchAmount' | 'services'>,
): number {
  return Math.round(bookingPitchAmount(booking) * DEPOSIT_SHARE)
}

/**
 * Customers can send (or retry) a deposit request on PENDING/CONFIRMED bookings
 * that have no net settled balance (a fully refunded deposit allows a new one)
 * and no active pending deposit request.
 */
export function canRequestDeposit(
  booking: Pick<
    Booking,
    'status' | 'total' | 'pitchAmount' | 'paidAmount' | 'pendingDepositAmount' | 'services'
  >,
  payments?: readonly ApiPayment[],
): boolean {
  if (!canAddBookingServices(booking.status)) return false
  const paid = payments ? computePaidAmount(payments) : (booking.paidAmount ?? 0)
  if (paid > 0) return false
  if (booking.pendingDepositAmount && booking.pendingDepositAmount > 0) return false
  if (
    payments?.some(
      (entry) =>
        entry.payment_type === 'DEPOSIT' && entry.payment_status === 'PENDING',
    )
  ) {
    return false
  }
  const deposit = expectedDepositAmount(booking)
  return deposit > 0 && deposit <= booking.total
}

/**
 * Offline mirror of POST /api/bookings/{id}/services:
 * validates status, duplicate service, and stock; deducts stock and appends the line item.
 */
export function applyOfflineAddService(
  catalogue: readonly ApiServiceItem[],
  booking: Pick<ApiBooking, 'booking_id' | 'status' | 'pitch_amount' | 'services'>,
  serviceId: number,
  quantity: number,
): {
  catalogue: ApiServiceItem[]
  services: ApiBookingLineService[]
  serviceAmount: number
  totalAmount: number
} {
  if (!canAddBookingServices(booking.status)) {
    throw new Error('Services can only be added to pending or confirmed bookings')
  }
  const service = catalogue.find((item) => item.id === serviceId)
  if (!service?.isActive) {
    throw new Error('Service not found')
  }
  const validationError = validateServiceAddition(service, quantity, booking.services)
  if (validationError) {
    throw new Error(validationError)
  }

  const nextId =
    booking.services.reduce((max, line) => Math.max(max, line.id), booking.booking_id * 100) + 1
  const added: ApiBookingLineService = {
    id: nextId,
    service_id: service.id,
    is_consumable_snapshot: service.isConsumable,
    name: service.name,
    unit: service.unit,
    quantity,
    unit_price: service.unitPrice,
    subtotal: service.unitPrice * quantity,
  }
  const services = [...booking.services, added]
  const serviceAmount = services.reduce((sum, line) => sum + line.subtotal, 0)
  const nextCatalogue = catalogue.map((item) =>
    item.id === service.id ? { ...item, stock: item.stock - quantity } : item,
  )

  return {
    catalogue: nextCatalogue,
    services,
    serviceAmount,
    totalAmount: booking.pitch_amount + serviceAmount,
  }
}

/** Applies the inventory return for a newly terminal offline booking. */
export function restoreOfflineServiceStock(
  catalogue: readonly ApiServiceItem[],
  attached: readonly {
    serviceId?: number
    service_id?: number
    isConsumableSnapshot?: boolean
    is_consumable_snapshot?: boolean
    quantity: number
  }[] | undefined,
  status: string = 'CANCELLED',
): ApiServiceItem[] {
  if (!attached?.length || !['CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(status)) {
    return [...catalogue]
  }
  return catalogue.map((item) => {
    const restored = attached.reduce((total, line) => {
      if ((line.serviceId ?? line.service_id) !== item.id) return total
      const consumable = line.isConsumableSnapshot ?? line.is_consumable_snapshot ?? item.isConsumable
      return status === 'COMPLETED' && consumable ? total : total + line.quantity
    }, 0)
    return restored ? { ...item, stock: item.stock + restored } : item
  })
}

export function syncApiBookingWithServices(
  row: ApiBooking,
  services: readonly ApiBookingLineService[] | undefined,
): ApiBooking {
  if (!services) return row
  const serviceAmount = services.reduce((sum, line) => sum + line.subtotal, 0)
  return {
    ...row,
    services: [...services],
    service_amount: serviceAmount,
    total_amount: row.pitch_amount + serviceAmount,
  }
}

export function apiLineServicesToBookingServices(
  lines: readonly ApiBookingLineService[],
): BookingLineService[] {
  return lines.map((line) => ({
    serviceId: line.service_id,
    isConsumableSnapshot: line.is_consumable_snapshot,
    name: line.name,
    unit: line.unit,
    unitPrice: line.unit_price,
    quantity: line.quantity,
    subtotal: line.subtotal,
  }))
}

export function syncBookingWithServices(
  booking: Booking,
  lines: readonly ApiBookingLineService[],
): Booking {
  const pitchAmount = bookingPitchAmount(booking)
  const serviceAmount = lines.reduce((sum, line) => sum + line.subtotal, 0)
  return {
    ...booking,
    pitchAmount,
    total: pitchAmount + serviceAmount,
    services: apiLineServicesToBookingServices(lines),
  }
}
