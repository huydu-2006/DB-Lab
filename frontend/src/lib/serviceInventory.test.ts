import { describe, expect, it } from 'vitest'
import { sampleServices } from './data'
import { updateOfflineCatalogue } from './serviceInventory'

describe('offline service management', () => {
  it('creates, restocks, reprices and disables a service', () => {
    const created = updateOfflineCatalogue(sampleServices, null, {
      name: ' Pump ', unit: 'MATCH', unit_price: 15000,
      stock_quantity: 0, is_consumable: false,
    })
    const id = created[4].id
    const updated = updateOfflineCatalogue(created, id, {
      stock_delta: 3, unit_price: 20000, is_active: false,
    })
    expect(updated[4]).toEqual({
      id, name: 'Pump', unit: 'MATCH', unitPrice: 20000, stock: 3,
      isConsumable: false, isActive: false,
    })
    expect(created[4].stock).toBe(0)
    expect(sampleServices).toHaveLength(4)
  })

  it('rejects duplicate names and adjustments below zero', () => {
    expect(() => updateOfflineCatalogue(sampleServices, null, { name: ' ball rental ' }))
      .toThrow('already exists')
    expect(() => updateOfflineCatalogue(sampleServices, 2, { stock_delta: -41 }))
      .toThrow('supported range')
  })
})
