import { useEffect, useState } from 'react'
import { SignIn, useAuth, useUser } from '@clerk/clerk-react'
import { apiFetch, saveSession, type AuthSession } from '../lib/api'
import { SpinnerIcon } from './ui/Icons'
import { buttonClass } from './ui/button'

/**
 * Clerk-hosted authentication (Google OAuth / email+password). After Clerk
 * signs the user in, the backend upserts the user profile via /api/auth/sync
 * using the Clerk session JWT.
 */
export function ClerkAuth({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const { isSignedIn, getToken, signOut } = useAuth()
  const { user, isLoaded } = useUser()
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!isSignedIn || !isLoaded || !user) return
    let cancelled = false

    void (async () => {
      try {
        const token = await getToken()
        if (!token) throw new Error('Clerk returned no session token')

        const synced = await apiFetch<AuthSession['user']>('/api/auth/sync', {
          method: 'POST',
          token,
        })
        if (cancelled) return
        saveSession({ token, user: synced })
        onLogin({ token, user: synced })
      } catch (cause) {
        if (!cancelled) {
          setError(
            cause instanceof Error ? cause.message : 'Could not sync your account.',
          )
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [isSignedIn, isLoaded, user, getToken, onLogin, attempt])

  if (isSignedIn) {
    return (
      <main className="grid min-h-svh place-items-center bg-canvas p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          {error ? (
            <>
              <p
                role="alert"
                className="max-w-sm rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
              >
                {error} — the backend must be running with CLERK_JWKS_URL configured.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    setAttempt((count) => count + 1)
                  }}
                  className={buttonClass('primary', 'sm')}
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className={buttonClass('secondary', 'sm')}
                >
                  Sign out
                </button>
              </div>
            </>
          ) : (
            <>
              <SpinnerIcon className="size-5 animate-spin text-brand-strong" />
              <p className="text-sm text-ink-muted">Syncing your account…</p>
            </>
          )}
        </div>
      </main>
    )
  }

  return (
    <main className="grid min-h-svh place-items-center bg-canvas p-6">
      <div className="w-full max-w-md">
        <SignIn routing="hash" />
      </div>
    </main>
  )
}

/**
 * Keeps the app's session token fresh while Clerk is active and hands Clerk's
 * signOut() to App so signing out of the app also ends the Clerk session.
 */
export function ClerkSessionBridge({
  onRegisterSignOut,
  onTokenRefresh,
  onSignedOut,
}: {
  onRegisterSignOut: (fn: (() => Promise<void>) | null) => void
  onTokenRefresh: (token: string) => void
  onSignedOut: () => void
}) {
  const { isLoaded, isSignedIn, getToken, signOut } = useAuth()

  useEffect(() => {
    onRegisterSignOut(() => signOut())
    return () => onRegisterSignOut(null)
  }, [onRegisterSignOut, signOut])

  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) {
      onSignedOut()
      return
    }
    let cancelled = false
    const refresh = async () => {
      try {
        const next = await getToken()
        if (!cancelled && next) onTokenRefresh(next)
      } catch {
        // The next API call will surface any authentication failure.
      }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 45_000)
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [isLoaded, isSignedIn, getToken, onTokenRefresh, onSignedOut])

  return null
}
