import { useMemo, useState } from 'react'
import type {
  ApiField,
  ApiPriceRule,
  ApiPriceRuleInput,
  ApiPriceRuleLabel,
} from '../lib/api'
import { formatCurrency } from '../lib/format'
import {
  DAY_OF_WEEK_LABELS,
  HALF_HOUR_TIMES,
  PRICE_LABEL_OPTIONS,
  buildStandardPriceRules,
  validatePricingRules,
} from '../lib/management'
import { Select, inputClass } from './ui/Field'
import { AlertIcon } from './ui/Icons'
import { Modal } from './ui/Modal'
import { buttonClass } from './ui/button'

type DraftRule = {
  key: number
  day_of_week: number
  start_time: string
  end_time: string
  priceInput: string
  label: ApiPriceRuleLabel
}

type PricingRulesModalProps = {
  field: ApiField | null
  rules: readonly ApiPriceRule[] | undefined
  loading: boolean
  error: string | null
  submitting: boolean
  onRetry?: () => void
  onSave: (fieldId: number, rules: ApiPriceRuleInput[]) => Promise<void>
  onClose: () => void
}

let draftKeySeq = 1

function toDrafts(rules: readonly ApiPriceRule[]): DraftRule[] {
  return rules.map((rule) => ({
    key: draftKeySeq++,
    day_of_week: rule.day_of_week,
    start_time: rule.start_time.slice(0, 5),
    end_time: rule.end_time.slice(0, 5),
    priceInput: String(rule.price_per_hour),
    label: rule.label,
  }))
}

