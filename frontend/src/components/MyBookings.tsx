import { useMemo, useRef, useState } from 'react'
import { APP_TIME_ZONE } from '../lib/booking'
import {
  formatCurrency,
  formatDate,
  formatDuration,
  formatTimeRange,
  nowHourIn,
  toDecimalHours,
  todayISOIn,
} from '../lib/format'
import type { Booking } from '../lib/types'
import { EmptyState } from './ui/Badge'
import { CalendarIcon, SearchIcon } from './ui/Icons'
import { MapLink } from './MapLink'
import { buttonClass } from './ui/button'
import { StatStrip } from './ui/StatStrip'
import { StatusMark } from './ui/StatusMark'
import { Ticket, TicketField } from './ui/Ticket'

type MyBookingsProps = {
  bookings: Booking[]
  onCancel: (booking: Booking) => void
  onBrowse: () => void
}

type Sort = 'soonest' | 'latest' | 'price'

// Below this many bookings, search and sort are clutter, not help.
const TOOLS_FROM = 4

const isVoid = (booking: Booking) =>
  booking.status === 'CANCELLED' || booking.status === 'NO_SHOW'

export function MyBookings({ bookings, onCancel, onBrowse }: MyBookingsProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('soonest')
  const [pendingCancel, setPendingCancel] = useState<string | null>(null)
  // Focus targets for the cancel flow, so keyboard users never drop to <body>.
  const [returnFocusId, setReturnFocusId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const browseRef = useRef<HTMLButtonElement>(null)
  const [cancelledOne, setCancelledOne] = useState(false)

  const today = todayISOIn(APP_TIME_ZONE)
  const nowHour = nowHourIn(APP_TIME_ZONE)
  const isOver = (booking: Booking) =>
    booking.status === 'COMPLETED' ||
    booking.date < today ||
    (booking.date === today && toDecimalHours(booking.endTime) <= nowHour)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = bookings.filter(
      (booking) =>
        needle === '' ||
        `${booking.pitchName} ${booking.address} ${booking.date} ${formatDate(booking.date)} ${booking.id}`
          .toLowerCase()
          .includes(needle),
    )
    return [...filtered].sort((a, b) => {
      if (sort === 'price') return b.total - a.total
      const aKey = `${a.date} ${a.startTime}`
      const bKey = `${b.date} ${b.startTime}`
      return sort === 'soonest' ? aKey.localeCompare(bKey) : bKey.localeCompare(aKey)
    })
  }, [bookings, query, sort])

  const upcoming = visible.filter((booking) => !isVoid(booking) && !isOver(booking))
  const history = visible.filter((booking) => isVoid(booking) || isOver(booking))
  const active = bookings.filter((booking) => !isVoid(booking) && !isOver(booking))
  const kept = bookings.filter((booking) => !isVoid(booking))
  const upcomingHours = active.reduce((sum, booking) => sum + booking.durationHours, 0)
  const totalSpend = kept.reduce((sum, booking) => sum + booking.total, 0)

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={<CalendarIcon className="size-6" />}
        title="No bookings yet"
        description="Pick a pitch and a time. Every booking comes back here as a ticket with its own serial."
        action={
          <button
            type="button"
            onClick={onBrowse}
            autoFocus={cancelledOne}
            className={buttonClass('primary', 'md')}
          >
            Browse pitches
          </button>
        }
      />
    )
  }

  const renderTicket = (booking: Booking) => {
    const confirming = pendingCancel === booking.id
    const voided = isVoid(booking)
    const over = isOver(booking)
    const [weekday, ...dayMonth] = formatDate(booking.date).split(' ')
    return (
      <li key={booking.id}>
        <Ticket
          className={voided ? 'opacity-70' : ''}
          stub={
            <div className="flex items-end justify-between gap-3 sm:block">
              <div>
                <p className="field-label text-stub-ink">{weekday}</p>
                <p className="font-display text-3xl text-ink">{dayMonth.join(' ')}</p>
                <p className="mt-2 field-label text-stub-ink">Time</p>
                <p className="font-display text-lg text-ink">
                  {formatTimeRange(booking.startTime, booking.durationHours)}
                </p>
              </div>
              <p className="text-xs font-semibold text-stub-ink sm:mt-3">Nº {booking.id}</p>
            </div>
          }
        >
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {voided && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 -rotate-6 rounded-md border-2 border-danger px-2 py-0.5 font-display text-lg uppercase tracking-wider text-danger sm:right-1/3"
              >
                Void
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-display text-xl text-ink">{booking.pitchName}</p>
              {booking.address && (
                <MapLink
                  location={{ name: booking.pitchName, address: booking.address }}
                  className="mt-0.5 block truncate text-sm text-ink-muted transition hover:text-brand-deep hover:underline"
                >
                  {booking.address}
                </MapLink>
              )}
              <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <TicketField label="Duration">{formatDuration(booking.durationHours)}</TicketField>
                <TicketField label="Status">
                  <StatusMark
                    status={booking.status ?? (over ? 'COMPLETED' : 'CONFIRMED')}
                  />
                </TicketField>
                <TicketField label="Total">{formatCurrency(booking.total)}</TicketField>
              </dl>
            </div>

            {!voided && !over && (
              <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                {confirming ? (
                  <>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        onCancel(booking)
                        setPendingCancel(null)
                        setCancelledOne(true)
                        // The list may empty out; land on whatever control is left.
                        ;(searchRef.current ?? browseRef.current)?.focus()
                      }}
                      className={buttonClass('danger', 'sm')}
                    >
                      Yes, cancel it
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingCancel(null)
                        setReturnFocusId(booking.id)
                      }}
                      className={buttonClass('secondary', 'sm')}
                    >
                      Keep
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    autoFocus={returnFocusId === booking.id}
                    onClick={() => {
                      setReturnFocusId(null)
                      setPendingCancel(booking.id)
                    }}
                    className={`${buttonClass('secondary', 'sm')} hover:border-danger/40 hover:text-danger focus-visible:outline-danger`}
                  >
                    Cancel booking
                  </button>
                )}
              </div>
            )}
          </div>
        </Ticket>
      </li>
    )
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <StatStrip
        className="grid-cols-2 sm:grid-cols-3"
        items={[
          { label: 'Upcoming', value: active.length, hint: active.length === 1 ? 'booking' : 'bookings' },
          { label: 'Hours ahead', value: formatDuration(upcomingHours), hint: 'on the pitch' },
          { label: 'Total spend', value: formatCurrency(totalSpend), hint: 'excluding cancelled', wide: true },
        ]}
      />

      {bookings.length >= TOOLS_FROM && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="field-label">Search</span>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Pitch, date or serial"
                className="h-11 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink transition placeholder:text-ink-muted/90 focus-visible:border-brand sm:h-10"
              />
            </div>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="field-label">Sort</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="h-11 rounded-lg border border-line bg-surface px-3 text-sm text-ink transition focus-visible:border-brand sm:h-10"
            >
              <option value="soonest">Soonest first</option>
              <option value="latest">Latest first</option>
              <option value="price">Highest price</option>
            </select>
          </label>
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="size-6" />}
          title="No bookings match your search"
          description="Try a pitch name, a date like “20 Dec”, or a serial."
        />
      ) : (
        <>
          <section aria-labelledby="upcoming-heading">
            <h2 id="upcoming-heading" className="font-display text-2xl uppercase">
              Upcoming
            </h2>
            {upcoming.length > 0 ? (
              <ul className="mt-3 flex flex-col gap-3">{upcoming.map(renderTicket)}</ul>
            ) : (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
                Nothing booked ahead.
                <button
                  ref={browseRef}
                  type="button"
                  onClick={onBrowse}
                  className={buttonClass('link')}
                >
                  Browse pitches
                </button>
              </p>
            )}
          </section>

          {history.length > 0 && (
            <section aria-labelledby="history-heading">
              <h2 id="history-heading" className="font-display text-2xl uppercase text-ink-muted">
                Played & cancelled
              </h2>
              <ul className="mt-3 flex flex-col gap-3">{history.map(renderTicket)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
