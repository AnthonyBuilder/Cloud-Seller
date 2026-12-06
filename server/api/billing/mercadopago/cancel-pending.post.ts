import { cancelMercadoPagoPreapproval, getMercadoPagoPreapproval } from '../../../utils/mercadopago'
import { updateSubscriptionBilling } from '../../../utils/subscriptions'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const subscription = await getSubscription(user.sub)
  if (
    !subscription
    || subscription.status !== 'incomplete'
    || subscription.paymentProvider !== 'mercadopago'
    || subscription.mercadoPagoPaymentMethod === 'pix'
    || !subscription.mercadoPagoPreapprovalId
  ) {
    throw createError({ statusCode: 409, message: 'There is no pending Mercado Pago card checkout to cancel' })
  }

  const preapproval = await getMercadoPagoPreapproval(subscription.mercadoPagoPreapprovalId)
  if (preapproval.id !== subscription.mercadoPagoPreapprovalId || preapproval.external_reference !== user.sub) {
    throw createError({ statusCode: 409, message: 'The pending Mercado Pago checkout does not match this account' })
  }

  if (preapproval.status === 'authorized') {
    await updateSubscriptionBilling(user.sub, {
      status: 'active',
      planId: subscription.planId,
      paymentProvider: 'mercadopago',
      mercadoPagoPreapprovalId: preapproval.id,
      mercadoPagoInitPoint: '',
      currentPeriodEnd: preapproval.next_payment_date ? Date.parse(preapproval.next_payment_date) : 0,
    })
    return { status: 'active' as const }
  }

  const result = preapproval.status === 'pending'
    ? await cancelMercadoPagoPreapproval(preapproval.id)
    : preapproval
  if (result.status === 'authorized') {
    await updateSubscriptionBilling(user.sub, {
      status: 'active',
      planId: subscription.planId,
      paymentProvider: 'mercadopago',
      mercadoPagoPreapprovalId: result.id,
      mercadoPagoInitPoint: '',
      currentPeriodEnd: result.next_payment_date ? Date.parse(result.next_payment_date) : 0,
    })
    return { status: 'active' as const }
  }
  if (result.status !== 'cancelled') {
    throw createError({ statusCode: 502, message: 'Mercado Pago did not confirm the pending checkout cancellation' })
  }

  await updateSubscriptionBilling(user.sub, {
    status: 'canceled',
    planId: subscription.planId,
    paymentProvider: 'mercadopago',
    mercadoPagoPreapprovalId: '',
    mercadoPagoInitPoint: '',
    mercadoPagoPaymentMethod: 'preapproval',
  })

  return { status: 'canceled' as const }
})
