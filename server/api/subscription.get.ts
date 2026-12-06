import { canStartFreeTrial, getStoragePlans, getStorageUsageSummary } from '../utils/subscriptions'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  let record
  let usage
  try {
    record = await getSubscription(user.sub)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido'
    throw createError({
      statusCode: 503,
      statusMessage: `Não foi possível consultar a assinatura no DynamoDB: ${detail.slice(0, 240)}`,
      cause: error,
    })
  }
  try {
    usage = await getStorageUsageSummary(user.sub)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido'
    throw createError({
      statusCode: 503,
      statusMessage: `Não foi possível consultar o uso no S3: ${detail.slice(0, 240)}`,
      cause: error,
    })
  }

  if (!record) {
    return {
      plans: getStoragePlans(),
      subscription: null,
      usedBytes: usage.usedBytes,
      trashBytes: usage.trashBytes,
      usageByCategory: usage.usageByCategory,
      largestFiles: usage.largestFiles,
      canStartFreeTrial: true,
    }
  }

  const plan = findStoragePlan(record.planId)
  if (!plan) {
    throw createError({ statusCode: 500, message: 'The saved storage plan is invalid' })
  }

  return {
    plans: getStoragePlans(),
    subscription: {
      planId: plan.id,
      name: plan.name,
      storage: plan.storage,
      quotaBytes: plan.quotaBytes,
      priceUsd: plan.priceUsd,
      priceBrl: plan.priceBrl,
      priceEur: plan.priceEur,
      paymentProvider: record.paymentProvider
        || (record.paddleSubscriptionId ? 'paddle' : record.stripeSubscriptionId ? 'stripe' : undefined),
      status: getSubscriptionStatus(record),
      billingInterval: record.billingInterval || 'month',
      // Moeda gravada no checkout; assinaturas antigas: Mercado Pago = BRL, Stripe = USD.
      currency: record.currency || (record.paymentProvider === 'mercadopago' ? 'BRL' : 'USD'),
      trialEndsAt: record.trialEndsAt,
      canCancelPendingCheckout: getSubscriptionStatus(record) === 'incomplete'
        && record.paymentProvider === 'mercadopago'
        && record.mercadoPagoPaymentMethod !== 'pix'
        && Boolean(record.mercadoPagoPreapprovalId),
    },
    usedBytes: usage.usedBytes,
    trashBytes: usage.trashBytes,
    usageByCategory: usage.usageByCategory,
    largestFiles: usage.largestFiles,
    canStartFreeTrial: canStartFreeTrial(record),
  }
})
