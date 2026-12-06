import Link from 'next/link'

type ButtonLinkVariant = 'primary' | 'secondary'
type ButtonLinkSize = 'sm' | 'md' | 'lg'

interface ButtonLinkProps {
  href: string
  variant?: ButtonLinkVariant
  size?: ButtonLinkSize
  className?: string
  ariaLabel?: string
  children: React.ReactNode
}

// Mirrors the Button atom's variant/size classes so links can be styled as
// buttons without duplicating the design in each usage.
const VARIANT_CLASSES: Record<ButtonLinkVariant, string> = {
  primary:
    'rounded-full bg-[var(--color-brand)] text-m font-bold text-black transition-colors hover:bg-[var(--color-brand-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-text-primary)] focus-visible:outline-offset-2',
  secondary:
    'rounded-full bg-[var(--color-white)] border-2 border-[var(--color-brand)] text-m font-bold text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-brand)]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-brand)] focus-visible:outline-offset-2',
}

const SIZE_CLASSES: Record<ButtonLinkSize, string> = {
  sm: 'h-10 px-6',
  md: 'h-12 px-8',
  lg: 'h-24 px-8',
}

export default function ButtonLink({
  href,
  variant = 'primary',
  size = 'md',
  className,
  ariaLabel,
  children,
}: ButtonLinkProps) {
  const classes = [
    'flex items-center justify-center',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Link href={href} className={classes} aria-label={ariaLabel}>
      {children}
    </Link>
  )
}
