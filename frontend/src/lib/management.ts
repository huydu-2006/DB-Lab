import { apiFieldToPitch } from './api'
import type {
  ApiAmenityCode,
  ApiBooking,
  ApiField,
  ApiFieldCreateInput,
  ApiFieldStatus,
  ApiFieldTypeCode,
  ApiFieldUpdateInput,
  ApiPriceRule,
  ApiPriceRuleInput,
  ApiPriceRuleLabel,
  ApiProfileUpdateInput,
  ApiSurfaceCode,
} from './api'
import { phoneError } from './auth'
import { SLOT_MINUTES, buildSlots } from './booking'
import { pitches } from './data'
import { fromDecimalHours, toDecimalHours } from './format'
import type { Amenity, Pitch, PitchType, Surface } from './types'

export const COURT_NAME_PREFIX = 'BK-88 Arena – Court '

const VENUE_ADDRESS = 'A1 Lê Thanh Nghị, Bạch Mai, Hà Nội'
const VENUE_DISTRICT = 'Bạch Mai'
const VENUE_LAT = 21.002535
const VENUE_LNG = 105.847123

const HALF_HOUR_RE = /^([01]\d|2[0-3]):(00|30)$/
const COURT_NUM_RE = /^[1-9]\d{0,3}$/

export const FIELD_TYPE_OPTIONS: readonly (readonly [ApiFieldTypeCode, PitchType])[] = [
  ['5v5', '5-a-side'],
  ['7v7', '7-a-side'],
  ['11v11', '11-a-side'],
]

export const SURFACE_OPTIONS: readonly (readonly [ApiSurfaceCode, Surface])[] = [
  ['ARTIFICIAL_TURF', 'Artificial turf'],
  ['NATURAL_GRASS', 'Natural grass'],
]

export const FIELD_STATUS_OPTIONS: readonly (readonly [ApiFieldStatus, string])[] = [
  ['ACTIVE', 'Active'],
  ['MAINTENANCE', 'Maintenance'],
  ['INACTIVE', 'Inactive'],
]

export const AMENITY_OPTIONS: readonly (readonly [ApiAmenityCode, Amenity])[] = [
  ['FLOODLIGHTS', 'Floodlights'],
  ['CHANGING_ROOMS', 'Changing rooms'],
  ['PARKING', 'Parking'],
  ['SHOWERS', 'Showers'],
  ['CAFE', 'Café'],
  ['FREE_WIFI', 'Free Wi-Fi'],
  ['EQUIPMENT_HIRE', 'Equipment hire'],
  ['FIRST_AID', 'First aid'],
]

export const PRICE_LABEL_OPTIONS: readonly (readonly [ApiPriceRuleLabel, string])[] = [
  ['OFF_PEAK', 'Off-peak'],
  ['PEAK', 'Peak'],
  ['WEEKEND', 'Weekend'],
]

/** Database day_of_week convention: 0 = Sunday .. 6 = Saturday. */
export const DAY_OF_WEEK_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
export const DAY_OF_WEEK_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/** 30-minute times matching backend GridTime (`^([01]\d|2[0-3]):(00|30)$`). */
export const HALF_HOUR_TIMES: readonly string[] = Array.from({ length: 38 }, (_, index) =>
  fromDecimalHours(5 + index * 0.5),
)

export function pitchTypeToCode(type: string): ApiFieldTypeCode {
  const found = FIELD_TYPE_OPTIONS.find(([, label]) => label === type)
  return found ? found[0] : (type as ApiFieldTypeCode)
}

export function codeToPitchType(code: ApiFieldTypeCode): PitchType {
  const found = FIELD_TYPE_OPTIONS.find(([key]) => key === code)
  return found ? found[1] : '5-a-side'
}

export function surfaceToCode(surface: string): ApiSurfaceCode {
  const found = SURFACE_OPTIONS.find(([, label]) => label === surface)
  return found ? found[0] : (surface as ApiSurfaceCode)
}

export function codeToSurface(code: ApiSurfaceCode): Surface {
  const found = SURFACE_OPTIONS.find(([key]) => key === code)
  return found ? found[1] : 'Artificial turf'
}

export function amenityLabelToCode(label: string): ApiAmenityCode | null {
  const found = AMENITY_OPTIONS.find(([code, text]) => text === label || code === label)
  return found ? found[0] : null
}

export function amenityCodeToLabel(code: ApiAmenityCode): Amenity {
  const found = AMENITY_OPTIONS.find(([key]) => key === code)
  return found ? found[1] : 'Floodlights'
}

export function extractCourtNumber(name: string): string {
  const match = name.match(/Court\s+(\d+)\s*$/i)
  return match ? match[1] : ''
}

