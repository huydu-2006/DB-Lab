import type { ApiMaintenance } from './api'
import { findSlotMaintenance } from './maintenance'
import {
  addDays,
  endTimeOf,
  fromDecimalHours,
  toDecimalHours,
  todayISOIn,
} from './format'
import type { Booking, Pitch, PriceRange } from './types'

/** A booking starts on any quarter hour and lasts 1h to 3h in quarter-hour steps. */
export const SLOT_MINUTES = 15
export const SLOT_HOURS = SLOT_MINUTES / 60
export const MIN_BOOKING_HOURS = 1
export const MAX_BOOKING_HOURS = 3
const MIN_BOOKING_SLOTS = MIN_BOOKING_HOURS / SLOT_HOURS

/** Prime-time surcharge applied to slots that start at or after this hour. */
export const PRIME_START_HOUR = 17
export const PRIME_SURCHARGE = 0.15

/** The app's business timezone; "today" is always computed in this zone. */
export const APP_TIME_ZONE = 'Asia/Ho_Chi_Minh'

export type SlotState = 'free' | 'taken' | 'maintenance' | 'past'

export type Slot = {
  start: string
  end: string
  state: SlotState
  price: number
  reason?: string
}

export type BookingConflict =
  | { kind: 'past' }
  | { kind: 'taken'; start: string }
  | { kind: 'maintenance'; start: string; reason?: string }
  | { kind: 'closing'; start: string }

export type PriceBreakdown = {
  standardHours: number
  primeHours: number
  standardSubtotal: number
  primeSubtotal: number
  surcharge: number
  total: number
}

export const priceRanges: Record<PriceRange, (price: number) => boolean> = {
  all: () => true,
  low: (price) => price < 300_000,
  mid: (price) => price >= 300_000 && price <= 500_000,
  high: (price) => price > 500_000,
}

function minutesOf(time: string): number {
  return Math.round(toDecimalHours(time) * 60)
}

/** Start times for complete quarter-hour slots within opening hours. */
export function buildSlots(pitch: Pitch): string[] {
  const slots: string[] = []
  const open = minutesOf(pitch.openAt)
  const close = minutesOf(pitch.closeAt)
  for (let minute = open; minute + SLOT_MINUTES <= close; minute += SLOT_MINUTES) {
    slots.push(fromDecimalHours(minute / 60))
  }
  return slots
}

/** Customers can cancel active bookings up to kickoff. */
export function canCancelBooking(booking: Booking, today: string, nowHour: number): boolean {
  const status = booking.status ?? 'CONFIRMED'
  return (status === 'PENDING' || status === 'CONFIRMED') &&
    (booking.date > today ||
      (booking.date === today && toDecimalHours(booking.startTime) > nowHour))
}

/** One pitch's availability for a date: per-slot states (and optional server prices) in grid order. */
export type DayAvailability = {
  states: SlotState[]
  prices?: number[]
}

/** Representative daytime and prime-time hourly rates for a pitch on a given date. */
export type DayRates = {
  standardRate: number
  primeRate: number
  /** True when derived from the server's per-slot prices rather than offline constants. */
  fromServer: boolean
}

/**
 * Derive standard and prime hourly rates from live server slot prices, or fall
 * back to the offline constants when per-slot server prices are not present.
 */
export function summarizeDayRates(pitch: Pitch, prices?: number[]): DayRates {
  const starts = buildSlots(pitch)
  if (prices && prices.length === starts.length && prices.length > 0) {
    const standard: number[] = []
    const prime: number[] = []
    for (let index = 0; index < starts.length; index += 1) {
      const rate = prices[index]
      if (isPrimeTime(starts[index])) prime.push(rate)
      else standard.push(rate)
    }
    return {
      standardRate: standard.length > 0 ? Math.min(...standard) : Math.min(...prices),
      primeRate: prime.length > 0 ? Math.min(...prime) : Math.max(...prices),
      fromServer: true,
    }
  }
  return {
    standardRate: pitch.pricePerHour,
    primeRate: slotPrice(pitch, `${String(PRIME_START_HOUR).padStart(2, '0')}:00`),
    fromServer: false,
  }
}

/**
 * Up to 4 start times for a card's "Jump to" row, at least an hour apart and
 * preferring the evening.
 */
