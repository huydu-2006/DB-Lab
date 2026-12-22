import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  apiBookingToBooking,
  bookingsApi,
  paymentsApi,
  reportsApi,
  type ApiBooking,
  type ApiReport,
} from '../lib/api'
import {
  formatCurrency,
  formatDate,
  formatRelativeDate,
  formatTimeRange,
  nowHourIn,
  toDecimalHours,
  todayISOIn,
} from '../lib/format'
import { APP_TIME_ZONE } from '../lib/booking'
import { EmptyState } from './ui/Badge'
import { Select } from './ui/Field'
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'
import { StatStrip } from './ui/StatStrip'
import { CalendarIcon } from './ui/Icons'

type AdminDashboardProps = {
  /** API token; null runs the dashboard on offline sample data. */
  token: string | null
  role: string
  /** The "Day" date; the bookings table defaults to this day. */
  date: string
  /** Live mode: called after a booking status update so parent views stay in sync. */
  onStatusChanged?: () => void
  /** Live mode: called when the API rejects the token with 401. */
  onUnauthorized?: () => void
  sample?: {
    rows: ApiBooking[]
    buildReport: (rows: ApiBooking[]) => ApiReport
    onStatusChange?: (bookingId: number, status: string) => void
  }
}

const statusLabel: Record<string, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
  CANCELLED: 'Cancelled',
}

// The one action the desk most often takes next, shown as a button on the row.
const NEXT_STEP: Record<string, { status: string; label: string }> = {
  PENDING: { status: 'CONFIRMED', label: 'Confirm' },
  CONFIRMED: { status: 'COMPLETED', label: 'Mark played' },
}

// Statuses that end a booking for good: ask before applying them.
const FINAL = new Set(['CANCELLED', 'NO_SHOW'])

const DEPOSIT_METHOD_LABELS = {
  CASH: 'Cash',
  BANK_TRANSFER: 'Bank transfer',
  E_WALLET: 'E-wallet',
  CARD: 'Card',
}

function paymentNote(row: ApiBooking): string {
  if (row.pending_deposit_amount) {
    return `Deposit pending · ${formatCurrency(row.pending_deposit_amount)}`
  }
  if (row.paid_amount <= 0) return 'Unpaid'
  if (row.paid_amount >= row.total_amount) return 'Paid in full'
  return `Deposit ${formatCurrency(row.paid_amount)}`
}

