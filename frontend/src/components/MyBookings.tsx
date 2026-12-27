import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ApiError,
  bookingsApi,
  paymentsApi,
  type ApiInvoice,
  type ApiPayment,
  type ApiServiceItem,
} from '../lib/api'
import { APP_TIME_ZONE, canCancelBooking } from '../lib/booking'
import {
  availableServicesForBooking,
  canCustomerAddBookingServices,
  canRequestDeposit,
  expectedDepositAmount,
} from '../lib/bookingEdits'
import {
  formatCurrency,
  formatDate,
  formatDuration,
  formatTimeRange,
  nowHourIn,
  toDecimalHours,
  todayISOIn,
} from '../lib/format'
import { buildOfflineInvoiceFromBooking } from '../lib/invoice'
import {
  DEPOSIT_SHARE,
  PAYMENT_METHOD_OPTIONS,
  bookingNumericId,
  computeBalanceDue,
  describeBookingPayment,
} from '../lib/payments'
import type { Booking, PaymentMethod } from '../lib/types'
import { AddServiceForm } from './AddServiceForm'
import { InvoiceModal } from './InvoiceModal'
import { PaymentHistoryList } from './PaymentHistoryList'
import { EmptyState } from './ui/Badge'
import { BookingPlate, PlateField } from './ui/BookingPlate'
import { Field, Select } from './ui/Field'
import { AlertIcon, CalendarIcon, SearchIcon } from './ui/Icons'
import { MapLink } from './MapLink'
import { buttonClass } from './ui/button'
import { StatStrip } from './ui/StatStrip'
import { StatusMark } from './ui/StatusMark'

type MyBookingsProps = {
  bookings: Booking[]
  onCancel: (booking: Booking) => void
  onBrowse: () => void
  /** Live API token (null when running in offline demo mode). */
  token?: string | null
  /** Active add-on service catalogue (live API or offline sample stock). */
  services?: readonly ApiServiceItem[]
  /** Offline demo payment records keyed by numeric booking id. */
  offlinePayments?: Record<number, ApiPayment[]>
  /** Customer contact info shown on offline invoices (live mode fetches from the API). */
  customerName?: string
  customerPhone?: string | null
  /** Add an extra service to a PENDING or CONFIRMED booking. */
  onAddService?: (booking: Booking, serviceId: number, quantity: number) => Promise<void>
  /** Send or retry a 30% deposit request for an unpaid PENDING or CONFIRMED booking. */
  onRequestDeposit?: (booking: Booking, method: PaymentMethod) => Promise<void>
  /** Live mode: called when the API rejects the token with 401. */
  onUnauthorized?: () => void
}

type Sort = 'soonest' | 'latest' | 'price'

// Below this many bookings, search and sort are clutter, not help.
const TOOLS_FROM = 4

const isVoid = (booking: Booking) =>
  booking.status === 'CANCELLED' || booking.status === 'NO_SHOW'

const paymentToneClass = {
  pending: 'text-prime-ink',
  paid: 'text-brand-strong',
  partial: 'text-ink',
  unpaid: 'text-ink',
} as const

function bookingPaymentSummary(booking: Booking) {
  if (booking.paidAmount === undefined && !booking.pendingDepositAmount) return null
  return describeBookingPayment({
    bookingStatus: booking.status ?? 'CONFIRMED',
    totalAmount: booking.total,
    paidAmount: booking.paidAmount ?? 0,
    pendingDepositAmount: booking.pendingDepositAmount,
  })
}

