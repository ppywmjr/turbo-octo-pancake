import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// plans.ts imports serverFetch (for fetchCurrentCoursePlan), which pulls in
// 'server-only' — stub it for the node test environment.
vi.mock('server-only', () => ({}))

import { pickCoursePlan, formatPlanPrice, formatBillingInterval, isActivationCodeOnlyPlan, fetchCurrentCoursePlan } from '@/app/lib/plans'
import type { PlanSummary } from '@/app/types/course'

const MOCK_PLAN_ACTIVE: PlanSummary = {
  id: 'plan-1',
  name: 'Flutters Online Training Programme',
  pricePence: 1999,
  billingInterval: 'monthly',
  isFree: false,
  isActive: true,
}

const MOCK_PLAN_INACTIVE: PlanSummary = {
  id: 'plan-2',
  name: 'Old Plan',
  pricePence: null,
  billingInterval: null,
  isFree: false,
  isActive: false,
}

const MOCK_PLAN_FREE: PlanSummary = {
  id: 'plan-3',
  name: 'Free Starter Plan',
  pricePence: null,
  billingInterval: null,
  isFree: true,
  isActive: true,
}

describe('pickCoursePlan', () => {
  it('returns null for an empty plan list', () => {
    expect(pickCoursePlan([])).toBeNull()
  })

  it('returns null for null/undefined input', () => {
    expect(pickCoursePlan(null)).toBeNull()
    expect(pickCoursePlan(undefined)).toBeNull()
  })

  it('returns null when every linked plan is inactive', () => {
    expect(pickCoursePlan([MOCK_PLAN_INACTIVE])).toBeNull()
  })

  it('returns the only plan when the course has exactly one plan', () => {
    expect(pickCoursePlan([MOCK_PLAN_ACTIVE])).toEqual(MOCK_PLAN_ACTIVE)
  })

  it('picks the cheapest paid plan when the course has several plans', () => {
    const pricey: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-4', pricePence: 4999 }
    const cheap: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-5', pricePence: 999 }

    expect(pickCoursePlan([pricey, MOCK_PLAN_ACTIVE, cheap])).toEqual(cheap)
  })

  it('ignores inactive plans when picking the cheapest paid plan', () => {
    const cheapButInactive: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-6', pricePence: 1, isActive: false }

    expect(pickCoursePlan([cheapButInactive, MOCK_PLAN_ACTIVE])).toEqual(MOCK_PLAN_ACTIVE)
  })

  it('falls back to a free plan when no paid plan is linked', () => {
    expect(pickCoursePlan([MOCK_PLAN_INACTIVE, MOCK_PLAN_FREE])).toEqual(MOCK_PLAN_FREE)
  })

  it('ignores plans with an unknown price when picking the cheapest paid plan', () => {
    const unknownPrice: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-7', pricePence: null }

    expect(pickCoursePlan([unknownPrice, MOCK_PLAN_ACTIVE])).toEqual(MOCK_PLAN_ACTIVE)
  })

  it('falls back to an activation-code-only (unpriced) plan when no plan has a price and none is free', () => {
    // Mirrors the production "Safra" course: two active, non-free plans with
    // pricePence null — subscribable via activation code, so a plan must be
    // chosen rather than hiding the subscribe actions.
    const unpricedA: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-8', pricePence: null, billingInterval: null }
    const unpricedB: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-9', pricePence: null, billingInterval: null, name: '' }

    expect(pickCoursePlan([unpricedA, unpricedB])).toEqual(unpricedA)
  })

  it('prefers a free plan over activation-code-only (unpriced) plans', () => {
    const unpriced: PlanSummary = { ...MOCK_PLAN_ACTIVE, id: 'plan-10', pricePence: null, billingInterval: null }

    expect(pickCoursePlan([unpriced, MOCK_PLAN_FREE])).toEqual(MOCK_PLAN_FREE)
  })
})

