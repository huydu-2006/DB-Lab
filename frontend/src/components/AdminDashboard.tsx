import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ApiError,
  apiBookingToBooking,
  bookingsApi,
  fieldsApi,
  maintenanceApi,
  paymentsApi,
  reportsApi,
  type ApiBooking,
  type ApiField,
  type ApiFieldCreateInput,
  type ApiFieldUpdateInput,
  type ApiInvoice,
  type ApiMaintenance,
  type ApiPayment,
  type ApiPriceRule,
  type ApiPriceRuleInput,
  type ApiReport,
  type ApiServiceItem,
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
import type { ReportPeriod } from '../lib/analytics'
import { canAddBookingServices } from '../lib/bookingEdits'
import {
  isWalkInBooking,
  matchesAdminBookingQuery,
  type ValidatedWalkInPayload,
} from '../lib/desk'
import { buildOfflineInvoiceFromApiBooking } from '../lib/invoice'
import { describeBookingPayment, paymentMethodLabel } from '../lib/payments'
import type { Booking, PaymentMethod, PaymentType, Pitch } from '../lib/types'
import { AdminAnalyticsPanel } from './AdminAnalyticsPanel'
import { BookingExtrasModal } from './BookingExtrasModal'
import { InvoiceModal } from './InvoiceModal'
import { MaintenancePanel } from './MaintenancePanel'
import { PaymentLedgerModal } from './PaymentLedgerModal'
import { PitchManagementPanel } from './PitchManagementPanel'
import { PricingRulesModal } from './PricingRulesModal'
import { WalkInBookingModal } from './WalkInBookingModal'
import { Badge, EmptyState } from './ui/Badge'
import { Select } from './ui/Field'
import { StatusMark } from './ui/StatusMark'
import { buttonClass } from './ui/button'
import { CalendarIcon, SearchIcon } from './ui/Icons'

