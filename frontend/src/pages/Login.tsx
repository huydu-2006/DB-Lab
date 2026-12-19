import { Suspense, lazy, useState } from 'react'
import Logo from '../Logo'
import { Field, inputClass, inputErrorClass } from '../components/ui/Field'
import { buttonClass } from '../components/ui/button'
import { Ticket, TicketField } from '../components/ui/Ticket'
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

function Login({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  if (clerkKey) {
    return (
      <Suspense fallback={null}>
        <ClerkAuth onLogin={onLogin} />
      </Suspense>
    )
  }
  return <DevLogin onLogin={onLogin} />
}

function DevLogin({ onLogin }: { onLogin: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [submitting, setSubmitting] = useState(false)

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
        const hint =
          mode === 'signin' && error.status === 404
            ? ' (No account with this email yet — switch to Sign up.)'
            : ''
        setErrors({ form: `${error.detail}${hint}` })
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
    <div className="grid min-h-svh md:grid-cols-[1.05fr_1fr]">
      <aside
        aria-label="BK-88 Stadium"
        className="flex flex-col justify-between gap-8 bg-board p-8 text-white md:p-14 [&_:focus-visible]:outline-white"
      >
        <Logo />

        <div className="max-w-lg">
          <p className="font-display text-5xl uppercase leading-[0.95] md:text-7xl">
            Never double-booked.
          </p>
          <p className="mt-5 hidden max-w-sm text-sm leading-relaxed text-board-muted md:block">
            Every slot is guarded by the stadium database, so two teams can never hold the same
            pitch at the same time. Your booking comes back as a ticket with its own serial.
          </p>
        </div>

        <figure className="hidden max-w-md md:block">
          <SampleTicket on="board" className="-rotate-2" />
          <figcaption className="mt-4 text-xs text-board-muted">Sample ticket</figcaption>
        </figure>
      </aside>

      <main className="flex flex-col items-center justify-center gap-10 bg-canvas p-6 md:p-10">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          className="w-full max-w-sm rounded-xl border border-line bg-surface p-6 shadow-sm md:p-8"
        >
          <h1 className="font-display text-3xl uppercase text-ink">
            {mode === 'signin' ? 'Sign in' : 'Create your account'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {mode === 'signin'
              ? 'Sign in to manage your pitches and bookings.'
              : 'Sign up to book pitches and keep your match history.'}
          </p>

          <div
            role="group"
            aria-label="Sign in or create an account"
            className="mt-5 grid grid-cols-2 rounded-xl border border-line bg-surface-muted p-1"
          >
            {(['signin', 'signup'] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => switchMode(option)}
                className={`h-11 rounded-lg text-sm font-semibold transition sm:h-9 ${
                  mode === option
                    ? 'bg-board text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {option === 'signin' ? 'Sign in' : 'Sign up'}
              </button>
            ))}
          </div>

          {errors.form && (
            <p
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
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
                  className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-muted hover:text-ink sm:right-1.5 sm:size-8"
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
                ? 'Dev sign-in: the dev API accepts your email without checking a password. Offline demo uses the credentials below.'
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

          <div className="mt-6 border-t border-line pt-4">
            <p className="field-label">
              Demo account
            </p>
            <p className="mt-1 text-sm font-semibold text-ink">
              {DEMO_EMAIL} · {DEMO_PASSWORD}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Works when the API backend is not running (offline demo mode).
            </p>
            <button
              type="button"
              onClick={fillDemo}
              className={`${buttonClass('link')} mt-1`}
            >
              Fill demo credentials
            </button>
          </div>
        </form>

        <figure className="w-full max-w-sm md:hidden">
          <SampleTicket on="canvas" />
          <figcaption className="mt-3 text-xs text-ink-muted">Sample ticket</figcaption>
        </figure>
      </main>
    </div>
  )
}

/** Offline demo session used when the API backend is unreachable. */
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

/** Illustrative only: Court 1's real rate with prime time, 280.000 ₫ × 1.15 × 1.5h. */
function SampleTicket({ on, className }: { on: 'board' | 'canvas'; className?: string }) {
  return (
    <Ticket
      on={on}
      className={className}
      stub={
        <div className="flex items-end justify-between gap-3 sm:block">
          <div>
            <p className="field-label text-stub-ink">Sat</p>
            <p className="font-display text-3xl text-ink">26 Dec</p>
            <p className="mt-2 field-label text-stub-ink">Time</p>
            <p className="font-display text-lg text-ink">19:00 – 20:30</p>
          </div>
          <p className="text-xs font-semibold text-stub-ink sm:mt-3">Nº BK-1024</p>
        </div>
      }
    >
      <p className="font-display text-xl text-ink">BK-88 Arena – Court 1</p>
      <dl className="mt-3 grid grid-cols-2 gap-3">
        <TicketField label="Format">5-a-side</TicketField>
        <TicketField label="Total">483.000 ₫</TicketField>
      </dl>
    </Ticket>
  )
}

export default Login
