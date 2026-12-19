import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  apiBookingToBooking,
  bookingsApi,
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
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'
import { StatStrip } from './ui/StatStrip'
import { CalendarIcon } from './ui/Icons'

type AdminDashboardProps = {
  /** API token; null runs the dashboard on offline sample data. */
  token: string | null
  role: string
  /** The "Play on" date; the bookings table defaults to this day. */
  date: string
  sample?: {
    rows: ApiBooking[]
    buildReport: (rows: ApiBooking[]) => ApiReport
  }
}

const STATUS_OPTIONS = ['PENDING', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']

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

function paymentNote(row: ApiBooking): string {
  if (row.paid_amount <= 0) return 'Unpaid'
  if (row.paid_amount >= row.total_amount) return 'Paid in full'
  return `Deposit ${formatCurrency(row.paid_amount)}`
}

/** Staff/Admin command centre: booking lifecycle + revenue analytics. */
export function AdminDashboard({ token, role, date, sample }: AdminDashboardProps) {
  const [rows, setRows] = useState<ApiBooking[]>(sample?.rows ?? [])
  const [liveReport, setLiveReport] = useState<ApiReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [scope, setScope] = useState<'day' | 'all'>('day')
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
  const isSample = token === null

  const load = useCallback(async () => {
    if (!token) return
    try {
      setRows(await bookingsApi.all(token))
      if (isAdmin) setLiveReport(await reportsApi.revenue(token, 30))
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load admin data')
    }
  }, [token, isAdmin])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount effect
    void load()
  }, [load])

  const report = useMemo(
    () => (sample ? sample.buildReport(rows) : liveReport),
    [sample, rows, liveReport],
  )

  const changeStatus = async (bookingId: number, status: string) => {
    if (!token) {
      setRows((current) =>
        current.map((row) => (row.booking_id === bookingId ? { ...row, status } : row)),
      )
      return
    }
    setBusyId(bookingId)
    try {
      await bookingsApi.updateStatus(token, bookingId, status)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Status update failed')
    } finally {
      setBusyId(null)
    }
  }

  const visible = useMemo(
    () =>
      rows
        .filter((row) => scope === 'all' || row.booking_date === date)
        .sort((a, b) =>
          `${a.booking_date} ${a.start_time}`.localeCompare(`${b.booking_date} ${b.start_time}`),
        ),
    [rows, scope, date],
  )

  const period =
    report && report.from_date === report.to_date
      ? formatRelativeDate(report.from_date).toLowerCase()
      : '30 days'
  const revenueLabel = `Revenue (${period})`

  return (
    <div className="flex flex-col gap-6">
      {isSample && (
        <p className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink-muted">
          <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ink-muted/60" />
          Offline demo: these bookings and figures are sample data built from today&apos;s
          schedule. Status changes stay in this browser tab.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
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
        className="rounded-2xl border border-line bg-surface p-4 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="admin-bookings-heading" className="font-display text-xl uppercase text-ink">
            Bookings
          </h3>
          <div className="flex items-center gap-3">
            <div
              role="group"
              aria-label="Which bookings to show"
              className="flex gap-1"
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
                      ? 'min-h-11 rounded-lg bg-board px-3 text-sm font-semibold text-white sm:min-h-9'
                      : 'min-h-11 rounded-lg border border-line px-3 text-sm font-medium text-ink-muted transition hover:border-line-strong hover:text-ink sm:min-h-9'
                  }
                >
                  {label}
                </button>
              ))}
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
                scope === 'day'
                  ? `No bookings for ${formatRelativeDate(date).toLowerCase()}`
                  : 'No bookings yet'
              }
              description={
                scope === 'day'
                  ? 'Pick another day with "Play on", or show all dates.'
                  : 'Bookings created by customers will appear here for check-in and settlement.'
              }
            />
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-line-strong text-left [&>th]:field-label">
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
                    <tr key={raw.booking_id} className="border-b border-line/60">
                      <td className="py-2.5 pr-3 text-xs font-semibold whitespace-nowrap text-stub-ink">
                        Nº BK-{raw.booking_id}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-ink">{raw.user_name}</td>
                      <td className="py-2.5 pr-3 text-ink-muted">{raw.field_name}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-ink-muted">
                        {scope === 'all' && <>{formatDate(booking.date)} · </>}
                        {formatTimeRange(booking.startTime, booking.durationHours)}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        <span className="font-semibold text-ink">
                          {formatCurrency(raw.total_amount)}
                        </span>
                        <span className="block text-xs text-ink-muted">{paymentNote(raw)}</span>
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
                                className={buttonClass('primary', 'sm')}
                              >
                                {next.label}
                              </button>
                            )}
                            <select
                              value=""
                              disabled={busyId === raw.booking_id}
                              aria-label={`Change status for ${raw.user_name}, ${raw.field_name}, ${formatTimeRange(booking.startTime, booking.durationHours)}`}
                              onChange={(event) => {
                                const next = event.target.value
                                if (FINAL.has(next)) setConfirming({ id: raw.booking_id, status: next })
                                else void changeStatus(raw.booking_id, next)
                              }}
                              className="h-11 rounded-lg border border-line bg-surface px-2 text-sm text-ink-muted transition focus-visible:border-brand sm:h-9"
                            >
                              <option value="" disabled>
                                Change…
                              </option>
                              {STATUS_OPTIONS.filter((option) => option !== raw.status).map((option) => (
                                <option key={option} value={option}>
                                  {statusLabel[option]}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isAdmin && report && report.top_customers.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
          <h3 className="font-display text-xl uppercase text-ink">
            Top customers ({period})
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {report.top_customers.slice(0, 5).map((customer) => (
              <li
                key={customer.user_id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl bg-surface-muted/60 px-3 py-2"
              >
                <span className="font-medium text-ink">{customer.full_name}</span>
                <span className="flex items-center gap-3 text-ink-muted">
                  <span>
                    {customer.total_bookings} {customer.total_bookings === 1 ? 'booking' : 'bookings'} · {customer.cancellations} cancelled
                    · {customer.no_shows} no-show
                  </span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatCurrency(customer.lifetime_value)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

export default AdminDashboard
