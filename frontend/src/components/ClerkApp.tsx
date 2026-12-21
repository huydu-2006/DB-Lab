import { useLayoutEffect } from 'react'
import { useAuth } from '@clerk/clerk-react'
import App from '../App'
import { setSessionTokenProvider } from '../lib/api'

export function ClerkApp() {
  const { getToken, signOut, isLoaded, isSignedIn } = useAuth()

  useLayoutEffect(() => {
    setSessionTokenProvider(getToken)
    return () => setSessionTokenProvider(undefined)
  }, [getToken])

  if (!isLoaded) return null
  return <App key={String(isSignedIn)} signOut={() => void signOut()} />
}
