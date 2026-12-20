// Shared button styles, so every primary/secondary/danger button gets the same
// hover, pressed and disabled states. Focus comes from :focus-visible in index.css.

type Variant = 'primary' | 'secondary' | 'danger' | 'link'
type Size = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold transition disabled:cursor-not-allowed'

const variants: Record<Variant, string> = {
  primary:
    'bg-ink text-white hover:bg-brand-strong active:translate-y-px disabled:bg-surface-muted disabled:text-ink-muted disabled:ring-1 disabled:ring-line',
  secondary:
    'border border-line-strong bg-surface font-medium text-ink hover:border-ink hover:bg-surface-muted disabled:opacity-50',
  danger:
    'bg-danger text-white hover:bg-danger-strong focus-visible:outline-danger disabled:opacity-50',
  link: 'font-medium text-ink underline decoration-line-strong underline-offset-4 hover:text-brand-strong hover:decoration-brand-strong',
}

// Small buttons grow to a 44px touch target below the sm breakpoint.
const sizes: Record<Size, string> = {
  sm: 'h-11 rounded-[4px] px-3 text-sm sm:h-9',
  md: 'h-11 rounded-[4px] px-4 text-sm sm:h-10',
  lg: 'h-11 rounded-[4px] px-5 text-sm',
}

export function buttonClass(variant: Variant, size: Size = 'md'): string {
  if (variant === 'link') return `${base} ${variants.link} min-h-11 text-sm sm:min-h-0`
  return `${base} ${variants[variant]} ${sizes[size]}`
}