export function quickStartOptions(pitch: Pitch, states: SlotState[]): string[] {
  const starts = buildSlots(pitch)
  const bookable = bookableStarts(states)
  const prime = bookable.filter((index) => isPrimeTime(starts[index]))
  const chosen: number[] = []
  for (const index of prime.length > 0 ? prime : bookable) {
    const last = chosen[chosen.length - 1]
    if (last === undefined || index - last >= MIN_BOOKING_SLOTS) chosen.push(index)
  }
  return chosen.slice(0, 4).map((index) => starts[index])
}

/** Neighbouring slots in the same state, as [from, to) indexes in grid order. */
export type DayRun = { state: SlotState; from: number; to: number }

export function dayRuns(states: readonly SlotState[]): DayRun[] {
  const runs: DayRun[] = []
  states.forEach((state, index) => {
    const last = runs[runs.length - 1]
    if (last?.state === state) last.to = index + 1
    else runs.push({ state, from: index, to: index + 1 })
  })
  return runs
}

/** Free runs long enough for the shortest booking; anything shorter cannot be sold, so it is not shown as free. */
export function bookableRuns(states: readonly SlotState[]): DayRun[] {
  return dayRuns(states).filter(
    (run) => run.state === 'free' && run.to - run.from >= MIN_BOOKING_SLOTS,
  )
}

/** Indexes of every slot a booking can start from. */
export function bookableStarts(states: readonly SlotState[]): number[] {
  return bookableRuns(states).flatMap(({ from, to }) =>
    Array.from({ length: to - from - MIN_BOOKING_SLOTS + 1 }, (_, offset) => from + offset),
  )
}

/** A pitch's day at a glance, for the card's day strip and the evening filter. */
export type DaySummary = {
  freeHours: number
  /** Free time from PRIME_START_HOUR on, when most teams want to play. */
  eveningFreeHours: number
  /** Hours blocked by scheduled maintenance on this day. */
  maintenanceHours: number
  /** Every slot has started: the pitch is closed for the rest of today. */
  closed: boolean
}

/** Summarise per-slot states (in buildSlots order) into hours. */
export function summarizeDay(pitch: Pitch, states: SlotState[]): DaySummary {
  const starts = buildSlots(pitch)
  const free = bookableRuns(states).flatMap(({ from, to }) => starts.slice(from, to))
  return {
    freeHours: free.length * SLOT_HOURS,
    eveningFreeHours: free.filter(isPrimeTime).length * SLOT_HOURS,
    maintenanceHours: states.filter((state) => state === 'maintenance').length * SLOT_HOURS,
    closed: states.length > 0 && states.every((state) => state === 'past'),
  }
}

export function isPrimeTime(start: string): boolean {
  return toDecimalHours(start) >= PRIME_START_HOUR
}

/** Hourly rate for a slot: the base rate, plus the prime-time surcharge. */
export function slotPrice(pitch: Pitch, start: string): number {
  const multiplier = isPrimeTime(start) ? 1 + PRIME_SURCHARGE : 1
  return Math.round((pitch.pricePerHour * multiplier) / 1000) * 1000
}

export function isPast(start: string, today: string, nowHour: number): boolean {
  return today === todayISOIn(APP_TIME_ZONE) && toDecimalHours(start) < nowHour
}

/**
 * The state of every slot for a pitch on a given date.
 * Bookings made through the app are layered on top of the pitch's own
 * `takenSlots`, which only describe today.
 */
/**
 * Offline demo only: the catalogue's busy slots, moved by up to two hours either
 * way depending on the date and the pitch, so every day in the booking window
 * has believable contention instead of an empty grid.
 */
export function sampleTakenSlots(pitch: Pitch, date: string, today: string): string[] {
  if (date === today) return pitch.takenSlots
  const days = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000)
  const shift = (((days + pitch.id) % 5) + 5) % 5 - 2
  const open = minutesOf(pitch.openAt)
  const close = minutesOf(pitch.closeAt)
  return pitch.takenSlots
    .map((start) => minutesOf(start) + shift * 60)
    .filter((minute) => minute >= open && minute + SLOT_MINUTES <= close)
    .map((minute) => fromDecimalHours(minute / 60))
}