export function nextCourtNumber(fields: readonly Pick<ApiField, 'name'>[]): number {
  let max = 0
  for (const field of fields) {
    const parsed = Number(extractCourtNumber(field.name))
    if (Number.isInteger(parsed) && parsed > max) max = parsed
  }
  return max + 1
}

export function formatCourtName(courtNumber: string | number): string {
  return `${COURT_NAME_PREFIX}${String(courtNumber).trim()}`
}

export function pitchToApiField(pitch: Pitch): ApiField {
  return {
    id: pitch.id,
    name: pitch.name,
    address: pitch.address,
    district: pitch.district,
    latitude: pitch.lat ?? null,
    longitude: pitch.lng ?? null,
    type: pitch.type,
    surface: pitch.surface,
    basePricePerHour: pitch.pricePerHour,
    rating: pitch.rating,
    reviews: pitch.reviews,
    amenities: [...pitch.amenities],
    openAt: pitch.openAt,
    closeAt: pitch.closeAt,
    status: 'ACTIVE',
  }
}

/** Offline courts keep the catalogue's sample busy slots, which ApiField cannot carry. */
export function offlineFieldToPitch(field: ApiField): Pitch {
  const sample = pitches.find((pitch) => pitch.id === field.id)
  return { ...apiFieldToPitch(field), takenSlots: sample?.takenSlots ?? [] }
}

export type FieldDraft = {
  courtNumber: string
  fieldType: ApiFieldTypeCode
  surfaceType: ApiSurfaceCode
  basePrice: string
  amenities: ApiAmenityCode[]
  openTime: string
  closeTime: string
  status: ApiFieldStatus
}

export function validateFieldDraft(
  draft: FieldDraft,
): (ApiFieldCreateInput & { status: ApiFieldStatus }) | { error: string } {
  const num = draft.courtNumber.trim()
  if (!COURT_NUM_RE.test(num)) {
    return { error: 'Enter a court number from 1 to 9999.' }
  }

  const price = Number(draft.basePrice.trim())
  if (!Number.isFinite(price) || price < 1000) {
    return { error: 'Base price must be at least 1.000 ₫ per hour.' }
  }
  if (Math.round(price * 100) !== price * 100) {
    return { error: 'Enter a valid VND price.' }
  }

  if (!HALF_HOUR_RE.test(draft.openTime) || !HALF_HOUR_RE.test(draft.closeTime)) {
    return { error: 'Opening and closing times must be on the 30-minute grid.' }
  }
  if (draft.closeTime <= draft.openTime) {
    return { error: 'Closing time must be after opening time.' }
  }

  return {
    name: formatCourtName(num),
    field_type: draft.fieldType,
    surface_type: draft.surfaceType,
    base_price_per_hour: price,
    amenities: [...new Set(draft.amenities)],
    open_time: draft.openTime,
    close_time: draft.closeTime,
    status: draft.status,
  }
}

/**
 * Validates a court's full weekly pricing table before PUT /api/fields/{id}/pricing,
 * mirroring backend PriceRuleIn + SQL Server trigger trg_pricing_no_overlap.
 */
export function validatePricingRules(rules: readonly ApiPriceRuleInput[]): string | null {
  for (let index = 0; index < rules.length; index += 1) {
    const rule = rules[index]
    const dayName = DAY_OF_WEEK_FULL[rule.day_of_week] ?? `Day ${rule.day_of_week}`
    if (rule.day_of_week < 0 || rule.day_of_week > 6 || !Number.isInteger(rule.day_of_week)) {
      return `Rule #${index + 1} has an invalid day of week.`
    }
    if (!HALF_HOUR_RE.test(rule.start_time) || !HALF_HOUR_RE.test(rule.end_time)) {
      return `${dayName}: times must be on the 30-minute grid.`
    }
    if (rule.end_time <= rule.start_time) {
      return `${dayName}: end time (${rule.end_time}) must be after start time (${rule.start_time}).`
    }
    if (!Number.isFinite(rule.price_per_hour) || rule.price_per_hour < 1000) {
      return `${dayName} (${rule.start_time}–${rule.end_time}): price must be at least 1.000 ₫/h.`
    }
  }

  // Check pairwise overlap per day_of_week using half-open [start, end) intervals.
  const byDay = new Map<number, ApiPriceRuleInput[]>()
  for (const rule of rules) {
    const list = byDay.get(rule.day_of_week) ?? []
    list.push(rule)
    byDay.set(rule.day_of_week, list)
  }
  for (const [day, list] of byDay) {
    const sorted = [...list].sort((a, b) => a.start_time.localeCompare(b.start_time))
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1]
      const curr = sorted[i]
      if (curr.start_time < prev.end_time) {
        return `${DAY_OF_WEEK_FULL[day]}: windows ${prev.start_time}–${prev.end_time} and ${curr.start_time}–${curr.end_time} overlap.`
      }
    }
  }
  return null
}

