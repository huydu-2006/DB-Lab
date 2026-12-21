import { useCallback, useEffect, useMemo, useState } from 'react'
import Logo from '../Logo'
import { AdminDashboard } from '../components/AdminDashboard'
import { BookingDialog } from '../components/BookingDialog'
import type { BookingExtra, BookingPayment, IssuedTicket } from '../components/BookingDialog'
import { MyBookings } from '../components/MyBookings'
import { PitchCard } from '../components/PitchCard'
import { EmptyState } from '../components/ui/Badge'
import { Select } from '../components/ui/Field'
import { buttonClass } from '../components/ui/button'
import {
  ApiError,
  ApiUnavailableError,
  apiBookingToBooking,
  apiFieldToPitch,
  bookingsApi,
  fieldsApi,
  paymentsApi,
  servicesApi,
  type ApiServiceItem,
  type AuthSession,
} from '../lib/api'
import { CalendarIcon, SearchIcon } from '../components/ui/Icons'
import { ToastStack } from '../components/ui/Toast'
import type { ToastMessage, ToastTone } from '../components/ui/Toast'
import {
  APP_TIME_ZONE,
  PRIME_START_HOUR,
  PRIME_SURCHARGE,
  bookingDates,
  getSlotStates,
  priceRanges,
  priceWindow,
  sampleTakenSlots,
  summarizeDay,
  type DayAvailability,
} from '../lib/booking'
import { pitches } from '../lib/data'
import { sampleAdminBookings, sampleReport } from '../lib/sampleAdmin'
import {
  addDays,
  formatDuration,
  formatRelativeDate,
  nowHourIn,
  toDecimalHours,
  todayISOIn,
} from '../lib/format'
import type {
  Booking,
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
    return 'Another team just took part of that time. The stadium database blocked the overlap, so nothing was booked. Pick another start time.'
  }
  if (error instanceof ApiError && error.status === 422) {
    return 'That time is not on the 30-minute grid. Pick a start time from the list.'
  }
  return error instanceof Error ? error.message : 'Could not create the booking.'
}

const sortLabels: Record<SortOption, string> = {
  recommended: 'Bookable first',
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
  booked: 'Fully booked',
}

let toastId = 0

type DashboardTab = 'pitches' | 'bookings' | 'admin'

const roleLabel: Record<string, string> = { CUSTOMER: 'Customer', STAFF: 'Staff', ADMIN: 'Manager' }

