import type { ApiBooking, ApiMaintenance, ApiWalkInInput } from './api'
import {
  BOOKING_WINDOW_DAYS,
  SLOT_MINUTES,
  buildSlots,
  priceWindow,
  sampleTakenSlots,
  slotPrice,
  type Slot,
} from './booking'
import { addDays, endTimeOf, formatDate, fromDecimalHours, toDecimalHours } from './format'
import { findSlotMaintenance } from './maintenance'
import type { Booking, Pitch } from './types'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const MAX_GUEST_NAME = 150
const MAX_GUEST_PHONE = 20

/** True when a booking row belongs to a walk-in / phone-in guest without an account. */
export function isWalkInBooking(row: Pick<ApiBooking, 'walk_in_name'>): boolean {
  return Boolean(row.walk_in_name && row.walk_in_name.trim() !== '')
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

/**
 * Desk search predicate for AdminDashboard: matches guest or account name,
 * walk-in phone (exact or digits-only), serial ("BK-1024" or "1024"), pitch
 * name, or booking date.
 */
export function matchesAdminBookingQuery(row: ApiBooking, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (needle === '') return true

  const serial = `bk-${row.booking_id}`
  const haystack = [
    row.user_name,
    row.walk_in_name ?? '',
    row.walk_in_phone ?? '',
    serial,
    String(row.booking_id),
    row.field_name,
    row.booking_date,
    formatDate(row.booking_date),
  ]
    .join(' ')
    .toLowerCase()

  if (haystack.includes(needle)) return true

  const needleDigits = digitsOnly(needle)
  if (needleDigits.length >= 3 && row.walk_in_phone) {
    return digitsOnly(row.walk_in_phone).includes(needleDigits)
  }
  return false
}

/** Converts active offline walk-in rows into Booking blockers for pitch availability grids. */
export function walkInRowsToBlockingBookings(
  walkIns: readonly ApiBooking[],
): Booking[] {
  return walkIns
    .filter((row) => row.status !== 'CANCELLED' && row.status !== 'NO_SHOW')
    .map((row) => {
      const start = row.start_time.slice(0, 5)
      const end = row.end_time.slice(0, 5)
      const durationHours = Math.max(0.5, toDecimalHours(end) - toDecimalHours(start))
      return {
        id: `BK-${row.booking_id}`,
        pitchId: row.field_id,
        pitchName: row.field_name,
        address: '',
        date: row.booking_date,
        startTime: start,
        endTime: end,
        durationHours,
        pricePerHour: Math.round(row.pitch_amount / durationHours),
        total: row.total_amount,
        status: row.status,
        createdAt: row.booking_date,
      }
    })
}

/**
 * Offline mirror of GET /api/fields/{id}/availability?date=...&include_running=true.
 * Unlike customer bookings, desk walk-ins may claim the 30-minute slot currently
 * in progress (start <= nowHour < end) if it is not taken or under maintenance.
 */
export function getWalkInSlotStates(
  pitch: Pitch,
  date: string,
  bookings: readonly Booking[],
  walkIns: readonly ApiBooking[],
  nowHour: number,
  today: string,
  sampleTaken: string[] = sampleTakenSlots(pitch, date, today),
  maintenanceWindows: readonly ApiMaintenance[] = [],
): Slot[] {
  const taken = new Set<string>(sampleTaken)
  const allBlockers = [...bookings, ...walkInRowsToBlockingBookings(walkIns)]
  for (const booking of allBlockers) {
    if (
      booking.pitchId !== pitch.id ||
      booking.date !== date ||
      booking.status === 'CANCELLED' ||
      booking.status === 'NO_SHOW'
    ) {
      continue
    }
    const from = Math.round(toDecimalHours(booking.startTime) * 60)
    const to = Math.round(toDecimalHours(booking.endTime) * 60)
    for (let minute = from; minute < to; minute += SLOT_MINUTES) {
      taken.add(fromDecimalHours(minute / 60))
    }
  }

  return buildSlots(pitch).map((start) => {
    const end = endTimeOf(start, SLOT_MINUTES / 60)
    const isPastSlot =
      date < today || (date === today && toDecimalHours(end) <= nowHour)
    if (isPastSlot) {
      return { start, end, state: 'past', price: slotPrice(pitch, start) }
    }
    const maint = findSlotMaintenance(pitch.id, date, start, end, maintenanceWindows)
    if (maint) {
      return {
        start,
        end,
        state: 'maintenance',
        price: slotPrice(pitch, start),
        ...(maint.description ? { reason: maint.description } : {}),
      }
    }
    return {
      start,
      end,
      state: taken.has(start) ? 'taken' : 'free',
      price: slotPrice(pitch, start),
    }
  })
}

/** True when a slot on `today` has already started but has not yet finished. */
export function isRunningSlot(
  slot: Pick<Slot, 'start' | 'end' | 'state'>,
  date: string,
  today: string,
  nowHour: number,
): boolean {
  if (date !== today || slot.state === 'past') return false
  return toDecimalHours(slot.start) < nowHour && toDecimalHours(slot.end) > nowHour
}

export type WalkInDraft = {
  fieldId: number
  bookingDate: string
  startTime: string | null
  durationHours: number
  guestName: string
  guestPhone: string
  today: string
}

export type ValidatedWalkInPayload = {
  field_id: number
  booking_date: string
  start_time: string
  duration_minutes: number
  walk_in: ApiWalkInInput
}

export function validateWalkInDraft(
  draft: WalkInDraft,
): ValidatedWalkInPayload | { error: string } {
  const name = draft.guestName.trim()
  if (name.length === 0) {
    return { error: 'Enter the guest name.' }
  }
  if (name.length > MAX_GUEST_NAME) {
    return { error: `Guest name must be ${MAX_GUEST_NAME} characters or fewer.` }
  }

  const phone = draft.guestPhone.trim()
  if (phone.length > MAX_GUEST_PHONE) {
    return { error: `Phone number must be ${MAX_GUEST_PHONE} characters or fewer.` }
  }

  if (!ISO_DATE_RE.test(draft.bookingDate)) {
    return { error: 'Pick a valid date.' }
  }
  const latestAllowed = addDays(draft.today, BOOKING_WINDOW_DAYS - 1)
  if (draft.bookingDate < draft.today || draft.bookingDate > latestAllowed) {
    return { error: 'Choose a date within the next 14 days.' }
  }

  if (!draft.startTime || !HHMM_RE.test(draft.startTime)) {
    return { error: 'Pick a start time to continue.' }
  }

  const durationMinutes = Math.round(draft.durationHours * 60)
  if (
    durationMinutes < SLOT_MINUTES ||
    durationMinutes > 180 ||
    durationMinutes % SLOT_MINUTES !== 0
  ) {
    return { error: `Duration must be a multiple of ${SLOT_MINUTES} minutes (up to 3h).` }
  }

  return {
    field_id: draft.fieldId,
    booking_date: draft.bookingDate,
    start_time: draft.startTime,
    duration_minutes: durationMinutes,
    walk_in: {
      name,
      phone: phone === '' ? null : phone,
    },
  }
}

/**
 * Offline mirror of POST /api/bookings with `walk_in`:
 * confirms immediately, assigns a BK-3001+ serial kept clear of customer
 * (BK-1001+) and generated daily sample (BK-2000+) serials, and rejects
 * overlaps with existing bookings or maintenance windows.
 */
export function applyOfflineCreateWalkIn(input: {
  pitch: Pitch
  payload: ValidatedWalkInPayload
  bookings: readonly Booking[]
  existingWalkIns: readonly ApiBooking[]
  nowHour: number
  today: string
  maintenanceWindows: readonly ApiMaintenance[]
}): ApiBooking {
  const { pitch, payload, bookings, existingWalkIns, nowHour, today, maintenanceWindows } = input
  const durationHours = payload.duration_minutes / 60
  const slots = getWalkInSlotStates(
    pitch,
    payload.booking_date,
    bookings,
    existingWalkIns,
    nowHour,
    today,
    sampleTakenSlots(pitch, payload.booking_date, today),
    maintenanceWindows,
  )
  const quote = priceWindow(slots, payload.start_time, durationHours)
  if (!quote) {
    const startIndex = slots.findIndex((slot) => slot.start === payload.start_time)
    const needed = Math.round(payload.duration_minutes / SLOT_MINUTES)
    const windowSlots = startIndex >= 0 ? slots.slice(startIndex, startIndex + needed) : []
    const blocked = windowSlots.find((slot) => slot.state !== 'free')
    if (blocked?.state === 'maintenance') {
      const reason = blocked.reason ? ` (${blocked.reason})` : ''
      throw new Error(`Slot conflict: the pitch is under maintenance at ${blocked.start}${reason}.`)
    }
    if (blocked?.state === 'taken') {
      throw new Error(`Slot conflict: ${pitch.name} is already booked at ${blocked.start}.`)
    }
    if (blocked?.state === 'past') {
      throw new Error('That slot has already finished.')
    }
    throw new Error(`That booking runs past closing time (${pitch.closeAt}).`)
  }

  const nextId =
    Math.max(3000, ...existingWalkIns.map((row) => row.booking_id)) + 1
  const endTime = quote.slots[quote.slots.length - 1].end

  return {
    booking_id: nextId,
    user_id: 0,
    user_name: payload.walk_in.name,
    walk_in_name: payload.walk_in.name,
    walk_in_phone: payload.walk_in.phone ?? null,
    field_id: pitch.id,
    field_name: pitch.name,
    booking_date: payload.booking_date,
    start_time: payload.start_time,
    end_time: endTime,
    status: 'CONFIRMED',
    pitch_amount: quote.total,
    service_amount: 0,
    total_amount: quote.total,
    paid_amount: 0,
    pending_deposit_amount: 0,
    pending_deposit_method: null,
    services: [],
  }
}
