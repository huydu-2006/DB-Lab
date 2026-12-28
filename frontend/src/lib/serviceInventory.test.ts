import { describe, expect, it } from 'vitest'
import { sampleServices } from './data'
import { buildServiceUpdate, updateOfflineCatalogue } from './serviceInventory'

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

describe('service edit payload', () => {
  const opened = sampleServices[0]
  const formValues = {
    name: opened.name,
    unit: 'BOTTLE' as const,
    unit_price: opened.unitPrice,
    is_active: opened.isActive,
    is_consumable: opened.isConsumable,
  }

  it('preserves a newer price and stock count when a stale form restocks', () => {
    const latest = updateOfflineCatalogue(sampleServices, opened.id, {
      unit_price: 12_000, stock_delta: -2,
    })
    const changes = buildServiceUpdate(opened, formValues, 50)
    expect(changes).toEqual({ stock_delta: 50 })
    const restocked = updateOfflineCatalogue(latest, opened.id, changes)
    expect(restocked[0]).toMatchObject({ unitPrice: 12_000, stock: opened.stock + 48 })
  })

  it('sends every deliberately changed field and omits a zero stock adjustment', () => {
    const edited = {
      name: 'Water refill',
      unit: 'PIECE' as const,
      unit_price: 0,
      is_active: false,
      is_consumable: false,
    }
    expect(buildServiceUpdate(opened, edited, 0)).toEqual(edited)
    expect(buildServiceUpdate(opened, formValues, 0)).toEqual({})
  })
})