describe('formatPlanPrice', () => {
  it('formats a monthly plan price in GBP with the interval', () => {
    expect(formatPlanPrice(MOCK_PLAN_ACTIVE)).toBe('£19.99 / month')
  })

  it('formats a yearly plan price with the interval', () => {
    expect(
      formatPlanPrice({ ...MOCK_PLAN_ACTIVE, billingInterval: 'yearly', pricePence: 9900 }),
    ).toBe('£99.00 / year')
  })

  it('returns "Free" for a free plan', () => {
    expect(formatPlanPrice({ ...MOCK_PLAN_ACTIVE, isFree: true, pricePence: null })).toBe('Free')
  })

  it('returns an empty string for activation-code-only plans (no display price)', () => {
    // Callers gate on isActivationCodeOnlyPlan and never render a price for
    // these — the empty string is only a defensive fallback.
    expect(formatPlanPrice({ ...MOCK_PLAN_ACTIVE, isFree: false, pricePence: null })).toBe('')
  })

  it('omits the interval when billingInterval is null', () => {
    expect(formatPlanPrice({ ...MOCK_PLAN_ACTIVE, billingInterval: null })).toBe('£19.99')
  })
})

describe('isActivationCodeOnlyPlan', () => {
  it('is true for a non-free plan with no price set', () => {
    expect(isActivationCodeOnlyPlan({ ...MOCK_PLAN_ACTIVE, pricePence: null })).toBe(true)
  })

  it('is false for a priced plan', () => {
    expect(isActivationCodeOnlyPlan(MOCK_PLAN_ACTIVE)).toBe(false)
  })

  it('is false for a free plan (free plans have no price but are purchasable)', () => {
    expect(isActivationCodeOnlyPlan(MOCK_PLAN_FREE)).toBe(false)
  })
})

describe('formatBillingInterval', () => {
  it('maps each interval to its label', () => {
    expect(formatBillingInterval('daily')).toBe('day')
    expect(formatBillingInterval('weekly')).toBe('week')
    expect(formatBillingInterval('monthly')).toBe('month')
    expect(formatBillingInterval('yearly')).toBe('year')
  })
})

describe('fetchCurrentCoursePlan', () => {
  const originalEnv = process.env.SUBSCRIPTION_MANAGEMENT_URL
  const originalSecret = process.env.INTERNAL_API_SECRET
  const COURSE_ID = 'course-abc'

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    process.env.INTERNAL_API_SECRET = 'test-internal-secret'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    if (originalEnv === undefined) {
      delete process.env.SUBSCRIPTION_MANAGEMENT_URL
    } else {
      process.env.SUBSCRIPTION_MANAGEMENT_URL = originalEnv
    }
    if (originalSecret === undefined) {
      delete process.env.INTERNAL_API_SECRET
    } else {
      process.env.INTERNAL_API_SECRET = originalSecret
    }
  })

  it('returns null without calling fetch when SUBSCRIPTION_MANAGEMENT_URL is not set', async () => {
    delete process.env.SUBSCRIPTION_MANAGEMENT_URL

    expect(await fetchCurrentCoursePlan(COURSE_ID)).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('fetches the current plan with the internal key and no-store caching', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    const plan = { id: 'plan-1', name: 'Early Cohort', pricePence: 2500, isFree: false, isActive: true }
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: plan }), { status: 200 }),
    )

    const result = await fetchCurrentCoursePlan(COURSE_ID)

    expect(result).toEqual(plan)
    const [calledUrl, calledInit] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
    expect(calledUrl).toBe(`http://localhost:3011/courses/${COURSE_ID}/plans/current`)
    expect((calledInit.headers as Record<string, string>)['x-internal-api-key']).toBe('test-internal-secret')
    expect((calledInit.headers as Record<string, string>)['Accept']).toBe('application/json')
    expect(calledInit.cache).toBe('no-store')
  })

  it('returns null when the course has no active plans', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: null }), { status: 200 }),
    )

    expect(await fetchCurrentCoursePlan(COURSE_ID)).toBeNull()
  })

  it('throws when the API responds with a non-ok status', async () => {
    process.env.SUBSCRIPTION_MANAGEMENT_URL = 'http://localhost:3011'
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 503 }))

    await expect(fetchCurrentCoursePlan(COURSE_ID)).rejects.toThrow('Current plan API responded with 503')
  })
})