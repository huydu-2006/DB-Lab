import { useMemo, useState } from 'react'
import type { ApiMaintenance } from '../lib/api'
import { APP_TIME_ZONE } from '../lib/booking'
import { formatCurrency, todayISOIn } from '../lib/format'
import {
  formatMaintenanceWindow,
  maintenanceLifecycle,
  validateMaintenanceDraft,
} from '../lib/maintenance'
import { nowVietnamISO } from '../lib/payments'
import type { Pitch } from '../lib/types'
import { Badge, EmptyState } from './ui/Badge'
import { Field, Select, inputClass } from './ui/Field'
import { AlertIcon, CalendarIcon } from './ui/Icons'
import { buttonClass } from './ui/button'

type MaintenancePanelProps = {
  pitches: readonly Pitch[]
  windows: readonly ApiMaintenance[]
  defaultDate: string
  loading?: boolean
  error?: string | null
  submitting?: boolean
  onRetry?: () => void
  onCreate: (input: {
    field_id: number
    start_datetime: string
    end_datetime: string
    description: string | null
    cost: number
  }) => Promise<void>
  onDelete: (maintenanceId: number) => Promise<void>
}

const lifecycleBadge = {
  active: { tone: 'danger' as const, label: 'Active now' },
  upcoming: { tone: 'prime' as const, label: 'Scheduled' },
  past: { tone: 'neutral' as const, label: 'Past' },
}

/**
 * Admin-only maintenance scheduler: lists downtime windows, adds new windows
 * (surfacing 409 booking-overlap conflicts from the DB trigger), and removes them.
 */
