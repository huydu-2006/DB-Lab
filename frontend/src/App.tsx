import { Suspense, lazy, useCallback, useRef, useState } from 'react'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import { restoreSession, clearSession, saveSession, type AuthSession } from './lib/api'

const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? ''

const ClerkSessionBridge = lazy(() =>
  import('./components/ClerkAuth').then((module) => ({
    default: module.ClerkSessionBridge,
  })),
)

function App() {
  // Lazy init restores the session-scoped token after a page refresh.
  const [session, setSession] = useState<AuthSession | null>(() => restoreSession())
  const clerkSignOutRef = useRef<(() => Promise<void>) | null>(null)

  const handleLogin = useCallback((next: AuthSession) => {
    setSession(next)
  }, [])

  const registerClerkSignOut = useCallback((fn: (() => Promise<void>) | null) => {
    clerkSignOutRef.current = fn
  }, [])

  const handleTokenRefresh = useCallback((token: string) => {
    setSession((current) => {
      if (!current || current.token === token) return current
      const next = { ...current, token }
      saveSession(next)
      return next
    })
  }, [])

  const handleClerkSignedOut = useCallback(() => {
    clearSession()
    setSession(null)
  }, [])

  const handleLogout = useCallback(() => {
    clearSession()
    setSession(null)
    void clerkSignOutRef.current?.().catch(() => undefined)
  }, [])

  return (
    <>
      {clerkKey && session && (
        <Suspense fallback={null}>
          <ClerkSessionBridge
            onRegisterSignOut={registerClerkSignOut}
            onTokenRefresh={handleTokenRefresh}
            onSignedOut={handleClerkSignedOut}
          />
        </Suspense>
      )}
      {session ? (
        <Dashboard onLogout={handleLogout} session={session} />
      ) : (
        <Login onLogin={handleLogin} />
      )}
    </>
  )
}

export default App
