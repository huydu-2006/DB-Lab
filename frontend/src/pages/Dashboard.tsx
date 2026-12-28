import { ServicesManagementPanel } from '../components/ServicesManagementPanel'
import { updateOfflineCatalogue, type SaveService } from '../lib/serviceInventory'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Logo from '../Logo'
import { AdminDashboard } from '../components/AdminDashboard'
import { BookingDialog } from '../components/BookingDialog'
import type { BookingExtra, BookingPayment, IssuedTicket } from '../components/BookingDialog'
import { MapLink } from '../components/MapLink'
import { MyBookings } from '../components/MyBookings'
import { DayLegend } from '../components/DayStrip'
import { PitchCard } from '../components/PitchCard'
import { ProfileModal } from '../components/ProfileModal'
import { EmptyState } from '../components/ui/Badge'
import { Select } from '../components/ui/Field'
import { buttonClass } from '../components/ui/button'
import {
  ApiError,
  ApiUnavailableError,
  apiBookingToBooking,
  apiFieldToPitch,
  authApi,
  bookingsApi,
  fieldsApi,
  paymentsApi,
  servicesApi,
  type ApiBooking,
  type ApiBookingLineService,
  type ApiField,
  type ApiFieldCreateInput,
  type ApiFieldUpdateInput,
  type ApiMaintenance,
  type ApiPayment,
  type ApiPriceRule,
  type ApiPriceRuleInput,
  type ApiProfileUpdateInput,
  type ApiServiceItem,
  type AuthSession,
  type AuthUser,
} from '../lib/api'
import {
  applyOfflineCreateMaintenance,
  applyOfflineDeleteMaintenance,
  seedSampleMaintenance,
} from '../lib/maintenance'
import {
  applyOfflineCreateField,
  applyOfflineReplacePricing,
  applyOfflineUpdateField,
  buildStandardPriceRules,
  evaluateOfflineSlotPrices,
  offlineFieldToPitch,
  pitchToApiField,
} from '../lib/management'
import {
  applyOfflineCreateWalkIn,
  walkInRowsToBlockingBookings,
  type ValidatedWalkInPayload,
} from '../lib/desk'
import {
  apiLineServicesToBookingServices,
  applyOfflineAddService,
  bookingPitchAmount,
  canCustomerAddBookingServices,
  expectedDepositAmount,
  restoreOfflineServiceStock,
  syncApiBookingWithServices,
  syncBookingWithServices,
} from '../lib/bookingEdits'
import {
  DEPOSIT_SHARE,
  applyOfflinePayment,
  bookingNumericId,
  failPendingPayments,
  seedSamplePayments,
  syncApiBookingWithPayments,
  syncBookingWithPayments,
} from '../lib/payments'
import { CalendarIcon, PinIcon, SearchIcon } from '../components/ui/Icons'
import { ToastStack } from '../components/ui/Toast'
import type { ToastMessage, ToastTone } from '../components/ui/Toast'
import {
  APP_TIME_ZONE,
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  bookingDates,
  buildSlots,
  getSlotStates,
  priceRanges,
  priceWindow,
  sampleTakenSlots,
  summarizeDay,
  summarizeDayRates,
  type DayAvailability,
} from '../lib/booking'
import { pitches, sampleServices } from '../lib/data'
import { sampleAdminBookings, samplePeriodReport } from '../lib/sampleAdmin'
import {
  addDays,
  formatRelativeDate,
  nowHourIn,
  toDecimalHours,
  todayISOIn,
} from '../lib/format'
import type {
  Booking,
  PaymentMethod,
  PaymentType,
  Pitch,
  PitchType,
  PriceRange,
  SortOption,
  StatusFilter,
} from '../lib/types'

const fieldClass =
  'h-11 w-full rounded-[2px] border border-line-strong bg-surface px-3 text-sm text-ink transition placeholder:text-ink-muted/90 focus-visible:border-ink sm:h-10'

/** Plain words for the API's refusals; the 409 is the database's no-overlap guarantee at work. */
function bookingErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    if (error.detail.toLowerCase().includes('maintenance')) {
      return `${error.detail}. The stadium database blocked the overlap, so nothing was booked. Pick another start time.`
    }
    return 'Another team just took part of that time. The stadium database blocked the overlap, so nothing was booked. Pick another start time.'
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'That time cannot be booked. It may have already started. Pick another start time.'
  }
  return error instanceof Error ? error.message : 'Could not create the booking.'
}

const sortLabels: Record<SortOption, string> = {
  court: 'Court number',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
}

const rateLabels: Record<PriceRange, string> = {
  all: 'Any rate',
  low: 'Under 300.000 ₫',
  mid: '300.000 – 500.000 ₫',
  high: 'Over 500.000 ₫',
}

const freeTimeLabels: Record<StatusFilter, string> = {
  all: 'Any open time',
  available: 'Has free time',
  evening: `Free from ${PRIME_START_HOUR}:00`,
  booked: 'No full hour free',
}

let toastId = 0

type DashboardTab = 'pitches' | 'bookings' | 'admin'

const roleLabel: Record<string, string> = { CUSTOMER: 'Customer', ADMIN: 'Manager' }