/**
 * Mirrors backend POST /api/fields + 02_seed.sql standard pricing tiers:
 * Mon–Fri 1.00 / 1.15 from 17:00; Sat–Sun 1.10 / 1.25 from 17:00 (rounded to 1.000 ₫).
 */
export function buildStandardPriceRules(
  fieldId: number,
  basePrice: number,
  openTime: string,
  closeTime: string,
): ApiPriceRule[] {
  const rules: ApiPriceRule[] = []
  let seq = fieldId * 100 + 1
  const roundThousand = (value: number) => Math.round(value / 1000) * 1000

  for (let dow = 0; dow <= 6; dow += 1) {
    const isWeekend = dow === 0 || dow === 6
    const dayEnd = closeTime < '17:00' ? closeTime : '17:00'
    if (openTime < dayEnd) {
      rules.push({
        id: seq++,
        day_of_week: dow,
        start_time: openTime,
        end_time: dayEnd,
        price_per_hour: roundThousand(basePrice * (isWeekend ? 1.1 : 1.0)),
        label: isWeekend ? 'WEEKEND' : 'OFF_PEAK',
      })
    }
    const primeStart = openTime > '17:00' ? openTime : '17:00'
    if (primeStart < closeTime) {
      rules.push({
        id: seq++,
        day_of_week: dow,
        start_time: primeStart,
        end_time: closeTime,
        price_per_hour: roundThousand(basePrice * (isWeekend ? 1.25 : 1.15)),
        label: 'PEAK',
      })
    }
  }
  return rules
}

/** Offline mirror of POST /api/fields. */
export function applyOfflineCreateField(
  existingFields: readonly ApiField[],
  existingPricing: Record<number, ApiPriceRule[]>,
  input: ApiFieldCreateInput,
): { field: ApiField; fields: ApiField[]; pricingByField: Record<number, ApiPriceRule[]> } {
  if (
    existingFields.some(
      (field) => field.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
    )
  ) {
    throw new Error('A pitch with this name already exists')
  }
  const nextId = existingFields.reduce((max, field) => Math.max(max, field.id), 0) + 1
  const created: ApiField = {
    id: nextId,
    name: input.name,
    address: VENUE_ADDRESS,
    district: VENUE_DISTRICT,
    latitude: VENUE_LAT,
    longitude: VENUE_LNG,
    type: codeToPitchType(input.field_type),
    surface: codeToSurface(input.surface_type),
    basePricePerHour: input.base_price_per_hour,
    rating: 0,
    reviews: 0,
    amenities: [...new Set(input.amenities)].map(amenityCodeToLabel),
    openAt: input.open_time,
    closeAt: input.close_time,
    status: 'ACTIVE',
  }
  const rules = buildStandardPriceRules(
    nextId,
    created.basePricePerHour,
    created.openAt,
    created.closeAt,
  )
  return {
    field: created,
    fields: [...existingFields, created],
    pricingByField: { ...existingPricing, [nextId]: rules },
  }
}

/**
 * Offline mirror of PATCH /api/fields/{id}:
 * refuses deactivating or narrowing hours while upcoming PENDING/CONFIRMED
 * bookings conflict, and proportionally scales PRICING_RULES when basePrice changes.
 */