function PricingEditorBody({
  field,
  initialRules,
  submitting,
  onSave,
  onClose,
}: {
  field: ApiField
  initialRules: readonly ApiPriceRule[]
  submitting: boolean
  onSave: (fieldId: number, rules: ApiPriceRuleInput[]) => Promise<void>
  onClose: () => void
}) {
  const [drafts, setDrafts] = useState<DraftRule[]>(() => toDrafts(initialRules))
  const [dayFilter, setDayFilter] = useState<number | 'all'>('all')
  const [saveError, setSaveError] = useState<string | null>(null)

  const parsedPayload = useMemo<ApiPriceRuleInput[]>(
    () =>
      drafts.map((draft) => ({
        day_of_week: draft.day_of_week,
        start_time: draft.start_time,
        end_time: draft.end_time,
        price_per_hour: Number(draft.priceInput.trim()),
        label: draft.label,
      })),
    [drafts],
  )

  const validationError = useMemo(
    () => validatePricingRules(parsedPayload),
    [parsedPayload],
  )

  const visibleDrafts = useMemo(
    () =>
      dayFilter === 'all'
        ? drafts
        : drafts.filter((draft) => draft.day_of_week === dayFilter),
    [drafts, dayFilter],
  )

  const updateDraft = (key: number, patch: Partial<DraftRule>) => {
    setSaveError(null)
    setDrafts((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    )
  }

  const removeDraft = (key: number) => {
    setSaveError(null)
    setDrafts((current) => current.filter((item) => item.key !== key))
  }

  const addDraft = () => {
    setSaveError(null)
    const day = dayFilter === 'all' ? 1 : dayFilter
    const existingForDay = drafts
      .filter((item) => item.day_of_week === day)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
    const lastEnd = existingForDay[existingForDay.length - 1]?.end_time
    const start = lastEnd && lastEnd < field.closeAt ? lastEnd : field.openAt
    const end = start < '17:00' && '17:00' <= field.closeAt ? '17:00' : field.closeAt
    const safeEnd = end > start ? end : HALF_HOUR_TIMES[HALF_HOUR_TIMES.length - 1]
    const isWeekend = day === 0 || day === 6
    setDrafts((current) => [
      ...current,
      {
        key: draftKeySeq++,
        day_of_week: day,
        start_time: start,
        end_time: safeEnd,
        priceInput: String(field.basePricePerHour),
        label: start >= '17:00' ? 'PEAK' : isWeekend ? 'WEEKEND' : 'OFF_PEAK',
      },
    ])
  }

  const resetStandard = () => {
    setSaveError(null)
    setDrafts(
      toDrafts(
        buildStandardPriceRules(field.id, field.basePricePerHour, field.openAt, field.closeAt),
      ),
    )
  }

  const handleSave = async () => {
    if (validationError) {
      setSaveError(validationError)
      return
    }
    setSaveError(null)
    try {
      await onSave(field.id, parsedPayload)
      onClose()
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Could not save pricing rules.')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Pricing · ${field.name}`}
      description={`Base rate ${formatCurrency(field.basePricePerHour)}/h · ${field.openAt}–${field.closeAt} · Uncovered slots use base rate`}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs tabular-nums text-ink-muted">
            {drafts.length} {drafts.length === 1 ? 'rule' : 'rules'} configured
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className={`${buttonClass('secondary', 'md')} flex-1 sm:flex-none`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || validationError !== null}
              onClick={() => void handleSave()}
              className={`${buttonClass('primary', 'md')} flex-1 sm:flex-none`}
            >
              {submitting ? 'Saving…' : 'Save price table'}
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Filter rules by day" className="flex flex-wrap gap-1">
            <button
              type="button"
              aria-pressed={dayFilter === 'all'}
              onClick={() => setDayFilter('all')}
              className={
                dayFilter === 'all'
                  ? 'min-h-11 rounded-[2px] bg-ink px-2.5 text-xs font-semibold text-white sm:min-h-8'
                  : 'min-h-11 rounded-[2px] border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-muted hover:border-ink hover:text-ink sm:min-h-8'
              }
            >
              All
            </button>
            {DAY_OF_WEEK_LABELS.map((label, dayIndex) => (
              <button
                key={label}
                type="button"
                aria-pressed={dayFilter === dayIndex}
                onClick={() => setDayFilter(dayIndex)}
                className={
                  dayFilter === dayIndex
                    ? 'min-h-11 rounded-[2px] bg-ink px-2.5 text-xs font-semibold text-white sm:min-h-8'
                    : 'min-h-11 rounded-[2px] border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink-muted hover:border-ink hover:text-ink sm:min-h-8'
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={resetStandard}
              className={buttonClass('link')}
            >
              Reset standard tiers
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={addDraft}
              className={buttonClass('secondary', 'sm')}
            >
              Add rule
            </button>
          </div>
        </div>

        {(saveError || validationError) && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {saveError ?? validationError}
          </p>
        )}

        {visibleDrafts.length === 0 ? (
          <p className="rounded-[2px] border border-line bg-plate-tint p-4 font-serif text-sm italic text-ink-muted">
            No custom price windows {dayFilter === 'all' ? 'configured' : `for ${DAY_OF_WEEK_LABELS[dayFilter]}`}. Uncovered slots fall back to the base rate ({formatCurrency(field.basePricePerHour)}/h).
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {visibleDrafts.map((rule) => (
              <li
                key={rule.key}
                className="grid grid-cols-2 gap-2 rounded-[2px] border border-line bg-plate-tint p-2.5 sm:grid-cols-[82px_92px_92px_1fr_112px_auto] sm:items-center"
              >
                <Select
                  id={`rule-day-${rule.key}`}
                  name={`ruleDay-${rule.key}`}
                  compact
                  aria-label="Day of week"
                  value={String(rule.day_of_week)}
                  disabled={submitting}
                  onChange={(event) =>
                    updateDraft(rule.key, { day_of_week: Number(event.target.value) })
                  }
                >
                  {DAY_OF_WEEK_LABELS.map((label, dayIndex) => (
                    <option key={label} value={dayIndex}>
                      {label}
                    </option>
                  ))}
                </Select>

                <Select
                  id={`rule-start-${rule.key}`}
                  name={`ruleStart-${rule.key}`}
                  compact
                  aria-label="Start time"
                  value={rule.start_time}
                  disabled={submitting}
                  onChange={(event) => updateDraft(rule.key, { start_time: event.target.value })}
                >
                  {HALF_HOUR_TIMES.map((time) => (
                    <option key={time} value={time}>
                      {time}
                    </option>
                  ))}
                </Select>

                <Select
                  id={`rule-end-${rule.key}`}
                  name={`ruleEnd-${rule.key}`}
                  compact
                  aria-label="End time"
                  value={rule.end_time}
                  disabled={submitting}
                  onChange={(event) => updateDraft(rule.key, { end_time: event.target.value })}
                >
                  {HALF_HOUR_TIMES.map((time) => (
                    <option key={time} value={time}>
                      {time}
                    </option>
                  ))}
                </Select>

                <input
                  id={`rule-price-${rule.key}`}
                  name={`rulePrice-${rule.key}`}
                  type="number"
                  inputMode="numeric"
                  min="1000"
                  step="1000"
                  aria-label="Hourly rate in VND"
                  value={rule.priceInput}
                  disabled={submitting}
                  onChange={(event) => updateDraft(rule.key, { priceInput: event.target.value })}
                  className={`${inputClass} sm:h-9`}
                />

                <Select
                  id={`rule-label-${rule.key}`}
                  name={`ruleLabel-${rule.key}`}
                  compact
                  aria-label="Tier label"
                  value={rule.label}
                  disabled={submitting}
                  onChange={(event) =>
                    updateDraft(rule.key, { label: event.target.value as ApiPriceRuleLabel })
                  }
                >
                  {PRICE_LABEL_OPTIONS.map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </Select>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => removeDraft(rule.key)}
                  aria-label={`Remove ${DAY_OF_WEEK_LABELS[rule.day_of_week]} ${rule.start_time}–${rule.end_time} rule`}
                  className={`${buttonClass('secondary', 'sm')} col-span-2 hover:border-danger/50 hover:text-danger focus-visible:outline-danger sm:col-span-1`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-ink-muted">
          Overlapping windows on the same day are blocked by the database trigger. Existing bookings
          keep their recorded price.
        </p>
      </div>
    </Modal>
  )
}

export function PricingRulesModal({
  field,
  rules,
  loading,
  error,
  submitting,
  onRetry,
  onSave,
  onClose,
}: PricingRulesModalProps) {
  if (!field) return null

  if (loading || error || rules === undefined) {
    return (
      <Modal
        open
        onClose={onClose}
        title={`Pricing · ${field.name}`}
        description={`Base rate ${formatCurrency(field.basePricePerHour)}/h · ${field.openAt}–${field.closeAt}`}
        footer={
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={buttonClass('secondary', 'md')}>
              Close
            </button>
          </div>
        }
      >
        {error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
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
        ) : (
          <div aria-busy="true" className="flex flex-col gap-2 py-2">
            <span className="sr-only">Loading pricing rules…</span>
            <div className="h-10 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
            <div className="h-10 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
            <div className="h-10 animate-pulse rounded-[2px] bg-surface-muted motion-reduce:animate-none" />
          </div>
        )}
      </Modal>
    )
  }

  return (
    <PricingEditorBody
      key={`${field.id}-${rules.map((r) => `${r.id}:${r.price_per_hour}`).join(',')}`}
      field={field}
      initialRules={rules}
      submitting={submitting}
      onSave={onSave}
      onClose={onClose}
    />
  )
}
