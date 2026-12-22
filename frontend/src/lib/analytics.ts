import { addDays } from './format'

export const REPORT_PERIODS = [7, 30, 90] as const
export type ReportPeriod = (typeof REPORT_PERIODS)[number]

export type DailyRevenuePoint = {
  date: string
  revenue: number
  /** True when vw_revenue_daily returned a row for this date (even if net is 0 after refunds). */
  hasActivity: boolean
}

export type RevenueDomain = {
  min: number
  max: number
  ticks: number[]
}

export type RevenueSeriesSummary = {
  total: number
  averagePerDay: number
  activeDays: number
  peak: DailyRevenuePoint | null
}

/**
 * Expands sparse vw_revenue_daily rows into a dense calendar series from
 * `fromDate` through `toDate` (inclusive), filling quiet days with 0 while
 * preserving the exact sum returned by the server.
 */
export function buildDailyRevenueSeries(
  fromDate: string,
  toDate: string,
  rows: readonly { date: string; revenue: number }[],
): DailyRevenuePoint[] {
  const byDate = new Map<string, number>()
  for (const row of rows) {
    byDate.set(row.date, (byDate.get(row.date) ?? 0) + row.revenue)
  }

  const points: DailyRevenuePoint[] = []
  const seen = new Set<string>()
  if (fromDate <= toDate) {
    let cursor = fromDate
    // Guard against malformed date inputs looping indefinitely.
    for (let guard = 0; guard <= 400 && cursor <= toDate; guard += 1) {
      const hasActivity = byDate.has(cursor)
      points.push({
        date: cursor,
        revenue: byDate.get(cursor) ?? 0,
        hasActivity,
      })
      seen.add(cursor)
      cursor = addDays(cursor, 1)
    }
  }

  // Keep any server rows outside [fromDate, toDate] so totals always reconcile with vw_revenue_daily.
  const extras = [...byDate.entries()]
    .filter(([date]) => !seen.has(date))
    .sort(([a], [b]) => a.localeCompare(b))
  for (const [date, revenue] of extras) {
    points.push({ date, revenue, hasActivity: true })
  }

  return points.sort((a, b) => a.date.localeCompare(b.date))
}

/** Rounds a positive VND value up to a clean 1 / 2 / 2.5 / 5 × 10^n axis cap. */
export function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 100_000
  const exponent = Math.floor(Math.log10(value))
  const magnitude = 10 ** exponent
  const fraction = value / magnitude
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10
  return Math.round(step * magnitude)
}

/** Computes y-axis bounds and ticks, handling net-negative refund days cleanly. */
export function computeRevenueDomain(points: readonly DailyRevenuePoint[]): RevenueDomain {
  let maxVal = 0
  let minVal = 0
  for (const point of points) {
    if (point.revenue > maxVal) maxVal = point.revenue
    if (point.revenue < minVal) minVal = point.revenue
  }

  if (minVal < 0) {
    const min = -niceCeil(Math.abs(minVal))
    const max = maxVal > 0 ? niceCeil(maxVal) : 0
    const ticks = max > 0 ? [min, 0, max] : [min, 0]
    return { min, max, ticks }
  }

  const max = maxVal > 0 ? niceCeil(maxVal) : 100_000
  return { min: 0, max, ticks: [0, Math.round(max / 2), max] }
}

/** Picks evenly spaced X-axis label indices including first and last without crowding. */
export function pickAxisTickIndices(length: number, maxTicks = 6): number[] {
  if (length <= 0) return []
  if (length === 1) return [0]
  if (length <= maxTicks) {
    return Array.from({ length }, (_, index) => index)
  }
  const count = Math.max(2, maxTicks)
  const step = (length - 1) / (count - 1)
  const indices: number[] = []
  for (let i = 0; i < count; i += 1) {
    const index = Math.round(i * step)
    if (indices[indices.length - 1] !== index) indices.push(index)
  }
  if (indices[indices.length - 1] !== length - 1) {
    indices[indices.length - 1] = length - 1
  }
  return indices
}

export function summarizeRevenueSeries(
  points: readonly DailyRevenuePoint[],
): RevenueSeriesSummary {
  let total = 0
  let activeDays = 0
  let peak: DailyRevenuePoint | null = null

  for (const point of points) {
    total += point.revenue
    if (point.hasActivity) activeDays += 1
    if (point.revenue > 0 && (peak === null || point.revenue > peak.revenue)) {
      peak = point
    }
  }

  return {
    total: Math.round(total * 100) / 100,
    averagePerDay: points.length > 0 ? Math.round(total / points.length) : 0,
    activeDays,
    peak,
  }
}

export function clampUtilizationPct(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10))
}

export function formatUtilizationPct(value: number): string {
  const clamped = clampUtilizationPct(value)
  return `${Number.isInteger(clamped) ? clamped : clamped.toFixed(1)}%`
}

export function computeAverageUtilization(
  rows: readonly { avg_utilization_pct: number }[],
): number {
  if (rows.length === 0) return 0
  const sum = rows.reduce((acc, row) => acc + row.avg_utilization_pct, 0)
  return Math.round((sum / rows.length) * 10) / 10
}

/** "2026-12-22" -> "22 Dec" for compact SVG chart axes. */
export function formatShortDay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return isoDate
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  })
}
