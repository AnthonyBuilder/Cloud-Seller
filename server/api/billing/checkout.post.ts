import Stripe from 'stripe'
import { enabledCurrencies, isCurrency, providerForCurrency } from '../../../utils/currency'
import { isLocale } from '../../../utils/locale'
import { getPlanPriceCents, isBillingInterval } from '../../../utils/plan-catalog'
import { createMercadoPagoPixPreference, createMercadoPagoPreapproval } from '../../utils/mercadopago'
import { getPaddlePriceId, paddleApiRequest } from '../../utils/paddle'
import type { PaymentProvider } from '../../utils/subscriptions'
import { saveMercadoPagoCheckout, saveMercadoPagoPixCheckout, savePaddleCheckout } from '../../utils/subscriptions'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ planId?: unknown; currency?: unknown; interval?: unknown; provider?: unknown; paymentMethod?: unknown; locale?: unknown }>(event)
  const uiLocale = isLocale(body.locale) ? body.locale : 'pt-BR'
  const plan = findStoragePlan(body.planId)
  if (!plan) {
    throw createError({ statusCode: 400, message: 'Choose a valid storage plan' })
  }

  // BRL usa Mercado Pago; novos checkouts USD/EUR usam Paddle. Stripe continua para sessões antigas abertas.
  const config = useRuntimeConfig()
  const allowedCurrencies = enabledCurrencies(String(config.public.enableEur) !== 'false')
  const requestedCurrency = body.currency
    ?? (body.provider === 'mercadopago' ? 'BRL' : 'USD')
  if (!isCurrency(requestedCurrency) || !allowedCurrencies.includes(requestedCurrency)) {
    throw createError({ statusCode: 400, message: 'Choose a valid currency' })
  }
  const currency = requestedCurrency
  const provider: PaymentProvider = providerForCurrency(currency)
  const interval = body.interval === undefined ? 'month' : body.interval
  if (!isBillingInterval(interval)) {
    throw createError({ statusCode: 400, message: 'Choose a valid billing interval' })
  }
  const priceCents = getPlanPriceCents(plan, currency, interval)
  const existing = await getSubscription(user.sub)
  if (
    existing?.paymentProvider === 'stripe'
    && existing.status === 'incomplete'
    && existing.stripeCheckoutSessionId
  ) {
    const stripe = new Stripe(getStripeSecretKey())
    const pendingSession = await stripe.checkout.sessions.retrieve(existing.stripeCheckoutSessionId)
    if (pendingSession.status === 'open') {
      if (existing.planId !== plan.id) {
        throw createError({ statusCode: 409, message: 'Continue the selected plan before choosing another one' })
      }
      if (
        pendingSession.url
        && (existing.currency || 'USD') === currency
        && existing.planId === plan.id
        && (existing.billingInterval || 'month') === interval
      ) {
        return { url: pendingSession.url }
      }
      await stripe.checkout.sessions.expire(existing.stripeCheckoutSessionId)
    }
    if (pendingSession.status === 'complete') {
      throw createError({ statusCode: 409, message: 'Your payment is being confirmed; refresh the subscription status before trying again' })
    }
  }
  if (existing && getSubscriptionStatus(existing) === 'active') {
    throw createError({ statusCode: 409, message: 'This account already has an active paid plan' })
  }
  if (existing && getSubscriptionStatus(existing) === 'past_due') {
    throw createError({ statusCode: 409, message: 'Resolve the existing subscription before starting another checkout' })
  }
  if (existing && getSubscriptionStatus(existing) === 'paused') {
    throw createError({ statusCode: 409, message: 'Resume the paused subscription through its billing portal before starting another checkout' })
  }
  if (
    existing
    && getSubscriptionStatus(existing) === 'incomplete'
    && existing.paymentProvider
    && existing.paymentProvider !== provider
    && !(existing.paymentProvider === 'stripe' && existing.stripeCheckoutSessionId)
  ) {
    throw createError({ statusCode: 409, message: 'Continue the payment with the provider selected for this pending checkout' })
  }
  if (
    existing
    && getSubscriptionStatus(existing) === 'incomplete'
    && existing.planId !== plan.id
  ) {
    throw createError({ statusCode: 409, message: 'Continue the selected plan before choosing another one' })
  }

  const usedBytes = await getStorageUsage(user.sub)
  if (usedBytes > plan.quotaBytes) {
    throw createError({ statusCode: 409, message: 'Existing files exceed this plan capacity' })
  }

  if (!existing) {
    await createActiveSubscription(user.sub, plan)
  }

  const appUrl = (process.env.NUXT_PUBLIC_APP_URL || getHeader(event, 'origin') || 'http://localhost:3000').replace(/\/$/, '')
  if (provider === 'mercadopago') {
    const payerEmail = user.email?.trim()
    if (!payerEmail) {
      throw createError({ statusCode: 422, message: 'An account email is required for Mercado Pago subscriptions' })
    }

    if (body.paymentMethod === 'pix') {
      if (existing?.mercadoPagoPaymentMethod === 'pix'
        && existing.status === 'incomplete'
        && existing.mercadoPagoInitPoint
        && (existing.billingInterval || 'month') === interval) {
        return { url: existing.mercadoPagoInitPoint }
      }

      await updateSubscriptionBilling(user.sub, {
        status: 'incomplete',
        planId: plan.id,
        paymentProvider: 'mercadopago',
        billingInterval: interval,
        currency,
        mercadoPagoPaymentMethod: 'pix',
      })
      let preference
      try {
        preference = await createMercadoPagoPixPreference({
          external_reference: user.sub,
          notification_url: `${appUrl}/api/billing/mercadopago/webhook`,
          back_urls: {
            success: `${appUrl}/payment?provider=mercadopago&method=pix&plan=${encodeURIComponent(plan.id)}&interval=${interval}`,
            failure: `${appUrl}/payment?checkout=cancelled&provider=mercadopago&method=pix&plan=${encodeURIComponent(plan.id)}&interval=${interval}`,
            pending: `${appUrl}/payment?provider=mercadopago&method=pix&plan=${encodeURIComponent(plan.id)}&interval=${interval}`,
          },
          items: [{
            id: plan.id,
            title: `Nuvora ${plan.name}`,
            description: `${plan.storage}${interval === 'year' ? ' (anual)' : ' (mensal)'}`,
            quantity: 1,
            currency_id: 'BRL',
            unit_price: priceCents / 100,
          }],
          payer: { email: payerEmail },
          metadata: { userId: user.sub, planId: plan.id, interval, paymentMethod: 'pix' },
        })
      } catch (caught) {
        throw createError({
          statusCode: 502,
          statusMessage: 'O Mercado Pago não conseguiu iniciar o pagamento PIX. Verifique se PIX está habilitado na conta do vendedor.',
          cause: caught,
        })
      }

      const initPoint = preference.init_point
      if (!preference.id || !initPoint) {
        throw createError({ statusCode: 502, message: 'Mercado Pago did not return a PIX checkout URL' })
      }
      await saveMercadoPagoPixCheckout(user.sub, preference.id, initPoint)
      return { url: initPoint }
    }

    if (
      existing?.paymentProvider === 'mercadopago'
      && existing.status === 'incomplete'
      && existing.mercadoPagoInitPoint
      && (existing.billingInterval || 'month') === interval
    ) {
      return { url: existing.mercadoPagoInitPoint }
    }

    await updateSubscriptionBilling(user.sub, {
      status: 'incomplete',
      planId: plan.id,
      paymentProvider: 'mercadopago',
      billingInterval: interval,
      currency,
      mercadoPagoPaymentMethod: 'preapproval',
    })
    const preapproval = await createMercadoPagoPreapproval({
      reason: `Nuvora ${plan.name} - ${plan.storage}${interval === 'year' ? ' (anual)' : ''}`,
      external_reference: user.sub,
      payer_email: payerEmail,
      back_url: `${appUrl}/payment?provider=mercadopago&plan=${encodeURIComponent(plan.id)}&interval=${interval}`,
      notification_url: `${appUrl}/api/billing/mercadopago/webhook`,
      auto_recurring: {
        frequency: interval === 'year' ? 12 : 1,
        frequency_type: 'months',
        transaction_amount: priceCents / 100,
        currency_id: 'BRL',
      },
    })

    if (!preapproval.id || !preapproval.init_point) {
      throw createError({ statusCode: 502, message: 'Mercado Pago did not return a subscription checkout URL' })
    }

    await saveMercadoPagoCheckout(user.sub, preapproval.id, preapproval.init_point)
    return { url: preapproval.init_point }
  }

  if (provider !== 'paddle') {
    throw createError({ statusCode: 500, message: 'Unsupported payment provider for this currency' })
  }

  const payerEmail = user.email?.trim()
  if (!payerEmail) {
    throw createError({ statusCode: 422, message: 'An account email is required for Paddle subscriptions' })
  }
  if (currency === 'BRL') {
    throw createError({ statusCode: 500, message: 'Unsupported payment provider for this currency' })
  }
  const priceId = getPaddlePriceId(plan.id, currency, interval)

  await updateSubscriptionBilling(user.sub, {
    status: 'incomplete',
    planId: plan.id,
    paymentProvider: 'paddle',
    billingInterval: interval,
    currency,
  })

  let customerId = existing?.paymentProvider === 'paddle' ? existing.paddleCustomerId : undefined
  if (!customerId) {
    const customers = await paddleApiRequest<{
      data?: Array<{ id?: string; email?: string }>
    }>(`/customers?email=${encodeURIComponent(payerEmail)}`)
    const existingCustomer = customers.data?.find(customer =>
      customer.id && customer.email?.toLowerCase() === payerEmail.toLowerCase(),
    )
    customerId = existingCustomer?.id

    if (!customerId) {
      const customer = await paddleApiRequest<{ data?: { id?: string } }>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          email: payerEmail,
          locale: uiLocale,
          custom_data: { userId: user.sub },
        }),
      })
      customerId = customer.data?.id
    }
    if (!customerId) {
      throw createError({ statusCode: 502, message: 'Paddle did not return a customer ID' })
    }
    await updateSubscriptionBilling(user.sub, {
      status: 'incomplete',
      planId: plan.id,
      paymentProvider: 'paddle',
      paddleCustomerId: customerId,
      billingInterval: interval,
      currency,
    })
  }

  const transaction = await paddleApiRequest<{
    data?: { id?: string; checkout?: { url?: string | null } }
  }>('/transactions', {
    method: 'POST',
    body: JSON.stringify({
      customer_id: customerId,
      items: [{ price_id: priceId, quantity: 1 }],
      collection_mode: 'automatic',
      checkout: { url: null },
      custom_data: { userId: user.sub, planId: plan.id, interval, currency },
    }),
  })

  const transactionId = transaction.data?.id
  const checkoutUrl = transaction.data?.checkout?.url
  if (!transactionId || !checkoutUrl) {
    throw createError({ statusCode: 502, message: 'Paddle did not return a transaction checkout URL' })
  }

  await savePaddleCheckout(user.sub, customerId, transactionId)
  return { url: checkoutUrl }
})
