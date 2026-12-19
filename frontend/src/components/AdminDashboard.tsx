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
} from '../lib/format'
import { Badge, EmptyState } from './ui/Badge'
import { CalendarIcon, SparkIcon } from './ui/Icons'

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

const statusTone: Record<string, 'neutral' | 'outline' | 'danger'> = {
  PENDING: 'outline',
  CONFIRMED: 'neutral',
  COMPLETED: 'neutral',
  NO_SHOW: 'danger',
  CANCELLED: 'danger',
}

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

  const isAdmin = role === 'ADMIN'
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

  const revenueLabel =
    report && report.from_date === report.to_date ? 'Revenue (today)' : 'Revenue (30 days)'

  return (
    <div className="flex flex-col gap-6">
      {isSample && (
        <p className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink-muted">
          <SparkIcon className="mt-0.5 size-4 shrink-0" />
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
        <dl className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
            <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-ink-muted">
              <SparkIcon className="size-4" />
              {revenueLabel}
            </dt>
            <dd className="mt-2 text-2xl font-semibold tabular-nums text-ink">
              {formatCurrency(report.total_revenue)}
            </dd>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
            <dt className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-ink-muted">
              <CalendarIcon className="size-4" />
              Bookings by status
            </dt>
            <dd className="mt-2 text-2xl font-semibold tabular-nums text-ink">
              {Object.values(report.status_counts).reduce((sum, n) => sum + n, 0)}
              <span className="mt-1 block text-xs font-normal text-ink-muted">
                {Object.entries(report.status_counts)
                  .map(([status, count]) => `${statusLabel[status] ?? status} ${count}`)
                  .join(' · ')}
              </span>
            </dd>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">
              Top pitches by revenue
            </dt>
            <dd className="mt-2 flex flex-col gap-1 text-sm">
              {report.revenue_by_field.slice(0, 3).map((field) => (
                <span key={field.field_id} className="flex justify-between gap-3">
                  <span className="truncate text-ink-muted">{field.name}</span>
                  <span className="font-semibold tabular-nums text-ink">
                    {formatCurrency(field.revenue)}
                  </span>
                </span>
              ))}
              {report.revenue_by_field.length === 0 && (
                <span className="text-ink-muted">No paid bookings yet</span>
              )}
            </dd>
          </div>
        </dl>
      )}

      <section
        aria-labelledby="admin-bookings-heading"
        className="rounded-2xl border border-line bg-surface p-4 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="admin-bookings-heading" className="text-base font-semibold text-ink">
            Bookings
          </h3>
          <div className="flex items-center gap-3">
            <div
              role="group"
              aria-label="Which bookings to show"
              className="flex gap-1 rounded-xl bg-surface-muted p-1"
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
                      ? 'min-h-9 rounded-lg bg-surface px-3 text-sm font-semibold text-ink shadow-sm'
                      : 'min-h-9 rounded-lg px-3 text-sm font-medium text-ink-muted transition hover:text-ink'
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
                className="min-h-9 rounded-lg px-2 text-sm font-medium text-brand-strong hover:text-brand-deep hover:underline"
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
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="py-2 pr-3 font-medium">Customer</th>
                  <th className="py-2 pr-3 font-medium">Pitch</th>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Total · payment</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Set status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((raw) => {
                  const booking = apiBookingToBooking(raw)
                  return (
                    <tr key={raw.booking_id} className="border-b border-line/60">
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
                        <Badge tone={statusTone[raw.status] ?? 'neutral'}>
                          {statusLabel[raw.status] ?? raw.status}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <select
                          value={raw.status}
                          disabled={busyId === raw.booking_id}
                          aria-label={`Set status for ${raw.user_name}, ${raw.field_name}, ${formatTimeRange(booking.startTime, booking.durationHours)}`}
                          onChange={(event) =>
                            void changeStatus(raw.booking_id, event.target.value)
                          }
                          className="h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink shadow-sm transition focus-visible:border-brand"
                        >
                          {STATUS_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {statusLabel[option]}
                            </option>
                          ))}
                        </select>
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
          <h3 className="text-base font-semibold text-ink">
            Top customers{report.from_date === report.to_date ? ' (today)' : ' (30 days)'}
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
                    {customer.total_bookings} bookings · {customer.cancellations} cancelled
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
