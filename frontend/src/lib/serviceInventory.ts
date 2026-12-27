import type { ApiServiceItem, ServiceInput, ServiceUpdate } from './api'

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
