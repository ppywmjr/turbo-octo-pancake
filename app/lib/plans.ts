import type { PlanSummary } from '@/app/types/course'
import type { BillingInterval } from '@/app/types/plan'
import { serverFetch } from '@/app/lib/serverFetch'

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
 *  - with several plans, prefer the cheapest plan with a set price
 *    (lowest `pricePence`); if no plan has a price, prefer a free plan;
 *    failing both, use the first plan whose price is unknown (an
 *    activation-code-only plan — see isActivationCodeOnlyPlan) rather than
 *    hiding the subscribe actions — such plans are still subscribable via
 *    an activation code.
 *
 * Plan ids and course ids are independent — this never looks at course ids.
 */
export function pickCoursePlan(plans: PlanSummary[] | undefined | null): PlanSummary | null {
  // Stryker disable next-line ArrayDeclaration : the sentinel-array mutant is
  // filtered away by `p.isActive`, yielding the same empty list
  const active = (plans ?? []).filter((p) => p.isActive)
  // Stryker disable BlockStatement,ConditionalExpression : both early returns are
  // behavioural no-ops — the priced/free/fallback chain below returns the same
  // result for empty and single-plan inputs
  if (active.length === 0) return null
  if (active.length === 1) return active[0]
  // Stryker restore all

  const priced = active
    .filter((p) => !p.isFree && typeof p.pricePence === 'number')
    .sort((a, b) => (a.pricePence as number) - (b.pricePence as number))
  if (priced.length > 0) return priced[0]

  const free = active.find((p) => p.isFree)
  if (free) return free

  // No priced and no free plan: fall back to the first plan with an unknown
  // price (an activation-code-only plan) instead of reporting the course as
  // unpurchasable.
  return active.find((p) => !p.isFree) ?? null
}

/**
 * Whether a plan is activation-code-only: not free and no price set. Such
 * courses can't be purchased — access requires an activation code (issued
 * with an invitation). The UI hides any price for these plans and explains
 * the invite-only access on the course detail page.
 */
export function isActivationCodeOnlyPlan(plan: PlanSummary): boolean {
  return !plan.isFree && plan.pricePence === null
}

/**
 * Format a plan's price for display, e.g. "£19.99 / month" or "Free".
 * Activation-code-only plans (see isActivationCodeOnlyPlan) have no display
 * price — callers should not render a price for them.
 */
export function formatPlanPrice(plan: PlanSummary): string {
  if (plan.isFree) return 'Free'
  if (plan.pricePence === null) return ''

  const pounds = plan.pricePence / 100
  const formatted = new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
  }).format(pounds)

  const interval = plan.billingInterval ? ` / ${INTERVAL_LABELS[plan.billingInterval]}` : ''
  return `${formatted}${interval}`
}

/**
 * Fetch the plan currently on sale for a course (GET /courses/:id/plans/current).
 *
 * Drip-release courses sell two same-priced plans — an early-cohort plan and
 * a late-cohort plan — and the backend picks which one is current based on the
 * cohort's date window. Using this endpoint keeps those dates server-side;
 * callers should fall back to `pickCoursePlan` when this returns null or the
 * fetch fails (e.g. older back end without the endpoint).
 *
 * Returns null when the course exists but has no active plans; throws on
 * transport/HTTP errors so callers can decide on their fallback.
 */
export async function fetchCurrentCoursePlan(courseId: string): Promise<PlanSummary | null> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) return null

  const url = new URL(`/courses/${courseId}/plans/current`, baseUrl)

  const res = await serverFetch(url.toString(), {
    headers: {
      Accept: 'application/json',
    },
    cache: 'no-store',
  })

  if (!res.ok) {
    throw new Error(`Current plan API responded with ${res.status}`)
  }

  const json = await res.json()
  return (json.data ?? null) as PlanSummary | null
}

/**
 * Label for the billing interval, e.g. "month" for "Billed per month".
 */
export function formatBillingInterval(interval: BillingInterval): string {
  return INTERVAL_LABELS[interval]
}