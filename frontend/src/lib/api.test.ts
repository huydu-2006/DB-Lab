import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiUnavailableError, authApi } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('local sign-in configuration', () => {
  it('describes disabled dev authentication without asking the user to sign up', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      Response.json({ status: 'ok', auth_mode: 'disabled' }),
    ))
    await expect(authApi.requireDevAuth()).rejects.toThrow('DEV_AUTH_ENABLED=true')
  })

  it('detects a missing Clerk frontend key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      Response.json({ status: 'ok', auth_mode: 'clerk' }),
    ))
    await expect(authApi.requireDevAuth()).rejects.toThrow('VITE_CLERK_PUBLISHABLE_KEY')
  })

  it('allows configured dev auth and preserves the error used for offline demo', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(
      Response.json({ status: 'ok', auth_mode: 'dev-fallback' }),
    ).mockRejectedValueOnce(new TypeError('Network unavailable'))
    vi.stubGlobal('fetch', fetch)
    await expect(authApi.requireDevAuth()).resolves.toBeUndefined()
    await expect(authApi.requireDevAuth()).rejects.toBeInstanceOf(ApiUnavailableError)
  })
})
