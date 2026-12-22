import { useCallback, useState } from 'react'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import {
  restoreSession,
  clearSession,
  saveSession,
  type AuthSession,
  type AuthUser,
} from './lib/api'

function App({ signOut }: { signOut?: () => void }) {
  // Lazy init restores the session-scoped token after a page refresh.
  const [session, setSession] = useState<AuthSession | null>(() => signOut ? null : restoreSession())

  const handleLogin = useCallback((next: AuthSession) => {
    setSession(next)
  }, [])

  const handleUpdateUser = useCallback(
    (user: AuthUser) => {
      setSession((current) => {
        if (!current) return current
        const next = { ...current, user }
        if (!signOut && next.token !== 'demo') saveSession(next)
        return next
      })
    },
    [signOut],
  )

  const handleLogout = useCallback(() => {
    clearSession()
    setSession(null)
    signOut?.()
  }, [signOut])

  return session ? (
    <Dashboard onLogout={handleLogout} onUpdateUser={handleUpdateUser} session={session} />
  ) : (
    <Login onLogin={handleLogin} />
  )
}

export default App
