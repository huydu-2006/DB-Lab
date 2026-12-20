import type { ReactNode } from 'react'

import { buildMapsUrl, type MapsLocation } from '../lib/maps'

type MapLinkProps = {
  location: MapsLocation
  className?: string
  children: ReactNode
}

/**
 * Link that opens the court's location in Google Maps (new tab).
 * Provider/URL construction lives in ../lib/maps — keep this component dumb.
 */
export function MapLink({ location, className, children }: MapLinkProps) {
  return (
    <a
      href={buildMapsUrl(location)}
      target="_blank"
      rel="noopener noreferrer"
      className={
        className ??
        'inline-flex items-start gap-1.5 underline-offset-2 transition hover:text-brand-strong hover:underline'
      }
    >
      {children}
      {/* The visible address stays the start of the accessible name (WCAG 2.5.3). */}
      <span className="sr-only"> (opens Google Maps in a new tab)</span>
    </a>
  )
}
