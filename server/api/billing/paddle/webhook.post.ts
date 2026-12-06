import { isBillingInterval } from '../../../../utils/plan-catalog'
import { isCurrency } from '../../../../utils/currency'
import { getPaddleWebhookSecret, verifyPaddleWebhookSignature } from '../../../utils/paddle'

type PaddleSubscriptionPayload = {
  id?: unknown
  status?: unknown
  customer_id?: unknown
  currency_code?: unknown
  current_billing_period?: { ends_at?: unknown } | null
  billing_cycle?: { interval?: unknown } | null
  scheduled_change?: { action?: unknown } | null
  custom_data?: { userId?: unknown; planId?: unknown; interval?: unknown; currency?: unknown } | null
}

type PaddleEventPayload = {
  event_id?: unknown
  event_type?: unknown
  occurred_at?: unknown
  data?: PaddleSubscriptionPayload
}

function localStatus(status: unknown): 'active' | 'past_due' | 'paused' | 'canceled' | 'incomplete' {
  if (status === 'active' || status === 'trialing') return 'active'
  if (status === 'past_due') return 'past_due'
  if (status === 'paused') return 'paused'
  if (status === 'canceled') return 'canceled'
  return 'incomplete'
}

export default defineEventHandler(async (event) => {
  const signature = getHeader(event, 'paddle-signature')
  const payload = await readRawBody(event)
  if (!signature || !payload) {
    throw createError({ statusCode: 400, message: 'Missing Paddle webhook signature or body' })
  }
  if (!verifyPaddleWebhookSignature(payload, signature, getPaddleWebhookSecret())) {
    throw createError({ statusCode: 400, message: 'Invalid Paddle webhook signature' })
  }

  let paddleEvent: PaddleEventPayload
  try {
    paddleEvent = JSON.parse(payload) as PaddleEventPayload
  } catch {
    throw createError({ statusCode: 400, message: 'Invalid Paddle webhook JSON' })
  }

  const supportedEvents = new Set([
    'subscription.created',
    'subscription.updated',
    'subscription.activated',
    'subscription.canceled',
    'subscription.past_due',
    'subscription.paused',
    'subscription.resumed',
    'subscription.trialing',
  ])
  if (typeof paddleEvent.event_type !== 'string' || !supportedEvents.has(paddleEvent.event_type)) {
    return { received: true }
  }

  const occurredAt = typeof paddleEvent.occurred_at === 'string'
    ? Date.parse(paddleEvent.occurred_at)
    : Number.NaN
  const data = paddleEvent.data
  const customData = data?.custom_data
  const userId = customData?.userId
  const plan = findStoragePlan(customData?.planId)
  const currency = data?.currency_code
  const interval = data?.billing_cycle?.interval
  const subscriptionId = data?.id
  const customerId = data?.customer_id
  const knownStatus = data?.status === 'active'
    || data?.status === 'trialing'
    || data?.status === 'past_due'
    || data?.status === 'paused'
    || data?.status === 'canceled'
  if (
    !Number.isFinite(occurredAt)
    || typeof paddleEvent.event_id !== 'string'
    || typeof userId !== 'string'
    || !plan
    || !isBillingInterval(interval)
    || !isCurrency(currency)
    || currency === 'BRL'
    || customData?.currency !== currency
    || customData?.interval !== interval
    || typeof subscriptionId !== 'string'
    || typeof customerId !== 'string'
    || !knownStatus
  ) {
    throw createError({ statusCode: 400, message: 'Invalid Paddle subscription event data' })
  }

  const existing = await getSubscription(userId)
  if (
    !existing
    || existing.paymentProvider !== 'paddle'
    || existing.paddleCustomerId !== customerId
    || (existing.paddleSubscriptionId && existing.paddleSubscriptionId !== subscriptionId)
    || existing.planId !== plan.id
    || existing.currency !== currency
    || existing.billingInterval !== interval
  ) {
    return { received: true }
  }

  const periodEnd = typeof data.current_billing_period?.ends_at === 'string'
    ? Date.parse(data.current_billing_period.ends_at)
    : 0
  await updateSubscriptionBilling(userId, {
    status: localStatus(data.status),
    planId: plan.id,
    paymentProvider: 'paddle',
    paddleCustomerId: customerId,
    paddleSubscriptionId: subscriptionId,
    currentPeriodEnd: Number.isFinite(periodEnd) ? periodEnd : 0,
    cancelAtPeriodEnd: data.scheduled_change?.action === 'cancel',
    billingInterval: interval,
    currency,
    paddleLastEventAt: occurredAt,
  })

  return { received: true }
})
