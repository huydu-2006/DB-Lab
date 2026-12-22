import { useMemo, useState } from 'react'
import type {
  ApiAmenityCode,
  ApiField,
  ApiFieldCreateInput,
  ApiFieldStatus,
  ApiFieldTypeCode,
  ApiFieldUpdateInput,
  ApiSurfaceCode,
} from '../lib/api'
import { formatCurrency } from '../lib/format'
import {
  AMENITY_OPTIONS,
  COURT_NAME_PREFIX,
  FIELD_STATUS_OPTIONS,
  FIELD_TYPE_OPTIONS,
  HALF_HOUR_TIMES,
  SURFACE_OPTIONS,
  amenityLabelToCode,
  extractCourtNumber,
  nextCourtNumber,
  pitchTypeToCode,
  surfaceToCode,
  validateFieldDraft,
} from '../lib/management'
import { Badge, EmptyState } from './ui/Badge'
import { Field, Select, inputClass } from './ui/Field'
import { AlertIcon, CalendarIcon } from './ui/Icons'
import { Modal } from './ui/Modal'
import { buttonClass } from './ui/button'

type PitchManagementPanelProps = {
  fields: readonly ApiField[]
  submitting?: boolean
  onCreateField: (input: ApiFieldCreateInput) => Promise<void>
  onUpdateField: (fieldId: number, input: ApiFieldUpdateInput) => Promise<void>
  onOpenPricing: (field: ApiField) => void
}

const statusBadge = {
  ACTIVE: { tone: 'brand' as const, label: 'Active' },
  MAINTENANCE: { tone: 'prime' as const, label: 'Maintenance' },
  INACTIVE: { tone: 'neutral' as const, label: 'Inactive' },
}

function courtSortKey(field: ApiField): number {
  const num = Number(extractCourtNumber(field.name))
  return Number.isFinite(num) && num > 0 ? num : field.id + 10_000
}

