import type { ApiErrorBody, Booking, PaymentMethod, PaymentType, Pitch } from './types'

export type AuthUser = {
  user_id: number
  clerk_user_id: string
  full_name: string
  email: string
  phone: string | null
  auth_provider: 'CLERK' | 'GOOGLE'
  role: 'CUSTOMER' | 'ADMIN'
  team_name: string | null
}

export type AuthSession = {
  token: string
  user: AuthUser
}

export const API_BASE: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

/** The API could not be reached at all (backend not running). */
export class ApiUnavailableError extends Error {
  constructor(url: string) {
    super(`API unreachable at ${url}`)
    this.name = 'ApiUnavailableError'
  }
}

/** The API responded with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number
  readonly detail: string

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }
}

let sessionTokenProvider: (() => Promise<string | null>) | undefined

export function setSessionTokenProvider(provider: typeof sessionTokenProvider) {
  sessionTokenProvider = provider
}

export async function apiFetch<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  const token = init.token && sessionTokenProvider ? await sessionTokenProvider() : init.token
  if (init.token && !token) throw new ApiError(401, 'Your session has ended. Sign in again.')

  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(init.body !== undefined
        ? { body: JSON.stringify(init.body) }
        : {}),
    })
  } catch {
    throw new ApiUnavailableError(API_BASE)
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as ApiErrorBody
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      // non-JSON error body — keep the generic message
    }
    throw new ApiError(response.status, detail)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

const authHealth = () => apiFetch<{ status: string; auth_mode: string }>('/api/health')

export const authApi = {
  health: authHealth,

  requireDevAuth: async () => {
    const { auth_mode: mode } = await authHealth()
    if (mode === 'dev-fallback') return
    const detail = mode === 'clerk'
      ? 'This server uses Clerk. Configure VITE_CLERK_PUBLISHABLE_KEY in the frontend.'
      : 'Local sign-in is disabled. Set DEV_AUTH_ENABLED=true and configure DEV_AUTH_SECRET in backend/.env, then restart the API.'
    throw new ApiError(503, detail)
  },

  /**
   * Dev-mode sign-in/sign-up (backend without Clerk configured). Passwords
   * are not sent: credential checks belong to Clerk in production.
   */
  devLogin: (email: string) =>
    apiFetch<AuthSession>('/api/auth/dev/login', {
      method: 'POST',
      body: { email },
    }),

  devRegister: (input: { email: string; full_name: string; team_name?: string }) =>
    apiFetch<AuthSession>('/api/auth/dev/register', {
      method: 'POST',
      body: input,
    }),

  me: (token: string) => apiFetch<AuthUser>('/api/auth/me', { token }),

  updateProfile: (token: string, input: ApiProfileUpdateInput) =>
    apiFetch<AuthUser>('/api/auth/me', { method: 'PATCH', body: input, token }),
}

export type ApiProfileUpdateInput = {
  full_name?: string
  phone?: string | null
  team_name?: string | null
}

export type ApiFieldTypeCode = '5v5' | '7v7' | '11v11'
export type ApiSurfaceCode = 'ARTIFICIAL_TURF' | 'NATURAL_GRASS'
export type ApiFieldStatus = 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE'
export type ApiAmenityCode =
  | 'FLOODLIGHTS'
  | 'CHANGING_ROOMS'
  | 'PARKING'
  | 'SHOWERS'
  | 'CAFE'
  | 'FREE_WIFI'
  | 'EQUIPMENT_HIRE'
  | 'FIRST_AID'
export type ApiPriceRuleLabel = 'OFF_PEAK' | 'PEAK' | 'WEEKEND'

export type ApiFieldCreateInput = {
  name: string
  field_type: ApiFieldTypeCode
  surface_type: ApiSurfaceCode
  base_price_per_hour: number
  amenities: ApiAmenityCode[]
  open_time: string
  close_time: string
}

export type ApiFieldUpdateInput = Partial<ApiFieldCreateInput & { status: ApiFieldStatus }>

export type ApiPriceRule = {
  id: number
  day_of_week: number
  start_time: string
  end_time: string
  price_per_hour: number
  label: ApiPriceRuleLabel
}

export type ApiPriceRuleInput = Omit<ApiPriceRule, 'id'>

// ---------------------------------------------------------------------------
// Live domain API (bookings, pitches, services, payments, reports).
// Mappers normalize backend responses into the existing domain types so the
// UI components do not change shape when the mock data.ts fallback is in use.
// ---------------------------------------------------------------------------

export type ApiField = {
  id: number
  name: string
  address: string
  district: string
  latitude: number | null
  longitude: number | null
  type: string
  surface: string
  basePricePerHour: number
  rating: number
  reviews: number
  amenities: string[]
  openAt: string
  closeAt: string
  status: string
}

export type ApiSlot = {
  start: string
  end: string
  state: 'free' | 'taken' | 'maintenance' | 'past'
  price_per_hour: number
  reason?: string | null
}

