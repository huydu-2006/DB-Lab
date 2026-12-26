import type { Credentials } from './types'

/**
 * Offline demo credentials — used only when the FastAPI backend is
 * unreachable (dev machines without the server running). Real accounts live
 * in the SQL Server USERS table via POST /api/auth/dev/register.
 */
export const DEMO_EMAIL = 'manager@bk88.vn'
export const DEMO_PASSWORD = 'matchday'

// 8 to 15 digits, optional leading +, single space/dot/dash separators.
// Keep in step with PhoneStr in backend/app/core/validation.py.
const PHONE_RE = /^\+?[0-9]([ .-]?[0-9]){7,14}$/

/** Why an optional phone number is refused, or null when it is blank or valid. */
export function phoneError(phone: string): string | null {
  const trimmed = phone.trim()
  if (trimmed === '') return null
  if (trimmed.length > 20) return 'Phone number must be 20 characters or fewer.'
  return PHONE_RE.test(trimmed) ? null : 'Enter a valid phone number, for example 0901234567.'
}

export type Errors = Partial<
  Record<'email' | 'password' | 'name' | 'form', string>
>

export function validateCredentials({ email, password }: Credentials): Errors {
  const errors: Errors = {}
  const trimmed = email.trim()
  if (trimmed === '') {
    errors.email = 'Enter your email address.'
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
    errors.email = 'That does not look like a valid email address.'
  }
  if (password === '') {
    errors.password = 'Enter your password.'
  } else if (password.length < 6) {
    errors.password = 'Passwords are at least 6 characters.'
  }
  return errors
}