function Dashboard({
  onLogout,
  onUpdateUser,
  session,
}: {
  onLogout: () => void
  onUpdateUser?: (user: AuthUser) => void
  session: AuthSession | null
}) {
  const today = todayISOIn(APP_TIME_ZONE)
  // After the last pitch closes, open on tomorrow instead of a page of closed pitches.
  const [date, setDate] = useState(() =>
    pitches.every((pitch) => toDecimalHours(pitch.closeAt) <= nowHourIn(APP_TIME_ZONE))
      ? addDays(today, 1)
      : today,
  )
  const [location, setLocation] = useState('')
  const [type, setType] = useState<PitchType | 'all'>('all')
  const [priceRange, setPriceRange] = useState<PriceRange>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<SortOption>('court')
  // The desk works on today even after closing; players are moved on to tomorrow.
  const [adminDate, setAdminDate] = useState(today)
  // Phones show date, format and search; the rest opens on request so the plates stay in view.
  const [moreFilters, setMoreFilters] = useState(false)

  const [tab, setTab] = useState<DashboardTab>('pitches')
  const [bookings, setBookings] = useState<Booking[]>([])
  const [dialogPitch, setDialogPitch] = useState<Pitch | null>(null)
  const [dialogInitialStart, setDialogInitialStart] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const openBooking = (pitch: Pitch, initialStart?: string) => {
    setDialogPitch(pitch)
    setDialogInitialStart(initialStart ?? null)
  }

  const pushToast = (tone: ToastTone, title: string, description?: string) => {
    const id = ++toastId
    setToasts((current) => [...current, { id, tone, title, description }])
  }

  // Stable, so each Toast's auto-dismiss timer is not restarted on every render.
  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const token = session?.token
  const isLiveSession = Boolean(token && token !== 'demo')
  const isAdmin = session?.user.role === 'ADMIN'
  const loadedAvailabilityDateRef = useRef<string | null>(null)

  // Live API state (falls back to the mock data.ts catalogue when offline)
  const [liveFields, setLiveFields] = useState<ApiField[]>([])
  const [apiUp, setApiUp] = useState(false)
  const [apiConnecting, setApiConnecting] = useState(isLiveSession)
  const [apiFree, setApiFree] = useState<Map<number, DayAvailability>>(new Map())
  const [dialogSlots, setDialogSlots] = useState<
    | {
        start: string
        end: string
        state: 'free' | 'taken' | 'maintenance' | 'past'
        price: number
        reason?: string
      }[]
    | null
    | undefined
  >(undefined)
  const [apiServices, setApiServices] = useState<ApiServiceItem[] | null>(null)
  const [slotsReload, setSlotsReload] = useState(0)
  const [dialogBusy, setDialogBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileBusy, setProfileBusy] = useState(false)
  // A confirmed booking: the dialog turns into its recorded plate until closed.
  const [issued, setIssued] = useState<IssuedTicket | null>(null)
  // Offline demo: keep admin desk courts, pricing, status, extras & payment changes across tab/date switches.
  // Overrides are keyed by `${booking_date}:${booking_id}` so different days'
  // generated sample serials (BK-2000…) never collide while user bookings persist.
  const [offlineFields, setOfflineFields] = useState<ApiField[]>(() =>
    pitches.map(pitchToApiField),
  )
  const [offlinePricing, setOfflinePricing] = useState<Record<number, ApiPriceRule[]>>(() =>
    Object.fromEntries(
      pitches.map((pitch) => [
        pitch.id,
        buildStandardPriceRules(pitch.id, pitch.pricePerHour, pitch.openAt, pitch.closeAt),
      ]),
    ),
  )
  const [offlineCustomPricingIds, setOfflineCustomPricingIds] = useState<Set<number>>(
    () => new Set(),
  )
  const [offlineServices, setOfflineServices] = useState<ApiServiceItem[]>(() =>
    sampleServices.map((service) => ({ ...service })),
  )
  const [offlineMaintenance, setOfflineMaintenance] = useState<ApiMaintenance[]>(() =>
    seedSampleMaintenance(pitches, today),
  )
  const [offlineWalkIns, setOfflineWalkIns] = useState<ApiBooking[]>([])
  const [sampleOverrides, setSampleOverrides] = useState<Record<string, string>>({})
  const [sampleServiceOverrides, setSampleServiceOverrides] = useState<
    Record<string, ApiBookingLineService[]>
  >({})
  const [samplePaymentOverrides, setSamplePaymentOverrides] = useState<
    Record<string, ApiPayment[]>
  >({})

  const livePitches = useMemo(
    () => liveFields.filter((field) => field.status === 'ACTIVE').map(apiFieldToPitch),
    [liveFields],
  )

  const refreshFields = async () => {
    const fields = await fieldsApi.list()
    setLiveFields(fields)
    return fields.filter((field) => field.status === 'ACTIVE').map(apiFieldToPitch)
  }

  const refreshBookings = async (knownPitches = livePitches) => {
    if (!token || token === 'demo') return
    const list = await bookingsApi.mine(token)
    const pitchByField = new Map(knownPitches.map((pitch) => [pitch.id, pitch]))
    const mapped = list.map((item) => {
      const pitch = pitchByField.get(item.field_id)
      return apiBookingToBooking(
        item,
        pitch ? { address: pitch.address, lat: pitch.lat, lng: pitch.lng } : '',
      )
    })
    setBookings((current) => {
      const local = current.filter((booking) => booking.dbId === undefined)
      return [...mapped, ...local]
    })
  }

  const refreshAvailability = async (day: string) => {
    if (!token || token === 'demo') return
    const summary = await fieldsApi.availability(day)
    loadedAvailabilityDateRef.current = day
    setApiFree(
      new Map(
        summary.map((entry) => [
          entry.field_id,
          {
            states: entry.states ?? [],
            prices: entry.prices,
          },
        ]),
      ),
    )
  }

  const refreshServices = async () => {
    if (!token || token === 'demo') return
    setApiServices(await servicesApi.list(!isAdmin))
  }

  useEffect(() => {
    if (!isLiveSession || !token) return
    let cancelled = false
    void (async () => {
      try {
        const [fields, services, mine, summary] = await Promise.all([
          fieldsApi.list(),
          servicesApi.list(!isAdmin),
          bookingsApi.mine(token),
          fieldsApi.availability(date),
        ])
        if (cancelled) return
        const mappedPitches = fields.filter((f) => f.status === 'ACTIVE').map(apiFieldToPitch)
        const pitchByField = new Map(mappedPitches.map((pitch) => [pitch.id, pitch]))
        const mappedBookings = mine.map((item) => {
          const pitch = pitchByField.get(item.field_id)
          return apiBookingToBooking(
            item,
            pitch ? { address: pitch.address, lat: pitch.lat, lng: pitch.lng } : '',
          )
        })
        loadedAvailabilityDateRef.current = date
        setLiveFields(fields)
        setApiServices(services)
        setBookings((current) => {
          const local = current.filter((booking) => booking.dbId === undefined)
          return [...mappedBookings, ...local]
        })
        setApiFree(
          new Map(
            summary.map((entry) => [
              entry.field_id,
              {
                states: entry.states ?? [],
                prices: entry.prices,
              },
            ]),
          ),
        )
        setApiUp(true)
        setApiConnecting(false)
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          onLogout()
          return
        }
        setApiUp(false)
        setApiConnecting(false)
        if (!(error instanceof ApiUnavailableError)) {
          pushToast('error', 'Live data unavailable', 'Using the sample pitch catalogue instead.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per authenticated user session
  }, [isLiveSession, session?.user.user_id])

  useEffect(() => {
    if (!apiUp || loadedAvailabilityDateRef.current === date) return
    let cancelled = false
    void (async () => {
      try {
        // Drop the previous day's counts so plates show loading, not stale numbers.
        setApiFree(new Map())
        await refreshAvailability(date)
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          onLogout()
          return
        }
        loadedAvailabilityDateRef.current = null
        setApiUp(false)
        pushToast('error', 'Live availability unavailable', 'Showing sample data for this date.')
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch when the date changes
  }, [apiUp, date])

  // Live slot grid for the open dialog
  useEffect(() => {
    if (!apiUp || !dialogPitch) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- cache reset for the closing dialog
      setDialogSlots(undefined)
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const availability = await fieldsApi.fieldAvailability(dialogPitch.id, date)
        if (cancelled) return
        setDialogSlots(
          availability.slots.map((slot) => ({
            start: slot.start.slice(0, 5),
            end: slot.end.slice(0, 5),
            state: slot.state,
            price: slot.price_per_hour,
            ...(slot.reason ? { reason: slot.reason } : {}),
          })),
        )
      } catch {
        if (!cancelled) setDialogSlots(null)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [apiUp, dialogPitch, date, slotsReload])

  const nowHour = nowHourIn(APP_TIME_ZONE)
  const dates = useMemo(() => bookingDates(today), [today])
  const offlineActivePitches = useMemo(
    () => offlineFields.filter((field) => field.status === 'ACTIVE').map(offlineFieldToPitch),
    [offlineFields],
  )
  const activePitches = liveFields.length > 0 ? livePitches : offlineActivePitches
  const allAdminFields = apiUp && liveFields.length > 0 ? liveFields : offlineFields

  // When every court shares the same venue address (BK-88 Arena), show it once in the page header.
  const sharedVenue = useMemo(() => {
    if (activePitches.length === 0) return null
    const first = activePitches[0]
    return activePitches.every((pitch) => pitch.address === first.address) ? first : null
  }, [activePitches])

  const resolvedOfflineWalkIns = useMemo(
    () =>
      offlineWalkIns.map((row) => {
        const statusOverride = sampleOverrides[`${row.booking_date}:${row.booking_id}`]
        return statusOverride ? { ...row, status: statusOverride } : row
      }),
    [offlineWalkIns, sampleOverrides],
  )

  const offlineBookingsWithWalkIns = useMemo(
    () => [...bookings, ...walkInRowsToBlockingBookings(resolvedOfflineWalkIns)],
    [bookings, resolvedOfflineWalkIns],
  )

  // In live mode only server counts are shown; until they arrive a pitch has
  // no entry and its plate shows a loading state instead of mock numbers.
  const availability = useMemo<Map<number, DayAvailability>>(() => {
    if (apiUp || apiConnecting) return apiFree
    return new Map<number, DayAvailability>(
      activePitches.map((pitch) => {
        const slots = getSlotStates(
          pitch,
          date,
          offlineBookingsWithWalkIns,
          nowHour,
          sampleTakenSlots(pitch, date, today),
          offlineMaintenance,
        )
        return [
          pitch.id,
          {
            states: slots.map((slot) => slot.state),
            ...(offlineCustomPricingIds.has(pitch.id)
              ? { prices: evaluateOfflineSlotPrices(pitch, date, offlinePricing[pitch.id]) }
              : {}),
          },
        ]
      }),
    )
  }, [
    apiUp,
    apiConnecting,
    apiFree,
    activePitches,
    date,
    offlineBookingsWithWalkIns,
    nowHour,
    today,
    offlineMaintenance,
    offlineCustomPricingIds,
    offlinePricing,
  ])

  const formatCounts = useMemo(() => {
    const counts: Record<PitchType | 'all', number> = {
      all: activePitches.length,
      '5-a-side': 0,
      '7-a-side': 0,
      '11-a-side': 0,
    }
    for (const pitch of activePitches) counts[pitch.type] += 1
    return counts
  }, [activePitches])

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: activePitches.length,
      available: 0,
      evening: 0,
      booked: 0,
    }
    for (const pitch of activePitches) {
      const entry = availability.get(pitch.id)
      const day = summarizeDay(pitch, entry?.states ?? [])
      if (day.freeHours > 0) counts.available += 1
      else counts.booked += 1
      if (day.eveningFreeHours > 0) counts.evening += 1
    }
    return counts
  }, [activePitches, availability])

  const search = location.trim().toLowerCase()
  const visiblePitches = useMemo(() => {
    const rateFor = (pitch: Pitch) =>
      summarizeDayRates(pitch, availability.get(pitch.id)?.prices).standardRate

    const filtered = activePitches.filter((pitch) => {
      const entry = availability.get(pitch.id)
      const day = summarizeDay(pitch, entry?.states ?? [])
      return (
        (search === '' ||
          `${pitch.name} ${pitch.type} ${pitch.surface} ${pitch.amenities.join(' ')} ${pitch.address} ${pitch.district}`
            .toLowerCase()
            .includes(search)) &&
        (type === 'all' || pitch.type === type) &&
        priceRanges[priceRange](rateFor(pitch)) &&
        (status === 'all' ||
          (status === 'available' && day.freeHours > 0) ||
          (status === 'evening' && day.eveningFreeHours > 0) ||
          (status === 'booked' && day.freeHours === 0))
      )
    })

    return [...filtered].sort((a, b) => {
      if (sort === 'price-asc') return rateFor(a) - rateFor(b)
      if (sort === 'price-desc') return rateFor(b) - rateFor(a)
      // Numeric, so Court 10 comes after Court 9.
      return a.name.localeCompare(b.name, 'vi', { numeric: true })
    })
  }, [search, type, priceRange, status, sort, availability, activePitches])

  const total = activePitches.length
  const hasFilters =
    location !== '' || type !== 'all' || priceRange !== 'all' || status !== 'all'

  const resetFilters = () => {
    setLocation('')
    setType('all')
    setPriceRange('all')
    setStatus('all')
    setSort('court')
  }

  const confirmBooking = (
    pitch: Pitch,
    start: string,
    durationHours: number,
    extras: BookingExtra[],
    payment: BookingPayment,
  ) => {
    if (!apiUp && token && token !== 'demo') {
      setDialogError('Live booking is unavailable. Try again when the server is reachable.')
      return
    }
    // ----- live path: transactional create via the API -----
    if (apiUp && token && token !== 'demo') {
      setDialogBusy(true)
      setDialogError(null)
      void (async () => {
        let created
        try {
          created = await bookingsApi.create(token, {
            field_id: pitch.id,
            booking_date: date,
            start_time: start,
            duration_minutes: Math.round(durationHours * 60),
          })
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            setDialogBusy(false)
            onLogout()
            return
          }
          setDialogError(bookingErrorMessage(error))
          // The grid the user chose from is stale: reload it and the plate counts.
          setSlotsReload((count) => count + 1)
          void refreshAvailability(date).catch(() => undefined)
          setDialogBusy(false)
          return
        }

        let latest = created
        let depositAmount = 0
        const warnings: string[] = []
        for (const extra of extras) {
          try {
            latest = await bookingsApi.addService(
              token,
              created.booking_id,
              extra.serviceId,
              extra.quantity,
            )
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
              setDialogBusy(false)
              onLogout()
              return
            }
            const name =
              apiServices?.find((item) => item.id === extra.serviceId)?.name ?? 'Extra service'
            warnings.push(
              `${name}: ${error instanceof Error ? error.message : 'could not be added'}`,
            )
          }
        }
        if (payment.deposit) {
          try {
            const createdDeposit = await paymentsApi.record(token, {
              booking_id: created.booking_id,
              payment_type: 'DEPOSIT',
              payment_method: payment.method,
              ...(session?.user.role !== 'CUSTOMER'
                ? { amount: Math.round(created.pitch_amount * DEPOSIT_SHARE) }
                : {}),
            })
            depositAmount = createdDeposit.amount
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) {
              setDialogBusy(false)
              onLogout()
              return
            }
            warnings.push(
              `Deposit: ${error instanceof Error ? error.message : 'could not be requested'}`,
            )
          }
        }
        const postCreateWarning = warnings.length > 0 ? warnings.join(' · ') : null

        await Promise.all([
          refreshBookings(),
          refreshAvailability(date),
          ...(extras.length > 0 ? [refreshServices()] : []),
        ]).catch(() => undefined)
        setIssued({
          serial: `BK-${latest.booking_id}`,
          start: start.slice(0, 5),
          durationHours,
          total: latest.total_amount,
          status: latest.status,
          ...(depositAmount > 0 ? { depositAmount } : {}),
          ...(postCreateWarning ? { warning: postCreateWarning } : {}),
        })
        if (postCreateWarning) {
          pushToast(
            'error',
            `Booking BK-${latest.booking_id} was created`,
            `${postCreateWarning}. Retry from My bookings.`,
          )
        }
        setDialogBusy(false)
      })()
      return
    }

    // ----- offline demo path: priced exactly like the dialog's quote -----
    const quote = priceWindow(
      getSlotStates(
        pitch,
        date,
        offlineBookingsWithWalkIns,
        nowHour,
        sampleTakenSlots(pitch, date, today),
        offlineMaintenance,
      ),
      start,
      durationHours,
    )
    if (!quote) {
      setDialogError('That time is no longer free (booked or under maintenance). Pick another start time.')
      return
    }
    const endTime = quote.slots[quote.slots.length - 1].end
    const price = quote.total

    // Sequential serials like the database's, starting after BK-1000.
    const lastSerial = Math.max(
      1000,
      ...bookings.map((item) => Number(item.id.slice(3))).filter(Number.isFinite),
    )
    const nextSerial = lastSerial + 1
    let nextCatalogue = offlineServices
    let attachedLines: ApiBookingLineService[] = []
    const offlineWarnings: string[] = []
    for (const extra of extras) {
      try {
        const applied = applyOfflineAddService(
          nextCatalogue,
          {
            booking_id: nextSerial,
            status: 'PENDING',
            pitch_amount: price,
            services: attachedLines,
          },
          extra.serviceId,
          extra.quantity,
        )
        nextCatalogue = applied.catalogue
        attachedLines = applied.services
      } catch (error) {
        offlineWarnings.push(error instanceof Error ? error.message : 'Extra service failed')
      }
    }
    const serviceTotal = attachedLines.reduce((sum, line) => sum + line.subtotal, 0)
    const grandTotal = price + serviceTotal
    const depositAmount = payment.deposit ? Math.round(price * DEPOSIT_SHARE) : 0
    const booking: Booking = {
      id: `BK-${nextSerial}`,
      pitchId: pitch.id,
      pitchName: pitch.name,
      address: pitch.address,
      lat: pitch.lat,
      lng: pitch.lng,
      date,
      startTime: start,
      endTime,
      durationHours,
      pricePerHour: pitch.pricePerHour,
      pitchAmount: price,
      total: grandTotal,
      paidAmount: 0,
      ...(depositAmount > 0
        ? { pendingDepositAmount: depositAmount, pendingDepositMethod: payment.method }
        : {}),
      ...(attachedLines.length > 0
        ? { services: apiLineServicesToBookingServices(attachedLines) }
        : {}),
      // Like the API: a new booking waits for the desk to confirm it.
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    }

    if (nextCatalogue !== offlineServices) setOfflineServices(nextCatalogue)
    setBookings((current) => [...current, booking])
    if (attachedLines.length > 0) {
      setSampleServiceOverrides((current) => ({
        ...current,
        [`${date}:${nextSerial}`]: attachedLines,
      }))
    }
    setSamplePaymentOverrides((current) => ({
      ...current,
      [`${date}:${nextSerial}`]:
        depositAmount > 0
          ? [
              {
                id: nextSerial * 100 + 1,
                booking_id: nextSerial,
                amount: depositAmount,
                payment_type: 'DEPOSIT',
                payment_method: payment.method,
                payment_status: 'PENDING',
                paid_at: null,
              },
            ]
          : [],
    }))
    setIssued({
      serial: booking.id,
      start,
      durationHours,
      total: grandTotal,
      status: 'PENDING',
      ...(depositAmount > 0 ? { depositAmount } : {}),
      ...(offlineWarnings.length > 0 ? { warning: offlineWarnings.join(' · ') } : {}),
    })
  }

  const cancelBooking = (booking: Booking) => {
    if (booking.dbId && token && token !== 'demo') {
      const bookingDbId = booking.dbId
      void (async () => {
        try {
          await bookingsApi.updateStatus(token, bookingDbId, 'CANCELLED')
          await Promise.all([refreshBookings(), refreshAvailability(date), refreshServices()])
          pushToast(
            'info',
            'Booking cancelled',
            `${booking.pitchName} · ${formatRelativeDate(booking.date)} at ${booking.startTime}`,
          )
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            onLogout()
            return
          }
          pushToast(
            'error',
            'Could not cancel',
            error instanceof Error ? error.message : 'Database error',
          )
        }
      })()
      return
    }
    if (booking.status === 'CANCELLED') return
    const numericId = bookingNumericId(booking)
    if (booking.services && booking.services.length > 0) {
      setOfflineServices((current) => restoreOfflineServiceStock(current, booking.services))
    }
    setBookings((current) =>
      current.map((item) =>
        item.id === booking.id
          ? {
              ...item,
              status: 'CANCELLED',
              pendingDepositAmount: undefined,
              pendingDepositMethod: null,
            }
          : item,
      ),
    )
    if (numericId !== null) {
      const paymentKey = `${booking.date}:${numericId}`
      setSamplePaymentOverrides((current) =>
        current[paymentKey]
          ? { ...current, [paymentKey]: failPendingPayments(current[paymentKey]) }
          : current,
      )
    }
    pushToast(
      'info',
      'Booking cancelled',
      `${booking.pitchName} · ${formatRelativeDate(booking.date)} at ${booking.startTime}`,
    )
  }

  const liveBookings = bookings.filter(
    (booking) => booking.status !== 'CANCELLED' && booking.status !== 'NO_SHOW',
  ).length
  const bookingCount = liveBookings ? ` (${liveBookings})` : ''
  // One tab list feeds both the desktop and the mobile nav, so they never drift.
  const tabs: { value: DashboardTab; label: string; short: string }[] = [
    {
      value: 'pitches',
      label: 'Find a pitch',
      short: 'Pitches',
    },
    {
      value: 'bookings',
      label: `My bookings${bookingCount}`,
      short: `Bookings${bookingCount}`,
    },
    ...(isAdmin
      ? [
          {
            value: 'admin' as const,
            label: 'Admin & revenue',
            short: 'Admin',
          },
        ]
      : []),
  ]

  // The bar under the header answers one question per tab: what is free, when do I play, when are we open.
  // Open to extras means pending or confirmed and not over yet, which is what "upcoming" means here.
  const nextMatch = bookings
    .filter((item) => canCustomerAddBookingServices(item, today, nowHour))
    .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))[0]
  const guideText =
    tab === 'pitches'
      ? availability.size === 0
        ? 'Checking free times…'
        : `${statusCounts.available} of ${activePitches.length} courts have free time`
      : tab === 'bookings'
        ? nextMatch
          ? `Next match: ${formatRelativeDate(nextMatch.date)}, ${nextMatch.startTime} · ${nextMatch.pitchName.replace('BK-88 Arena – ', '')}`
          : 'No upcoming matches'
        : 'Open daily 06:00–23:00'

  const sampleSchedule = useMemo(() => {
    const baseRows = sampleAdminBookings(
      activePitches,
      bookings,
      adminDate,
      nowHour,
      today,
      offlineWalkIns,
    ).map((row) => {
      const key = `${row.booking_date}:${row.booking_id}`
      const statusOverride = sampleOverrides[key]
      const withStatus = statusOverride ? { ...row, status: statusOverride } : row
      return syncApiBookingWithServices(withStatus, sampleServiceOverrides[key])
    })
    const seeded = seedSamplePayments(baseRows)
    const paymentsByBooking: Record<number, ApiPayment[]> = {}
    for (const row of baseRows) {
      const key = `${row.booking_date}:${row.booking_id}`
      paymentsByBooking[row.booking_id] =
        samplePaymentOverrides[key] ?? seeded[row.booking_id] ?? []
    }
    const rows = baseRows.map((row) =>
      syncApiBookingWithPayments(row, paymentsByBooking[row.booking_id]),
    )
    return { rows, paymentsByBooking }
  }, [
    activePitches,
    bookings,
    offlineWalkIns,
    adminDate,
    nowHour,
    today,
    sampleOverrides,
    sampleServiceOverrides,
    samplePaymentOverrides,
  ])

  const catalogue = apiUp ? (apiServices ?? []) : offlineServices
  const activeServices = catalogue.filter((service) => service.isActive)
  const saveService: SaveService = async (...args) => {
    if (apiUp && token && token !== 'demo') {
      const saved = args[0] === null
        ? await servicesApi.create(token, args[1])
        : await servicesApi.update(token, args[0], args[1])
      setApiServices((current) => {
        const items = current ?? []
        return items.some((item) => item.id === saved.id)
          ? items.map((item) => item.id === saved.id ? saved : item)
          : [...items, saved]
      })
      return
    }
    setOfflineServices(updateOfflineCatalogue(offlineServices, args[0], args[1]))
  }

  const addSampleService = (row: ApiBooking, serviceId: number, quantity: number) => {
    const applied = applyOfflineAddService(offlineServices, row, serviceId, quantity)
    const key = `${row.booking_date}:${row.booking_id}`
    setOfflineServices(applied.catalogue)
    setSampleServiceOverrides((current) => ({ ...current, [key]: applied.services }))
    setBookings((current) =>
      current.map((item) =>
        item.id === `BK-${row.booking_id}`
          ? syncBookingWithServices(item, applied.services)
          : item,
      ),
    )
  }

  const recordSamplePayment = (
    row: ApiBooking,
    input: {
      payment_type: PaymentType
      amount?: number
      payment_method?: PaymentMethod
    },
  ) => {
    const existing = sampleSchedule.paymentsByBooking[row.booking_id] ?? []
    const { payments: nextPayments } = applyOfflinePayment(
      existing,
      row,
      input,
      session?.user.role ?? 'ADMIN',
    )
    const key = `${row.booking_date}:${row.booking_id}`
    setSamplePaymentOverrides((current) => ({ ...current, [key]: nextPayments }))
    setBookings((current) =>
      current.map((item) =>
        item.id === `BK-${row.booking_id}` ? syncBookingWithPayments(item, nextPayments) : item,
      ),
    )
  }

  const addServiceFromMyBookings = async (
    booking: Booking,
    serviceId: number,
    quantity: number,
  ) => {
    if (booking.dbId !== undefined && apiUp && token && token !== 'demo') {
      try {
        await bookingsApi.addService(token, booking.dbId, serviceId, quantity)
        await Promise.all([refreshBookings(), refreshServices()])
        const serviceName =
          apiServices?.find((item) => item.id === serviceId)?.name ?? 'Service'
        pushToast('success', 'Extra added', `${quantity}× ${serviceName} added to ${booking.id}`)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          onLogout()
          return
        }
        void refreshServices().catch(() => undefined)
        throw error
      }
      return
    }

    const numericId = bookingNumericId(booking)
    if (numericId === null) throw new Error('Invalid booking reference.')
    if (!canCustomerAddBookingServices(booking, today, nowHour)) {
      throw new Error('This match has ended; services can no longer be added')
    }
    const key = `${booking.date}:${numericId}`
    const existingLines: ApiBookingLineService[] =
      sampleServiceOverrides[key] ??
      (booking.services ?? []).map((line, index) => ({
        id: numericId * 100 + index + 1,
        service_id: line.serviceId ?? index + 1,
        name: line.name,
        unit: line.unit ?? 'ITEM',
        is_consumable_snapshot: line.isConsumableSnapshot,
        quantity: line.quantity,
        unit_price: line.unitPrice ?? Math.round(line.subtotal / Math.max(line.quantity, 1)),
        subtotal: line.subtotal,
      }))
    const applied = applyOfflineAddService(
      offlineServices,
      {
        booking_id: numericId,
        status: booking.status ?? 'PENDING',
        pitch_amount: bookingPitchAmount(booking),
        services: existingLines,
      },
      serviceId,
      quantity,
    )
    setOfflineServices(applied.catalogue)
    setSampleServiceOverrides((current) => ({ ...current, [key]: applied.services }))
    setBookings((current) =>
      current.map((item) =>
        item.id === booking.id ? syncBookingWithServices(item, applied.services) : item,
      ),
    )
    const serviceName =
      offlineServices.find((item) => item.id === serviceId)?.name ?? 'Service'
    pushToast('success', 'Extra added', `${quantity}× ${serviceName} added to ${booking.id}`)
  }

  const requestDepositFromMyBookings = async (booking: Booking, method: PaymentMethod) => {
    if (booking.dbId !== undefined && apiUp && token && token !== 'demo') {
      try {
        await paymentsApi.record(token, {
          booking_id: booking.dbId,
          payment_type: 'DEPOSIT',
          payment_method: method,
          ...(session?.user.role !== 'CUSTOMER'
            ? { amount: expectedDepositAmount(booking) }
            : {}),
        })
        await refreshBookings()
        pushToast(
          'success',
          session?.user.role === 'CUSTOMER' ? 'Deposit request sent' : 'Deposit recorded',
          `${booking.id} · ${booking.pitchName}`,
        )
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          onLogout()
          return
        }
        throw error
      }
      return
    }

    const numericId = bookingNumericId(booking)
    if (numericId === null) throw new Error('Invalid booking reference.')
    if (!canCustomerAddBookingServices(booking, today, nowHour)) {
      throw new Error('This match has ended; services can no longer be added')
    }
    const key = `${booking.date}:${numericId}`
    const existingPayments = samplePaymentOverrides[key] ?? []
    const { payments: nextPayments } = applyOfflinePayment(
      existingPayments,
      {
        booking_id: numericId,
        status: booking.status ?? 'PENDING',
        pitch_amount: bookingPitchAmount(booking),
        total_amount: booking.total,
      },
      { payment_type: 'DEPOSIT', payment_method: method },
      // Offline demo acts as a customer request so the desk confirmation flow can be exercised.
      'CUSTOMER',
    )
    setSamplePaymentOverrides((current) => ({ ...current, [key]: nextPayments }))
    setBookings((current) =>
      current.map((item) =>
        item.id === booking.id ? syncBookingWithPayments(item, nextPayments) : item,
      ),
    )
    pushToast('success', 'Deposit request sent', `${booking.id} · awaiting desk verification`)
  }

  const createSampleMaintenance = (input: {
    field_id: number
    start_datetime: string
    end_datetime: string
    description: string | null
    cost: number
  }) => {
    const pitch = activePitches.find((item) => item.id === input.field_id)
    if (!pitch) throw new Error('Pitch not found')
    const targetDate = input.start_datetime.slice(0, 10)
    const dayRows = sampleAdminBookings(
      activePitches,
      bookings,
      targetDate,
      nowHour,
      today,
      resolvedOfflineWalkIns,
    ).map((row) => {
      const override = sampleOverrides[`${row.booking_date}:${row.booking_id}`]
      return override ? { ...row, status: override } : row
    })
    const { windows } = applyOfflineCreateMaintenance(offlineMaintenance, dayRows, {
      ...input,
      field_name: pitch.name,
    })
    setOfflineMaintenance(windows)
    pushToast('success', 'Maintenance scheduled', `${pitch.name} · ${targetDate}`)
  }

  const createSampleWalkIn = (payload: ValidatedWalkInPayload): ApiBooking => {
    const pitch = activePitches.find((item) => item.id === payload.field_id)
    if (!pitch) throw new Error('Pitch not found')
    const created = applyOfflineCreateWalkIn({
      pitch,
      payload,
      bookings,
      existingWalkIns: resolvedOfflineWalkIns,
      nowHour,
      today,
      maintenanceWindows: offlineMaintenance,
    })
    setOfflineWalkIns((current) => [...current, created])
    setSamplePaymentOverrides((current) => ({
      ...current,
      [`${created.booking_date}:${created.booking_id}`]: [],
    }))
    pushToast(
      'success',
      'Walk-in booked',
      `BK-${created.booking_id} · ${created.user_name} on ${created.field_name}`,
    )
    return created
  }

  const deleteSampleMaintenance = (maintenanceId: number) => {
    setOfflineMaintenance((current) => applyOfflineDeleteMaintenance(current, maintenanceId))
    pushToast('info', 'Maintenance removed', 'Slots in that window are now bookable again.')
  }

  const createSampleField = (input: ApiFieldCreateInput): ApiField => {
    const result = applyOfflineCreateField(offlineFields, offlinePricing, input)
    setOfflineFields(result.fields)
    setOfflinePricing(result.pricingByField)
    pushToast('success', 'Court added', result.field.name)
    return result.field
  }

  const updateSampleField = (fieldId: number, input: ApiFieldUpdateInput): ApiField => {
    const result = applyOfflineUpdateField(
      offlineFields,
      offlinePricing,
      sampleSchedule.rows,
      fieldId,
      input,
      today,
      nowHour,
    )
    setOfflineFields(result.fields)
    setOfflinePricing(result.pricingByField)
    pushToast('success', 'Court updated', result.field.name)
    return result.field
  }

  const replaceSamplePricing = (
    fieldId: number,
    rules: ApiPriceRuleInput[],
  ): ApiPriceRule[] => {
    const result = applyOfflineReplacePricing(offlinePricing, fieldId, rules)
    setOfflinePricing(result.pricingByField)
    setOfflineCustomPricingIds((current) => new Set(current).add(fieldId))
    const name = offlineFields.find((item) => item.id === fieldId)?.name ?? 'Court'
    pushToast('success', 'Price table saved', name)
    return result.rules
  }

  const saveProfile = async (input: ApiProfileUpdateInput) => {
    if (!session) return
    if (apiUp && token && token !== 'demo') {
      setProfileBusy(true)
      try {
        const updated = await authApi.updateProfile(token, input)
        onUpdateUser?.(updated)
        pushToast('success', 'Profile updated', updated.full_name)
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          onLogout()
          return
        }
        throw error
      } finally {
        setProfileBusy(false)
      }
      return
    }
    const updated: AuthUser = {
      ...session.user,
      full_name: input.full_name ?? session.user.full_name,
      phone: input.phone !== undefined ? input.phone : session.user.phone,
      team_name: input.team_name !== undefined ? input.team_name : session.user.team_name,
    }
    onUpdateUser?.(updated)
    pushToast('success', 'Profile updated', updated.full_name)
  }

  const openTab = (value: DashboardTab) => {
    setTab(value)
    window.scrollTo(0, 0)
  }

  const surchargePct = Math.round(PRIME_SURCHARGE * 100)

  return (
    <div className="min-h-svh bg-canvas text-ink">
      <header className="border-b-2 border-ink bg-canvas sm:sticky sm:top-0 sm:z-20">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3.5 sm:gap-4 sm:px-6">
          <span className="shrink-0 whitespace-nowrap">
            <Logo />
          </span>
          <nav aria-label="Sections" className="hidden sm:block">
            <div className="flex items-center gap-6">
              {tabs.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-current={tab === value ? 'page' : undefined}
                  onClick={() => openTab(value)}
                  className={
                    tab === value
                      ? 'inline-flex min-h-9 items-center border-b-2 border-ink pb-0.5 text-sm font-semibold text-ink'
                      : 'inline-flex min-h-9 items-center border-b-2 border-transparent pb-0.5 text-sm font-medium text-ink-muted transition hover:text-ink'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            {session && (
              <>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label={`Edit profile for ${session.user.full_name}`}
                  className="hidden max-w-48 truncate rounded-[2px] px-2 py-1 text-right text-sm font-medium leading-tight text-ink transition hover:bg-surface-muted lg:block"
                >
                  <span className="block truncate">{session.user.full_name}</span>
                  <span className="block text-xs font-normal text-ink-muted">
                    {roleLabel[session.user.role] ?? session.user.role} · Profile
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label={`Edit profile for ${session.user.full_name}`}
                  className={`${buttonClass('secondary', 'sm')} lg:hidden`}
                >
                  Profile
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onLogout}
              className={buttonClass('secondary', 'sm')}
            >
              Sign out
            </button>
          </div>
        </div>
        <div className="border-t border-line">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-6 py-2 text-xs font-semibold uppercase tracking-[0.07em] text-ink-muted">
            <span className="truncate">{guideText}</span>
            {tab === 'pitches' && (
              <span className="hidden md:inline">
                {formatRelativeDate(date)} · Open 06:00–23:00
              </span>
            )}
            {!apiUp && <span>{apiConnecting ? 'Connecting…' : 'Demo mode · sample data'}</span>}
          </div>
        </div>
      </header>

      {/* On phones the header scrolls away and only the tabs stay in reach. */}
      <nav aria-label="Sections" className="sticky top-0 z-20 border-b border-line bg-canvas px-6 py-2 sm:hidden">
        <div className="flex gap-1 rounded-[2px] border border-line bg-surface-muted p-1">
          {tabs.map(({ value, short }) => (
            <button
              key={value}
              type="button"
              aria-current={tab === value ? 'page' : undefined}
              onClick={() => openTab(value)}
              className={
                tab === value
                  ? 'min-h-11 flex-1 rounded-[2px] bg-ink px-2 text-sm font-semibold text-white'
                  : 'min-h-11 flex-1 rounded-[2px] px-2 text-sm font-medium text-ink-muted'
              }
            >
              {short}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-6 py-5 sm:py-7">
        {tab === 'pitches' ? (
          <div className="lg:grid lg:grid-cols-[252px_1fr] lg:items-start lg:gap-8">
            <aside
              aria-label="Filters"
              className="mb-6 flex flex-col gap-5 border-b border-line pb-5 lg:sticky lg:top-28 lg:mb-0 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6"
            >
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:gap-5">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <label htmlFor="play-date" className="field-label flex items-center gap-1.5">
                    <CalendarIcon className="size-3.5 text-ink-muted" />
                    Play on
                  </label>
                  <Select
                    id="play-date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                  >
                    {dates.map((value) => (
                      <option key={value} value={value}>
                        {formatRelativeDate(value)}
                      </option>
                    ))}
                  </Select>
                </div>

                <label htmlFor="pitches-search" className="flex min-w-0 flex-col gap-1.5">
                  <span className="field-label">Search</span>
                  <div className="relative">
                    <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                    <input
                      id="pitches-search"
                      name="search"
                      type="search"
                      value={location}
                      onChange={(event) => setLocation(event.target.value)}
                      placeholder="Court, surface or amenity"
                      className={`${fieldClass} pl-9 text-ellipsis`}
                    />
                  </div>
                </label>
              </div>

              <div className="flex flex-col gap-1.5">
                <span id="format-label" className="field-label">
                  Pitch format
                </span>
                <div
                  role="group"
                  aria-labelledby="format-label"
                  className="grid grid-cols-4 gap-1 lg:flex lg:flex-col lg:gap-0"
                >
                  {(['all', '5-a-side', '7-a-side', '11-a-side'] as const).map((option) => {
                    const active = type === option
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setType(option)}
                        className={`flex h-11 min-w-0 items-center justify-center rounded-[2px] px-1 text-xs font-semibold transition sm:px-2 sm:text-sm lg:h-9 lg:justify-between lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:px-0.5 ${
                          active
                            ? 'bg-ink text-white lg:border-b-2 lg:border-ink lg:bg-transparent lg:font-bold lg:text-ink'
                            : 'border border-line bg-surface font-medium text-ink-muted hover:border-ink/40 hover:text-ink lg:border-b lg:border-line lg:hover:border-ink/40'
                        }`}
                      >
                        <span className="whitespace-nowrap">
                          {option === 'all' ? 'All' : option}
                        </span>
                        <span
                          className={`hidden text-xs tabular-nums lg:inline ${active ? 'font-bold text-ink' : 'text-ink-muted'}`}
                        >
                          {formatCounts[option]}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                type="button"
                aria-expanded={moreFilters}
                aria-controls="more-filters"
                onClick={() => setMoreFilters((open) => !open)}
                className={`${buttonClass('link')} self-start lg:hidden`}
              >
                {moreFilters ? 'Fewer filters' : 'More filters: rate, free time, sort'}
              </button>

              <div
                id="more-filters"
                className={`${moreFilters ? 'flex' : 'hidden'} flex-col gap-5 lg:flex`}
              >
                <div className="flex flex-col gap-1.5">
                  <span id="free-time-label" className="field-label">
                    Free time
                  </span>
                  <div
                    role="group"
                    aria-labelledby="free-time-label"
                    className="grid grid-cols-2 gap-1 lg:flex lg:flex-col lg:gap-0"
                  >
                    {(['all', 'available', 'evening', 'booked'] as const).map((option) => {
                      const active = status === option
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setStatus(option)}
                          className={`flex h-11 items-center justify-between rounded-[2px] px-2.5 text-sm transition lg:h-9 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:px-0.5 ${
                            active
                              ? 'bg-ink font-semibold text-white lg:border-b-2 lg:border-ink lg:bg-transparent lg:font-bold lg:text-ink'
                              : 'border border-line bg-surface text-ink-muted hover:border-ink/40 hover:text-ink lg:border-b lg:border-line lg:hover:border-ink/40'
                          }`}
                        >
                          <span className="truncate">{freeTimeLabels[option]}</span>
                          <span
                            className={`ml-2 text-xs tabular-nums ${active ? 'text-white/80 lg:font-bold lg:text-ink' : 'text-ink-muted'}`}
                          >
                            {statusCounts[option]}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span id="rate-label" className="field-label">
                    Rate
                  </span>
                  <div
                    role="group"
                    aria-labelledby="rate-label"
                    className="grid grid-cols-2 gap-1 lg:flex lg:flex-col lg:gap-0"
                  >
                    {(['all', 'low', 'mid', 'high'] as const).map((option) => {
                      const active = priceRange === option
                      return (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setPriceRange(option)}
                          className={`flex h-11 items-center rounded-[2px] px-2.5 text-left text-sm transition lg:h-9 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:bg-transparent lg:px-0.5 ${
                            active
                              ? 'bg-ink font-semibold text-white lg:border-b-2 lg:border-ink lg:bg-transparent lg:font-bold lg:text-ink'
                              : 'border border-line bg-surface text-ink-muted hover:border-ink/40 hover:text-ink lg:border-b lg:border-line lg:hover:border-ink/40'
                          }`}
                        >
                          <span className="truncate">{rateLabels[option]}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <label htmlFor="pitches-sort" className="flex flex-col gap-1.5">
                  <span className="field-label">Sort</span>
                  <Select
                    id="pitches-sort"
                    name="sort"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortOption)}
                  >
                    {(Object.keys(sortLabels) as SortOption[]).map((option) => (
                      <option key={option} value={option}>
                        {sortLabels[option]}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`${buttonClass('link')} self-start`}
                >
                  Reset filters
                </button>
              )}
            </aside>

            <section aria-labelledby="pitches-heading" className="min-w-0">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-b border-line pb-3.5">
                <div className="min-w-0">
                  <h1 id="pitches-heading" className="font-display text-3xl text-ink sm:text-4xl">
                    Find a pitch
                  </h1>
                  {sharedVenue && (
                    <MapLink
                      location={{
                        name: 'BK-88 Arena',
                        address: sharedVenue.address,
                        lat: sharedVenue.lat,
                        lng: sharedVenue.lng,
                      }}
                      className="-mb-1.5 mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted transition hover:text-brand-strong hover:underline sm:mb-0 sm:min-h-0"
                    >
                      <PinIcon className="size-3.5 shrink-0" />
                      <span>{sharedVenue.address}</span>
                    </MapLink>
                  )}
                </div>
                <p aria-live="polite" className="text-sm text-ink-muted">
                  Showing <span className="font-semibold text-ink">{visiblePitches.length}</span> of{' '}
                  {total} pitches · {formatRelativeDate(date).toLowerCase()}
                </p>
              </div>

              <div className="mt-3">
                <DayLegend
                  days={visiblePitches.flatMap((pitch) => {
                    const states = availability.get(pitch.id)?.states
                    return states ? [{ starts: buildSlots(pitch), states }] : []
                  })}
                />
              </div>

              {visiblePitches.length === 0 ? (
                <div className="mt-5">
                  <EmptyState
                    icon={<SearchIcon className="size-6" />}
                    title="No pitches match these filters"
                    description="Try widening the price range, picking another date, or clearing the search."
                    action={
                      <button
                        type="button"
                        onClick={resetFilters}
                        className={buttonClass('secondary', 'md')}
                      >
                        Clear filters
                      </button>
                    }
                  />
                </div>
              ) : (
                <ul className="mt-5 grid gap-5 xl:grid-cols-2">
                  {visiblePitches.map((pitch) => {
                    const entry = availability.get(pitch.id)
                    return (
                      <li key={pitch.id} className="flex min-w-0">
                        <PitchCard
                          pitch={pitch}
                          states={entry?.states ?? []}
                          prices={entry?.prices}
                          showAddress={!sharedVenue}
                          loading={(apiUp || apiConnecting) && !entry}
                          onBook={openBooking}
                        />
                      </li>
                    )
                  })}
                </ul>
              )}

              <p className="mt-6 text-xs text-ink-muted">
                Showing availability for {formatRelativeDate(date)}.{' '}
                {apiUp
                  ? `Prime time from ${PRIME_START_HOUR}:00 and weekends carry venue rates shown on each court.`
                  : `Prime time from ${PRIME_START_HOUR}:00 carries a ${surchargePct}% surcharge.`}{' '}
                Start on any quarter hour and play for 1 to 3 hours.
              </p>
            </section>
          </div>
        ) : (
          <>
            <div
              className={`flex flex-wrap items-end justify-between gap-4 border-b border-line pb-3.5 ${
                tab === 'bookings' ? 'max-w-4xl' : ''
              }`}
            >
              <h1 className="font-display text-3xl text-ink sm:text-4xl">
                {tab === 'admin' ? 'Admin & revenue' : 'My bookings'}
              </h1>
              {tab === 'admin' && (
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarIcon className="size-4 text-ink-muted" />
                  <label htmlFor="admin-play-date" className="field-label">
                    Day
                  </label>
                  <input
                    id="admin-play-date"
                    name="adminDate"
                    type="date"
                    value={adminDate}
                    onChange={(event) => {
                      if (event.target.value) setAdminDate(event.target.value)
                    }}
                    className="h-11 rounded-[2px] border border-line-strong bg-surface px-3 text-sm tabular-nums text-ink transition focus-visible:border-ink sm:h-10"
                  />
                  {adminDate !== today && (
                    <button
                      type="button"
                      onClick={() => setAdminDate(today)}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Today
                    </button>
                  )}
                </div>
              )}
            </div>

            {tab === 'admin' ? (
              <section className="mt-6" aria-labelledby="admin-heading">
                <h2 id="admin-heading" className="sr-only">
                  Admin & revenue
                </h2>
                {apiUp && token && token !== 'demo' ? (
                  <AdminDashboard
                    token={token}
                    role={session?.user.role ?? 'CUSTOMER'}
                    date={adminDate}
                    pitches={activePitches}
                    allFields={allAdminFields}
                    services={activeServices}
                    onSelectDate={setAdminDate}
                    onNotify={pushToast}
                    onFieldsChanged={() => {
                      void (async () => {
                        const updatedPitches = await refreshFields()
                        await Promise.all([
                          refreshBookings(updatedPitches),
                          refreshAvailability(date),
                        ])
                      })().catch(() => undefined)
                    }}
                    onStatusChanged={() => {
                      void Promise.all([
                        refreshBookings(),
                        refreshAvailability(date),
                        refreshServices(),
                      ]).catch(() => undefined)
                    }}
                    onUnauthorized={onLogout}
                  />
                ) : (
                  <AdminDashboard
                    token={null}
                    role={session?.user.role ?? 'CUSTOMER'}
                    date={adminDate}
                    pitches={activePitches}
                    allFields={allAdminFields}
                    services={activeServices}
                    onSelectDate={setAdminDate}
                    sample={{
                      rows: sampleSchedule.rows,
                      bookings,
                      walkIns: resolvedOfflineWalkIns,
                      paymentsByBooking: sampleSchedule.paymentsByBooking,
                      maintenance: offlineMaintenance,
                      pricingByField: offlinePricing,
                      onCreateField: createSampleField,
                      onUpdateField: updateSampleField,
                      onReplacePricing: replaceSamplePricing,
                      onCreateWalkIn: createSampleWalkIn,
                      onCreateMaintenance: createSampleMaintenance,
                      onDeleteMaintenance: deleteSampleMaintenance,
                      onAddService: addSampleService,
                      onStatusChange: (bookingId, nextStatus) => {
                        const targetRow = sampleSchedule.rows.find(
                          (row) => row.booking_id === bookingId,
                        )
                        const key = `${targetRow?.booking_date ?? adminDate}:${bookingId}`
                        if (!targetRow || targetRow.status === nextStatus) return
                        setSampleOverrides((current) => ({ ...current, [key]: nextStatus }))
                        if (['CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(nextStatus)) {
                          setOfflineServices((current) =>
                            restoreOfflineServiceStock(current, targetRow.services, nextStatus),
                          )
                        }
                        if (nextStatus === 'CANCELLED' || nextStatus === 'NO_SHOW') {
                          const existing = sampleSchedule.paymentsByBooking[bookingId]
                          if (existing) {
                            const updatedPayments = failPendingPayments(existing)
                            setSamplePaymentOverrides((current) => ({
                              ...current,
                              [key]: updatedPayments,
                            }))
                            setBookings((current) =>
                              current.map((item) =>
                                item.id === `BK-${bookingId}`
                                  ? syncBookingWithPayments(
                                      { ...item, status: nextStatus },
                                      updatedPayments,
                                    )
                                  : item,
                              ),
                            )
                            return
                          }
                        }
                        setBookings((current) =>
                          current.map((item) =>
                            item.id === `BK-${bookingId}` ? { ...item, status: nextStatus } : item,
                          ),
                        )
                      },
                      onRecordPayment: recordSamplePayment,
                      buildReport: (rows, days) =>
                        samplePeriodReport(rows, activePitches, adminDate, days),
                    }}
                  />
                )}
                {isAdmin && <ServicesManagementPanel services={catalogue} onSave={saveService} />}
              </section>
            ) : (
              <section className="mt-6" aria-labelledby="bookings-heading">
                <h2 id="bookings-heading" className="sr-only">
                  My bookings
                </h2>
                <MyBookings
                  bookings={bookings}
                  onCancel={cancelBooking}
                  onBrowse={() => openTab('pitches')}
                  token={apiUp && token && token !== 'demo' ? token : null}
                  services={activeServices}
                  offlinePayments={sampleSchedule.paymentsByBooking}
                  customerName={session?.user.full_name}
                  customerPhone={session?.user.phone ?? null}
                  onAddService={addServiceFromMyBookings}
                  onRequestDeposit={requestDepositFromMyBookings}
                  onUnauthorized={onLogout}
                />
              </section>
            )}
          </>
        )}
      </main>

      <BookingDialog
        key={`${dialogPitch?.id ?? 'none'}-${date}-${dialogInitialStart ?? ''}`}
        pitch={dialogPitch}
        date={date}
        bookings={offlineBookingsWithWalkIns}
        nowHour={nowHour}
        initialStart={dialogInitialStart}
        onClearError={() => setDialogError(null)}
        live={apiUp}
        liveSlots={dialogSlots}
        maintenanceWindows={offlineMaintenance}
        onRetrySlots={() => {
          setDialogSlots(undefined)
          setSlotsReload((count) => count + 1)
        }}
        services={activeServices}
        submitting={dialogBusy}
        apiError={dialogError}
        issued={issued}
        onViewBookings={() => {
          setDialogPitch(null)
          setDialogInitialStart(null)
          setIssued(null)
          openTab('bookings')
        }}
        onClose={() => {
          setDialogPitch(null)
          setDialogInitialStart(null)
          setDialogError(null)
          setIssued(null)
        }}
        onConfirm={confirmBooking}
      />

      {profileOpen && session && (
        <ProfileModal
          user={session.user}
          live={apiUp}
          submitting={profileBusy}
          onSave={saveProfile}
          onClose={() => setProfileOpen(false)}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export default Dashboard
