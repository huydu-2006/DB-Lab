import { useCallback, useMemo, useState } from 'react'
import type { ApiReport } from '../lib/api'
import {
  REPORT_PERIODS,
  buildDailyRevenueSeries,
  clampUtilizationPct,
  computeAverageUtilization,
  computeRevenueDomain,
  formatShortDay,
  formatUtilizationPct,
  pickAxisTickIndices,
  summarizeRevenueSeries,
  type ReportPeriod,
} from '../lib/analytics'
import { formatCompactCurrency, formatCurrency, formatDate, formatDuration } from '../lib/format'
import { StatStrip } from './ui/StatStrip'

type AdminAnalyticsPanelProps = {
  report: ApiReport
  period: ReportPeriod
  loading?: boolean
  isSample: boolean
  statusLabel: Record<string, string>
  onPeriodChange: (period: ReportPeriod) => void
}

const PAD_LEFT = 52
const PAD_RIGHT = 14
const PAD_TOP = 14
const PAD_BOTTOM = 30

function formatSignedCurrency(amount: number): string {
  return amount < 0 ? `−${formatCurrency(Math.abs(amount))}` : formatCurrency(amount)
}

function formatAxisTick(value: number): string {
  if (value === 0) return '0 ₫'
  return value < 0
    ? `−${formatCompactCurrency(Math.abs(value))}`
    : formatCompactCurrency(value)
}

/**
 * Admin analytics spread: 7 / 30 / 90-day period selector, summary StatStrip,
 * pure-SVG daily revenue bar chart (vw_revenue_daily), and CSS court
 * utilization bars (vw_field_utilization). Zero external chart libraries.
 */
