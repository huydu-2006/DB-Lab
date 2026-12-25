import { useEffect, useState, type ComponentProps } from 'react'
import { SignIn, useAuth, useUser } from '@clerk/react'
import { apiFetch, type AuthSession } from '../lib/api'
import { SpinnerIcon } from './ui/Icons'
import { buttonClass } from './ui/button'
import { inputClass } from './ui/Field'

// Clerk's form drawn with the app's own tokens and primitives. The classes win
// because Clerk's styles sit in the `clerk` CSS layer (main.tsx, index.css).
const appearance: ComponentProps<typeof SignIn>['appearance'] = {
  // Optional fields are first and last name: the profile name comes from them.
  options: { logoPlacement: 'none', showOptionalFields: true },
  variables: {
    colorPrimary: 'var(--color-ink)',
    colorDanger: 'var(--color-danger)',
    colorForeground: 'var(--color-ink)',
    colorMutedForeground: 'var(--color-ink-muted)',
    colorBackground: 'var(--color-surface)',
    fontFamily: 'var(--font-sans)',
    borderRadius: '2px',
  },
  elements: {
    rootBox: 'w-full',
    cardBox: 'w-full max-w-none overflow-visible rounded-none border-0 shadow-none',
    card: 'm-0 rounded-none border-0 p-0 shadow-none',
    headerTitle: 'text-left font-display text-3xl text-ink',
    headerSubtitle: 'text-left',
    alert: 'min-w-0',
    alertText: 'min-w-0 break-words',
    socialButtonsBlockButton: `${buttonClass('secondary', 'lg')} shadow-none`,
    formFieldInput: `${inputClass} max-h-none shadow-none`,
    formFieldInputShowPasswordButton: 'size-11 sm:size-8',
    formButtonPrimary: `${buttonClass('primary', 'lg')} shadow-none after:hidden`,
    buttonArrowIcon: 'hidden',
    footer: 'mt-6 bg-none',
    footerAction: 'items-center',
    footerActionLink: buttonClass('link'),
  },
}

/**
 * Clerk-hosted authentication (Google OAuth / email+password). After Clerk
 * signs the user in, the backend verifies the Clerk session and syncs the
 * application profile through /api/auth/sync.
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
      <div className="flex flex-col items-center gap-3 text-center">
        {error ? (
          <>
            <p
              role="alert"
              className="rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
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
    )
  }

  return <SignIn routing="hash" withSignUp appearance={appearance} />
}
