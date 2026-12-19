import { useMemo, useRef, useState } from 'react'
import { formatCurrency, formatDate, formatDuration, formatTimeRange } from '../lib/format'
import type { Booking } from '../lib/types'
import { EmptyState } from './ui/Badge'
import { CalendarIcon, SearchIcon, TrashIcon } from './ui/Icons'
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

export function MyBookings({ bookings, onCancel, onBrowse }: MyBookingsProps) {
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('soonest')
  const [pendingCancel, setPendingCancel] = useState<string | null>(null)
  // Focus targets for the cancel flow, so keyboard users never drop to <body>.
  const [returnFocusId, setReturnFocusId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [cancelledOne, setCancelledOne] = useState(false)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = bookings.filter(
      (booking) =>
        needle === '' ||
        `${booking.pitchName} ${booking.address} ${booking.date}`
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

  const totalSpend = bookings.reduce((sum, booking) => sum + booking.total, 0)
  const totalHours = bookings.reduce((sum, booking) => sum + booking.durationHours, 0)

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={<CalendarIcon className="size-6" />}
        title="No bookings yet"
        description="Pick a pitch and a slot and your reservations will show up here, ready to manage."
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

  return (
    <div className="flex flex-col gap-4">
      <StatStrip
        className="grid-cols-2 sm:grid-cols-3"
        items={[
          { label: 'Active bookings', value: bookings.length, hint: 'upcoming sessions' },
          { label: 'Hours reserved', value: formatDuration(totalHours), hint: 'on the pitch' },
          { label: 'Total spend', value: formatCurrency(totalSpend), hint: 'across all bookings', wide: true },
        ]}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your bookings"
            aria-label="Search your bookings"
            className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm text-ink shadow-sm transition placeholder:text-ink-muted/90 focus-visible:border-brand"
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="booking-sort" className="text-sm text-ink-muted">
            Sort
          </label>
          <select
            id="booking-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            className="h-10 rounded-lg border border-line bg-surface px-3 text-sm text-ink shadow-sm transition focus-visible:border-brand"
          >
            <option value="soonest">Soonest first</option>
            <option value="latest">Latest first</option>
            <option value="price">Highest price</option>
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="size-6" />}
          title="No bookings match your search"
          description="Try a different pitch name or clear the search box."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((booking) => {
            const confirming = pendingCancel === booking.id
            return (
              <li key={booking.id}>
                <Ticket
                  stub={
                    <div className="flex items-end justify-between gap-3 sm:block">
                      <div>
                        <p className="field-label text-stub-ink">
                          {formatDate(booking.date).split(' ')[0]}
                        </p>
                        <p className="font-display text-3xl text-ink">
                          {formatDate(booking.date).split(' ').slice(1).join(' ')}
                        </p>
                        <p className="mt-1 font-display text-lg text-ink">
                          {formatTimeRange(booking.startTime, booking.durationHours)}
                        </p>
                      </div>
                      <p className="text-xs font-semibold text-stub-ink sm:mt-3">
                        Nº {booking.id}
                      </p>
                    </div>
                  }
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-display text-xl text-ink">{booking.pitchName}</p>
                      <MapLink
                        location={{ name: booking.pitchName, address: booking.address }}
                        className="mt-0.5 block truncate text-sm text-ink-muted transition hover:text-brand-deep hover:underline"
                      >
                        {booking.address}
                      </MapLink>
                      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                        <TicketField label="Duration">{formatDuration(booking.durationHours)}</TicketField>
                        <TicketField label="Status">
                          <StatusMark status={booking.status ?? 'CONFIRMED'} />
                        </TicketField>
                      </dl>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                      <span className="font-display text-2xl text-ink">
                        {formatCurrency(booking.total)}
                      </span>
                      {confirming ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            autoFocus
                            onClick={() => {
                              onCancel(booking)
                              setPendingCancel(null)
                              setCancelledOne(true)
                              searchRef.current?.focus()
                            }}
                            className={buttonClass('danger', 'sm')}
                          >
                            Confirm cancel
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
                        </div>
                      ) : (
                        <button
                          type="button"
                          autoFocus={returnFocusId === booking.id}
                          onClick={() => {
                            setReturnFocusId(null)
                            setPendingCancel(booking.id)
                          }}
                          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-ink-muted shadow-sm transition hover:border-danger/40 hover:text-danger focus-visible:outline-danger sm:h-9"
                        >
                          <TrashIcon className="size-3.5" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                </Ticket>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
