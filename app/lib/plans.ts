import type { PlanSummary } from '@/app/types/course'
import type { BillingInterval } from '@/app/types/plan'

const INTERVAL_LABELS: Record<BillingInterval, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
}

/**
 * Pick the plan to display and subscribe to for a course.
 *
 * Documented rule for courses with several linked plans:
 *  - only active plans count (the API already filters these out);
 *  - with no plans (or none active) there is nothing to buy → null;
 *  - with exactly one plan, use it;
 *  - with several plans, use the cheapest *paid* plan (lowest `pricePence`);
 *    if every plan is free, use the first free plan.
 *
 * Plan ids and course ids are independent — this never looks at course ids.
 */
export function pickCoursePlan(plans: PlanSummary[] | undefined | null): PlanSummary | null {
  const active = (plans ?? []).filter((p) => p.isActive)
  if (active.length === 0) return null
  if (active.length === 1) return active[0]

  const paid = active
    .filter((p) => !p.isFree && typeof p.pricePence === 'number')
    .sort((a, b) => (a.pricePence as number) - (b.pricePence as number))
  if (paid.length > 0) return paid[0]

  return active.find((p) => p.isFree) ?? null
}

/**
 * Format a plan's price for display, e.g. "£19.99 / month" or "Free".
 */
export function formatPlanPrice(plan: PlanSummary): string {
  if (plan.isFree) return 'Free'
  if (plan.pricePence === null) return 'Contact us'

  const pounds = plan.pricePence / 100
  const formatted = new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
  }).format(pounds)

  const interval = plan.billingInterval ? ` / ${INTERVAL_LABELS[plan.billingInterval]}` : ''
  return `${formatted}${interval}`
}

/**
 * Label for the billing interval, e.g. "month" for "Billed per month".
 */
export function formatBillingInterval(interval: BillingInterval): string {
  return INTERVAL_LABELS[interval]
}