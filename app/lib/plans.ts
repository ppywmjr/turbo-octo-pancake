import { serverFetch } from '@/app/lib/serverFetch'
import type { Plan } from '@/app/types/plan'

export async function fetchAllPlans(): Promise<Plan[]> {
  const baseUrl = process.env.SUBSCRIPTION_MANAGEMENT_URL

  if (!baseUrl) {
    return []
  }

  const url = new URL('/plans', baseUrl)

  const res = await serverFetch(url.toString(), {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })

  if (!res.ok) {
    console.error(`[fetchAllPlans] Plans API responded with ${res.status}`)
    return []
  }

  const json = await res.json()
  const data = Array.isArray(json) ? json : (json.data ?? [])
  return (data as Plan[]).filter((p) => p.isActive)
}

export async function fetchPlanById(planId: string): Promise<Plan | null> {
  const plans = await fetchAllPlans()
  return plans.find((p) => p.id === planId) ?? null
}

const INTERVAL_LABELS: Record<NonNullable<Plan['billingInterval']>, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
}

/**
 * Format a plan's price for display, e.g. "£19.99 / month" or "Free".
 */
export function formatPlanPrice(plan: Plan): string {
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
export function formatBillingInterval(interval: NonNullable<Plan['billingInterval']>): string {
  return INTERVAL_LABELS[interval]
}
