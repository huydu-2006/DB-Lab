import type { ApiBooking, ApiMaintenance } from './api'
import { addDays, formatDate, formatRelativeDate } from './format'
import type { Pitch } from './types'

export type MaintenanceDraft = {
  fieldId: number
  date: string
  startTime: string
  endTime: string
  description: string
  cost: string
}

export type MaintenanceSummaryWindow = {
  start: string
  end: string
  reason: string
}

function parseWallClock(iso: string): { date: string; time: string; ms: number } | null {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!match) return null
  const [, y, m, d, hh, mm] = match
  const ms = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm))
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}`, ms }
}

function dateTimeMs(date: string, time: string): number | null {
  const parsed = parseWallClock(`${date}T${time.slice(0, 5)}`)
  return parsed ? parsed.ms : null
}

/** True when the half-open slot [slotStart, slotEnd) on `date` overlaps the maintenance window. */
export function slotOverlapsMaintenance(
  date: string,
  slotStart: string,
  slotEnd: string,
  window: Pick<ApiMaintenance, 'start_datetime' | 'end_datetime'>,
): boolean {
  const sMs = dateTimeMs(date, slotStart)
  const eMs = dateTimeMs(date, slotEnd)
  const wStart = parseWallClock(window.start_datetime)
  const wEnd = parseWallClock(window.end_datetime)
  if (sMs === null || eMs === null || !wStart || !wEnd) return false
  return sMs < wEnd.ms && eMs > wStart.ms
}

/** Returns the first maintenance window covering [slotStart, slotEnd) on `fieldId` and `date`. */
export function findSlotMaintenance(
  fieldId: number,
  date: string,
  slotStart: string,
  slotEnd: string,
  windows: readonly ApiMaintenance[],
): ApiMaintenance | null {
  for (const window of windows) {
    if (window.field_id !== fieldId) continue
    if (slotOverlapsMaintenance(date, slotStart, slotEnd, window)) return window
  }
  return null
}

/** Groups contiguous maintenance slots with the same reason into readable customer notices. */
export function summarizeMaintenanceSlots(
  slots: readonly { start: string; end: string; state: string; reason?: string }[],
): MaintenanceSummaryWindow[] {
  const groups: MaintenanceSummaryWindow[] = []
  for (const slot of slots) {
    if (slot.state !== 'maintenance') continue
    const reason = slot.reason?.trim() || 'Scheduled maintenance'
    const last = groups[groups.length - 1]
    if (last && last.end === slot.start && last.reason === reason) {
      last.end = slot.end
    } else {
      groups.push({ start: slot.start, end: slot.end, reason })
    }
  }
  return groups
}

export function maintenanceLifecycle(
  window: Pick<ApiMaintenance, 'start_datetime' | 'end_datetime'>,
  nowISO: string,
): 'upcoming' | 'active' | 'past' {
  const now = parseWallClock(nowISO)
  const start = parseWallClock(window.start_datetime)
  const end = parseWallClock(window.end_datetime)
  if (!now || !start || !end) return 'upcoming'
  if (now.ms >= end.ms) return 'past'
  if (now.ms >= start.ms) return 'active'
  return 'upcoming'
}

export function formatMaintenanceWindow(
  startISO: string,
  endISO: string,
  today?: string,
): string {
  const start = parseWallClock(startISO)
  const end = parseWallClock(endISO)
  if (!start || !end) return `${startISO} – ${endISO}`
  if (start.date === end.date) {
    return `${formatRelativeDate(start.date, today)} · ${start.time} – ${end.time}`
  }
  return `${formatDate(start.date)} ${start.time} – ${formatDate(end.date)} ${end.time}`
}

export function validateMaintenanceDraft(
  draft: MaintenanceDraft,
):
  | {
      field_id: number
      start_datetime: string
      end_datetime: string
      description: string | null
      cost: number
    }
  | { error: string } {
  if (!Number.isInteger(draft.fieldId) || draft.fieldId <= 0) {
    return { error: 'Choose a court.' }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
    return { error: 'Choose a valid date.' }
  }
  if (!/^\d{2}:\d{2}$/.test(draft.startTime) || !/^\d{2}:\d{2}$/.test(draft.endTime)) {
    return { error: 'Enter valid start and end times.' }
  }
  const startDt = `${draft.date}T${draft.startTime}:00`
  const endDt = `${draft.date}T${draft.endTime}:00`
  const startParsed = parseWallClock(startDt)
  const endParsed = parseWallClock(endDt)
  if (!startParsed || !endParsed || endParsed.ms <= startParsed.ms) {
    return { error: 'End time must be after start time.' }
  }
  const rawCost = draft.cost.trim()
  const cost = rawCost === '' ? 0 : Number(rawCost)
  if (!Number.isFinite(cost) || cost < 0 || Math.round(cost * 100) !== cost * 100) {
    return { error: 'Cost must be a non-negative VND amount.' }
  }
  const description = draft.description.trim()
  if (description.length > 500) {
    return { error: 'Reason must be 500 characters or fewer.' }
  }
  return {
    field_id: draft.fieldId,
    start_datetime: startDt,
    end_datetime: endDt,
    description: description || null,
    cost,
  }
}

/**
 * Seeds one upcoming offline maintenance window on Court 3 (tomorrow 13:00–15:00),
 * well clear of Court 3's morning sample takenSlots, so both the customer reason
 * notice and Admin maintenance manager are immediately demonstrable offline.
 */
export function seedSampleMaintenance(
  pitches: readonly Pitch[],
  today: string,
): ApiMaintenance[] {
  const court3 = pitches.find((pitch) => pitch.id === 3) ?? pitches[0]
  if (!court3) return []
  const tomorrow = addDays(today, 1)
  return [
    {
      id: 9001,
      field_id: court3.id,
      field_name: court3.name,
      start_datetime: `${tomorrow}T13:00:00`,
      end_datetime: `${tomorrow}T15:00:00`,
      description: 'Natural grass mowing & line repainting',
      cost: 350_000,
    },
  ]
}

/**
 * Offline mirror of POST /api/maintenance and `trg_maintenance_no_booking_overlap`:
 * rejects any maintenance window that overlaps a PENDING or CONFIRMED booking.
 */
export function applyOfflineCreateMaintenance(
  existing: readonly ApiMaintenance[],
  activeBookings: readonly Pick<
    ApiBooking,
    'booking_id' | 'field_id' | 'booking_date' | 'start_time' | 'end_time' | 'status'
  >[],
  input: {
    field_id: number
    field_name: string
    start_datetime: string
    end_datetime: string
    description: string | null
    cost: number
  },
): { windows: ApiMaintenance[]; created: ApiMaintenance } {
  const start = parseWallClock(input.start_datetime)
  const end = parseWallClock(input.end_datetime)
  if (!start || !end || end.ms <= start.ms) {
    throw new Error('End time must be after start time.')
  }
  if (!Number.isFinite(input.cost) || input.cost < 0) {
    throw new Error('Cost must be a non-negative amount.')
  }

  const conflict = activeBookings.find((booking) => {
    if (booking.field_id !== input.field_id) return false
    if (booking.status !== 'PENDING' && booking.status !== 'CONFIRMED') return false
    const bStart = dateTimeMs(booking.booking_date, booking.start_time)
    const bEnd = dateTimeMs(booking.booking_date, booking.end_time)
    if (bStart === null || bEnd === null) return false
    return bStart < end.ms && bEnd > start.ms
  })

  if (conflict) {
    throw new Error(
      `Slot conflict: booking BK-${conflict.booking_id} (${conflict.booking_date} ${conflict.start_time.slice(0, 5)}–${conflict.end_time.slice(0, 5)}) overlaps this maintenance window`,
    )
  }

  const nextId = existing.reduce((max, item) => Math.max(max, item.id), 9000) + 1
  const created: ApiMaintenance = {
    id: nextId,
    field_id: input.field_id,
    field_name: input.field_name,
    start_datetime: input.start_datetime,
    end_datetime: input.end_datetime,
    description: input.description,
    cost: input.cost,
  }
  const windows = [created, ...existing].sort((a, b) =>
    b.start_datetime.localeCompare(a.start_datetime) || b.id - a.id,
  )
  return { windows, created }
}

export function applyOfflineDeleteMaintenance(
  existing: readonly ApiMaintenance[],
  maintenanceId: number,
): ApiMaintenance[] {
  return existing.filter((item) => item.id !== maintenanceId)
}