export function AdminAnalyticsPanel({
  report,
  period,
  loading = false,
  isSample,
  statusLabel,
  onPeriodChange,
}: AdminAnalyticsPanelProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  // One SVG unit is one CSS pixel, so axis labels keep their size on phones.
  const [{ viewW, viewH }, setChartSize] = useState({ viewW: 640, viewH: 216 })
  const chartRef = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(([entry]) =>
      setChartSize({ viewW: entry.contentRect.width, viewH: entry.contentRect.height }),
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const plotW = Math.max(1, viewW - PAD_LEFT - PAD_RIGHT)
  const plotH = Math.max(1, viewH - PAD_TOP - PAD_BOTTOM)

  const points = useMemo(
    () => buildDailyRevenueSeries(report.from_date, report.to_date, report.revenue_by_day),
    [report.from_date, report.to_date, report.revenue_by_day],
  )
  const domain = useMemo(() => computeRevenueDomain(points), [points])
  const summary = useMemo(() => summarizeRevenueSeries(points), [points])
  const avgUtilization = useMemo(
    () => computeAverageUtilization(report.utilization),
    [report.utilization],
  )

  const activeIndex =
    hoveredIndex !== null && hoveredIndex < points.length ? hoveredIndex : null
  const activePoint = activeIndex !== null ? points[activeIndex] : null

  const range = Math.max(1, domain.max - domain.min)
  const yFor = (value: number) => PAD_TOP + ((domain.max - value) / range) * plotH
  const zeroY = yFor(0)
  const slotW = points.length > 0 ? plotW / points.length : plotW
  const barGap =
    points.length <= 10
      ? Math.min(12, slotW * 0.28)
      : points.length <= 35
        ? Math.max(2, slotW * 0.22)
        : Math.max(1, slotW * 0.18)
  const barW = Math.max(2, slotW - barGap)
  const xTickIndices = useMemo(
    () =>
      pickAxisTickIndices(
        points.length,
        Math.min(points.length <= 7 ? 7 : 5, Math.floor(plotW / 60)),
      ),
    [points.length, plotW],
  )

  const rangeLabel = `${formatShortDay(report.from_date)} – ${formatShortDay(report.to_date)}`
  const totalBookings = Object.values(report.status_counts).reduce((sum, n) => sum + n, 0)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="field-label">Analytics window</p>
          <p className="mt-0.5 text-sm text-ink-muted tabular-nums">
            {rangeLabel}
            {loading ? ' · Updating…' : ''}
          </p>
        </div>

        <div
          role="group"
          aria-label="Report period"
          className="flex flex-wrap items-center gap-1"
        >
          {REPORT_PERIODS.map((days) => {
            const active = period === days
            return (
              <button
                key={days}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setHoveredIndex(null)
                  onPeriodChange(days)
                }}
                className={
                  active
                    ? 'min-h-11 rounded-[2px] bg-ink px-3 text-sm font-semibold text-white sm:min-h-9'
                    : 'min-h-11 rounded-[2px] border border-line-strong bg-surface px-3 text-sm font-medium text-ink-muted transition hover:border-ink hover:text-ink sm:min-h-9'
                }
              >
                {days} days
              </button>
            )
          })}
        </div>
      </div>

      <StatStrip
        className="sm:grid-cols-3"
        items={[
          {
            label: `Revenue (${period} days)`,
            value: formatSignedCurrency(report.total_revenue),
            hint:
              summary.activeDays === 0
                ? 'no settled payments in window'
                : `${summary.activeDays} ${summary.activeDays === 1 ? 'day' : 'days'} with payments`,
          },
          {
            label: 'Bookings by status',
            value: totalBookings,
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
                    <span className="min-w-0 truncate text-ink-muted">{field.name}</span>
                    <span className="shrink-0 whitespace-nowrap font-semibold text-ink">
                      {formatCurrency(field.revenue)}
                    </span>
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

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <section
          aria-labelledby="daily-revenue-heading"
          className="plate-frame flex min-w-0 flex-col rounded-[2px] bg-surface p-[4px]"
        >
          <div className="flex flex-1 flex-col p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="daily-revenue-heading" className="font-display text-xl text-ink">
                  Daily revenue
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Last {period} days · {isSample ? 'sample schedule' : 'vw_revenue_daily'}
                </p>
              </div>
              <div aria-live="polite" className="shrink-0 text-right tabular-nums">
                {activePoint ? (
                  <>
                    <p className="field-label">{formatDate(activePoint.date)}</p>
                    <p
                      className={`font-display text-lg ${
                        activePoint.revenue < 0 ? 'text-danger' : 'text-ink'
                      }`}
                    >
                      {formatSignedCurrency(activePoint.revenue)}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="field-label">Daily average</p>
                    <p className="font-display text-lg text-ink">
                      {formatSignedCurrency(summary.averagePerDay)}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-1 flex-col justify-center rounded-[2px] border border-line bg-plate-tint p-3 sm:p-4">
              {loading ? (
                <div
                  aria-busy="true"
                  className="flex h-44 items-end gap-1.5 pt-4"
                >
                  <span className="sr-only">Loading daily revenue chart…</span>
                  {[35, 62, 48, 80, 55, 72, 90, 44, 68, 52].map((height, idx) => (
                    <span
                      key={idx}
                      style={{ height: `${height}%` }}
                      className="flex-1 animate-pulse rounded-[1px] bg-surface-muted motion-reduce:animate-none"
                    />
                  ))}
                </div>
              ) : summary.activeDays === 0 ? (
                <p className="py-12 text-center font-serif text-sm italic text-ink-muted">
                  No settled payments recorded in the last {period} days.
                </p>
              ) : (
                <div ref={chartRef} className="relative min-h-52 flex-1">
                  <svg
                    viewBox={`0 0 ${viewW} ${viewH}`}
                    role="img"
                    aria-label={`Daily net revenue over ${period} days (${rangeLabel}), total ${formatSignedCurrency(report.total_revenue)}`}
                    onMouseLeave={() => setHoveredIndex(null)}
                    className="absolute inset-0 size-full select-none"
                  >
                    {domain.ticks.map((tick) => {
                      const y = yFor(tick)
                      const isZero = tick === 0
                      return (
                        <g key={tick}>
                          <line
                            x1={PAD_LEFT}
                            x2={viewW - PAD_RIGHT}
                            y1={y}
                            y2={y}
                            className={isZero ? 'stroke-line-strong' : 'stroke-line'}
                            strokeWidth={isZero ? 1.2 : 1}
                            strokeDasharray={isZero ? undefined : '2 3'}
                          />
                          <text
                            x={PAD_LEFT - 8}
                            y={y}
                            textAnchor="end"
                            dominantBaseline="middle"
                            className="fill-ink-muted text-xs tabular-nums"
                          >
                            {formatAxisTick(tick)}
                          </text>
                        </g>
                      )
                    })}

                    {points.map((point, index) => {
                      const colX = PAD_LEFT + index * slotW
                      const barX = colX + barGap / 2
                      const isActive = activeIndex === index
                      const positive = point.revenue > 0
                      const negative = point.revenue < 0
                      const barY = positive
                        ? yFor(point.revenue)
                        : negative
                          ? zeroY
                          : zeroY - 1
                      const barH = positive
                        ? Math.max(2, zeroY - barY)
                        : negative
                          ? Math.max(2, yFor(point.revenue) - zeroY)
                          : 1.5
                      const barFill = negative
                        ? isActive
                          ? 'fill-danger-strong'
                          : 'fill-danger'
                        : positive
                          ? isActive
                            ? 'fill-brand-strong'
                            : 'fill-brand'
                          : isActive
                            ? 'fill-ink'
                            : 'fill-line'

                      return (
                        <g
                          key={point.date}
                          role="button"
                          tabIndex={0}
                          aria-label={`${formatDate(point.date)}: ${formatSignedCurrency(point.revenue)}`}
                          onMouseEnter={() => setHoveredIndex(index)}
                          onFocus={() => setHoveredIndex(index)}
                          onBlur={() => setHoveredIndex((current) => (current === index ? null : current))}
                          onClick={() => setHoveredIndex(index)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault()
                              setHoveredIndex(index)
                            }
                          }}
                          className="cursor-pointer"
                        >
                          {isActive && (
                            <line
                              x1={colX + slotW / 2}
                              x2={colX + slotW / 2}
                              y1={PAD_TOP}
                              y2={PAD_TOP + plotH}
                              className="stroke-ink/20"
                              strokeWidth={1}
                            />
                          )}
                          <rect
                            x={barX}
                            y={barY}
                            width={barW}
                            height={barH}
                            rx={1}
                            className={barFill}
                          />
                          <rect
                            x={colX}
                            y={PAD_TOP}
                            width={slotW}
                            height={plotH}
                            className="fill-transparent"
                          />
                        </g>
                      )
                    })}

                    {xTickIndices.map((index) => {
                      const isFirst = index === 0
                      const isLast = index === points.length - 1
                      const labelX = isFirst
                        ? PAD_LEFT
                        : isLast
                          ? viewW - PAD_RIGHT
                          : PAD_LEFT + index * slotW + slotW / 2
                      const anchor = isFirst ? 'start' : isLast ? 'end' : 'middle'
                      return (
                        <text
                          key={points[index].date}
                          x={labelX}
                          y={viewH - 8}
                          textAnchor={anchor}
                          className="fill-ink-muted text-xs tabular-nums"
                        >
                          {formatShortDay(points[index].date)}
                        </text>
                      )
                    })}
                  </svg>
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
              <span>
                {summary.activeDays} of {points.length} days with settled payments
              </span>
              {summary.peak && (
                <span>
                  Peak: <strong className="font-semibold text-ink">{formatShortDay(summary.peak.date)}</strong> ·{' '}
                  <strong className="font-semibold text-ink">{formatCurrency(summary.peak.revenue)}</strong>
                </span>
              )}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="court-utilization-heading"
          className="plate-frame min-w-0 rounded-[2px] bg-surface p-[4px]"
        >
          <div className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="court-utilization-heading" className="font-display text-xl text-ink">
                  Court utilization
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Last {period} days · {isSample ? 'sample schedule' : 'vw_field_utilization'}
                </p>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="field-label">Average</p>
                <p className="font-display text-lg text-ink">
                  {formatUtilizationPct(avgUtilization)}
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-[2px] border border-line bg-plate-tint p-3.5 sm:p-4">
              {loading ? (
                <div aria-busy="true" className="flex flex-col gap-3">
                  <span className="sr-only">Loading court utilization…</span>
                  {[78, 64, 52, 38].map((width, idx) => (
                    <div key={idx} className="flex flex-col gap-1.5">
                      <span className="h-3.5 w-36 animate-pulse rounded-[1px] bg-surface-muted motion-reduce:animate-none" />
                      <span
                        style={{ width: `${width}%` }}
                        className="h-2.5 animate-pulse rounded-[1px] bg-surface-muted motion-reduce:animate-none"
                      />
                    </div>
                  ))}
                </div>
              ) : report.utilization.every((court) => court.booked_hours === 0) ? (
                <p className="py-10 text-center font-serif text-sm italic text-ink-muted">
                  No confirmed or completed bookings in the last {period} days.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {report.utilization.map((court) => {
                    const pct = clampUtilizationPct(court.avg_utilization_pct)
                    return (
                      <li key={court.field_id} className="min-w-0">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate font-medium text-ink">
                            {court.name}
                          </span>
                          <span className="shrink-0 whitespace-nowrap tabular-nums">
                            <span className="font-semibold text-ink">
                              {formatUtilizationPct(court.avg_utilization_pct)}
                            </span>
                            <span className="text-xs text-ink-muted">
                              {' '}
                              · {formatDuration(court.booked_hours)}
                            </span>
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${court.name} utilization ${formatUtilizationPct(court.avg_utilization_pct)}, ${formatDuration(court.booked_hours)} booked`}
                          className="mt-1.5 h-2.5 w-full overflow-hidden rounded-[1px] bg-surface-muted"
                        >
                          <div
                            className="h-full rounded-[1px] bg-brand transition-[width]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <p className="mt-3 text-xs text-ink-muted">
              Share of opening hours booked over the whole period, counting confirmed and completed matches.
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}
