import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import Logo from '../Logo'
import { Field, inputClass, inputErrorClass } from '../components/ui/Field'
import { buttonClass } from '../components/ui/button'
import { GroundPlan } from '../components/GroundPlan'
import { MapLink } from '../components/MapLink'
import {
  DEMO_EMAIL,
  DEMO_PASSWORD,
  validateCredentials,
  type Errors,
} from '../lib/auth'
import {
  ApiError,
  ApiUnavailableError,
  authApi,
  saveSession,
  type AuthSession,
} from '../lib/api'
import { pitches } from '../lib/data'
import {
  AlertIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  SpinnerIcon,
} from '../components/ui/Icons'

type Mode = 'signin' | 'signup'

// When a Clerk publishable key is configured, authentication is hosted by
// Clerk (Google OAuth + email/password); otherwise the local dev form talks
// to the backend's /api/auth/dev/* endpoints.
const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? ''

const ClerkAuth = lazy(() =>
  import('../components/ClerkAuth').then((module) => ({ default: module.ClerkAuth })),
)

function Login({
  onLogin,
  clerkFailed = false,
}: {
  onLogin: (session: AuthSession) => void
  clerkFailed?: boolean
}) {
  if (clerkFailed) return <ClerkUnavailable onLogin={onLogin} />
  if (clerkKey) {
    return (
      <LoginSpread>
        <div className="p-6 md:p-8">
          <Suspense fallback={<SpinnerIcon className="mx-auto size-5" />}>
            <ClerkAuth onLogin={onLogin} />
          </Suspense>
        </div>
      </LoginSpread>
    )
  }
  return <DevLogin onLogin={onLogin} />
}

/** Clerk could not be loaded, usually because there is no internet: the demo still opens. */
function ClerkUnavailable({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  return (
    <LoginSpread>
      <div className="p-6 md:p-8">
        <h1 className="font-display text-3xl text-ink">Sign-in is unavailable</h1>
        <p role="alert" className="mt-2 text-sm leading-relaxed text-ink-muted">
          The sign-in service could not be reached. Check your internet connection and try again,
          or open the offline demo with sample data.
        </p>
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={buttonClass('primary', 'lg')}
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => onLogin({ token: 'demo', user: demoUser() })}
            className={buttonClass('secondary', 'lg')}
          >
            Open offline demo
          </button>
        </div>
      </div>
    </LoginSpread>
  )
}

/** The login page around the form: brand panel on the left, bordered plate on the right. */
function LoginSpread({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh bg-canvas md:grid-cols-[1.05fr_1fr]">
      <aside
        aria-label="BK-88 Stadium"
        className="flex flex-col gap-8 border-b border-line bg-canvas p-6 md:border-b-0 md:border-r md:p-10 lg:px-14 lg:py-8"
      >
        <Logo />

        <div className="my-auto">
          <p className="font-display text-4xl leading-[1.05] text-ink lg:text-5xl 2xl:text-6xl">
            Bring the team. <span className="block">We’ve got the pitch.</span>
          </p>
          <p className="mt-4 text-base leading-relaxed text-ink-muted">
            Book any of our eight courts at the time that suits your team. Open 06:00–23:00 at{' '}
            <MapLink
              location={pitches[0]}
              className="whitespace-nowrap py-3.5 font-medium text-ink underline decoration-line-strong underline-offset-4 transition hover:text-brand-strong sm:py-0"
            >
              {pitches[0].address}
            </MapLink>
            .
          </p>
          <div className="mt-6 hidden md:block">
            <GroundPlan />
          </div>
        </div>
      </aside>

      <main className="flex flex-col items-center justify-center bg-canvas p-6 md:p-10">
        <div className="plate-frame w-full max-w-sm rounded-[2px] bg-surface p-[4px]">
          {children}
        </div>
      </main>
    </div>
  )
}