function FieldEditorModal({
  mode,
  initialField,
  suggestedNumber,
  submitting,
  onSaveCreate,
  onSaveUpdate,
  onClose,
}: {
  mode: 'create' | 'edit'
  initialField: ApiField | null
  suggestedNumber: number
  submitting: boolean
  onSaveCreate: (input: ApiFieldCreateInput) => Promise<void>
  onSaveUpdate: (fieldId: number, input: ApiFieldUpdateInput) => Promise<void>
  onClose: () => void
}) {
  const [courtNumber, setCourtNumber] = useState(() =>
    initialField ? extractCourtNumber(initialField.name) : String(suggestedNumber),
  )
  const [fieldType, setFieldType] = useState<ApiFieldTypeCode>(() =>
    initialField ? pitchTypeToCode(initialField.type) : '5v5',
  )
  const [surfaceType, setSurfaceType] = useState<ApiSurfaceCode>(() =>
    initialField ? surfaceToCode(initialField.surface) : 'ARTIFICIAL_TURF',
  )
  const [basePrice, setBasePrice] = useState(() =>
    initialField ? String(initialField.basePricePerHour) : '280000',
  )
  const [openTime, setOpenTime] = useState(() => initialField?.openAt ?? '06:00')
  const [closeTime, setCloseTime] = useState(() => initialField?.closeAt ?? '23:00')
  const [status, setStatus] = useState<ApiFieldStatus>(() =>
    (initialField?.status as ApiFieldStatus) ?? 'ACTIVE',
  )
  const [amenities, setAmenities] = useState<ApiAmenityCode[]>(() =>
    initialField
      ? initialField.amenities
          .map(amenityLabelToCode)
          .filter((code): code is ApiAmenityCode => code !== null)
      : ['FLOODLIGHTS', 'PARKING'],
  )
  const [error, setError] = useState<string | null>(null)

  const toggleAmenity = (code: ApiAmenityCode) => {
    setAmenities((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
    )
  }

  const submit = async () => {
    const validated = validateFieldDraft({
      courtNumber,
      fieldType,
      surfaceType,
      basePrice,
      amenities,
      openTime,
      closeTime,
      status,
    })
    if ('error' in validated) {
      setError(validated.error)
      return
    }
    setError(null)
    try {
      if (mode === 'create') {
        await onSaveCreate({
          name: validated.name,
          field_type: validated.field_type,
          surface_type: validated.surface_type,
          base_price_per_hour: validated.base_price_per_hour,
          amenities: validated.amenities,
          open_time: validated.open_time,
          close_time: validated.close_time,
        })
      } else if (initialField) {
        const diff: ApiFieldUpdateInput = {}
        if (validated.name !== initialField.name) diff.name = validated.name
        if (validated.field_type !== pitchTypeToCode(initialField.type)) {
          diff.field_type = validated.field_type
        }
        if (validated.surface_type !== surfaceToCode(initialField.surface)) {
          diff.surface_type = validated.surface_type
        }
        if (validated.base_price_per_hour !== initialField.basePricePerHour) {
          diff.base_price_per_hour = validated.base_price_per_hour
        }
        const initialAmenityCodes = initialField.amenities
          .map(amenityLabelToCode)
          .filter((code): code is ApiAmenityCode => code !== null)
        const sameAmenities =
          initialAmenityCodes.length === validated.amenities.length &&
          initialAmenityCodes.every((code) => validated.amenities.includes(code))
        if (!sameAmenities) diff.amenities = validated.amenities
        if (validated.open_time !== initialField.openAt) diff.open_time = validated.open_time
        if (validated.close_time !== initialField.closeAt) diff.close_time = validated.close_time
        if (validated.status !== initialField.status) diff.status = validated.status

        if (Object.keys(diff).length === 0) {
          onClose()
          return
        }
        await onSaveUpdate(initialField.id, diff)
      }
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save court.')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'create' ? 'Add court' : `Edit ${initialField?.name ?? 'court'}`}
      description="All courts belong to BK-88 Arena (A1 Lê Thanh Nghị, Bạch Mai, Hà Nội)."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className={`${buttonClass('secondary', 'md')} w-full sm:w-auto`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void submit()}
            className={`${buttonClass('primary', 'md')} w-full sm:w-auto`}
          >
            {submitting
              ? 'Saving…'
              : mode === 'create'
                ? 'Add court'
                : 'Save changes'}
          </button>
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="flex flex-col gap-4"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Court code"
            htmlFor="field-court-number"
            hint={`Saved as "${COURT_NAME_PREFIX}${courtNumber.trim() || '?'}"`}
          >
            <div className="flex items-stretch">
              <span className="inline-flex items-center rounded-l-[2px] border border-r-0 border-line-strong bg-plate-tint px-3 text-xs font-medium text-ink-muted">
                Court
              </span>
              <input
                id="field-court-number"
                name="courtNumber"
                type="number"
                inputMode="numeric"
                min="1"
                max="9999"
                step="1"
                value={courtNumber}
                disabled={submitting}
                onChange={(event) => {
                  setCourtNumber(event.target.value)
                  setError(null)
                }}
                className={`${inputClass} rounded-l-none`}
              />
            </div>
          </Field>

          <Field
            label="Base price (₫ / hour)"
            htmlFor="field-base-price"
            hint={
              mode === 'create'
                ? 'Seeds standard weekday, prime 17:00+, and weekend tiers.'
                : 'Changing base price scales existing weekly price rules.'
            }
          >
            <input
              id="field-base-price"
              name="basePricePerHour"
              type="number"
              inputMode="numeric"
              min="1000"
              step="1000"
              value={basePrice}
              disabled={submitting}
              onChange={(event) => {
                setBasePrice(event.target.value)
                setError(null)
              }}
              className={inputClass}
            />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Format" htmlFor="field-type">
            <Select
              id="field-type"
              name="fieldType"
              value={fieldType}
              disabled={submitting}
              onChange={(event) => setFieldType(event.target.value as ApiFieldTypeCode)}
            >
              {FIELD_TYPE_OPTIONS.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Surface" htmlFor="field-surface">
            <Select
              id="field-surface"
              name="surfaceType"
              value={surfaceType}
              disabled={submitting}
              onChange={(event) => setSurfaceType(event.target.value as ApiSurfaceCode)}
            >
              {SURFACE_OPTIONS.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className={`grid gap-3 ${mode === 'edit' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          <Field label="Opens at" htmlFor="field-open-time">
            <Select
              id="field-open-time"
              name="openTime"
              value={openTime}
              disabled={submitting}
              onChange={(event) => {
                setOpenTime(event.target.value)
                setError(null)
              }}
            >
              {HALF_HOUR_TIMES.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Closes at" htmlFor="field-close-time">
            <Select
              id="field-close-time"
              name="closeTime"
              value={closeTime}
              disabled={submitting}
              onChange={(event) => {
                setCloseTime(event.target.value)
                setError(null)
              }}
            >
              {HALF_HOUR_TIMES.map((time) => (
                <option key={time} value={time}>
                  {time}
                </option>
              ))}
            </Select>
          </Field>

          {mode === 'edit' && (
            <Field label="Status" htmlFor="field-status">
              <Select
                id="field-status"
                name="fieldStatus"
                value={status}
                disabled={submitting}
                onChange={(event) => {
                  setStatus(event.target.value as ApiFieldStatus)
                  setError(null)
                }}
              >
                {FIELD_STATUS_OPTIONS.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </div>

        <fieldset className="border-t border-line pt-3">
          <legend className="field-label">Amenities</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {AMENITY_OPTIONS.map(([code, label]) => {
              const checked = amenities.includes(code)
              return (
                <label
                  key={code}
                  htmlFor={`field-amenity-${code}`}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[2px] border border-line bg-plate-tint px-2.5 text-sm text-ink transition hover:border-ink sm:min-h-9"
                >
                  <input
                    id={`field-amenity-${code}`}
                    name={`amenity_${code}`}
                    type="checkbox"
                    checked={checked}
                    disabled={submitting}
                    onChange={() => toggleAmenity(code)}
                    className="size-4 shrink-0 rounded-[2px] border-line-strong accent-brand-strong"
                  />
                  <span className="truncate">{label}</span>
                </label>
              )
            })}
          </div>
        </fieldset>

        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}

/** Admin-only court inventory and pricing workbench. */
export function PitchManagementPanel({
  fields,
  submitting = false,
  onCreateField,
  onUpdateField,
  onOpenPricing,
}: PitchManagementPanelProps) {
  const [editor, setEditor] = useState<
    { mode: 'create'; field: null } | { mode: 'edit'; field: ApiField } | null
  >(null)

  const ordered = useMemo(
    () => [...fields].sort((a, b) => courtSortKey(a) - courtSortKey(b)),
    [fields],
  )
  const suggestedNumber = useMemo(() => nextCourtNumber(fields), [fields])

  return (
    <section
      aria-labelledby="admin-courts-heading"
      className="plate-frame rounded-[2px] bg-surface p-[4px]"
    >
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="admin-courts-heading" className="font-display text-xl text-ink">
              Courts &amp; pricing
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Admin only · manage court specs, operating hours, status, and weekly price windows
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditor({ mode: 'create', field: null })}
            className={buttonClass('primary', 'sm')}
          >
            Add court
          </button>
        </div>

        {ordered.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<CalendarIcon className="size-6" />}
              title="No courts configured"
              description="Add the first court to publish availability and pricing."
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {ordered.map((field) => {
              const badge =
                statusBadge[field.status as keyof typeof statusBadge] ?? statusBadge.INACTIVE
              return (
                <li
                  key={field.id}
                  className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base text-ink">{field.name}</span>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                      <span className="text-sm font-semibold tabular-nums text-ink">
                        {formatCurrency(field.basePricePerHour)}/h
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {field.type} · {field.surface} ·{' '}
                      <span className="tabular-nums">
                        {field.openAt}–{field.closeAt}
                      </span>
                      {field.amenities.length > 0 && ` · ${field.amenities.join(', ')}`}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditor({ mode: 'edit', field })}
                      aria-label={`Edit ${field.name}`}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPricing(field)}
                      aria-label={`Edit pricing for ${field.name}`}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Pricing
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {editor && (
        <FieldEditorModal
          key={editor.mode === 'edit' ? `edit-${editor.field.id}` : 'create-court'}
          mode={editor.mode}
          initialField={editor.field}
          suggestedNumber={suggestedNumber}
          submitting={submitting}
          onSaveCreate={onCreateField}
          onSaveUpdate={onUpdateField}
          onClose={() => setEditor(null)}
        />
      )}
    </section>
  )
}
