import { useState, type FormEvent } from 'react'
import type { ApiServiceItem, ServiceInput } from '../lib/api'
import { formatCurrency } from '../lib/format'
import { buildServiceUpdate, type SaveService } from '../lib/serviceInventory'
import { Badge } from './ui/Badge'
import { buttonClass } from './ui/button'
import { inputClass } from './ui/Field'

const units = ['BOTTLE', 'MATCH', 'HOUR', 'PIECE'] as const

export function ServicesManagementPanel({
  services,
  onSave,
}: {
  services: readonly ApiServiceItem[]
  onSave: SaveService
}) {
  const [editor, setEditor] = useState<ApiServiceItem | 'new' | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const existing = editor === 'new' ? null : editor

  const open = (target: typeof editor) => {
    setError(null)
    setNotice(null)
    setEditor(target)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    if (!name) {
      setError('Enter a service name')
      return
    }
    const values = {
      name,
      unit: form.get('unit') as ServiceInput['unit'],
      unit_price: Number(form.get('price')),
      is_consumable: form.get('classification') === 'consumable',
      is_active: form.has('active'),
    }
    const quantity = Number(form.get('stock'))
    setSaving(true)
    setError(null)
    try {
      if (existing) {
        const changes = buildServiceUpdate(existing, values, quantity)
        if (Object.keys(changes).length === 0) {
          setEditor(null)
          return
        }
        await onSave(existing.id, changes)
      } else {
        await onSave(null, { ...values, stock_quantity: quantity })
      }
      setEditor(null)
      setNotice(existing ? 'Service updated.' : 'Service added.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the service')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="plate-frame mt-6 rounded-[2px] bg-surface p-[4px]" aria-labelledby="service-stock-heading">
      <div className="p-4 sm:p-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="service-stock-heading" className="font-display text-xl text-ink">
            Matchday services &amp; stock
          </h3>
          <button type="button" className={buttonClass('primary', 'sm')} disabled={saving} onClick={() => open('new')}>
            Add service
          </button>
        </header>
        {editor && (
          <form key={existing?.id ?? 'new'} className="my-4 border-y border-line py-4" onSubmit={save}>
            <fieldset disabled={saving} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <legend className="mb-3 font-medium text-ink">{existing ? `Edit ${existing.name}` : 'New service'}</legend>
              <label className="grid gap-1 text-sm">Name
                <input className={inputClass} name="name" defaultValue={existing?.name} maxLength={120} required />
              </label>
              <label className="grid gap-1 text-sm">Unit
                <select className={inputClass} name="unit" defaultValue={existing?.unit ?? 'PIECE'}>
                  {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Unit price (₫)
                <input className={inputClass} name="price" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={existing?.unitPrice ?? 0} required />
              </label>
              <label className="grid gap-1 text-sm">{existing ? 'Stock adjustment' : 'Initial stock'}
                <input className={inputClass} name="stock" type="number" min={existing ? -2_147_483_647 : 0} max="2147483647" step="1" defaultValue={0} required aria-describedby={existing ? 'service-stock-help' : undefined} />
                {existing && <span id="service-stock-help" className="text-xs text-ink-muted">Use a positive number to add stock or a negative number to remove it.</span>}
              </label>
              <label className="grid content-start gap-1 text-sm">Service type
                <select className={inputClass} name="classification" defaultValue={existing?.isConsumable === false ? 'reusable' : 'consumable'}>
                  <option value="consumable">Consumable</option>
                  <option value="reusable">Reusable</option>
                </select>
              </label>
              <label className="flex min-h-11 items-center gap-2 self-start text-sm">
                <input className="size-4 accent-ink" name="active" type="checkbox" defaultChecked={existing?.isActive ?? true} />
                Available for booking
              </label>
            </fieldset>
            {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" disabled={saving} className={buttonClass('primary', 'sm')}>{saving ? 'Saving…' : 'Save service'}</button>
              <button type="button" disabled={saving} className={buttonClass('secondary', 'sm')} onClick={() => open(null)}>Cancel</button>
            </div>
          </form>
        )}
        {notice && <p role="status" className="mt-3 text-sm text-ink">{notice}</p>}
        {services.length === 0 && <p className="mt-3 text-sm text-ink-muted">No services in the catalogue.</p>}
        <ul className="mt-3 divide-y divide-line">
          {services.map((service) => (
            <li key={service.id} className="grid gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-ink">{service.name}</p>
                <p className="text-xs text-ink-muted">{formatCurrency(service.unitPrice)} / {service.unit.toLowerCase()} · {service.isConsumable ? 'Consumable' : 'Reusable'}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span>{service.stock} in stock</span>
                {!service.isActive && <Badge>Inactive</Badge>}
              </div>
              <button type="button" className={`${buttonClass('secondary', 'sm')} justify-self-start`} aria-label={`Edit ${service.name}`} disabled={saving} onClick={() => open(service)}>
                Edit
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
