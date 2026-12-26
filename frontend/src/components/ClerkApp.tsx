import { useLayoutEffect } from 'react'
import { ClerkFailed, ClerkLoading, useAuth } from '@clerk/react'
import App from '../App'
import { setSessionTokenProvider } from '../lib/api'
import { SpinnerIcon } from './ui/Icons'

export function ClerkApp() {
  const { getToken, signOut, isLoaded, isSignedIn } = useAuth()

  useLayoutEffect(() => {
    setSessionTokenProvider(getToken)
    return () => setSessionTokenProvider(undefined)
  }, [getToken])

  if (!isLoaded) {
    return (
      <>
        <ClerkLoading>
          <p
            role="status"
            className="flex min-h-svh items-center justify-center gap-2 bg-canvas text-sm text-ink-muted"
          >
            <SpinnerIcon className="size-5" />
            Loading sign-in…
          </p>
        </ClerkLoading>
        <ClerkFailed>
          <App clerkFailed />
        </ClerkFailed>
      </>
    )
  }
  return <App key={String(isSignedIn)} signOut={signOut} />
}