type AdminDashboardProps = {
  /** API token; null runs the dashboard on offline sample data. */
  token: string | null
  role: string
  /** The "Day" date; the bookings table defaults to this day. */
  date: string
  /** Active courts list (for Admin maintenance scheduling & walk-in booking). */
  pitches?: readonly Pitch[]
  /** All courts including INACTIVE / MAINTENANCE (for Admin court & pricing management). */
  allFields?: readonly ApiField[]
  /** Active add-on service catalogue (live API or offline sample stock). */
  services?: readonly ApiServiceItem[]
  /** Live mode: called after a booking status, service, maintenance, or payment update so parent views stay in sync. */
  onStatusChanged?: () => void
  /** Live mode: called after courts or pricing rules change so Find a pitch reloads. */
  onFieldsChanged?: () => void
  /** Live mode: surface confirmation toasts for Admin actions. */
  onNotify?: (tone: 'success' | 'error', title: string, detail?: string) => void
  /** Called when the desk wants to switch the Day picker (e.g. after recording a walk-in on another date). */
  onSelectDate?: (nextDate: string) => void
  /** Live mode: called when the API rejects the token with 401. */
  onUnauthorized?: () => void
  sample?: {
    rows: ApiBooking[]
    bookings: readonly Booking[]
    walkIns: readonly ApiBooking[]
    paymentsByBooking: Record<number, ApiPayment[]>
    maintenance: ApiMaintenance[]
    pricingByField: Record<number, ApiPriceRule[]>
    buildReport: (rows: ApiBooking[], days: ReportPeriod) => ApiReport
    onStatusChange?: (bookingId: number, status: string) => void
    onAddService?: (booking: ApiBooking, serviceId: number, quantity: number) => void
    onCreateWalkIn?: (payload: ValidatedWalkInPayload) => ApiBooking
    onCreateField?: (input: ApiFieldCreateInput) => ApiField
    onUpdateField?: (fieldId: number, input: ApiFieldUpdateInput) => ApiField
    onReplacePricing?: (fieldId: number, rules: ApiPriceRuleInput[]) => ApiPriceRule[]
    onCreateMaintenance?: (input: {
      field_id: number
      start_datetime: string
      end_datetime: string
      description: string | null
      cost: number
    }) => void
    onDeleteMaintenance?: (maintenanceId: number) => void
    onRecordPayment?: (
      booking: ApiBooking,
      input: {
        payment_type: PaymentType
        amount?: number
        payment_method?: PaymentMethod
      },
    ) => void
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

const paymentToneClass = {
  pending: 'font-medium text-prime-ink',
  paid: 'font-medium text-brand-strong',
  partial: 'text-ink-muted',
  unpaid: 'text-ink-muted',
} as const

function paymentSummary(row: ApiBooking) {
  return describeBookingPayment({
    totalAmount: row.total_amount,
    paidAmount: row.paid_amount,
    pendingDepositAmount: FINAL.has(row.status) ? 0 : row.pending_deposit_amount,
  })
}

/** Admin command centre: booking lifecycle, payment ledger + revenue analytics. */
export function AdminDashboard({
  token,
  role,
  date,
  pitches = [],
  allFields = [],
  services = [],
  onStatusChanged,
  onFieldsChanged,
  onNotify,
  onSelectDate,
  onUnauthorized,
  sample,
}: AdminDashboardProps) {
  const [liveRows, setLiveRows] = useState<ApiBooking[]>([])
  const [liveReport, setLiveReport] = useState<ApiReport | null>(null)
  const [liveMaintenance, setLiveMaintenance] = useState<ApiMaintenance[]>([])
  const [maintenanceLoading, setMaintenanceLoading] = useState(false)
  const [maintenanceError, setMaintenanceError] = useState<string | null>(null)
  const [maintenanceSubmitting, setMaintenanceSubmitting] = useState(false)
  const [reportDays, setReportDays] = useState<ReportPeriod>(30)
  const [reportLoading, setReportLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [scope, setScope] = useState<'day' | 'all'>('day')
  const [onlyPending, setOnlyPending] = useState(false)
  const [query, setQuery] = useState('')
  const [walkInOpen, setWalkInOpen] = useState(false)
  const [confirming, setConfirming] = useState<{ id: number; status: string } | null>(null)
  const reportDaysRef = useRef<ReportPeriod>(30)
  const reportRequestSeq = useRef(0)

  // Extras modal state
  const [extrasBookingId, setExtrasBookingId] = useState<number | null>(null)
  const [extrasError, setExtrasError] = useState<string | null>(null)
  const [extrasSubmitting, setExtrasSubmitting] = useState(false)

  // Payments modal state
  const [paymentBookingId, setPaymentBookingId] = useState<number | null>(null)
  const [paymentHistory, setPaymentHistory] = useState<{
    bookingId: number
    items: ApiPayment[]
  } | null>(null)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [paymentHistoryError, setPaymentHistoryError] = useState<string | null>(null)
  const [paymentActionError, setPaymentActionError] = useState<string | null>(null)
  const [paymentSubmitting, setPaymentSubmitting] = useState(false)
  const paymentRequestSeq = useRef(0)

  // Printable invoice modal state
  const [invoiceBookingId, setInvoiceBookingId] = useState<number | null>(null)
  const [liveInvoice, setLiveInvoice] = useState<{
    bookingId: number
    data: ApiInvoice
  } | null>(null)
  const [invoiceLoading, setInvoiceLoading] = useState(false)
  const [invoiceError, setInvoiceError] = useState<string | null>(null)
  const invoiceRequestSeq = useRef(0)

  // Court & pricing management state
  const [fieldSubmitting, setFieldSubmitting] = useState(false)
  const [pricingFieldId, setPricingFieldId] = useState<number | null>(null)
  const [livePricing, setLivePricing] = useState<{
    fieldId: number
    rules: ApiPriceRule[]
  } | null>(null)
  const [pricingLoading, setPricingLoading] = useState(false)
  const [pricingError, setPricingError] = useState<string | null>(null)
  const [pricingSubmitting, setPricingSubmitting] = useState(false)
  const pricingRequestSeq = useRef(0)

  const rows = sample ? sample.rows : liveRows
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

  const loadReport = useCallback(
    async (days: ReportPeriod) => {
      if (!token || !isAdmin) return
      const seq = ++reportRequestSeq.current
      setReportLoading(true)
      try {
        const next = await reportsApi.revenue(token, days)
        if (reportRequestSeq.current !== seq) return
        setLiveReport(next)
        setError(null)
      } catch (cause) {
        if (reportRequestSeq.current !== seq) return
        if (cause instanceof ApiError && cause.status === 401) {
          onUnauthorized?.()
          return
        }
        setError(cause instanceof Error ? cause.message : 'Could not load report data')
      } finally {
        if (reportRequestSeq.current === seq) setReportLoading(false)
      }
    },
    [token, isAdmin, onUnauthorized],
  )

  const loadMaintenance = useCallback(async () => {
    if (!token || !isAdmin) return
    setMaintenanceLoading(true)
    setMaintenanceError(null)
    try {
      setLiveMaintenance(await maintenanceApi.list(token))
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      setMaintenanceError(
        cause instanceof Error ? cause.message : 'Could not load maintenance schedule.',
      )
    } finally {
      setMaintenanceLoading(false)
    }
  }, [token, isAdmin, onUnauthorized])

  const load = useCallback(async () => {
    if (!token) return
    try {
      const nextRows = await bookingsApi.all(token)
      setLiveRows(nextRows)
      if (isAdmin) {
        await Promise.all([loadReport(reportDaysRef.current), loadMaintenance()])
      }
      setError(null)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      setError(cause instanceof Error ? cause.message : 'Could not load admin data')
    }
  }, [token, isAdmin, loadReport, loadMaintenance, onUnauthorized])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount effect
    void load()
  }, [load])

  const handlePeriodChange = (nextDays: ReportPeriod) => {
    reportDaysRef.current = nextDays
    setReportDays(nextDays)
    if (token && isAdmin) {
      void loadReport(nextDays)
    }
  }

  const loadPaymentHistory = useCallback(
    async (bookingId: number) => {
      if (!token) return
      const seq = ++paymentRequestSeq.current
      setPaymentLoading(true)
      setPaymentHistoryError(null)
      try {
        const items = await paymentsApi.listForBooking(token, bookingId)
        if (paymentRequestSeq.current !== seq) return
        setPaymentHistory({ bookingId, items })
      } catch (cause) {
        if (paymentRequestSeq.current !== seq) return
        if (cause instanceof ApiError && cause.status === 401) {
          onUnauthorized?.()
          return
        }
        setPaymentHistoryError(
          cause instanceof Error ? cause.message : 'Could not load payment history.',
        )
      } finally {
        if (paymentRequestSeq.current === seq) setPaymentLoading(false)
      }
    },
    [token, onUnauthorized],
  )

  const openPaymentsModal = (bookingId: number) => {
    setPaymentBookingId(bookingId)
    setPaymentActionError(null)
    setPaymentHistoryError(null)
    if (token) {
      void loadPaymentHistory(bookingId)
    }
  }

  const closePaymentsModal = () => {
    paymentRequestSeq.current += 1
    setPaymentBookingId(null)
    setPaymentActionError(null)
    setPaymentHistoryError(null)
    setPaymentLoading(false)
  }

  const loadInvoice = useCallback(
    async (bookingId: number) => {
      if (!token) return
      const seq = ++invoiceRequestSeq.current
      setInvoiceLoading(true)
      setInvoiceError(null)
      try {
        const data = await bookingsApi.invoice(token, bookingId)
        if (invoiceRequestSeq.current !== seq) return
        setLiveInvoice({ bookingId, data })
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

  const openInvoiceModal = (bookingId: number) => {
    setInvoiceBookingId(bookingId)
    setInvoiceError(null)
    if (token) {
      void loadInvoice(bookingId)
    }
  }

  const closeInvoiceModal = () => {
    invoiceRequestSeq.current += 1
    setInvoiceBookingId(null)
    setInvoiceError(null)
    setInvoiceLoading(false)
  }

  const loadPricing = useCallback(
    async (fieldId: number) => {
      if (!token) return
      const seq = ++pricingRequestSeq.current
      setPricingLoading(true)
      setPricingError(null)
      try {
        const rules = await fieldsApi.listPricing(fieldId)
        if (pricingRequestSeq.current !== seq) return
        setLivePricing({ fieldId, rules })
      } catch (cause) {
        if (pricingRequestSeq.current !== seq) return
        if (cause instanceof ApiError && cause.status === 401) {
          onUnauthorized?.()
          return
        }
        setPricingError(
          cause instanceof Error ? cause.message : 'Could not load pricing rules.',
        )
      } finally {
        if (pricingRequestSeq.current === seq) setPricingLoading(false)
      }
    },
    [token, onUnauthorized],
  )

  const openPricingModal = (field: ApiField) => {
    setPricingFieldId(field.id)
    setPricingError(null)
    if (token) {
      void loadPricing(field.id)
    }
  }

  const closePricingModal = () => {
    pricingRequestSeq.current += 1
    setPricingFieldId(null)
    setPricingError(null)
    setPricingLoading(false)
  }

  const createField = async (input: ApiFieldCreateInput) => {
    if (!token) {
      sample?.onCreateField?.(input)
      return
    }
    setFieldSubmitting(true)
    try {
      const created = await fieldsApi.create(token, input)
      onFieldsChanged?.()
      onNotify?.('success', 'Court added', created.name)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      throw cause
    } finally {
      setFieldSubmitting(false)
    }
  }

  const updateField = async (fieldId: number, input: ApiFieldUpdateInput) => {
    if (!token) {
      sample?.onUpdateField?.(fieldId, input)
      return
    }
    setFieldSubmitting(true)
    try {
      const updated = await fieldsApi.update(token, fieldId, input)
      await load()
      onFieldsChanged?.()
      onNotify?.('success', 'Court updated', updated.name)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      throw cause
    } finally {
      setFieldSubmitting(false)
    }
  }

  const savePricing = async (fieldId: number, rules: ApiPriceRuleInput[]) => {
    if (!token) {
      sample?.onReplacePricing?.(fieldId, rules)
      return
    }
    setPricingSubmitting(true)
    try {
      const saved = await fieldsApi.replacePricing(token, fieldId, rules)
      setLivePricing({ fieldId, rules: saved })
      onFieldsChanged?.()
      const fieldName = allFields.find((item) => item.id === fieldId)?.name ?? `Court #${fieldId}`
      onNotify?.(
        'success',
        'Pricing updated',
        `${fieldName} · ${saved.length} rule${saved.length === 1 ? '' : 's'}`,
      )
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      throw cause
    } finally {
      setPricingSubmitting(false)
    }
  }

  const maintenanceWindows = sample ? sample.maintenance : liveMaintenance

  const createMaintenance = async (input: {
    field_id: number
    start_datetime: string
    end_datetime: string
    description: string | null
    cost: number
  }) => {
    if (!token) {
      sample?.onCreateMaintenance?.(input)
      return
    }
    setMaintenanceSubmitting(true)
    try {
      await maintenanceApi.create(token, input)
      await loadMaintenance()
      onStatusChanged?.()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      throw cause
    } finally {
      setMaintenanceSubmitting(false)
    }
  }

  const deleteMaintenance = async (maintenanceId: number) => {
    if (!token) {
      sample?.onDeleteMaintenance?.(maintenanceId)
      return
    }
    setMaintenanceSubmitting(true)
    try {
      await maintenanceApi.remove(token, maintenanceId)
      await loadMaintenance()
      onStatusChanged?.()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      throw cause
    } finally {
      setMaintenanceSubmitting(false)
    }
  }

  const report = useMemo(
    () => (sample ? sample.buildReport(rows, reportDays) : liveReport),
    [sample, rows, reportDays, liveReport],
  )

  const selectedPaymentBooking = useMemo(
    () =>
      paymentBookingId === null
        ? null
        : rows.find((row) => row.booking_id === paymentBookingId) ?? null,
    [rows, paymentBookingId],
  )

  const selectedExtrasBooking = useMemo(
    () =>
      extrasBookingId === null
        ? null
        : rows.find((row) => row.booking_id === extrasBookingId) ?? null,
    [rows, extrasBookingId],
  )

  const openExtrasModal = (bookingId: number) => {
    setExtrasBookingId(bookingId)
    setExtrasError(null)
  }

  const closeExtrasModal = () => {
    setExtrasBookingId(null)
    setExtrasError(null)
  }

  const addBookingExtra = async (
    row: ApiBooking,
    serviceId: number,
    quantity: number,
  ): Promise<boolean> => {
    if (extrasSubmitting) return false
    setExtrasError(null)
    if (!token) {
      try {
        sample?.onAddService?.(row, serviceId, quantity)
        return true
      } catch (cause) {
        setExtrasError(cause instanceof Error ? cause.message : 'Could not add service.')
        return false
      }
    }
    setExtrasSubmitting(true)
    try {
      await bookingsApi.addService(token, row.booking_id, serviceId, quantity)
      await load()
      onStatusChanged?.()
      return true
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return false
      }
      onStatusChanged?.()
      setExtrasError(cause instanceof Error ? cause.message : 'Could not add service.')
      return false
    } finally {
      setExtrasSubmitting(false)
    }
  }

  const selectedPayments = useMemo(() => {
    if (paymentBookingId === null) return undefined
    if (sample) return sample.paymentsByBooking[paymentBookingId] ?? []
    return paymentHistory?.bookingId === paymentBookingId ? paymentHistory.items : undefined
  }, [paymentBookingId, sample, paymentHistory])

  const selectedInvoice = useMemo<ApiInvoice | null>(() => {
    if (invoiceBookingId === null) return null
    if (sample) {
      const row = rows.find((item) => item.booking_id === invoiceBookingId)
      if (!row) return null
      const address =
        pitches.find((pitch) => pitch.id === row.field_id)?.address ?? pitches[0]?.address ?? ''
      return buildOfflineInvoiceFromApiBooking(
        row,
        sample.paymentsByBooking[invoiceBookingId] ?? [],
        address,
      )
    }
    return liveInvoice?.bookingId === invoiceBookingId ? liveInvoice.data : null
  }, [invoiceBookingId, sample, rows, pitches, liveInvoice])

  const selectedPricingField = useMemo(
    () =>
      pricingFieldId === null
        ? null
        : allFields.find((item) => item.id === pricingFieldId) ?? null,
    [allFields, pricingFieldId],
  )

  const selectedPricingRules = useMemo(() => {
    if (pricingFieldId === null) return undefined
    if (sample) return sample.pricingByField[pricingFieldId] ?? []
    return livePricing?.fieldId === pricingFieldId ? livePricing.rules : undefined
  }, [pricingFieldId, sample, livePricing])

  const confirmDeposit = async (row: ApiBooking) => {
    if (busyId !== null || paymentSubmitting) return
    if (!token) {
      setError(null)
      setPaymentActionError(null)
      try {
        sample?.onRecordPayment?.(row, { payment_type: 'DEPOSIT' })
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Could not confirm deposit'
        if (paymentBookingId === row.booking_id) setPaymentActionError(message)
        else setError(message)
      }
      return
    }
    setBusyId(row.booking_id)
    setPaymentSubmitting(true)
    setError(null)
    setPaymentActionError(null)
    try {
      await paymentsApi.record(token, { booking_id: row.booking_id, payment_type: 'DEPOSIT' })
      await Promise.all([
        load(),
        ...(paymentBookingId === row.booking_id ? [loadPaymentHistory(row.booking_id)] : []),
      ])
      onStatusChanged?.()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return
      }
      const message = cause instanceof Error ? cause.message : 'Could not confirm deposit'
      if (paymentBookingId === row.booking_id) setPaymentActionError(message)
      else setError(message)
    } finally {
      setBusyId(null)
      setPaymentSubmitting(false)
    }
  }

  const recordSettlement = async (
    row: ApiBooking,
    input: {
      amount: number
      payment_type: 'FULL' | 'REMAINDER'
      payment_method: PaymentMethod
    },
  ): Promise<boolean> => {
    if (paymentSubmitting) return false
    setPaymentActionError(null)
    if (!token) {
      try {
        sample?.onRecordPayment?.(row, input)
        return true
      } catch (cause) {
        setPaymentActionError(
          cause instanceof Error ? cause.message : 'Could not record payment.',
        )
        return false
      }
    }
    setPaymentSubmitting(true)
    try {
      await paymentsApi.record(token, {
        booking_id: row.booking_id,
        amount: input.amount,
        payment_type: input.payment_type,
        payment_method: input.payment_method,
      })
      await Promise.all([load(), loadPaymentHistory(row.booking_id)])
      onStatusChanged?.()
      return true
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return false
      }
      setPaymentActionError(
        cause instanceof Error ? cause.message : 'Could not record payment.',
      )
      return false
    } finally {
      setPaymentSubmitting(false)
    }
  }

  const issueRefund = async (
    row: ApiBooking,
    input: { amount: number; payment_method: PaymentMethod },
  ): Promise<boolean> => {
    if (paymentSubmitting) return false
    setPaymentActionError(null)
    if (!token) {
      try {
        sample?.onRecordPayment?.(row, {
          payment_type: 'REFUND',
          amount: input.amount,
          payment_method: input.payment_method,
        })
        return true
      } catch (cause) {
        setPaymentActionError(cause instanceof Error ? cause.message : 'Could not issue refund.')
        return false
      }
    }
    setPaymentSubmitting(true)
    try {
      await paymentsApi.record(token, {
        booking_id: row.booking_id,
        amount: input.amount,
        payment_type: 'REFUND',
        payment_method: input.payment_method,
      })
      await Promise.all([load(), loadPaymentHistory(row.booking_id)])
      onStatusChanged?.()
      return true
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onUnauthorized?.()
        return false
      }
      setPaymentActionError(cause instanceof Error ? cause.message : 'Could not issue refund.')
      return false
    } finally {
      setPaymentSubmitting(false)
    }
  }

  const depositAction = (row: ApiBooking) => {
    if (!row.pending_deposit_amount || FINAL.has(row.status)) return null
    return (
      <div className="mt-1">
        {row.pending_deposit_method && (
          <span className="block text-xs text-ink-muted">
            {paymentMethodLabel(row.pending_deposit_method)}
          </span>
        )}
        <button
          type="button"
          className={`${buttonClass('secondary', 'sm')} mt-1 whitespace-nowrap`}
          aria-label={`Confirm deposit for BK-${row.booking_id} after verifying receipt`}
          disabled={busyId !== null || paymentSubmitting}
          onClick={() => void confirmDeposit(row)}
        >
          Confirm deposit
        </button>
      </div>
    )
  }

  const changeStatus = async (bookingId: number, status: string) => {
    if (!token) {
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

  const createWalkIn = async (payload: ValidatedWalkInPayload): Promise<ApiBooking> => {
    if (!token) {
      if (!sample?.onCreateWalkIn) {
        throw new Error('Walk-in bookings are unavailable.')
      }
      const created = sample.onCreateWalkIn(payload)
      if (scope === 'day' && created.booking_date !== date) {
        onSelectDate?.(created.booking_date)
      }
      return created
    }
    const created = await bookingsApi.create(token, payload)
    await load()
    onStatusChanged?.()
    if (scope === 'day' && created.booking_date !== date) {
      onSelectDate?.(created.booking_date)
    }
    return created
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
  const trimmedQuery = query.trim()
  const searched = useMemo(
    () =>
      trimmedQuery === ''
        ? scoped
        : scoped.filter((row) => matchesAdminBookingQuery(row, trimmedQuery)),
    [scoped, trimmedQuery],
  )
  const otherDateMatchCount = useMemo(() => {
    if (trimmedQuery === '' || scope !== 'day') return 0
    return rows.filter(
      (row) => row.booking_date !== date && matchesAdminBookingQuery(row, trimmedQuery),
    ).length
  }, [rows, date, scope, trimmedQuery])
  const pendingCount = useMemo(
    () => searched.filter((row) => row.status === 'PENDING').length,
    [searched],
  )
  const visible = useMemo(
    () => (onlyPending ? searched.filter((row) => row.status === 'PENDING') : searched),
    [searched, onlyPending],
  )

  const period = `${reportDays} days`

  return (
    <div className="flex flex-col gap-6">
      {isSample && (
        <p className="border-y border-line py-2.5 font-serif text-sm italic text-ink-muted">
          Offline demo: these bookings and figures are sample data built from today&apos;s
          schedule. Status and payment changes stay in this browser tab.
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
        <AdminAnalyticsPanel
          report={report}
          period={reportDays}
          loading={!isSample && reportLoading}
          isSample={isSample}
          statusLabel={statusLabel}
          onPeriodChange={handlePeriodChange}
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
            {isAdmin && pitches.length > 0 && (
              <button
                type="button"
                onClick={() => setWalkInOpen(true)}
                className={buttonClass('primary', 'sm')}
              >
                New walk-in
              </button>
            )}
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

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <label htmlFor="admin-bookings-search" className="sr-only">
              Search bookings by guest, phone, serial, or court
            </label>
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="admin-bookings-search"
              name="adminBookingsSearch"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Guest, phone, serial or court"
              className="h-11 w-full rounded-[2px] border border-line-strong bg-surface pl-9 pr-3 text-sm text-ink transition placeholder:text-ink-muted/90 focus-visible:border-ink sm:h-10"
            />
          </div>
          {trimmedQuery !== '' && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
              <span aria-live="polite" className="tabular-nums">
                {visible.length} {visible.length === 1 ? 'match' : 'matches'}
                {scope === 'day' ? ` on ${formatRelativeDate(date).toLowerCase()}` : ''}
              </span>
              {otherDateMatchCount > 0 && (
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={buttonClass('link')}
                >
                  Show all dates (+{otherDateMatchCount})
                </button>
              )}
              <button
                type="button"
                onClick={() => setQuery('')}
                className={buttonClass('link')}
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={trimmedQuery !== '' ? <SearchIcon className="size-6" /> : <CalendarIcon className="size-6" />}
              title={
                trimmedQuery !== ''
                  ? `No bookings match “${trimmedQuery}”`
                  : onlyPending
                    ? 'No pending bookings'
                    : scope === 'day'
                      ? `No bookings for ${formatRelativeDate(date).toLowerCase()}`
                      : 'No bookings yet'
              }
              description={
                trimmedQuery !== ''
                  ? otherDateMatchCount > 0
                    ? `${otherDateMatchCount} matching ${otherDateMatchCount === 1 ? 'booking is' : 'bookings are'} on other dates.`
                    : 'Try a guest name, phone number, serial like “BK-1001”, or court name.'
                  : onlyPending
                    ? 'Every booking in this view has already been handled.'
                    : scope === 'day'
                      ? 'Pick another date with "Day", show all dates, or create a walk-in booking.'
                      : 'Bookings created by customers or at the desk will appear here.'
              }
              action={
                trimmedQuery !== '' ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Clear search
                    </button>
                    {otherDateMatchCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setScope('all')}
                        className={buttonClass('primary', 'sm')}
                      >
                        Show all dates
                      </button>
                    )}
                  </div>
                ) : undefined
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
                const payment = paymentSummary(raw)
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
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-medium text-ink">{raw.user_name}</p>
                          {isWalkInBooking(raw) && <Badge tone="neutral">Walk-in</Badge>}
                        </div>
                        {raw.walk_in_phone && (
                          <p className="text-xs tabular-nums text-ink-muted">
                            {raw.walk_in_phone}
                          </p>
                        )}
                        <p className="text-xs text-ink-muted">
                          {raw.field_name} ·{' '}
                          {scope === 'all' && <>{formatDate(booking.date)} · </>}
                          <span className="whitespace-nowrap">
                            {formatTimeRange(booking.startTime, booking.durationHours)}
                          </span>
                        </p>
                        {raw.services.length > 0 && (
                          <p className="mt-0.5 truncate text-xs text-ink-muted">
                            Extras:{' '}
                            {raw.services
                              .map((item) => `${item.quantity}× ${item.name}`)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="whitespace-nowrap text-sm font-semibold text-ink">
                          {formatCurrency(raw.total_amount)}
                        </p>
                        <p className={`text-xs ${paymentToneClass[payment.tone]}`}>
                          {payment.label}
                        </p>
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
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPaymentsModal(raw.booking_id)}
                          aria-label={`Payments for BK-${raw.booking_id}, ${raw.user_name}`}
                          className={`${buttonClass('secondary', 'sm')} shrink-0`}
                        >
                          Payments
                        </button>
                        <button
                          type="button"
                          onClick={() => openInvoiceModal(raw.booking_id)}
                          aria-label={`Invoice for BK-${raw.booking_id}, ${raw.user_name}`}
                          className={`${buttonClass('secondary', 'sm')} shrink-0`}
                        >
                          Invoice
                        </button>
                        {canAddBookingServices(raw.status) && services.length > 0 && (
                          <button
                            type="button"
                            onClick={() => openExtrasModal(raw.booking_id)}
                            aria-label={`Extras for BK-${raw.booking_id}, ${raw.user_name}`}
                            className={`${buttonClass('secondary', 'sm')} shrink-0`}
                          >
                            Extras
                          </button>
                        )}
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
                          className="min-w-28 flex-1"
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
                    const payment = paymentSummary(raw)
                    return (
                      <tr key={raw.booking_id} className="border-b border-line/70">
                        <td className="whitespace-nowrap py-2.5 pr-3 text-xs font-semibold tabular-nums tracking-[0.04em] text-ink">
                          BK-{raw.booking_id}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-ink">{raw.user_name}</span>
                            {isWalkInBooking(raw) && <Badge tone="neutral">Walk-in</Badge>}
                          </div>
                          {raw.walk_in_phone && (
                            <span className="mt-0.5 block text-xs tabular-nums text-ink-muted">
                              {raw.walk_in_phone}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-ink-muted">
                          <span>{raw.field_name}</span>
                          {raw.services.length > 0 && (
                            <span className="mt-0.5 block text-xs text-ink-muted">
                              {raw.services
                                .map((item) => `${item.quantity}× ${item.name}`)
                                .join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-ink-muted">
                          {scope === 'all' && <>{formatDate(booking.date)} · </>}
                          {formatTimeRange(booking.startTime, booking.durationHours)}
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums">
                          <span className="whitespace-nowrap font-semibold text-ink">
                            {formatCurrency(raw.total_amount)}
                          </span>
                          <span className={`block text-xs ${paymentToneClass[payment.tone]}`}>
                            {payment.label}
                          </span>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openPaymentsModal(raw.booking_id)}
                              aria-label={`Payments for BK-${raw.booking_id}, ${raw.user_name}`}
                              className={buttonClass('secondary', 'sm')}
                            >
                              Payments
                            </button>
                            <button
                              type="button"
                              onClick={() => openInvoiceModal(raw.booking_id)}
                              aria-label={`Invoice for BK-${raw.booking_id}, ${raw.user_name}`}
                              className={buttonClass('secondary', 'sm')}
                            >
                              Invoice
                            </button>
                            {canAddBookingServices(raw.status) && services.length > 0 && (
                              <button
                                type="button"
                                onClick={() => openExtrasModal(raw.booking_id)}
                                aria-label={`Extras for BK-${raw.booking_id}, ${raw.user_name}`}
                                className={buttonClass('secondary', 'sm')}
                              >
                                Extras
                              </button>
                            )}
                            {raw.pending_deposit_amount && !FINAL.has(raw.status) ? (
                              <button
                                type="button"
                                className={`${buttonClass('secondary', 'sm')} whitespace-nowrap`}
                                aria-label={`Confirm deposit for BK-${raw.booking_id} after verifying receipt`}
                                disabled={busyId !== null || paymentSubmitting}
                                onClick={() => void confirmDeposit(raw)}
                              >
                                Confirm deposit
                              </button>
                            ) : null}
                          </div>
                          {!!raw.pending_deposit_amount &&
                            !FINAL.has(raw.status) &&
                            raw.pending_deposit_method && (
                              <span className="mt-1 block text-xs text-ink-muted">
                                Deposit via {paymentMethodLabel(raw.pending_deposit_method)}
                              </span>
                            )}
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

      {isAdmin && (
        <MaintenancePanel
          pitches={pitches}
          windows={maintenanceWindows}
          defaultDate={date}
          loading={!isSample && maintenanceLoading}
          error={!isSample ? maintenanceError : null}
          submitting={maintenanceSubmitting}
          onRetry={() => void loadMaintenance()}
          onCreate={createMaintenance}
          onDelete={deleteMaintenance}
        />
      )}

      {isAdmin && (
        <PitchManagementPanel
          fields={allFields}
          submitting={fieldSubmitting}
          onCreateField={createField}
          onUpdateField={updateField}
          onOpenPricing={openPricingModal}
        />
      )}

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
      {walkInOpen && (
        <WalkInBookingModal
          pitches={pitches}
          initialDate={date}
          token={token}
          offlineContext={
            sample
              ? {
                  bookings: sample.bookings,
                  walkIns: sample.walkIns,
                  maintenance: sample.maintenance,
                }
              : undefined
          }
          onUnauthorized={onUnauthorized}
          onCreate={createWalkIn}
          onOpenPayments={(bookingId) => openPaymentsModal(bookingId)}
          onOpenExtras={
            services.length > 0 ? (bookingId) => openExtrasModal(bookingId) : undefined
          }
          onClose={() => setWalkInOpen(false)}
        />
      )}

      <BookingExtrasModal
        booking={selectedExtrasBooking}
        services={services}
        submitting={extrasSubmitting}
        error={extrasError}
        onAddService={addBookingExtra}
        onClose={closeExtrasModal}
      />

      <PaymentLedgerModal
        booking={selectedPaymentBooking}
        role={role}
        payments={selectedPayments}
        loading={Boolean(token) && paymentLoading}
        error={token ? paymentHistoryError : null}
        submitting={paymentSubmitting}
        actionError={paymentActionError}
        onRetry={() => {
          if (paymentBookingId !== null) void loadPaymentHistory(paymentBookingId)
        }}
        onConfirmDeposit={confirmDeposit}
        onRecordPayment={recordSettlement}
        onRefund={issueRefund}
        onViewInvoice={(bookingId) => {
          closePaymentsModal()
          openInvoiceModal(bookingId)
        }}
        onClose={closePaymentsModal}
      />

      <InvoiceModal
        open={invoiceBookingId !== null}
        invoice={selectedInvoice}
        loading={Boolean(token) && invoiceLoading}
        error={token ? invoiceError : null}
        onRetry={
          invoiceBookingId !== null ? () => void loadInvoice(invoiceBookingId) : undefined
        }
        onClose={closeInvoiceModal}
      />

      <PricingRulesModal
        field={selectedPricingField}
        rules={selectedPricingRules}
        loading={Boolean(token) && pricingLoading}
        error={token ? pricingError : null}
        submitting={pricingSubmitting}
        onRetry={pricingFieldId !== null ? () => void loadPricing(pricingFieldId) : undefined}
        onSave={savePricing}
        onClose={closePricingModal}
      />
    </div>
  )
}

export default AdminDashboard
