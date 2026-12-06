import Stripe from 'stripe'
import { paddleApiRequest } from '../../utils/paddle'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const subscription = await getSubscription(user.sub)
  if (subscription?.paymentProvider === 'paddle') {
    if (!subscription.paddleCustomerId) {
      throw createError({ statusCode: 409, message: 'There is no Paddle customer for this account yet' })
    }
    const result = await paddleApiRequest<{
      data?: {
        urls?: {
          general?: { overview?: string }
          subscriptions?: Array<{ id: string; view_subscription?: string }>
        }
      }
    }>(`/customers/${encodeURIComponent(subscription.paddleCustomerId)}/portal-sessions`, {
      method: 'POST',
      body: JSON.stringify(subscription.paddleSubscriptionId
        ? { subscription_ids: [subscription.paddleSubscriptionId] }
        : {}),
    })
    const url = result.data?.urls?.subscriptions?.[0]?.view_subscription
      || result.data?.urls?.general?.overview
    if (!url) {
      throw createError({ statusCode: 502, message: 'Paddle did not return a customer portal URL' })
    }
    return { url }
  }

  if (!subscription?.stripeCustomerId) {
    throw createError({ statusCode: 409, message: 'There is no active Stripe customer for this account' })
  }

  const appUrl = (process.env.NUXT_PUBLIC_APP_URL || getHeader(event, 'origin') || 'http://localhost:3000').replace(/\/$/, '')
  const stripe = new Stripe(getStripeSecretKey())
  const session = await stripe.billingPortal.sessions.create({
    customer: subscription.stripeCustomerId,
    return_url: `${appUrl}/subscription`,
  })

  return { url: session.url }
})
