import { searchMercadoPagoPayments } from '../../../utils/mercadopago'
import { getSubscriptionStatus, updateSubscriptionBilling } from '../../../utils/subscriptions'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const subscription = await getSubscription(user.sub)

  if (
    !subscription
    || subscription.paymentProvider !== 'mercadopago'
    || subscription.mercadoPagoPaymentMethod !== 'pix'
  ) {
    throw createError({ statusCode: 409, message: 'There is no pending PIX payment for this account' })
  }
  if (getSubscriptionStatus(subscription) === 'active') {
    return { status: 'active' as const }
  }
  if (!subscription.mercadoPagoPreferenceId) {
    throw createError({ statusCode: 409, message: 'The PIX preference is missing' })
  }

  const search = await searchMercadoPagoPayments(subscription.mercadoPagoPreferenceId)
  const approved = search.results.find(payment =>
    payment.status === 'approved'
    && (
      payment.external_reference === user.sub
      || payment.metadata?.userId === user.sub
    ),
  )

  if (!approved) {
    const pending = search.results.some(payment => ['pending', 'in_process', 'authorized'].includes(payment.status))
    return {
      status: pending ? 'pending' as const : 'incomplete' as const,
    }
  }

  const interval = subscription.billingInterval || 'month'
  const periodEnd = interval === 'year'
    ? Date.now() + 365 * 24 * 60 * 60 * 1000
    : Date.now() + 30 * 24 * 60 * 60 * 1000

  await updateSubscriptionBilling(user.sub, {
    status: 'active',
    planId: subscription.planId,
    paymentProvider: 'mercadopago',
    mercadoPagoPaymentMethod: 'pix',
    mercadoPagoPreferenceId: subscription.mercadoPagoPreferenceId,
    mercadoPagoInitPoint: '',
    currentPeriodEnd: periodEnd,
    billingInterval: interval,
    currency: 'BRL',
  })

  return { status: 'active' as const }
})