export function getSlotStates(
  pitch: Pitch,
  date: string,
  bookings: Booking[],
  nowHour: number,
  /** Sample bookings already on the pitch. Defaults to the catalogue's for today only. */
  sampleTaken: string[] = date === todayISOIn(APP_TIME_ZONE) ? pitch.takenSlots : [],
  /** Optional offline maintenance windows blocking slots separately from bookings. */
  maintenanceWindows: readonly ApiMaintenance[] = [],
): Slot[] {
  const taken = new Set<string>(sampleTaken)
  bookings
    .filter(
      (booking) =>
        booking.pitchId === pitch.id &&
        booking.date === date &&
        booking.status !== 'CANCELLED' &&
        booking.status !== 'NO_SHOW',
    )
    .forEach((booking) => {
      const from = minutesOf(booking.startTime)
      const to = minutesOf(booking.endTime)
      for (let minute = from; minute < to; minute += SLOT_MINUTES) {
        taken.add(fromDecimalHours(minute / 60))
      }
    })

  return buildSlots(pitch).map((start) => {
    const end = endTimeOf(start, SLOT_MINUTES / 60)
    if (isPast(start, date, nowHour)) {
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
    const state: SlotState = taken.has(start) ? 'taken' : 'free'
    return { start, end, state, price: slotPrice(pitch, start) }
  })
}

/** True when the pitch has at least one bookable slot on that date. */
export function hasAvailability(
  pitch: Pitch,
  date: string,
  bookings: Booking[],
  nowHour: number,
): boolean {
  return getSlotStates(pitch, date, bookings, nowHour).some(
    (slot) => slot.state === 'free',
  )
}

export function freeSlotCount(
  pitch: Pitch,
  date: string,
  bookings: Booking[],
  nowHour: number,
): number {
  return getSlotStates(pitch, date, bookings, nowHour).filter(
    (slot) => slot.state === 'free',
  ).length
}

/**
 * Checks that a booking of `durationHours` starting at `start` fits inside the
 * pitch's opening window without running into a taken slot.
 */
export function findConflict(
  pitch: Pitch,
  date: string,
  start: string,
  durationHours: number,
  bookings: Booking[],
  nowHour: number,
): BookingConflict | null {
  if (isPast(start, date, nowHour)) return { kind: 'past' }

  const startMinute = minutesOf(start)
  const endMinute = startMinute + durationHours * 60
  if (endMinute > minutesOf(pitch.closeAt)) {
    return { kind: 'closing', start }
  }

  const slots = getSlotStates(pitch, date, bookings, nowHour)
  for (let minute = startMinute; minute < endMinute; minute += SLOT_MINUTES) {
    const slotStart = fromDecimalHours(minute / 60)
    const slot = slots.find((candidate) => candidate.start === slotStart)
    if (!slot || slot.state !== 'free') {
      if (slot?.state === 'maintenance') {
        return { kind: 'maintenance', start: slotStart, reason: slot.reason }
      }
      return { kind: 'taken', start: slotStart }
    }
  }
  return null
}

/** Splits a booking window into standard and prime-time hours and prices it. */
export function priceBooking(
  pitch: Pitch,
  start: string,
  durationHours: number,
): PriceBreakdown {
  const startMinute = minutesOf(start)
  const endMinute = startMinute + durationHours * 60
  const primeStartMinute = PRIME_START_HOUR * 60

  let standardMinutes = 0
  let primeMinutes = 0
  for (let minute = startMinute; minute < endMinute; minute += SLOT_MINUTES) {
    if (minute >= primeStartMinute) primeMinutes += SLOT_MINUTES
    else standardMinutes += SLOT_MINUTES
  }

  const standardHours = standardMinutes / 60
  const primeHours = primeMinutes / 60
  const standardSubtotal = Math.round(pitch.pricePerHour * standardHours)
  const primeSubtotal = Math.round(
    pitch.pricePerHour * (1 + PRIME_SURCHARGE) * primeHours,
  )
  const surcharge = primeSubtotal - Math.round(pitch.pricePerHour * primeHours)

  return {
    standardHours,
    primeHours,
    standardSubtotal,
    primeSubtotal,
    surcharge,
    total: standardSubtotal + primeSubtotal,
  }
}

export type WindowQuote = {
  /** The quarter-hour slots the booking covers, in order. */
  slots: Slot[]
  standardHours: number
  primeHours: number
  standardSubtotal: number
  primeSubtotal: number
  total: number
}

/**
 * Prices a booking window straight from a slot grid (live or offline), so the
 * quote in the dialog and the total that gets saved always agree. Slot prices
 * are hourly rates; each slot covers SLOT_MINUTES. Returns null when the
 * window runs past the last slot or touches a slot that is not free.
 */
export function priceWindow(
  slots: Slot[],
  start: string,
  durationHours: number,
): WindowQuote | null {
  const startIndex = slots.findIndex((slot) => slot.start === start)
  const needed = Math.round((durationHours * 60) / SLOT_MINUTES)
  if (startIndex < 0 || needed <= 0) return null
  const window = slots.slice(startIndex, startIndex + needed)
  if (window.length < needed || window.some((slot) => slot.state !== 'free')) {
    return null
  }

  // Rounded once per booking, like the server, not once per quarter hour.
  const cost = (part: Slot[]) =>
    Math.round(part.reduce((sum, slot) => sum + slot.price, 0) * SLOT_HOURS)
  const prime = window.filter((slot) => isPrimeTime(slot.start))
  const total = cost(window)
  const primeSubtotal = cost(prime)
  return {
    slots: window,
    standardHours: (window.length - prime.length) * SLOT_HOURS,
    primeHours: prime.length * SLOT_HOURS,
    standardSubtotal: total - primeSubtotal,
    primeSubtotal,
    total,
  }
}

/** Valid booking start times for the given duration, in chronological order. */
export function availableStarts(
  pitch: Pitch,
  date: string,
  durationHours: number,
  bookings: Booking[],
  nowHour: number,
): string[] {
  return buildSlots(pitch).filter(
    (start) =>
      findConflict(pitch, date, start, durationHours, bookings, nowHour) === null,
  )
}

/** The booking calendar runs for a fortnight starting today. */
export const BOOKING_WINDOW_DAYS = 14

export function bookingDates(today = todayISOIn(APP_TIME_ZONE)): string[] {
  return Array.from({ length: BOOKING_WINDOW_DAYS }, (_, index) =>
    addDays(today, index),
  )
}

/** The longest booking (up to `wanted` hours) that is free from `start`, or null when not even the shortest fits. */
export function longestFit(
  slots: Slot[],
  start: string,
  wanted: number = MAX_BOOKING_HOURS,
): number | null {
  const from = slots.findIndex((slot) => slot.start === start)
  if (from < 0) return null
  const blocked = slots.findIndex((slot, index) => index >= from && slot.state !== 'free')
  const free = ((blocked < 0 ? slots.length : blocked) - from) * SLOT_HOURS
  return free < MIN_BOOKING_HOURS ? null : Math.min(free, wanted)
}

/** What stops play from `start` before the longest booking, or null when nothing does. */
export function durationLimit(slots: Slot[], start: string): string | null {
  const from = slots.findIndex((slot) => slot.start === start)
  const needed = MAX_BOOKING_HOURS / SLOT_HOURS
  const window = slots.slice(from, from + needed)
  const blocked = window.find((slot) => slot.state !== 'free')
  if (blocked) {
    return `${blocked.state === 'maintenance' ? 'Maintenance' : 'Booked'} from ${blocked.start}`
  }
  return window.length < needed ? `Court closes at ${slots[slots.length - 1].end}` : null
}

/** Why no booking can start at `start`, or null when one can. */
export function startProblem(slots: Slot[], start: string): string | null {
  if (longestFit(slots, start) !== null) return null
  const slot = slots.find((candidate) => candidate.start === start)
  const reason = !slot
    ? `The court is closed at ${start}`
    : slot.state === 'past'
      ? `${start} has already passed`
      : slot.state === 'maintenance'
        ? `The court is closed for maintenance at ${start}${slot.reason ? ` (${slot.reason})` : ''}`
        : slot.state === 'taken'
          ? `${start} is already booked`
          : `Less than ${MIN_BOOKING_HOURS}h is free from ${start}`
  return `${reason}. Pick another start time.`
}

/**
 * The nearest start of the same length that sits against a neighbouring booking
 * (or opening and closing time) without leaving a gap too short to book.
 * Null when the chosen time already leaves no such gap, or nothing better exists.
 */
export function tidierStart(slots: Slot[], start: string, durationHours: number): string | null {
  const from = slots.findIndex((slot) => slot.start === start)
  const run = bookableRuns(slots.map((slot) => slot.state)).find(
    (candidate) => candidate.from <= from && from < candidate.to,
  )
  if (!run) return null
  const length = Math.round(durationHours / SLOT_HOURS)
  const wasted = (gap: number) => gap > 0 && gap < MIN_BOOKING_SLOTS
  // Time before the first slot still open today is already gone, so a gap there costs nothing.
  const opensNow = slots[run.from - 1]?.state === 'past'
  const leavesGap = (at: number) =>
    (!opensNow && wasted(at - run.from)) || wasted(run.to - at - length)
  if (!leavesGap(from)) return null
  const better = [run.from, run.to - length]
    .filter((at) => at >= run.from && !leavesGap(at))
    .sort((a, b) => Math.abs(a - from) - Math.abs(b - from))
  return better.length > 0 ? slots[better[0]].start : null
}
