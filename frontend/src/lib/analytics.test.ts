import { describe, expect, it } from 'vitest'
import {
  buildDailyRevenueSeries,
  clampUtilizationPct,
  computeAverageUtilization,
  computeRevenueDomain,
  formatShortDay,
  formatUtilizationPct,
  niceCeil,
  pickAxisTickIndices,
  summarizeRevenueSeries,
} from './analytics'

describe('buildDailyRevenueSeries', () => {
  it('fills missing calendar days with zero while reconciling total with vw_revenue_daily', () => {
    const series = buildDailyRevenueSeries('2026-12-16', '2026-12-22', [
      { date: '2026-12-17', revenue: 483_000 },
      { date: '2026-12-20', revenue: 1_200_000 },
      { date: '2026-12-22', revenue: 320_000 },
    ])
    expect(series).toHaveLength(7)
    expect(series[0]).toEqual({ date: '2026-12-16', revenue: 0, hasActivity: false })
    expect(series[1]).toEqual({ date: '2026-12-17', revenue: 483_000, hasActivity: true })
    expect(series[6]).toEqual({ date: '2026-12-22', revenue: 320_000, hasActivity: true })

    const summary = summarizeRevenueSeries(series)
    expect(summary.total).toBe(2_003_000)
    expect(summary.activeDays).toBe(3)
    expect(summary.peak?.date).toBe('2026-12-20')
    expect(summary.averagePerDay).toBe(Math.round(2_003_000 / 7))
  })

  it('preserves zero-net active days and out-of-window rows returned by the server', () => {
    const series = buildDailyRevenueSeries('2026-12-20', '2026-12-22', [
      { date: '2026-12-21', revenue: 0 },
      { date: '2026-12-23', revenue: 150_000 },
    ])
    expect(series.map((point) => point.date)).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
    ])
    expect(series[1].hasActivity).toBe(true)
    expect(summarizeRevenueSeries(series).total).toBe(150_000)
  })
})

describe('axis scaling and tick selection', () => {
  it('rounds positive VND values to clean chart ceilings', () => {
    expect(niceCeil(0)).toBe(100_000)
    expect(niceCeil(483_000)).toBe(500_000)
    expect(niceCeil(1_450_000)).toBe(2_000_000)
    expect(niceCeil(2_300_000)).toBe(2_500_000)
    expect(niceCeil(6_200_000)).toBe(10_000_000)
  })

  it('handles all-zero, positive, and net-negative refund domains', () => {
    const empty = computeRevenueDomain([
      { date: '2026-12-21', revenue: 0, hasActivity: false },
    ])
    expect(empty).toEqual({ min: 0, max: 100_000, ticks: [0, 50_000, 100_000] })

    const positive = computeRevenueDomain([
      { date: '2026-12-21', revenue: 1_200_000, hasActivity: true },
    ])
    expect(positive).toEqual({ min: 0, max: 2_000_000, ticks: [0, 1_000_000, 2_000_000] })

    const withRefund = computeRevenueDomain([
      { date: '2026-12-21', revenue: -350_000, hasActivity: true },
      { date: '2026-12-22', revenue: 800_000, hasActivity: true },
    ])
    expect(withRefund).toEqual({ min: -500_000, max: 1_000_000, ticks: [-500_000, 0, 1_000_000] })
  })

  it('picks evenly spaced X-axis indices across 7, 30, and 90 days', () => {
    expect(pickAxisTickIndices(7, 7)).toEqual([0, 1, 2, 3, 4, 5, 6])
    const ticks30 = pickAxisTickIndices(30, 5)
    expect(ticks30[0]).toBe(0)
    expect(ticks30[ticks30.length - 1]).toBe(29)
    expect(ticks30).toHaveLength(5)

    const ticks90 = pickAxisTickIndices(90, 5)
    expect(ticks90[0]).toBe(0)
    expect(ticks90[ticks90.length - 1]).toBe(89)
    expect(ticks90).toHaveLength(5)
  })
})

describe('utilization helpers and day formatting', () => {
  it('clamps, formats, and averages utilization percentages cleanly', () => {
    expect(clampUtilizationPct(-5)).toBe(0)
    expect(clampUtilizationPct(112.4)).toBe(100)
    expect(formatUtilizationPct(42.54)).toBe('42.5%')
    expect(formatUtilizationPct(50)).toBe('50%')
    expect(
      computeAverageUtilization([
        { avg_utilization_pct: 40 },
        { avg_utilization_pct: 55.5 },
      ]),
    ).toBe(47.8)
    expect(computeAverageUtilization([])).toBe(0)
  })

  it('formats compact day labels without weekday clutter', () => {
    expect(formatShortDay('2026-12-22')).toBe('22 Dec')
  })
})