export function applyOfflineUpdateField(
  existingFields: readonly ApiField[],
  existingPricing: Record<number, ApiPriceRule[]>,
  bookings: readonly ApiBooking[],
  fieldId: number,
  input: ApiFieldUpdateInput,
  today: string,
  nowHour: number,
): { field: ApiField; fields: ApiField[]; pricingByField: Record<number, ApiPriceRule[]> } {
  const current = existingFields.find((field) => field.id === fieldId)
  if (!current) throw new Error('Field not found')

  const nextName = input.name ?? current.name
  if (
    nextName.trim().toLowerCase() !== current.name.trim().toLowerCase() &&
    existingFields.some(
      (field) =>
        field.id !== fieldId &&
        field.name.trim().toLowerCase() === nextName.trim().toLowerCase(),
    )
  ) {
    throw new Error('A pitch with this name already exists')
  }

  const nextOpen = input.open_time ?? current.openAt
  const nextClose = input.close_time ?? current.closeAt
  if (nextClose <= nextOpen) {
    throw new Error('Closing time must be after opening time')
  }
  const nextStatus = input.status ?? (current.status as ApiFieldStatus)

  const checkSchedule =
    input.status !== undefined || input.open_time !== undefined || input.close_time !== undefined
  if (checkSchedule) {
    const stranded = bookings.filter((row) => {
      if (row.field_id !== fieldId) return false
      if (row.status !== 'PENDING' && row.status !== 'CONFIRMED') return false
      const endHHMM = row.end_time.slice(0, 5)
      const startHHMM = row.start_time.slice(0, 5)
      const upcoming =
        row.booking_date > today ||
        (row.booking_date === today && toDecimalHours(endHHMM) > nowHour)
      if (!upcoming) return false
      return nextStatus !== 'ACTIVE' || startHHMM < nextOpen || endHHMM > nextClose
    }).length
    if (stranded > 0) {
      throw new Error(
        `${stranded} upcoming booking(s) on this pitch conflict with the change; cancel them first`,
      )
    }
  }

  const nextBasePrice = input.base_price_per_hour ?? current.basePricePerHour
  const updated: ApiField = {
    ...current,
    name: nextName,
    type: input.field_type ? codeToPitchType(input.field_type) : current.type,
    surface: input.surface_type ? codeToSurface(input.surface_type) : current.surface,
    basePricePerHour: nextBasePrice,
    amenities: input.amenities
      ? [...new Set(input.amenities)].map(amenityCodeToLabel)
      : current.amenities,
    openAt: nextOpen,
    closeAt: nextClose,
    status: nextStatus,
  }

  const currentRules =
    existingPricing[fieldId] ??
    buildStandardPriceRules(fieldId, current.basePricePerHour, current.openAt, current.closeAt)
  const scaledRules =
    nextBasePrice !== current.basePricePerHour && current.basePricePerHour > 0
      ? currentRules.map((rule) => ({
          ...rule,
          price_per_hour:
            Math.round(((rule.price_per_hour * nextBasePrice) / current.basePricePerHour) / 1000) *
            1000,
        }))
      : currentRules

  return {
    field: updated,
    fields: existingFields.map((field) => (field.id === fieldId ? updated : field)),
    pricingByField: { ...existingPricing, [fieldId]: scaledRules },
  }
}

/** Offline mirror of PUT /api/fields/{id}/pricing (all-or-nothing with overlap check). */
export function applyOfflineReplacePricing(
  existingPricing: Record<number, ApiPriceRule[]>,
  fieldId: number,
  rules: readonly ApiPriceRuleInput[],
): { rules: ApiPriceRule[]; pricingByField: Record<number, ApiPriceRule[]> } {
  const err = validatePricingRules(rules)
  if (err) throw new Error(err)
  const saved: ApiPriceRule[] = [...rules]
    .sort(
      (a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time),
    )
    .map((rule, index) => ({
      ...rule,
      id: fieldId * 100 + index + 1,
    }))
  return {
    rules: saved,
    pricingByField: { ...existingPricing, [fieldId]: saved },
  }
}

/** Evaluates a pitch's offline pricing rules for every slot on `isoDate`. */
export function evaluateOfflineSlotPrices(
  pitch: Pitch,
  isoDate: string,
  rules: readonly ApiPriceRule[] | undefined,
): number[] | undefined {
  if (!rules) return undefined
  const [year, month, day] = isoDate.split('-').map(Number)
  const dow = new Date(year, month - 1, day).getDay()
  const dayRules = rules
    .filter((rule) => rule.day_of_week === dow)
    .sort((a, b) => b.start_time.localeCompare(a.start_time))

  return buildSlots(pitch).map((start) => {
    const startMin = Math.round(toDecimalHours(start) * 60)
    const endHHMM = fromDecimalHours((startMin + SLOT_MINUTES) / 60)
    const match = dayRules.find((rule) => start >= rule.start_time && endHHMM <= rule.end_time)
    return match ? match.price_per_hour : pitch.pricePerHour
  })
}

export function validateProfileDraft(draft: {
  fullName: string
  phone: string
  teamName: string
}): ApiProfileUpdateInput | { error: string } {
  const fullName = draft.fullName.trim()
  if (fullName.length < 2) {
    return { error: 'Enter your full name (at least 2 characters).' }
  }
  if (fullName.length > 150) {
    return { error: 'Full name must be 150 characters or fewer.' }
  }
  const phone = draft.phone.trim()
  const invalidPhone = phoneError(phone)
  if (invalidPhone) return { error: invalidPhone }
  const teamName = draft.teamName.trim()
  if (teamName.length > 150) {
    return { error: 'Team name must be 150 characters or fewer.' }
  }
  return {
    full_name: fullName,
    phone: phone === '' ? null : phone,
    team_name: teamName === '' ? null : teamName,
  }
}