export type ApiAvailabilitySummary = {
  field_id: number
  free: number
  total: number
  /** Per-slot states in grid order (absent on older backends). */
  states?: ('free' | 'taken' | 'maintenance' | 'past')[]
  /** Per-slot hourly rates in grid order (absent on older backends). */
  prices?: number[]
}

export type ApiMaintenance = {
  id: number
  field_id: number
  field_name: string
  start_datetime: string
  end_datetime: string
  description: string | null
  cost: number
}

export type ApiServiceItem = {
  id: number
  name: string
  unit: string
  unitPrice: number
  stock: number
  isActive: boolean
  isConsumable: boolean
}

export type ServiceInput = {
  name: string
  unit: 'BOTTLE' | 'MATCH' | 'HOUR' | 'PIECE'
  unit_price: number
  stock_quantity: number
  is_active: boolean
  is_consumable: boolean
}

export type ServiceUpdate = Partial<ServiceInput> & { stock_delta?: number }

export type ApiBookingLineService = {
  id: number
  service_id: number
  is_consumable_snapshot?: boolean
  name: string
  unit: string
  quantity: number
  unit_price: number
  subtotal: number
}

export type ApiWalkInInput = {
  name: string
  phone?: string | null
}

export type ApiBooking = {
  booking_id: number
  user_id: number
  user_name: string
  walk_in_name?: string | null
  walk_in_phone?: string | null
  field_id: number
  field_name: string
  booking_date: string
  start_time: string
  end_time: string
  status: string
  pitch_amount: number
  service_amount: number
  total_amount: number
  paid_amount: number
  pending_deposit_amount?: number
  pending_deposit_method?: PaymentMethod | null
  services: ApiBookingLineService[]
}

export type ApiPayment = {
  id: number
  booking_id: number
  amount: number
  payment_type: string
  payment_method: string
  payment_status: string
  paid_at: string | null
}

export type ApiInvoicePayment = {
  id: number
  amount: number
  payment_type: string
  payment_method: string
  paid_at: string
}

export type ApiInvoice = {
  invoice_no: string
  issued_at: string
  booking_status: string
  customer_name: string
  customer_phone: string | null
  pitch: string
  address: string
  booking_date: string
  start_time: string
  end_time: string
  pitch_amount: number
  services: ApiBookingLineService[]
  service_amount: number
  total_amount: number
  payments: ApiInvoicePayment[]
  paid_amount: number
  balance_due: number
}

export type ApiReport = {
  from_date: string
  to_date: string
  total_revenue: number
  revenue_by_day: { date: string; revenue: number }[]
  revenue_by_field: {
    field_id: number
    name: string
    field_type: string
    revenue: number
    paid_bookings: number
  }[]
  utilization: {
    field_id: number
    name: string
    avg_utilization_pct: number
    booked_hours: number
  }[]
  top_customers: {
    user_id: number
    full_name: string
    total_bookings: number
    lifetime_value: number
    cancellations: number
    no_shows: number
  }[]
  status_counts: Record<string, number>
}

export function apiFieldToPitch(field: ApiField): Pitch {
  return {
    id: field.id,
    name: field.name,
    address: field.address,
    district: field.district,
    lat: field.latitude ?? undefined,
    lng: field.longitude ?? undefined,
    type: field.type as Pitch['type'],
    surface: field.surface as Pitch['surface'],
    pricePerHour: field.basePricePerHour,
    rating: field.rating,
    reviews: field.reviews,
    amenities: field.amenities as Pitch['amenities'],
    openAt: field.openAt,
    closeAt: field.closeAt,
    takenSlots: [],
  }
}

export function apiBookingToBooking(
  booking: ApiBooking,
  location: string | { address: string; lat?: number; lng?: number } = '',
): Booking {
  const start = booking.start_time.slice(0, 5)
  const end = booking.end_time.slice(0, 5)
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  const durationHours = (eh * 60 + em - (sh * 60 + sm)) / 60
  const address = typeof location === 'string' ? location : location.address
  const lat = typeof location === 'string' ? undefined : location.lat
  const lng = typeof location === 'string' ? undefined : location.lng
  return {
    id: `BK-${booking.booking_id}`,
    dbId: booking.booking_id,
    status: booking.status,
    pitchId: booking.field_id,
    pitchName: booking.field_name,
    address,
    ...(lat !== undefined ? { lat } : {}),
    ...(lng !== undefined ? { lng } : {}),
    date: booking.booking_date,
    startTime: start,
    endTime: end,
    durationHours,
    pricePerHour: Math.round(booking.pitch_amount / Math.max(durationHours, 0.5)),
    pitchAmount: booking.pitch_amount,
    total: booking.total_amount,
    paidAmount: booking.paid_amount,
    ...(booking.pending_deposit_amount && booking.pending_deposit_amount > 0
      ? {
          pendingDepositAmount: booking.pending_deposit_amount,
          pendingDepositMethod: booking.pending_deposit_method ?? null,
        }
      : {}),
    services: booking.services.map((line) => ({
      serviceId: line.service_id,
      name: line.name,
      unit: line.unit,
      unitPrice: line.unit_price,
      quantity: line.quantity,
      subtotal: line.subtotal,
    })),
    createdAt: booking.booking_date,
  }
}

