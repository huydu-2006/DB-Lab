import { useState } from 'react'
import type { ApiProfileUpdateInput, AuthUser } from '../lib/api'
import { validateProfileDraft } from '../lib/management'
import { Field, inputClass } from './ui/Field'
import { AlertIcon } from './ui/Icons'
import { Modal } from './ui/Modal'
import { StatStrip } from './ui/StatStrip'
import { buttonClass } from './ui/button'

type ProfileModalProps = {
  user: AuthUser
  live: boolean
  submitting?: boolean
  onSave: (input: ApiProfileUpdateInput) => Promise<void>
  onClose: () => void
}

const roleText: Record<string, string> = {
  CUSTOMER: 'Customer',
  ADMIN: 'Manager',
}

export function ProfileModal({
  user,
  live,
  submitting = false,
  onSave,
  onClose,
}: ProfileModalProps) {
  const [fullName, setFullName] = useState(user.full_name)
  const [phone, setPhone] = useState(user.phone ?? '')
  const [teamName, setTeamName] = useState(user.team_name ?? '')
  const [error, setError] = useState<string | null>(null)

  const isDirty =
    fullName.trim() !== user.full_name ||
    (phone.trim() || null) !== (user.phone ?? null) ||
    (teamName.trim() || null) !== (user.team_name ?? null)

  const submit = async () => {
    const validated = validateProfileDraft({ fullName, phone, teamName })
    if ('error' in validated) {
      setError(validated.error)
      return
    }
    if (!isDirty) {
      onClose()
      return
    }
    setError(null)
    try {
      await onSave(validated)
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update profile.')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Your profile"
      description={user.email}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className={`${buttonClass('secondary', 'md')} w-full sm:w-auto`}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || !isDirty}
            onClick={() => void submit()}
            className={`${buttonClass('primary', 'md')} w-full sm:w-auto`}
          >
            {submitting ? 'Saving…' : 'Save profile'}
          </button>
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="flex flex-col gap-4"
      >
        <StatStrip
          className="grid-cols-2"
          items={[
            { label: 'Role', value: roleText[user.role] ?? user.role },
            { label: 'Account', value: user.auth_provider === 'GOOGLE' ? 'Google' : 'Email' },
          ]}
        />

        {!live && (
          <p className="font-serif text-sm italic text-ink-muted">
            Offline demo: profile edits stay in this browser tab.
          </p>
        )}

        <Field label="Full name" htmlFor="profile-full-name">
          <input
            id="profile-full-name"
            name="fullName"
            type="text"
            autoComplete="name"
            maxLength={150}
            value={fullName}
            disabled={submitting}
            onChange={(event) => {
              setFullName(event.target.value)
              setError(null)
            }}
            className={inputClass}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Phone (optional)"
            htmlFor="profile-phone"
            hint="Printed on your invoices and visible to the desk"
          >
            <input
              id="profile-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              maxLength={20}
              placeholder="e.g. 0901234567"
              value={phone}
              disabled={submitting}
              onChange={(event) => {
                setPhone(event.target.value)
                setError(null)
              }}
              className={inputClass}
            />
          </Field>

          <Field
            label="Team name (optional)"
            htmlFor="profile-team-name"
            hint="Your regular squad or club"
          >
            <input
              id="profile-team-name"
              name="teamName"
              type="text"
              autoComplete="organization"
              maxLength={150}
              placeholder="e.g. BK United"
              value={teamName}
              disabled={submitting}
              onChange={(event) => {
                setTeamName(event.target.value)
                setError(null)
              }}
              className={inputClass}
            />
          </Field>
        </div>

        {error && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-[2px] bg-danger-soft px-3 py-2.5 text-sm font-medium text-danger"
          >
            <AlertIcon className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
      </form>
    </Modal>
  )
}