export function MyBookings({
  bookings,
  onCancel,
  onBrowse,
  token = null,
  services = [],
  offlinePayments,
  customerName = 'Demo player',
  customerPhone = null,
  onAddService,
  onRequestDeposit,
  onUnauthorized,
}: MyBookingsProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('soonest')
  const [pendingCancel, setPendingCancel] = useState<string | null>(null)
  const [expandedPayments, setExpandedPayments] = useState<Record<string, boolean>>({})
  const [livePayments, setLivePayments] = useState<Record<number, ApiPayment[]>>({})
  const [loadingPayments, setLoadingPayments] = useState<Record<number, boolean>>({})
  const [paymentErrors, setPaymentErrors] = useState<Record<number, string | null>>({})

  // Post-booking edit panels (Add extras / Request deposit) keyed by booking.id
  const [openExtrasId, setOpenExtrasId] = useState<string | null>(null)
  const [extrasBusyId, setExtrasBusyId] = useState<string | null>(null)
  const [extrasError, setExtrasError] = useState<Record<string, string | null>>({})
  const [openDepositId, setOpenDepositId] = useState<string | null>(null)
  const [depositMethods, setDepositMethods] = useState<Record<string, PaymentMethod>>({})
  const [depositBusyId, setDepositBusyId] = useState<string | null>(null)
  const [depositError, setDepositError] = useState<Record<string, string | null>>({})

  // Printable invoice modal state
  const [invoiceBookingId, setInvoiceBookingId] = useState<string | null>(null)
  const [liveInvoice, setLiveInvoice] = useState<{ dbId: number; data: ApiInvoice } | null>(null)
  const [invoiceLoading, setInvoiceLoading] = useState(false)
  const [invoiceError, setInvoiceError] = useState<string | null>(null)
  const invoiceRequestSeq = useRef(0)

  // Focus targets for the cancel flow, so keyboard users never drop to <body>.
  const [returnFocusId, setReturnFocusId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const browseRef = useRef<HTMLButtonElement>(null)
  const upcomingHeadingRef = useRef<HTMLHeadingElement>(null)
  const cancelledIdRef = useRef<string | null>(null)
  const [cancelledOne, setCancelledOne] = useState(false)

  const fetchBookingPayments = useCallback(
    async (dbId: number) => {
      if (!token) return
      setLoadingPayments((current) => ({ ...current, [dbId]: true }))
      setPaymentErrors((current) => ({ ...current, [dbId]: null }))
      try {
        const items = await paymentsApi.listForBooking(token, dbId)
        setLivePayments((current) => ({ ...current, [dbId]: items }))
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401) {
          onUnauthorized?.()
          return
        }
        setPaymentErrors((current) => ({
          ...current,
          [dbId]: cause instanceof Error ? cause.message : 'Could not load payment history.',
        }))
      } finally {
        setLoadingPayments((current) => ({ ...current, [dbId]: false }))
      }
    },
    [token, onUnauthorized],
  )

  const togglePaymentHistory = (booking: Booking) => {
    const willOpen = !expandedPayments[booking.id]
    setExpandedPayments((current) => ({ ...current, [booking.id]: willOpen }))
    if (willOpen && token && booking.dbId !== undefined) {
      void fetchBookingPayments(booking.dbId)
    }
  }

  const fetchBookingInvoice = useCallback(
    async (dbId: number) => {
      if (!token) return
      const seq = ++invoiceRequestSeq.current
      setInvoiceLoading(true)
      setInvoiceError(null)
      try {
        const data = await bookingsApi.invoice(token, dbId)
        if (invoiceRequestSeq.current !== seq) return
        setLiveInvoice({ dbId, data })
      } catch (cause) {
        if (invoiceRequestSeq.current !== seq) return
        if (cause instanceof ApiError && cause.status === 401) {
          onUnauthorized?.()
          return
        }
        setInvoiceError(cause instanceof Error ? cause.message : 'Could not load invoice.')
      } finally {
        if (invoiceRequestSeq.current === seq) setInvoiceLoading(false)
      }
    },
    [token, onUnauthorized],
  )

  const openInvoice = (booking: Booking) => {
    setInvoiceBookingId(booking.id)
    setInvoiceError(null)
    if (token && booking.dbId !== undefined) {
      void fetchBookingInvoice(booking.dbId)
    }
  }

  const closeInvoice = () => {
    invoiceRequestSeq.current += 1
    setInvoiceBookingId(null)
    setInvoiceError(null)
    setInvoiceLoading(false)
  }

  const handleAddService = async (
    booking: Booking,
    serviceId: number,
    quantity: number,
  ): Promise<boolean> => {
    if (!onAddService || extrasBusyId !== null) return false
    setExtrasBusyId(booking.id)
    setExtrasError((current) => ({ ...current, [booking.id]: null }))
    try {
      await onAddService(booking, serviceId, quantity)
      return true
    } catch (cause) {
      setExtrasError((current) => ({
        ...current,
        [booking.id]: cause instanceof Error ? cause.message : 'Could not add service.',
      }))
      return false
    } finally {
      setExtrasBusyId(null)
    }
  }

  const handleRequestDeposit = async (booking: Booking) => {
    if (!onRequestDeposit || depositBusyId !== null) return
    const method = depositMethods[booking.id] ?? 'BANK_TRANSFER'
    setDepositBusyId(booking.id)
    setDepositError((current) => ({ ...current, [booking.id]: null }))
    try {
      await onRequestDeposit(booking, method)
      setOpenDepositId((current) => (current === booking.id ? null : current))
      if (expandedPayments[booking.id] && token && booking.dbId !== undefined) {
        void fetchBookingPayments(booking.dbId)
      }
    } catch (cause) {
      setDepositError((current) => ({
        ...current,
        [booking.id]:
          cause instanceof Error ? cause.message : 'Could not send deposit request.',
      }))
    } finally {
      setDepositBusyId(null)
    }
  }

  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000))
  useEffect(() => {
    const timer = window.setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const now = new Date(minute * 60_000)
  const today = todayISOIn(APP_TIME_ZONE, now)
  const nowHour = nowHourIn(APP_TIME_ZONE, now)
  const isOver = (booking: Booking) =>
    booking.status === 'COMPLETED' ||
    booking.date < today ||
    (booking.date === today && toDecimalHours(booking.endTime) <= nowHour)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = bookings.filter(
      (booking) =>
        needle === '' ||
        `${booking.pitchName} ${booking.address} ${booking.date} ${formatDate(booking.date)} ${booking.id}`
          .toLowerCase()
          .includes(needle),
    )
    return [...filtered].sort((a, b) => {
      if (sort === 'price') return b.total - a.total
      const aKey = `${a.date} ${a.startTime}`
      const bKey = `${b.date} ${b.startTime}`
      return sort === 'soonest' ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey)
    })
  }, [bookings, query, sort])

  const upcoming = visible.filter((booking) => !isVoid(booking) && !isOver(booking))
  const history = visible.filter((booking) => isVoid(booking) || isOver(booking))
  const active = bookings.filter((booking) => !isVoid(booking) && !isOver(booking))
  const kept = bookings.filter((booking) => !isVoid(booking))
  const upcomingHours = active.reduce((sum, booking) => sum + booking.durationHours, 0)
  const totalSpend = kept.reduce((sum, booking) => sum + booking.total, 0)

  const selectedInvoiceBooking = useMemo(
    () =>
      invoiceBookingId === null
        ? null
        : bookings.find((item) => item.id === invoiceBookingId) ?? null,
    [bookings, invoiceBookingId],
  )

  const selectedInvoice = useMemo<ApiInvoice | null>(() => {
    if (!selectedInvoiceBooking) return null
    if (token && selectedInvoiceBooking.dbId !== undefined) {
      return liveInvoice?.dbId === selectedInvoiceBooking.dbId ? liveInvoice.data : null
    }
    const numericId = bookingNumericId(selectedInvoiceBooking)
    const payments = numericId !== null ? (offlinePayments?.[numericId] ?? []) : []
    return buildOfflineInvoiceFromBooking(
      selectedInvoiceBooking,
      payments,
      customerName,
      customerPhone,
    )
  }, [selectedInvoiceBooking, token, liveInvoice, offlinePayments, customerName, customerPhone])

  // Move focus only after the cancelled booking leaves the Upcoming list (including async live cancels).
  useEffect(() => {
    const cancelledId = cancelledIdRef.current
    if (!cancelledId) return
    if (upcoming.some((item) => item.id === cancelledId)) return
    cancelledIdRef.current = null
    ;(searchRef.current ?? browseRef.current ?? upcomingHeadingRef.current)?.focus()
  }, [upcoming, bookings.length])

  if (bookings.length === 0) {
    return (
      <div className="max-w-4xl">
        <EmptyState
          icon={<CalendarIcon className="size-6" />}
          title="No bookings yet"
          description="Pick a pitch and a time. Every booking is recorded here with its database serial."
          action={
            <button
              type="button"
              onClick={onBrowse}
              autoFocus={cancelledOne}
              className={buttonClass('primary', 'md')}
            >
              Browse pitches
            </button>
          }
        />
      </div>
    )
  }

  const renderPlate = (booking: Booking) => {
    const confirming = pendingCancel === booking.id
    const voided = isVoid(booking)
    const over = isOver(booking)
    const payment = bookingPaymentSummary(booking)
    const historyOpen = Boolean(expandedPayments[booking.id])
    const numericId = bookingNumericId(booking)
    const isLiveBooking = Boolean(token && booking.dbId !== undefined)
    const historyItems = isLiveBooking
      ? livePayments[booking.dbId!]
      : numericId !== null
        ? (offlinePayments?.[numericId] ?? [])
        : []
    const historyLoading = isLiveBooking && Boolean(loadingPayments[booking.dbId!])
    const historyError = isLiveBooking ? (paymentErrors[booking.dbId!] ?? null) : null
    const paidAmount = booking.paidAmount ?? 0
    const balanceDue = isVoid(booking) ? 0 : computeBalanceDue(booking.total, paidAmount)
    const addableServices = availableServicesForBooking(services, booking.services)
    const canEditExtras =
      Boolean(onAddService) &&
      canCustomerAddBookingServices(booking, today, nowHour) &&
      services.length > 0
    const extrasOpen = openExtrasId === booking.id && canEditExtras
    const showExtrasToggle = canEditExtras && (addableServices.length > 0 || extrasOpen)
    const showDepositToggle =
      Boolean(onRequestDeposit) && canRequestDeposit(booking, historyItems)
    const depositOpen = openDepositId === booking.id && showDepositToggle
    const depositAmount = expectedDepositAmount(booking)
    const depositMethod = depositMethods[booking.id] ?? 'BANK_TRANSFER'
    const [weekday, ...dayMonth] = formatDate(booking.date).split(' ')
    return (
      <li key={booking.id}>
        <BookingPlate
          struck={voided}
          shoulder={
            <div className="flex items-end justify-between gap-3 sm:block">
              <div>
                <p className="field-label">{weekday}</p>
                <p className="font-display text-2xl text-ink">{dayMonth.join(' ')}</p>
                <p className="mt-2 field-label">Time</p>
                <p
                  className={`text-base font-bold tabular-nums text-ink ${voided ? 'line-through decoration-danger/70' : ''}`}
                >
                  {formatTimeRange(booking.startTime, booking.durationHours)}
                </p>
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted sm:mt-3">
                {booking.id}
              </p>
            </div>
          }
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p
                className={`truncate font-display text-xl text-ink ${voided ? 'line-through decoration-danger/70' : ''}`}
              >
                {booking.pitchName}
              </p>
              {booking.address && (
                <MapLink
                  location={{
                    name: booking.pitchName,
                    address: booking.address,
                    lat: booking.lat,
                    lng: booking.lng,
                  }}
                  className="-my-2 mt-0.5 flex min-h-11 items-center truncate text-sm text-ink-muted transition hover:text-brand-strong hover:underline sm:my-0 sm:min-h-0"
                >
                  <span className="truncate">{booking.address}</span>
                </MapLink>
              )}
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <PlateField label="Duration">{formatDuration(booking.durationHours)}</PlateField>
                <PlateField label="Status">
                  <StatusMark
                    status={booking.status ?? (over ? 'COMPLETED' : 'CONFIRMED')}
                  />
                </PlateField>
                <PlateField label="Total">{formatCurrency(booking.total)}</PlateField>
                {payment && (
                  <PlateField label="Payment">
                    <span className={paymentToneClass[payment.tone]}>{payment.label}</span>
                  </PlateField>
                )}
                {booking.services && booking.services.length > 0 && (
                  <PlateField label="Extras">
                    {booking.services.map((item) => `${item.quantity}× ${item.name}`).join(' · ')}
                  </PlateField>
                )}
              </dl>
            </div>

            {canCancelBooking(booking, today, nowHour) && (
              <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                {confirming ? (
                  <>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        cancelledIdRef.current = booking.id
                        setExpandedPayments((current) => ({ ...current, [booking.id]: false }))
                        setOpenExtrasId((current) => (current === booking.id ? null : current))
                        setOpenDepositId((current) => (current === booking.id ? null : current))
                        onCancel(booking)
                        setPendingCancel(null)
                        setCancelledOne(true)
                      }}
                      className={buttonClass('danger', 'sm')}
                    >
                      Yes, cancel it
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingCancel(null)
                        setReturnFocusId(booking.id)
                      }}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    autoFocus={returnFocusId === booking.id}
                    onClick={() => {
                      setReturnFocusId(null)
                      setPendingCancel(booking.id)
                    }}
                    className={`${buttonClass('secondary', 'sm')} hover:border-danger/50 hover:text-danger focus-visible:outline-danger`}
                  >
                    Cancel booking
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-3 border-t border-line pt-2.5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <button
                type="button"
                aria-expanded={historyOpen}
                aria-controls={`payment-history-${booking.id}`}
                onClick={() => togglePaymentHistory(booking)}
                className={buttonClass('link')}
              >
                {historyOpen ? 'Hide payment history' : 'Payment history'}
              </button>

              <button
                type="button"
                onClick={() => openInvoice(booking)}
                aria-label={`View invoice for ${booking.id}`}
                className={buttonClass('link')}
              >
                Invoice
              </button>

              {showExtrasToggle && (
                <button
                  type="button"
                  aria-expanded={extrasOpen}
                  aria-controls={`add-extras-${booking.id}`}
                  onClick={() => {
                    setOpenExtrasId((current) => (current === booking.id ? null : booking.id))
                    setOpenDepositId((current) => (current === booking.id ? null : current))
                    setExtrasError((current) => ({ ...current, [booking.id]: null }))
                  }}
                  className={buttonClass('link')}
                >
                  {extrasOpen ? 'Close extras' : 'Add extras'}
                </button>
              )}

              {showDepositToggle && (
                <button
                  type="button"
                  aria-expanded={depositOpen}
                  aria-controls={`request-deposit-${booking.id}`}
                  onClick={() => {
                    setOpenDepositId((current) => (current === booking.id ? null : booking.id))
                    setOpenExtrasId((current) => (current === booking.id ? null : current))
                    setDepositError((current) => ({ ...current, [booking.id]: null }))
                  }}
                  className={buttonClass('link')}
                >
                  {depositOpen ? 'Close deposit' : 'Request deposit'}
                </button>
              )}
            </div>

            {extrasOpen && (
              <div
                id={`add-extras-${booking.id}`}
                className="mt-2.5 rounded-[2px] border border-line bg-plate-tint p-3.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="field-label">Add matchday extra</h3>
                  {addableServices.length > 0 && addableServices.length < services.length && (
                    <span className="text-xs text-ink-muted">
                      Services already on this booking are hidden
                    </span>
                  )}
                </div>
                <div className="mt-2.5">
                  <AddServiceForm
                    idPrefix={`customer-extras-${booking.id}`}
                    availableServices={addableServices}
                    submitting={extrasBusyId === booking.id}
                    error={extrasError[booking.id] ?? null}
                    onSubmit={(serviceId, quantity) =>
                      handleAddService(booking, serviceId, quantity)
                    }
                    onCancel={() => setOpenExtrasId(null)}
                  />
                </div>
              </div>
            )}

            {depositOpen && (
              <form
                id={`request-deposit-${booking.id}`}
                noValidate
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleRequestDeposit(booking)
                }}
                className="mt-2.5 flex flex-col gap-3 rounded-[2px] border border-line bg-plate-tint p-3.5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="field-label">Request deposit</h3>
                  <span className="text-sm font-semibold tabular-nums text-ink">
                    {formatCurrency(depositAmount)}
                  </span>
                </div>
                <p className="text-xs text-ink-muted">
                  {Math.round(DEPOSIT_SHARE * 100)}% of the pitch fee. Your request stays pending
                  until the desk verifies receipt.
                </p>

                <Field label="Payment method" htmlFor={`deposit-method-${booking.id}`}>
                  <Select
                    id={`deposit-method-${booking.id}`}
                    name={`depositMethod-${booking.id}`}
                    value={depositMethod}
                    disabled={depositBusyId === booking.id}
                    onChange={(event) =>
                      setDepositMethods((current) => ({
                        ...current,
                        [booking.id]: event.target.value as PaymentMethod,
                      }))
                    }
                    className="sm:max-w-xs"
                  >
                    {PAYMENT_METHOD_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>

                {depositError[booking.id] && (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2 text-sm font-medium text-danger"
                  >
                    <AlertIcon className="mt-0.5 size-4 shrink-0" />
                    {depositError[booking.id]}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={depositBusyId === booking.id}
                    onClick={() => setOpenDepositId(null)}
                    className={buttonClass('secondary', 'sm')}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={depositBusyId === booking.id}
                    className={buttonClass('primary', 'sm')}
                  >
                    {depositBusyId === booking.id ? 'Sending…' : 'Send deposit request'}
                  </button>
                </div>
              </form>
            )}

            {historyOpen && (
              <div
                id={`payment-history-${booking.id}`}
                className="mt-2.5 rounded-[2px] border border-line bg-plate-tint p-3.5"
              >
                <dl className="grid grid-cols-2 gap-3 border-b border-line pb-2.5 text-xs tabular-nums sm:grid-cols-3">
                  <div className="min-w-0">
                    <dt className="field-label">Total</dt>
                    <dd className="mt-0.5 font-semibold text-ink">
                      {formatCurrency(booking.total)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="field-label">Paid</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{formatCurrency(paidAmount)}</dd>
                  </div>
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <dt className="field-label">Remaining</dt>
                    <dd className="mt-0.5 font-semibold text-ink">{formatCurrency(balanceDue)}</dd>
                  </div>
                </dl>
                <div className="mt-2.5">
                  <PaymentHistoryList
                    payments={historyItems}
                    loading={historyLoading}
                    error={historyError}
                    onRetry={() => {
                      if (booking.dbId !== undefined) void fetchBookingPayments(booking.dbId)
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </BookingPlate>
      </li>
    )
  }

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <StatStrip
        className="grid-cols-2 sm:grid-cols-3"
        items={[
          { label: 'Upcoming', value: active.length, hint: active.length === 1 ? 'booking' : 'bookings' },
          { label: 'Hours ahead', value: formatDuration(upcomingHours), hint: 'on the pitch' },
          { label: 'Total spend', value: formatCurrency(totalSpend), hint: 'committed · excl. cancelled', wide: true },
        ]}
      />

      {bookings.length >= TOOLS_FROM && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label htmlFor="bookings-search" className="flex flex-1 flex-col gap-1.5">
            <span className="field-label">Search</span>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
              <input
                ref={searchRef}
                id="bookings-search"
                name="bookingsSearch"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Pitch, date or serial"
                className="h-11 w-full rounded-[2px] border border-line-strong bg-surface pl-9 pr-3 text-sm text-ink transition placeholder:text-ink-muted/90 focus-visible:border-ink sm:h-10"
              />
            </div>
          </label>
          <label htmlFor="bookings-sort" className="flex flex-col gap-1.5">
            <span className="field-label">Sort</span>
            <Select
              id="bookings-sort"
              name="bookingsSort"
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="sm:w-44"
            >
              <option value="soonest">Soonest first</option>
              <option value="latest">Latest first</option>
              <option value="price">Highest price</option>
            </Select>
          </label>
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="size-6" />}
          title="No bookings match your search"
          description="Try a pitch name, a date like “20 Dec”, or a serial."
        />
      ) : (
        <>
          <section aria-labelledby="upcoming-heading">
            <h2
              id="upcoming-heading"
              ref={upcomingHeadingRef}
              tabIndex={-1}
              className="font-display text-2xl text-ink"
            >
              Upcoming
            </h2>
            {upcoming.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-3">{upcoming.map(renderPlate)}</ul>
            ) : (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
                Nothing booked ahead.
                <button
                  ref={browseRef}
                  type="button"
                  onClick={onBrowse}
                  className={buttonClass('link')}
                >
                  Browse pitches
                </button>
              </p>
            )}
          </section>

          {history.length > 0 && (
            <section aria-labelledby="history-heading">
              <h2 id="history-heading" className="font-display text-2xl text-ink-muted">
                Played & cancelled
              </h2>
              <ul className="mt-3 flex flex-col gap-3">{history.map(renderPlate)}</ul>
            </section>
          )}
        </>
      )}

      <InvoiceModal
        open={selectedInvoiceBooking !== null}
        invoice={selectedInvoice}
        loading={
          Boolean(token && selectedInvoiceBooking?.dbId !== undefined) && invoiceLoading
        }
        error={token && selectedInvoiceBooking?.dbId !== undefined ? invoiceError : null}
        onRetry={
          selectedInvoiceBooking?.dbId !== undefined
            ? () => void fetchBookingInvoice(selectedInvoiceBooking.dbId!)
            : undefined
        }
        onClose={closeInvoice}
      />
    </div>
  )
}