function Dashboard({ onLogout, session }: { onLogout: () => void; session: AuthSession | null }) {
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
  const [sort, setSort] = useState<SortOption>('recommended')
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

  // Live API state (falls back to the mock data.ts catalogue when offline)
  const [livePitches, setLivePitches] = useState<Pitch[]>([])
  const [apiUp, setApiUp] = useState(false)
  const [apiFree, setApiFree] = useState<Map<number, DayAvailability>>(new Map())
  const [dialogSlots, setDialogSlots] = useState<
    { start: string; end: string; state: 'free' | 'taken' | 'past'; price: number }[] | null | undefined
  >(undefined)
  const [apiServices, setApiServices] = useState<ApiServiceItem[] | null>(null)
  const [slotsReload, setSlotsReload] = useState(0)
  const [dialogBusy, setDialogBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | null>(null)
  // A confirmed booking: the dialog turns into its recorded plate until closed.
  const [issued, setIssued] = useState<IssuedTicket | null>(null)
  // Offline demo: keep staff desk status changes across tab/date switches.
  const [sampleOverrides, setSampleOverrides] = useState<Record<number, string>>({})

  const token = session?.token
  const isAdminLike = session?.user.role === 'STAFF' || session?.user.role === 'ADMIN'

  const refreshBookings = async (knownPitches = livePitches) => {
    if (!token || token === 'demo') return
    const list = await bookingsApi.mine(token)
    const addressByField = new Map(knownPitches.map((pitch) => [pitch.id, pitch.address]))
    const mapped = list.map((item) =>
      apiBookingToBooking(item, addressByField.get(item.field_id) ?? ''),
    )
    setBookings((current) => {
      const local = current.filter((booking) => booking.dbId === undefined)
      return [...mapped, ...local]
    })
  }

  const refreshAvailability = async (day: string) => {
    if (!token || token === 'demo') return
    const summary = await fieldsApi.availability(day)
    setApiFree(
      new Map(
        summary.map((entry) => [
          entry.field_id,
          { free: entry.free, total: entry.total, states: entry.states ?? [] },
        ]),
      ),
    )
  }

  useEffect(() => {
    if (!token || token === 'demo') return
    let cancelled = false
    void (async () => {
      try {
        const [fields, services] = await Promise.all([fieldsApi.list(), servicesApi.list()])
        if (cancelled) return
        const mappedPitches = fields.filter((f) => f.status === 'ACTIVE').map(apiFieldToPitch)
        setLivePitches(mappedPitches)
        setApiServices(services)
        setApiUp(true)
        await Promise.all([refreshBookings(mappedPitches), refreshAvailability(date)])
      } catch (error) {
        if (!cancelled && error instanceof ApiUnavailableError) {
          // backend offline — remain in mock mode (already the default state)
          setApiUp(false)
        } else if (!cancelled) {
          pushToast('error', 'Live data unavailable', 'Using the sample pitch catalogue instead.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  useEffect(() => {
    if (!apiUp) return
    let cancelled = false
    void (async () => {
      try {
        // Drop the previous day's counts so plates show loading, not stale numbers.
        setApiFree(new Map())
        await refreshAvailability(date)
      } catch {
        if (!cancelled) {
          setApiUp(false)
          pushToast('error', 'Live availability unavailable', 'Showing sample data for this date.')
        }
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
  const activePitches = livePitches.length > 0 ? livePitches : pitches

  // In live mode only server counts are shown; until they arrive a pitch has
  // no entry and its plate shows a loading state instead of mock numbers.
  const availability = useMemo(() => {
    if (apiUp) return apiFree
    return new Map(
      activePitches.map((pitch) => {
        const slots = getSlotStates(pitch, date, bookings, nowHour, sampleTakenSlots(pitch, date, today))
        return [
          pitch.id,
          {
            free: slots.filter((slot) => slot.state === 'free').length,
            total: slots.length,
            states: slots.map((slot) => slot.state),
          },
        ] as const
      }),
    )
  }, [apiUp, apiFree, activePitches, date, bookings, nowHour, today])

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
      const free = entry?.free ?? 0
      const evening = entry ? summarizeDay(pitch, entry.states).eveningFreeHours : 0
      if (free > 0) counts.available += 1
      else counts.booked += 1
      if (evening > 0) counts.evening += 1
    }
    return counts
  }, [activePitches, availability])

  const search = location.trim().toLowerCase()
  const visiblePitches = useMemo(() => {
    const filtered = activePitches.filter((pitch) => {
      const entry = availability.get(pitch.id)
      const free = entry?.free ?? 0
      const evening = entry ? summarizeDay(pitch, entry.states).eveningFreeHours : 0
      return (
        (search === '' ||
          `${pitch.name} ${pitch.address} ${pitch.district}`
            .toLowerCase()
            .includes(search)) &&
        (type === 'all' || pitch.type === type) &&
        priceRanges[priceRange](pitch.pricePerHour) &&
        (status === 'all' ||
          (status === 'available' && free > 0) ||
          (status === 'evening' && evening > 0) ||
          (status === 'booked' && free === 0))
      )
    })

    return [...filtered].sort((a, b) => {
      if (sort === 'price-asc') return a.pricePerHour - b.pricePerHour
      if (sort === 'price-desc') return b.pricePerHour - a.pricePerHour
      const aOpen = (availability.get(a.id)?.free ?? 0) > 0 ? 0 : 1
      const bOpen = (availability.get(b.id)?.free ?? 0) > 0 ? 0 : 1
      return aOpen - bOpen || a.pricePerHour - b.pricePerHour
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
    setSort('recommended')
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
          setDialogError(bookingErrorMessage(error))
          // The grid the user chose from is stale: reload it and the plate counts.
          setSlotsReload((count) => count + 1)
          void refreshAvailability(date).catch(() => undefined)
          setDialogBusy(false)
          return
        }

        let latest = created
        let postCreateWarning: string | null = null
        try {
          for (const extra of extras) {
            latest = await bookingsApi.addService(token, created.booking_id, extra.serviceId, extra.quantity)
          }
          if (payment.deposit) {
            await paymentsApi.record(token, {
              booking_id: created.booking_id,
              payment_type: 'DEPOSIT',
              payment_method: payment.method as 'CASH' | 'BANK_TRANSFER' | 'E_WALLET' | 'CARD',
            })
          }
        } catch (error) {
          postCreateWarning = error instanceof Error ? error.message : 'Extras or deposit failed.'
        }

        await Promise.all([refreshBookings(), refreshAvailability(date)]).catch(() => undefined)
        setIssued({
          serial: `BK-${latest.booking_id}`,
          start: start.slice(0, 5),
          durationHours,
          total: latest.total_amount,
          status: latest.status,
        })
        if (postCreateWarning) {
          pushToast(
            'error',
            `Booking BK-${latest.booking_id} was created`,
            `${postCreateWarning} Check My bookings to review extras or deposit.`,
          )
        }
        setDialogBusy(false)
      })()
      return
    }

    // ----- offline demo path: priced exactly like the dialog's quote -----
    const quote = priceWindow(
      getSlotStates(pitch, date, bookings, nowHour, sampleTakenSlots(pitch, date, today)),
      start,
      durationHours,
    )
    if (!quote) {
      setDialogError('That time is no longer free. Pick another start time.')
      return
    }
    const endTime = quote.slots[quote.slots.length - 1].end
    const price = quote.total

    // Sequential serials like the database's, starting after BK-1000.
    const lastSerial = Math.max(
      1000,
      ...bookings.map((item) => Number(item.id.slice(3))).filter(Number.isFinite),
    )
    const booking: Booking = {
      id: `BK-${lastSerial + 1}`,
      pitchId: pitch.id,
      pitchName: pitch.name,
      address: pitch.address,
      date,
      startTime: start,
      endTime,
      durationHours,
      pricePerHour: pitch.pricePerHour,
      total: price,
      // Like the API: a new booking waits for the desk to confirm it.
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    }

    setBookings((current) => [...current, booking])
    setIssued({ serial: booking.id, start, durationHours, total: price, status: 'PENDING' })
  }

  const cancelBooking = (booking: Booking) => {
    if (booking.dbId && token && token !== 'demo') {
      const bookingDbId = booking.dbId
      void (async () => {
        try {
          await bookingsApi.updateStatus(token, bookingDbId, 'CANCELLED')
          await Promise.all([refreshBookings(), refreshAvailability(date)])
          pushToast(
            'info',
            'Booking cancelled',
            `${booking.pitchName} · ${formatRelativeDate(booking.date)} at ${booking.startTime}`,
          )
        } catch (error) {
          pushToast(
            'error',
            'Could not cancel',
            error instanceof Error ? error.message : 'Database error',
          )
        }
      })()
      return
    }
    setBookings((current) =>
      current.map((item) =>
        item.id === booking.id ? { ...item, status: 'CANCELLED' } : item,
      ),
    )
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
    ...(isAdminLike
      ? [
          {
            value: 'admin' as const,
            label: 'Staff & revenue',
            short: 'Staff',
          },
        ]
      : []),
  ]

  // Running guide words in the monochrome head rule name the span in view without echoing the tab title.
  const bookingSerials = useMemo(
    () => bookings.map((item) => item.id).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [bookings],
  )
  const guideSpan =
    tab === 'pitches'
      ? visiblePitches.length === 0
        ? 'No matching pitches'
        : visiblePitches.length === 1
          ? visiblePitches[0].name
          : `${visiblePitches[0].name} — ${visiblePitches[visiblePitches.length - 1].name}`
      : tab === 'bookings'
        ? bookingSerials.length === 0
          ? 'No records yet'
          : bookingSerials.length === 1
            ? bookingSerials[0]
            : `${bookingSerials[0]} — ${bookingSerials[bookingSerials.length - 1]}`
        : 'Desk schedule · 06:00–23:00 (ICT)'

  const surchargePct = Math.round(PRIME_SURCHARGE * 100)

  return (
    <div className="min-h-svh bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b-2 border-ink bg-canvas">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <Logo />
          <nav aria-label="Sections" className="hidden sm:block">
            <div className="flex items-center gap-6">
              {tabs.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-current={tab === value ? 'page' : undefined}
                  onClick={() => setTab(value)}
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
          <div className="flex items-center gap-3">
            {session && (
              <span className="hidden max-w-48 truncate text-right text-sm font-medium leading-tight text-ink lg:block">
                {session.user.full_name}
                <span className="block text-xs font-normal text-ink-muted">
                  {roleLabel[session.user.role] ?? session.user.role}
                </span>
              </span>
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
            <span className="truncate">{guideSpan}</span>
            {tab === 'pitches' && (
              <span className="hidden md:inline">
                {formatRelativeDate(date)} · 06:00–23:00 (ICT)
              </span>
            )}
            <span className={apiUp ? 'text-ink' : 'text-ink-muted'}>
              {apiUp ? 'Live DB lock' : 'Offline demo · sample data'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-7">
        <nav aria-label="Sections" className="mb-6 sm:hidden">
          <div className="flex gap-1 rounded-[2px] border border-line bg-surface-muted p-1">
            {tabs.map(({ value, short }) => (
              <button
                key={value}
                type="button"
                aria-current={tab === value ? 'page' : undefined}
                onClick={() => setTab(value)}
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

        {tab === 'pitches' ? (
          <div className="lg:grid lg:grid-cols-[252px_1fr] lg:items-start lg:gap-8">
            <aside
              aria-label="Filters"
              className="mb-6 flex flex-col gap-5 border-b border-line pb-5 lg:sticky lg:top-28 lg:mb-0 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6"
            >
              <div className="flex flex-col gap-1.5">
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

              <label className="flex flex-col gap-1.5">
                <span className="field-label">Search</span>
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="search"
                    value={location}
                    onChange={(event) => setLocation(event.target.value)}
                    placeholder="Name or district"
                    className={`${fieldClass} pl-9`}
                  />
                </div>
              </label>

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

                <label className="flex flex-col gap-1.5">
                  <span className="field-label">Sort</span>
                  <Select value={sort} onChange={(event) => setSort(event.target.value as SortOption)}>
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

              <div className="hidden border-t border-line pt-4 lg:block">
                <p className="field-label">Plate legend</p>
                <ul className="mt-2.5 flex flex-col gap-2 text-xs text-ink-muted">
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-2.5 w-3.5 shrink-0 rounded-[1px] bg-brand" />
                    Standard open slot
                  </li>
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-2.5 w-3.5 shrink-0 rounded-[1px] bg-prime-strong" />
                    Prime {PRIME_START_HOUR}:00+ (+{surchargePct}%)
                  </li>
                  <li className="flex items-center gap-2">
                    <span aria-hidden="true" className="h-2.5 w-3.5 shrink-0 rounded-[1px] bg-ink" />
                    Booked / locked
                  </li>
                </ul>
              </div>
            </aside>

            <section aria-labelledby="pitches-heading" className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3.5">
                <h1 id="pitches-heading" className="font-display text-3xl text-ink sm:text-4xl">
                  Find a pitch
                </h1>
                <p aria-live="polite" className="text-sm text-ink-muted">
                  Showing <span className="font-semibold text-ink">{visiblePitches.length}</span> of{' '}
                  {total} pitches · {formatRelativeDate(date).toLowerCase()}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted lg:hidden">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-3 rounded-[1px] bg-brand" /> Free
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-3 rounded-[1px] bg-prime-strong" /> Prime {PRIME_START_HOUR}:00+
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-2.5 w-3 rounded-[1px] bg-ink" /> Booked
                </span>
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
                          loading={apiUp && !entry}
                          onBook={openBooking}
                        />
                      </li>
                    )
                  })}
                </ul>
              )}

              <p className="mt-6 text-xs text-ink-muted">
                Showing availability for {formatRelativeDate(date)}. Prime time from {PRIME_START_HOUR}:00 carries a{' '}
                {surchargePct}% surcharge. Slots are 30 minutes long; {formatDuration(0.5)} minimum booking.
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
                {tab === 'admin' ? 'Staff & revenue' : 'My bookings'}
              </h1>
              {tab === 'admin' && (
                <div className="flex items-center gap-2">
                  <CalendarIcon className="size-4 text-ink-muted" />
                  <label htmlFor="play-date" className="field-label">
                    Day
                  </label>
                  <Select
                    id="play-date"
                    value={adminDate}
                    onChange={(event) => setAdminDate(event.target.value)}
                    className="w-40"
                  >
                    {dates.map((value) => (
                      <option key={value} value={value}>
                        {formatRelativeDate(value)}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            {tab === 'admin' ? (
              <section className="mt-6" aria-labelledby="admin-heading">
                <h2 id="admin-heading" className="sr-only">
                  Staff & revenue
                </h2>
                {apiUp && token && token !== 'demo' ? (
                  <AdminDashboard token={token} role={session?.user.role ?? 'CUSTOMER'} date={adminDate} />
                ) : (
                  <AdminDashboard
                    // A new day gets a fresh sample schedule.
                    key={adminDate}
                    token={null}
                    role={session?.user.role ?? 'CUSTOMER'}
                    date={adminDate}
                    sample={{
                      rows: sampleAdminBookings(activePitches, bookings, adminDate, nowHour, today).map(
                        (row) =>
                          sampleOverrides[row.booking_id]
                            ? { ...row, status: sampleOverrides[row.booking_id] }
                            : row,
                      ),
                      onStatusChange: (bookingId, nextStatus) => {
                        setSampleOverrides((current) => ({ ...current, [bookingId]: nextStatus }))
                        setBookings((current) =>
                          current.map((item) =>
                            item.id === `BK-${bookingId}` ? { ...item, status: nextStatus } : item,
                          ),
                        )
                      },
                      buildReport: (rows) =>
                        sampleReport(
                          rows.filter((row) => row.booking_date === adminDate),
                          activePitches,
                          adminDate,
                        ),
                    }}
                  />
                )}
              </section>
            ) : (
              <section className="mt-6" aria-labelledby="bookings-heading">
                <h2 id="bookings-heading" className="sr-only">
                  My bookings
                </h2>
                <MyBookings
                  bookings={bookings}
                  onCancel={cancelBooking}
                  onBrowse={() => setTab('pitches')}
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
        bookings={bookings}
        nowHour={nowHour}
        initialStart={dialogInitialStart}
        live={apiUp}
        liveSlots={dialogSlots}
        onRetrySlots={() => {
          setDialogSlots(undefined)
          setSlotsReload((count) => count + 1)
        }}
        services={apiUp ? (apiServices ?? []) : undefined}
        submitting={dialogBusy}
        apiError={dialogError}
        issued={issued}
        onViewBookings={() => {
          setDialogPitch(null)
          setDialogInitialStart(null)
          setIssued(null)
          setTab('bookings')
        }}
        onClose={() => {
          setDialogPitch(null)
          setDialogInitialStart(null)
          setDialogError(null)
          setIssued(null)
        }}
        onConfirm={confirmBooking}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export default Dashboard