export const fieldsApi = {
  list: () => apiFetch<ApiField[]>('/api/fields'),

  availability: (date: string) =>
    apiFetch<ApiAvailabilitySummary[]>(`/api/fields/availability?date=${date}`),

  fieldAvailability: (
    fieldId: number,
    date: string,
    options?: { includeRunning?: boolean },
  ) =>
    apiFetch<{ openAt: string; closeAt: string; slots: ApiSlot[] }>(
      `/api/fields/${fieldId}/availability?date=${date}${options?.includeRunning ? '&include_running=true' : ''}`,
    ),

  create: (token: string, input: ApiFieldCreateInput) =>
    apiFetch<ApiField>('/api/fields', { method: 'POST', body: input, token }),

  update: (token: string, fieldId: number, input: ApiFieldUpdateInput) =>
    apiFetch<ApiField>(`/api/fields/${fieldId}`, { method: 'PATCH', body: input, token }),

  listPricing: (fieldId: number) =>
    apiFetch<ApiPriceRule[]>(`/api/fields/${fieldId}/pricing`),

  replacePricing: (token: string, fieldId: number, rules: ApiPriceRuleInput[]) =>
    apiFetch<ApiPriceRule[]>(`/api/fields/${fieldId}/pricing`, {
      method: 'PUT',
      body: rules,
      token,
    }),
}

export const servicesApi = {
  list: (activeOnly = true) =>
    apiFetch<ApiServiceItem[]>(activeOnly ? '/api/services' : '/api/services?active_only=false'),
  create: (token: string, body: ServiceInput) =>
    apiFetch<ApiServiceItem>('/api/services', { token, method: 'POST', body }),
  update: (token: string, id: number, body: ServiceUpdate) =>
    apiFetch<ApiServiceItem>(`/api/services/${id}`, { token, method: 'PATCH', body }),
}

export const bookingsApi = {
  create: (
    token: string,
    input: {
      field_id: number
      booking_date: string
      start_time: string
      duration_minutes: number
      walk_in?: ApiWalkInInput
    },
  ) => apiFetch<ApiBooking>('/api/bookings', { method: 'POST', body: input, token }),

  mine: (token: string) => apiFetch<ApiBooking[]>('/api/bookings', { token }),

  all: (token: string) => apiFetch<ApiBooking[]>('/api/bookings?scope=all', { token }),

  updateStatus: (token: string, bookingId: number, status: string) =>
    apiFetch<ApiBooking>(`/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      body: { status },
      token,
    }),

  addService: (token: string, bookingId: number, serviceId: number, quantity: number) =>
    apiFetch<ApiBooking>(`/api/bookings/${bookingId}/services`, {
      method: 'POST',
      body: { service_id: serviceId, quantity },
      token,
    }),

  invoice: (token: string, bookingId: number) =>
    apiFetch<ApiInvoice>(`/api/bookings/${bookingId}/invoice`, { token }),
}

export const paymentsApi = {
  record: (
    token: string,
    input: {
      booking_id: number
      amount?: number
      payment_type: PaymentType
      payment_method?: PaymentMethod
    },
  ) => apiFetch<ApiPayment>('/api/payments', { method: 'POST', body: input, token }),

  listForBooking: (token: string, bookingId: number) =>
    apiFetch<ApiPayment[]>(`/api/bookings/${bookingId}/payments`, { token }),
}

export const reportsApi = {
  revenue: (token: string, days = 30) =>
    apiFetch<ApiReport>(`/api/reports/revenue?days=${days}`, { token }),
}

export const maintenanceApi = {
  list: (token: string, fieldId?: number) =>
    apiFetch<ApiMaintenance[]>(
      fieldId !== undefined ? `/api/maintenance?field_id=${fieldId}` : '/api/maintenance',
      { token },
    ),

  create: (
    token: string,
    input: {
      field_id: number
      start_datetime: string
      end_datetime: string
      description?: string | null
      cost?: number
    },
  ) => apiFetch<ApiMaintenance>('/api/maintenance', { method: 'POST', body: input, token }),

  remove: (token: string, maintenanceId: number) =>
    apiFetch<void>(`/api/maintenance/${maintenanceId}`, {
      method: 'DELETE',
      token,
    }),
}

const SESSION_KEY = 'bk88.session'

export function saveSession(session: AuthSession): void {
  window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearSession(): void {
  window.sessionStorage.removeItem(SESSION_KEY)
}

export function restoreSession(): AuthSession | null {
  const raw = window.sessionStorage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as AuthSession
  } catch {
    return null
  }
}
