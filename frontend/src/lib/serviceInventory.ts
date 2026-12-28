import type { ApiServiceItem, ServiceInput, ServiceUpdate } from './api'

export function buildServiceUpdate(
  existing: ApiServiceItem,
  values: Omit<ServiceInput, 'stock_quantity'>,
  stockDelta: number,
): ServiceUpdate {
  const changes: ServiceUpdate = {}
  if (values.name !== existing.name) changes.name = values.name
  if (values.unit !== existing.unit) changes.unit = values.unit
  if (values.unit_price !== existing.unitPrice) changes.unit_price = values.unit_price
  if (values.is_consumable !== existing.isConsumable) changes.is_consumable = values.is_consumable
  if (values.is_active !== existing.isActive) changes.is_active = values.is_active
  if (stockDelta !== 0) changes.stock_delta = stockDelta
  return changes
}

export function updateOfflineCatalogue(
  catalogue: readonly ApiServiceItem[],
  id: number | null,
  changes: ServiceUpdate,
): ApiServiceItem[] {
  const current = id === null ? undefined : catalogue.find((item) => item.id === id)
  if (id !== null && !current) throw new Error('Service not found')

  const name = (changes.name ?? current?.name ?? '').trim()
  if (!name) throw new Error('Enter a service name')
  if (catalogue.some((item) => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('A service with this name already exists')
  }

  const stock = (changes.stock_quantity ?? current?.stock ?? 0) + (changes.stock_delta ?? 0)
  if (!Number.isInteger(stock) || stock < 0 || stock > 2_147_483_647) {
    throw new Error('Stock adjustment exceeds the supported range')
  }

  const item: ApiServiceItem = {
    id: id ?? catalogue.reduce((max, service) => Math.max(max, service.id), 0) + 1,
    name,
    stock,
    unit: changes.unit ?? current?.unit ?? 'PIECE',
    unitPrice: changes.unit_price ?? current?.unitPrice ?? 0,
    isActive: changes.is_active ?? current?.isActive ?? true,
    isConsumable: changes.is_consumable ?? current?.isConsumable ?? true,
  }
  return id === null ? [...catalogue, item] : catalogue.map((service) => service.id === id ? item : service)
}

export type SaveService = (
  ...args: [id: null, input: ServiceInput] | [id: number, input: ServiceUpdate]
) => Promise<void>
