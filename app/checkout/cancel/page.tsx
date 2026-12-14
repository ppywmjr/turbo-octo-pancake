import Link from 'next/link'
import CenterLayout from '@/app/components/templates/CenterLayout'
import { SectionHeading, BodyText } from '@/app/components/atoms/text'

/**
 * Stripe Checkout cancel landing page (`/checkout/cancel`). The user left
 * payment before completing it — nothing was charged and nothing to unlock.
 */
export default function CheckoutCancelPage() {
  return (
    <CenterLayout>
      <div className="flex flex-col items-center gap-4 text-center">
        <SectionHeading as="h2">Checkout cancelled</SectionHeading>
        <BodyText muted>
          You&apos;ve left the payment page — nothing has been charged. You can try
          again whenever you&apos;re ready.
        </BodyText>
        <Link
          href="/"
          className="text-sm font-semibold underline"
          style={{ color: 'var(--color-text)' }}
        >
          Back to home
        </Link>
      </div>
    </CenterLayout>
  )
}