/** Staff/Admin command centre: booking lifecycle + revenue analytics. */
export function AdminDashboard({
  token,
  role,
  date,
  onStatusChanged,
  onUnauthorized,
  sample,
}: AdminDashboardProps) {
  const [rows, setRows] = useState<ApiBooking[]>(sample?.rows ?? [])
  const [liveReport, setLiveReport] = useState<ApiReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [scope, setScope] = useState<'day' | 'all'>('day')
  const [onlyPending, setOnlyPending] = useState(false)
  const [confirming, setConfirming] = useState<{ id: number; status: string } | null>(null)

  const isAdmin = role === 'ADMIN'
  const today = todayISOIn(APP_TIME_ZONE)
  const nowHour = nowHourIn(APP_TIME_ZONE)
  // A game can only be marked played once its time is over.
  const nextStep = (row: ApiBooking) => {
    const ended =
      row.booking_date < today ||
      (row.booking_date === today && toDecimalHours(row.end_time.slice(0, 5)) <= nowHour)
    return row.status === 'CONFIRMED' && !ended ? undefined : NEXT_STEP[row.status]
  }
  const statusOptions = (row: ApiBooking) => {
    if (row.status === 'PENDING') return ['CONFIRMED', 'CANCELLED']
    if (row.status !== 'CONFIRMED') return []
    const started = row.booking_date < today ||
      (row.booking_date === today && toDecimalHours(row.start_time.slice(0, 5)) <= nowHour)
    return ['CANCELLED', ...(started ? ['NO_SHOW'] : []), ...(nextStep(row) ? ['COMPLETED'] : [])]
  }
  const isSample = token === null

  const load = useCallback(async () => {
    if (!token) return
    try {
      setRows(await bookingsApi.all(token))
      if (isAdmin) setLiveReport(await reportsApi.revenue(token, 30))
      setError(null)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      setError(cause instanceof Error ? cause.message : 'Could not load admin data')
    }
  }, [token, isAdmin, onUnauthorized])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount effect
    void load()
  }, [load])

  const report = useMemo(
    () => (sample ? sample.buildReport(rows) : liveReport),
    [sample, rows, liveReport],
  )

  const confirmDeposit = async (bookingId: number) => {
    if (!token || busyId !== null) return
    setBusyId(bookingId)
    setError(null)
    try {
      await paymentsApi.record(token, { booking_id: bookingId, payment_type: 'DEPOSIT' })
      await load()
      onStatusChanged?.()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      setError(cause instanceof Error ? cause.message : 'Could not confirm deposit')
    } finally {
      setBusyId(null)
    }
  }

  const depositAction = (row: ApiBooking) => {
    if (!token || !row.pending_deposit_amount || FINAL.has(row.status)) return null
    return (
      <div className="mt-1">
        {row.pending_deposit_method && (
          <span className="block text-xs text-ink-muted">
            {DEPOSIT_METHOD_LABELS[row.pending_deposit_method]}
          </span>
        )}
        <button
          type="button"
          className={`${buttonClass('secondary', 'sm')} mt-1 min-h-11 whitespace-nowrap md:min-h-8`}
          aria-label={`Confirm deposit for BK-${row.booking_id} after verifying receipt`}
          disabled={busyId !== null}
          onClick={() => void confirmDeposit(row.booking_id)}
        >
          Confirm deposit
        </button>
      </div>
    )
  }

  const changeStatus = async (bookingId: number, status: string) => {
    if (!token) {
      setRows((current) =>
        current.map((row) => (row.booking_id === bookingId ? { ...row, status } : row)),
      )
      sample?.onStatusChange?.(bookingId, status)
      return
    }
    setBusyId(bookingId)
    try {
      await bookingsApi.updateStatus(token, bookingId, status)
      await load()
      onStatusChanged?.()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      setError(cause instanceof Error ? cause.message : 'Status update failed')
    } finally {
      setBusyId(null)
    }
  }

  const scoped = useMemo(
    () =>
      rows
        .filter((row) => scope === 'all' || row.booking_date === date)
        .sort((a, b) =>
          `${a.booking_date} ${a.start_time}`.localeCompare(`${b.booking_date} ${b.start_time}`),
        ),
    [rows, scope, date],
  )
  const pendingCount = useMemo(
    () => scoped.filter((row) => row.status === 'PENDING').length,
    [scoped],
  )
  const visible = useMemo(
    () => (onlyPending ? scoped.filter((row) => row.status === 'PENDING') : scoped),
    [scoped, onlyPending],
  )

  const period =
    report && report.from_date === report.to_date
      ? formatRelativeDate(report.from_date).toLowerCase()
      : '30 days'
  const revenueLabel = `Revenue (${period})`

  return (
    <div className="flex flex-col gap-6">
      {isSample && (
        <p className="border-y border-line py-2.5 font-serif text-sm italic text-ink-muted">
          Offline demo: these bookings and figures are sample data built from today&apos;s
          schedule. Status changes stay in this browser tab.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
        >
          {error}
        </p>
      )}

      {isAdmin && report && (
        <StatStrip
          className="sm:grid-cols-3"
          items={[
            { label: revenueLabel, value: formatCurrency(report.total_revenue) },
            {
              label: 'Bookings by status',
              value: Object.values(report.status_counts).reduce((sum, n) => sum + n, 0),
              hint: Object.entries(report.status_counts)
                .map(([status, count]) => `${statusLabel[status] ?? status} ${count}`)
                .join(' · '),
            },
            {
              label: 'Top pitches by revenue',
              hint: (
                <span className="flex flex-col gap-1 text-sm">
                  {report.revenue_by_field.slice(0, 3).map((field) => (
                    <span key={field.field_id} className="flex justify-between gap-3">
                      <span className="truncate text-ink-muted">{field.name}</span>
                      <span className="font-semibold text-ink">{formatCurrency(field.revenue)}</span>
                    </span>
                  ))}
                  {report.revenue_by_field.length === 0 && (
                    <span className="text-ink-muted">No paid bookings yet</span>
                  )}
                </span>
              ),
            },
          ]}
        />
      )}

      <section
        aria-labelledby="admin-bookings-heading"
        className="plate-frame rounded-[2px] bg-surface p-[4px]"
      >
        <div className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="admin-bookings-heading" className="font-display text-xl text-ink">
            Bookings
          </h3>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div
              role="group"
              aria-label="Which bookings to show"
              className="flex flex-wrap gap-1"
            >
              {(
                [
                  ['day', formatRelativeDate(date)],
                  ['all', 'All dates'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={scope === value}
                  onClick={() => setScope(value)}
                  className={
                    scope === value
                      ? 'min-h-11 rounded-[2px] bg-ink px-3 text-sm font-semibold text-white sm:min-h-9'
                      : 'min-h-11 rounded-[2px] border border-line-strong px-3 text-sm font-medium text-ink-muted transition hover:border-ink hover:text-ink sm:min-h-9'
                  }
                >
                  {label}
                </button>
              ))}
              {(pendingCount > 0 || onlyPending) && (
                <button
                  type="button"
                  aria-pressed={onlyPending}
                  onClick={() => setOnlyPending((current) => !current)}
                  className={
                    onlyPending
                      ? 'min-h-11 rounded-[2px] bg-ink px-3 text-sm font-semibold text-white sm:min-h-9'
                      : 'min-h-11 rounded-[2px] border border-line-strong px-3 text-sm font-medium text-ink-muted transition hover:border-ink hover:text-ink sm:min-h-9'
                  }
                >
                  Pending ({pendingCount})
                </button>
              )}
            </div>
            {!isSample && (
              <button
                type="button"
                onClick={() => void load()}
                className={`${buttonClass('link')} px-2`}
              >
                Refresh
              </button>
            )}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<CalendarIcon className="size-6" />}
              title={
                onlyPending
                  ? 'No pending bookings'
                  : scope === 'day'
                    ? `No bookings for ${formatRelativeDate(date).toLowerCase()}`
                    : 'No bookings yet'
              }
              description={
                onlyPending
                  ? 'Every booking in this view has already been handled.'
                  : scope === 'day'
                    ? 'Pick another day with "Day", or show all dates.'
                    : 'Bookings created by customers will appear here for check-in and settlement.'
              }
            />
          </div>
        ) : (
          <>
            {/* Compact stacked rows on phones so actions and totals never clip horizontally. */}
            <ul className="mt-3 divide-y divide-line md:hidden">
              {visible.map((raw) => {
                const booking = apiBookingToBooking(raw)
                const next = nextStep(raw)
                return (
                  <li key={raw.booking_id} className="flex flex-col gap-2.5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tabular-nums tracking-[0.04em] text-ink">
                        BK-{raw.booking_id}
                      </span>
                      <StatusMark status={raw.status} />
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{raw.user_name}</p>
                        <p className="text-xs text-ink-muted">
                          {raw.field_name} ·{' '}
                          {scope === 'all' && <>{formatDate(booking.date)} · </>}
                          <span className="whitespace-nowrap">
                            {formatTimeRange(booking.startTime, booking.durationHours)}
                          </span>
                        </p>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="whitespace-nowrap text-sm font-semibold text-ink">
                          {formatCurrency(raw.total_amount)}
                        </p>
                        <p className="text-xs text-ink-muted">{paymentNote(raw)}</p>
                        {depositAction(raw)}
                      </div>
                    </div>
                    {confirming?.id === raw.booking_id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-ink">
                          Mark {statusLabel[confirming.status].toLowerCase()}?
                        </span>
                        <button
                          type="button"
                          autoFocus
                          onClick={() => {
                            setConfirming(null)
                            void changeStatus(raw.booking_id, confirming.status)
                          }}
                          className={buttonClass('danger', 'sm')}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          className={buttonClass('secondary', 'sm')}
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        {next && (
                          <button
                            type="button"
                            disabled={busyId === raw.booking_id}
                            onClick={() => void changeStatus(raw.booking_id, next.status)}
                            aria-label={`${next.label}: ${raw.user_name}, ${raw.field_name}, ${formatTimeRange(booking.startTime, booking.durationHours)}`}
                            className={`${buttonClass('primary', 'sm')} shrink-0`}
                          >
                            {next.label}
                          </button>
                        )}
                        <Select
                          name={`status-mobile-${raw.booking_id}`}
                          value=""
                          compact
                          disabled={busyId === raw.booking_id || statusOptions(raw).length === 0}
                          aria-label={`Change status for ${raw.user_name}, ${raw.field_name}, ${formatTimeRange(booking.startTime, booking.durationHours)}`}
                          onChange={(event) => {
                            const target = event.target.value
                            if (FINAL.has(target)) setConfirming({ id: raw.booking_id, status: target })
                            else void changeStatus(raw.booking_id, target)
                          }}
                          className="min-w-0 flex-1"
                        >
                          <option value="" disabled>
                            Change…
                          </option>
                          {statusOptions(raw).map((option) => (
                            <option key={option} value={option}>
                              {statusLabel[option]}
                            </option>
                          ))}
                        </Select>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>

            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-ink text-left [&>th]:field-label">
                    <th className="py-2 pr-3">Serial</th>
                    <th className="py-2 pr-3">Customer</th>
                    <th className="py-2 pr-3">Pitch</th>
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">Total · payment</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((raw) => {
                    const booking = apiBookingToBooking(raw)
                    const next = nextStep(raw)
                    return (
                      <tr key={raw.booking_id} className="border-b border-line/70">
                        <td className="whitespace-nowrap py-2.5 pr-3 text-xs font-semibold tabular-nums tracking-[0.04em] text-ink">
                          BK-{raw.booking_id}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-ink">{raw.user_name}</td>
                        <td className="py-2.5 pr-3 text-ink-muted">{raw.field_name}</td>
                        <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-ink-muted">
                          {scope === 'all' && <>{formatDate(booking.date)} · </>}
                          {formatTimeRange(booking.startTime, booking.durationHours)}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          <span className="whitespace-nowrap font-semibold text-ink">
                            {formatCurrency(raw.total_amount)}
                          </span>
                          <span className="block text-xs text-ink-muted">{paymentNote(raw)}</span>
                          {depositAction(raw)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusMark status={raw.status} />
                        </td>
                        <td className="py-2.5">
                          {confirming?.id === raw.booking_id ? (
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <span className="text-sm text-ink">
                                Mark {statusLabel[confirming.status].toLowerCase()}?
                              </span>
                              <button
                                type="button"
                                autoFocus
                                onClick={() => {
                                  setConfirming(null)
                                  void changeStatus(raw.booking_id, confirming.status)
                                }}
                                className={buttonClass('danger', 'sm')}
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirming(null)}
                                className={buttonClass('secondary', 'sm')}
                              >
                                Keep
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              {next && (
                                <button
                                  type="button"
                                  disabled={busyId === raw.booking_id}
                                  onClick={() =>
                                    void changeStatus(raw.booking_id, next.status)
                                  }
                                  aria-label={`${next.label}: ${raw.user_name}, ${raw.field_name}, ${formatTimeRange(booking.startTime, booking.durationHours)}`}
                                  className={`${buttonClass('primary', 'sm')} shrink-0`}
                                >
                                  {next.label}
                                </button>
                              )}
                              <Select
                                name={`status-${raw.booking_id}`}
                                value=""
                                compact
                                disabled={busyId === raw.booking_id || statusOptions(raw).length === 0}
                                aria-label={`Change status for ${raw.user_name}, ${raw.field_name}, ${formatTimeRange(booking.startTime, booking.durationHours)}`}
                                onChange={(event) => {
                                  const target = event.target.value
                                  if (FINAL.has(target)) setConfirming({ id: raw.booking_id, status: target })
                                  else void changeStatus(raw.booking_id, target)
                                }}
                                className="w-32 shrink-0"
                              >
                                <option value="" disabled>
                                  Change…
                                </option>
                                {statusOptions(raw).map((option) => (
                                  <option key={option} value={option}>
                                    {statusLabel[option]}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        </div>
      </section>

      {isAdmin && report && report.top_customers.length > 0 && (
        <section className="plate-frame rounded-[2px] bg-surface p-[4px]">
          <div className="p-5">
            <h3 className="font-display text-xl text-ink">
              Top customers ({isSample ? period : 'all time'})
            </h3>
            <ul className="mt-2 divide-y divide-line text-sm">
              {report.top_customers.slice(0, 5).map((customer) => (
                <li
                  key={customer.user_id}
                  className="flex items-baseline justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-ink">{customer.full_name}</p>
                    <p className="text-xs text-ink-muted">
                      {customer.total_bookings}{' '}
                      {customer.total_bookings === 1 ? 'booking' : 'bookings'} ·{' '}
                      <span className="whitespace-nowrap">{customer.cancellations} cancelled</span> ·{' '}
                      <span className="whitespace-nowrap">{customer.no_shows} no-show</span>
                    </p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-ink">
                    {formatCurrency(customer.lifetime_value)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  )
}

export default AdminDashboard