function DevLogin({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)
  // The demo account only exists offline, so offer it only when the API is unreachable.
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    authApi.health().catch((error) => setOffline(error instanceof ApiUnavailableError))
  }, [])

  const switchMode = (next: Mode) => {
    setMode(next)
    setErrors({})
  }

  const submit = async () => {
    const nextErrors = validateCredentials({ email, password })
    if (mode === 'signup' && name.trim().length < 2) {
      nextErrors.name = 'Enter your name.'
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSubmitting(true)
    try {
      // The local dev API does not check passwords — credentials are handled
      // by Clerk (email/password or Google OAuth) in production, where the
      // token comes from <ClerkProvider> and is verified via /api/auth/sync.
      await authApi.requireDevAuth()
      const session =
        mode === 'signin'
          ? await authApi.devLogin(email.trim().toLowerCase())
          : await authApi.devRegister({
              email: email.trim().toLowerCase(),
              full_name: name.trim(),
            })
      saveSession(session)
      onLogin(session)
    } catch (error) {
      setOffline(error instanceof ApiUnavailableError)
      if (error instanceof ApiUnavailableError) {
        // Backend offline: keep the old demo flow usable for offline dev.
        if (
          email.trim().toLowerCase() === DEMO_EMAIL &&
          password === DEMO_PASSWORD
        ) {
          onLogin({ token: 'demo', user: demoUser() })
          return
        }
        setErrors({
          form: 'Could not reach the API backend. Start it at localhost:8000, or use the demo credentials below.',
        })
      } else if (error instanceof ApiError) {
        setErrors({ form: error.detail })
      } else {
        setErrors({ form: 'Something went wrong. Please try again.' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = () => {
    setMode('signin')
    setEmail(DEMO_EMAIL)
    setPassword(DEMO_PASSWORD)
    setErrors({})
  }

  return (
    <LoginSpread>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="p-6 md:p-8"
      >
        <h1 className="font-display text-3xl text-ink">
          {mode === 'signin' ? 'Sign in' : 'Create your account'}
        </h1>

        <div
          role="group"
          aria-label="Sign in or create an account"
          className="mt-5 flex gap-6 border-b border-line"
        >
          {(['signin', 'signup'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => switchMode(option)}
              className={`-mb-px min-h-11 border-b-2 pb-1 text-sm transition sm:min-h-9 ${
                mode === option
                  ? 'border-ink font-semibold text-ink'
                  : 'border-transparent font-medium text-ink-muted hover:text-ink'
              }`}
            >
              {option === 'signin' ? 'Sign in' : 'Sign up'}
            </button>
          ))}
        </div>

        {errors.form && (
          <p
            role="alert"
            className="mt-5 flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {errors.form}
          </p>
        )}

      <div className="mt-6 flex flex-col gap-4">
        {mode === 'signup' && (
          <Field label="Full name" htmlFor="name" error={errors.name}>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Nguyễn Văn A"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                setErrors((current) => ({ ...current, name: undefined, form: undefined }))
              }}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'name-message' : undefined}
              className={`${inputClass} ${errors.name ? inputErrorClass : ''}`}
            />
          </Field>
        )}

        <Field label="Email" htmlFor="email" error={errors.email}>
          <div className="relative">
            <MailIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@club.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setErrors((current) => ({ ...current, email: undefined, form: undefined }))
              }}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-message' : undefined}
              className={`${inputClass} pl-10 ${errors.email ? inputErrorClass : ''}`}
            />
          </div>
        </Field>

        <Field label="Password" htmlFor="password" error={errors.password}>
          <div className="relative">
            <LockIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value)
                setErrors((current) => ({ ...current, password: undefined, form: undefined }))
              }}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-message' : undefined}
              className={`${inputClass} pl-10 pr-12 sm:pr-11 ${errors.password ? inputErrorClass : ''}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-[2px] text-ink-muted transition hover:bg-surface-muted hover:text-ink sm:right-1.5 sm:size-8"
            >
              {showPassword ? (
                <EyeOffIcon className="size-4" />
              ) : (
                <EyeIcon className="size-4" />
              )}
            </button>
          </div>
        </Field>

        <p className="text-xs leading-relaxed text-ink-muted">
          {mode === 'signin'
            ? 'Dev sign-in: the dev API accepts your email without checking a password.'
            : 'Your profile is saved to the stadium database.'}
        </p>

        <button
          type="submit"
          disabled={submitting}
          className={`${buttonClass('primary', 'lg')} mt-1 w-full`}
        >
          {submitting && <SpinnerIcon className="size-4" />}
          {submitting
            ? mode === 'signin'
              ? 'Signing in…'
              : 'Creating account…'
            : mode === 'signin'
              ? 'Sign in'
              : 'Create account'}
        </button>
      </div>

        {offline && (
          <div className="mt-6 border-t border-line pt-4">
            <p className="field-label">Offline demo account</p>
            <p className="mt-1 text-sm font-semibold text-ink">
              {DEMO_EMAIL} · {DEMO_PASSWORD}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              The API backend is not running. This account opens the app with sample data.
            </p>
            <button
              type="button"
              onClick={fillDemo}
              className={`${buttonClass('link')} mt-1`}
            >
              Fill demo credentials
            </button>
          </div>
        )}
      </form>
    </LoginSpread>
  )
}

/** Offline demo session used when the API backend or Clerk is unreachable. */
function demoUser(): AuthSession['user'] {
  return {
    user_id: 0,
    clerk_user_id: 'demo',
    full_name: 'Stadium Manager',
    email: DEMO_EMAIL,
    phone: null,
    auth_provider: 'CLERK',
    role: 'ADMIN',
    team_name: null,
  }
}

export default Login