export function MaintenancePanel({
  pitches,
  windows,
  defaultDate,
  loading = false,
  error = null,
  submitting = false,
  onRetry,
  onCreate,
  onDelete,
}: MaintenancePanelProps) {
  const [formOpen, setFormOpen] = useState(false)
  const [filterFieldId, setFilterFieldId] = useState<string>('all')
  const [fieldId, setFieldId] = useState<number>(() => pitches[0]?.id ?? 1)
  const [date, setDate] = useState(defaultDate)
  const [startTime, setStartTime] = useState('08:00')
  const [endTime, setEndTime] = useState('10:00')
  const [description, setDescription] = useState('')
  const [cost, setCost] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const today = todayISOIn(APP_TIME_ZONE)
  const nowISO = nowVietnamISO()

  const activeFieldId = pitches.some((pitch) => pitch.id === fieldId)
    ? fieldId
    : (pitches[0]?.id ?? fieldId)

  const visible = useMemo(
    () =>
      filterFieldId === 'all'
        ? windows
        : windows.filter((item) => String(item.field_id) === filterFieldId),
    [windows, filterFieldId],
  )

  const submitForm = async () => {
    const validated = validateMaintenanceDraft({
      fieldId: activeFieldId,
      date,
      startTime,
      endTime,
      description,
      cost,
    })
    if ('error' in validated) {
      setFormError(validated.error)
      return
    }
    setFormError(null)
    try {
      await onCreate(validated)
      setDescription('')
      setCost('')
      setFormOpen(false)
    } catch (cause) {
      setFormError(
        cause instanceof Error ? cause.message : 'Could not schedule maintenance window.',
      )
    }
  }

  const confirmDelete = async (id: number) => {
    setDeleteError(null)
    try {
      await onDelete(id)
      setConfirmDeleteId(null)
    } catch (cause) {
      setDeleteError(
        cause instanceof Error ? cause.message : 'Could not remove maintenance window.',
      )
    }
  }

  return (
    <section
      aria-labelledby="admin-maintenance-heading"
      className="plate-frame rounded-[2px] bg-surface p-[4px]"
    >
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="admin-maintenance-heading" className="font-display text-xl text-ink">
              Maintenance schedule
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Admin only · blocks customer slots with reason and rejects overlaps with active
              bookings
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pitches.length > 0 && (
              <Select
                name="maintenanceFieldFilter"
                value={filterFieldId}
                compact
                aria-label="Filter maintenance by court"
                onChange={(event) => setFilterFieldId(event.target.value)}
                className="w-48"
              >
                <option value="all">All courts ({windows.length})</option>
                {pitches.map((pitch) => (
                  <option key={pitch.id} value={String(pitch.id)}>
                    {pitch.name}
                  </option>
                ))}
              </Select>
            )}
            <button
              type="button"
              aria-expanded={formOpen}
              onClick={() => {
                setFormOpen((open) => !open)
                setFormError(null)
                if (!formOpen) setDate(defaultDate)
              }}
              className={buttonClass(formOpen ? 'secondary' : 'primary', 'sm')}
            >
              {formOpen ? 'Close form' : 'Schedule maintenance'}
            </button>
          </div>
        </div>

        {formOpen && (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void submitForm()
            }}
            className="mt-4 rounded-[2px] border border-line bg-plate-tint p-4"
          >
            <h4 className="field-label">New maintenance window</h4>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Court" htmlFor="maint-field">
                <Select
                  id="maint-field"
                  name="maintenanceField"
                  value={String(activeFieldId)}
                  disabled={submitting}
                  onChange={(event) => {
                    setFieldId(Number(event.target.value))
                    setFormError(null)
                  }}
                >
                  {pitches.map((pitch) => (
                    <option key={pitch.id} value={pitch.id}>
                      {pitch.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Date" htmlFor="maint-date">
                <input
                  id="maint-date"
                  name="maintenanceDate"
                  type="date"
                  value={date}
                  disabled={submitting}
                  onChange={(event) => {
                    setDate(event.target.value)
                    setFormError(null)
                  }}
                  className={inputClass}
                />
              </Field>

              <Field label="Start time" htmlFor="maint-start">
                <input
                  id="maint-start"
                  name="maintenanceStart"
                  type="time"
                  value={startTime}
                  disabled={submitting}
                  onChange={(event) => {
                    setStartTime(event.target.value)
                    setFormError(null)
                  }}
                  className={inputClass}
                />
              </Field>

              <Field label="End time" htmlFor="maint-end">
                <input
                  id="maint-end"
                  name="maintenanceEnd"
                  type="time"
                  value={endTime}
                  disabled={submitting}
                  onChange={(event) => {
                    setEndTime(event.target.value)
                    setFormError(null)
                  }}
                  className={inputClass}
                />
              </Field>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px]">
              <Field label="Reason shown to players" htmlFor="maint-reason">
                <input
                  id="maint-reason"
                  name="maintenanceReason"
                  type="text"
                  maxLength={500}
                  value={description}
                  disabled={submitting}
                  placeholder="e.g. Turf brushing, floodlight repair, net replacement"
                  onChange={(event) => {
                    setDescription(event.target.value)
                    setFormError(null)
                  }}
                  className={inputClass}
                />
              </Field>

              <Field label="Estimated cost (₫)" htmlFor="maint-cost">
                <input
                  id="maint-cost"
                  name="maintenanceCost"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1000"
                  value={cost}
                  disabled={submitting}
                  placeholder="0"
                  onChange={(event) => {
                    setCost(event.target.value)
                    setFormError(null)
                  }}
                  className={inputClass}
                />
              </Field>
            </div>

            {formError && (
              <p
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
              >
                <AlertIcon className="mt-0.5 size-4 shrink-0" />
                {formError}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setFormOpen(false)
                  setFormError(null)
                }}
                className={buttonClass('secondary', 'md')}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || pitches.length === 0}
                className={buttonClass('primary', 'md')}
              >
                {submitting ? 'Saving…' : 'Save maintenance window'}
              </button>
            </div>
          </form>
        )}

        {deleteError && (
          <p
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {deleteError}
          </p>
        )}

        {error ? (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <span className="flex items-start gap-2">
              <AlertIcon className="mt-0.5 size-4 shrink-0" />
              {error}
            </span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="h-11 rounded-[2px] border border-danger/30 bg-surface px-3 text-sm font-semibold text-danger transition hover:bg-danger-soft focus-visible:outline-danger sm:h-9"
              >
                Try again
              </button>
            )}
          </div>
        ) : loading ? (
          <div aria-busy="true" className="mt-4 flex flex-col gap-2">
            <span className="sr-only">Loading maintenance schedule…</span>
            <div className="h-14 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
            <div className="h-14 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
          </div>
        ) : visible.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<CalendarIcon className="size-6" />}
              title={
                filterFieldId === 'all'
                  ? 'No maintenance windows scheduled'
                  : 'No maintenance scheduled for this court'
              }
              description="Scheduled windows block customer booking slots and explain the reason in the booking dialog."
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {visible.map((item) => {
              const state = maintenanceLifecycle(item, nowISO)
              const badge = lifecycleBadge[state]
              const confirmingDelete = confirmDeleteId === item.id
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{item.field_name}</span>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <span className="text-xs tabular-nums text-ink-muted">
                        {formatMaintenanceWindow(item.start_datetime, item.end_datetime, today)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-ink-muted">
                      {item.description ?? 'Scheduled maintenance'}
                      {item.cost > 0 && (
                        <span className="whitespace-nowrap tabular-nums">
                          {' '}
                          · {formatCurrency(item.cost)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {confirmingDelete ? (
                      <>
                        <span className="text-sm text-ink">Remove window?</span>
                        <button
                          type="button"
                          autoFocus
                          disabled={submitting}
                          onClick={() => void confirmDelete(item.id)}
                          className={buttonClass('danger', 'sm')}
                        >
                          {submitting ? 'Removing…' : 'Yes, remove'}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmDeleteId(null)}
                          className={buttonClass('secondary', 'sm')}
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setDeleteError(null)
                          setConfirmDeleteId(item.id)
                        }}
                        aria-label={`Remove maintenance on ${item.field_name}`}
                        className={`${buttonClass('secondary', 'sm')} hover:border-danger/50 hover:text-danger focus-visible:outline-danger`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
