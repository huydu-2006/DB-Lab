import { useCallback, useState } from 'react'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import { restoreSession, clearSession, type AuthSession } from './lib/api'

function App({ signOut }: { signOut?: () => void }) {
  // Lazy init restores the session-scoped token after a page refresh.
  const [session, setSession] = useState<AuthSession | null>(() => signOut ? null : restoreSession())

  const handleLogin = useCallback((next: AuthSession) => {
    setSession(next)
  }, [])

  const handleLogout = useCallback(() => {
    clearSession()
    setSession(null)
    signOut?.()
  }, [signOut])

  return session ? (
    <Dashboard onLogout={handleLogout} session={session} />
  ) : (
    <Login onLogin={handleLogin} />
  )
}

export default App
