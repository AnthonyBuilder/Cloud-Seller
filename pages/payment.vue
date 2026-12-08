<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'
import { formatSize as formatByteSize } from '~/utils/format-size'
import { clearStoredSession, isJwtExpired, isUnauthorizedError } from '~/utils/session'

const { t, locale } = useT()
useHead({ title: () => t('billing.title.payment') })

const route = useRoute()
type PaddleClient = {
  Environment: { set: (environment: 'sandbox') => void }
  Initialize: (options: {
    token: string
    checkout: {
      settings: {
        displayMode: 'overlay'
        locale: string
        theme: 'dark'
        successUrl: string
      }
    }
  }) => void
}
type WindowWithPaddle = Window & { Paddle?: PaddleClient }

type Plan = {
  id: string
  name: string
  storage: string
  quotaBytes: number
  priceUsd: number
  priceBrl: number
  priceCents: number
  priceBrlCents: number
  priceEurCents: number
}

type Subscription = {
  billingInterval?: 'month' | 'year'
  planId: string
  status: 'active' | 'trial' | 'expired' | 'incomplete' | 'past_due' | 'paused' | 'canceled'
  paymentProvider?: 'stripe' | 'paddle' | 'mercadopago'
  currency?: 'BRL' | 'USD' | 'EUR'
  canCancelPendingCheckout?: boolean
}

type PaymentProvider = 'stripe' | 'paddle' | 'mercadopago'
type MercadoPagoPaymentMethod = 'preapproval' | 'pix'

const plans = ref<Plan[]>([])
const subscription = ref<Subscription | null>(null)
const usedBytes = ref(0)
const loading = ref(true)
const startingCheckout = ref(false)
const openingPortal = ref(false)
const cancelingPendingCheckout = ref(false)
const error = ref('')
const notice = ref('')
const mercadoPagoPaymentMethod = ref<MercadoPagoPaymentMethod>(
  route.query.method === 'pix' ? 'pix' : 'preapproval',
)

const requestedPlanId = computed(() => typeof route.query.plan === 'string' ? route.query.plan : '')
const selectedPlan = computed(() => {
  const existingPlanHasPriority = ['active', 'past_due', 'paused'].includes(subscription.value?.status || '')
  const planId = existingPlanHasPriority
    ? subscription.value?.planId || ''
    : requestedPlanId.value || subscription.value?.planId || ''
  return plans.value.find(plan => plan.id === planId) || null
})
const planExceedsUsage = computed(() => Boolean(selectedPlan.value && usedBytes.value > selectedPlan.value.quotaBytes))
const providerLocked = computed(() =>
  subscription.value?.status === 'incomplete'
  && Boolean(subscription.value.paymentProvider),
)
const { currency, setCurrency, available: availableCurrencies } = useCurrency()
const providerOf = providerForCurrency
function providerForOption(option: 'BRL' | 'USD' | 'EUR'): PaymentProvider {
  const current = subscription.value
  if (
    current
    && current.paymentProvider === 'stripe'
    && ['active', 'incomplete', 'past_due'].includes(current.status)
    && (current.currency || 'USD') === option
  ) {
    return 'stripe'
  }
  return providerOf(option)
}

// Com assinatura ativa, atrasada ou pagamento pendente, a moeda segue o provedor já escolhido.
const lockedProvider = computed<PaymentProvider | null>(() => {
  const current = subscription.value
  if (!current?.paymentProvider) return null
  return ['active', 'incomplete', 'past_due', 'paused'].includes(current.status) ? current.paymentProvider : null
})
// Moeda real da assinatura (gravada no checkout); assinaturas antigas: moeda do provedor.
const effectiveCurrency = computed<'BRL' | 'USD' | 'EUR'>(() =>
  lockedProvider.value
    ? subscription.value?.currency || currencyForProvider(lockedProvider.value)
    : currency.value,
)
const selectedProvider = computed<PaymentProvider>(() => providerForOption(effectiveCurrency.value))

const { interval, setInterval: setBillingInterval } = useBillingInterval()
// Link de retorno (?interval=) vale mais que o cookie; com assinatura ativa/atrasada vale o ciclo contratado.
const effectiveInterval = computed<'month' | 'year'>(() => {
  const current = subscription.value
  if (current && ['active', 'past_due', 'paused'].includes(current.status) && current.billingInterval) {
    return current.billingInterval
  }
  return isBillingInterval(route.query.interval) ? route.query.interval : interval.value
})

function priceFor(plan: Plan, option: 'BRL' | 'USD' | 'EUR') {
  return formatMoney(getPlanPriceCents(plan, option, effectiveInterval.value), option, locale.value)
}

function planName(plan: { id: string; name: string }) {
  const key = `billing.plan.${plan.id}`
  const label = t(key)
  return label === key ? plan.name : label
}

function providerName(provider: PaymentProvider) {
  if (provider === 'mercadopago') return 'Mercado Pago'
  return provider === 'paddle' ? 'Paddle' : 'Stripe'
}

const selectedPrice = computed(() =>
  selectedPlan.value ? priceFor(selectedPlan.value, effectiveCurrency.value) : '',
)

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('cloud-seller-id-token')}` }
}

async function initializePaddlePaymentLink() {
  if (typeof route.query._ptxn !== 'string') return

  const config = useRuntimeConfig().public
  const clientToken = String(config.paddleClientToken || '').trim()
  if (!clientToken) {
    error.value = t('billing.pay.errPaddleInit')
    return
  }

  const paddleWindow = window as WindowWithPaddle
  if (!paddleWindow.Paddle) {
    await new Promise<void>((resolve) => {
      const script = document.createElement('script')
      script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => {
        error.value = t('billing.pay.errPaddleInit')
        resolve()
      }
      document.head.append(script)
    })
  }

  const paddle = paddleWindow.Paddle
  if (!paddle) {
    error.value = t('billing.pay.errPaddleInit')
    return
  }

  if (config.paddleEnvironment === 'sandbox') {
    paddle.Environment.set('sandbox')
  }

  paddle.Initialize({
    token: clientToken,
    checkout: {
      settings: {
        displayMode: 'overlay',
        locale: locale.value === 'pt-BR' ? 'pt-BR' : 'en',
        theme: 'dark',
        successUrl: `${window.location.origin}/payment?provider=paddle&checkout=success`,
      },
    },
  })
}

function formatSize(bytes: number) {
  return formatByteSize(bytes, locale.value)
}

async function loadSubscription() {
  const result = await $fetch<{
    plans: Plan[]
    subscription: Subscription | null
    usedBytes: number
  }>('/api/subscription', { headers: authHeaders() })
  plans.value = result.plans
  subscription.value = result.subscription
  usedBytes.value = result.usedBytes
}

function handleRequestError(caught: unknown, fallback: string) {
  if (isUnauthorizedError(caught)) {
    clearStoredSession()
    void navigateTo('/login?reauth=1')
    return
  }
  error.value = getAuthError(caught, fallback).message
}

onMounted(async () => {
  const idToken = localStorage.getItem('cloud-seller-id-token')
  if (!idToken || isJwtExpired(idToken)) {
    clearStoredSession()
    await navigateTo('/login?reauth=1')
    return
  }

  const returnedFromMercadoPago = route.query.provider === 'mercadopago'
  const returnedFromPaddle = route.query.provider === 'paddle'
  if (route.query.checkout === 'success' || returnedFromMercadoPago || returnedFromPaddle) {
    notice.value = t('billing.pay.received')
  } else if (route.query.checkout === 'cancelled') {
    notice.value = t('billing.pay.cancelled')
  }

  try {
    await initializePaddlePaymentLink()
    await loadSubscription()
    if (route.query.checkout === 'success' || returnedFromMercadoPago || returnedFromPaddle) {
      for (
        let attempt = 0;
        attempt < 8
        && !(subscription.value?.status === 'active' && subscription.value.paymentProvider === selectedProvider.value);
        attempt++
      ) {
        if (route.query.method === 'pix') {
          try {
            await $fetch<{ status: 'active' | 'pending' | 'incomplete' }>('/api/billing/mercadopago/confirm', {
              method: 'POST',
              headers: authHeaders(),
            })
          } catch {
            // Mantém o status local até a próxima consulta.
          }
        }
        await new Promise(resolve => window.setTimeout(resolve, 1500))
        await loadSubscription()
      }
      notice.value = subscription.value?.status === 'active'
        && subscription.value.paymentProvider === selectedProvider.value
        ? t('billing.pay.confirmed')
        : t('billing.pay.processing')
    }

    if (!selectedPlan.value && !requestedPlanId.value && !subscription.value) {
      await navigateTo('/subscription')
    }
  } catch (caught) {
    handleRequestError(caught, t('billing.pay.errLoad'))
  } finally {
    loading.value = false
  }
})

function chooseInterval(next: 'month' | 'year') {
  setBillingInterval(next)
  // O parâmetro ?interval= do link de retorno não pode sobrepor a escolha feita agora.
  void navigateTo({ path: route.path, query: { ...route.query, interval: next } }, { replace: true })
}

async function startCheckout() {
  if (!selectedPlan.value || planExceedsUsage.value) return
  error.value = ''
  startingCheckout.value = true
  try {
    const result = await $fetch<{ url: string }>('/api/billing/checkout', {
      method: 'POST',
      headers: authHeaders(),
      body: {
        planId: selectedPlan.value.id,
        currency: effectiveCurrency.value,
        interval: effectiveInterval.value,
        paymentMethod: effectiveCurrency.value === 'BRL' ? mercadoPagoPaymentMethod.value : undefined,
        locale: locale.value,
      },
    })
    window.location.assign(result.url)
  } catch (caught) {
    handleRequestError(caught, t('billing.pay.errCheckout'))
  } finally {
    startingCheckout.value = false
  }
}

async function cancelPendingCheckoutAndSwitchToPaddle() {
  if (!window.confirm(t('billing.pay.confirmCancelPendingCheckout'))) return
  error.value = ''
  cancelingPendingCheckout.value = true
  try {
    const result = await $fetch<{ status: 'active' | 'canceled' }>('/api/billing/mercadopago/cancel-pending', {
      method: 'POST',
      headers: authHeaders(),
    })
    await loadSubscription()
    if (result.status === 'active') {
      notice.value = t('billing.pay.pendingCheckoutAlreadyAuthorized')
      return
    }
    setCurrency('USD')
    notice.value = t('billing.pay.pendingCheckoutCancelled')
  } catch (caught) {
    handleRequestError(caught, t('billing.pay.errCancelPendingCheckout'))
  } finally {
    cancelingPendingCheckout.value = false
  }
}

async function openBillingPortal() {
  error.value = ''
  openingPortal.value = true
  try {
    const result = await $fetch<{ url: string }>('/api/billing/portal', {
      method: 'POST',
      headers: authHeaders(),
    })
    window.location.assign(result.url)
  } catch (caught) {
    handleRequestError(caught, t('billing.pay.errPortal'))
  } finally {
    openingPortal.value = false
  }
}

async function refreshPaymentStatus() {
  error.value = ''
  try {
    if (subscription.value?.paymentProvider === 'mercadopago' && route.query.method === 'pix') {
      await $fetch('/api/billing/mercadopago/confirm', {
        method: 'POST',
        headers: authHeaders(),
      })
    }
    await loadSubscription()
    notice.value = subscription.value?.status === 'active'
      ? t('billing.pay.confirmed')
      : t('billing.pay.stillConfirming')
  } catch (caught) {
    handleRequestError(caught, t('billing.pay.errRefresh'))
  }
}
</script>

<template>
  <main class="subscription-page payment-page">
    <LocaleSwitcher class="locale-switcher-floating" />
    <ThemeToggle class="theme-toggle-floating" />
    <section class="subscription-content">
      <NuxtLink class="brand auth-brand" to="/" :aria-label="t('billing.brand.aria')">
        <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
        <span>nuvora<span class="brand-dot">.</span></span>
      </NuxtLink>
      <NuxtLink v-if="subscription" class="panel-return-link" to="/dashboard"><IconSymbol name="arrow-right" /> {{ t('dash.trash.back') }}</NuxtLink>

      <header class="subscription-heading">
        <span class="eyebrow">{{ t('billing.pay.eyebrow') }}</span>
        <h1>{{ t('billing.pay.heading') }}</h1>
        <p>{{ t('billing.pay.lead') }}</p>
      </header>

      <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
      <p v-if="notice" class="auth-success payment-notice" role="status">{{ notice }}</p>
      <p v-if="loading" class="subscription-loading">{{ t('billing.pay.loading') }}</p>

      <article v-else-if="selectedPlan" class="payment-order-card">
        <div class="payment-order-heading">
          <div>
            <span>{{ t('billing.pay.selectedPlan') }}</span>
            <h2>{{ planName(selectedPlan) }}</h2>
          </div>
          <strong>{{ selectedPlan.storage }}</strong>
        </div>

        <dl class="payment-order-details">
          <div>
            <dt>{{ t('billing.pay.usedStorage') }}</dt>
            <dd>{{ formatSize(usedBytes) }}</dd>
          </div>
          <div>
            <dt>{{ t('billing.pay.recurrence') }}</dt>
            <dd>{{ effectiveInterval === 'year' ? t('billing.pay.annualPromo') : t('billing.interval.month') }}</dd>
          </div>
          <div class="payment-total">
            <dt>{{ effectiveInterval === 'year' ? t('billing.pay.totalYear') : t('billing.pay.totalMonth') }}</dt>
            <dd>{{ selectedPrice }}</dd>
          </div>
        </dl>

        <fieldset
          v-if="subscription?.status !== 'active' && subscription?.status !== 'past_due' && subscription?.status !== 'paused'"
          class="payment-provider-picker"
        >
          <legend>{{ t('billing.pay.legend') }}</legend>
          <div v-if="subscription?.canCancelPendingCheckout" class="payment-pending-checkout">
            <p class="payment-security-note">{{ t('billing.pay.pendingCheckoutNote') }}</p>
            <button
              class="button button-plan"
              type="button"
              :disabled="cancelingPendingCheckout"
              @click="cancelPendingCheckoutAndSwitchToPaddle"
            >
              {{ cancelingPendingCheckout ? t('billing.pay.cancellingPendingCheckout') : t('billing.pay.cancelPendingCheckout') }}
            </button>
          </div>
          <div class="currency-switch payment-interval-switch" role="group" :aria-label="t('billing.interval.group')">
            <button type="button" class="currency-switch-option" :class="{ 'is-active': effectiveInterval === 'month' }" :aria-pressed="effectiveInterval === 'month'" @click="chooseInterval('month')">{{ t('billing.interval.month') }}</button>
            <button type="button" class="currency-switch-option" :class="{ 'is-active': effectiveInterval === 'year' }" :aria-pressed="effectiveInterval === 'year'" @click="chooseInterval('year')">{{ t('billing.interval.yearPromo') }}</button>
          </div>
          <label
            v-for="option in availableCurrencies"
            :key="option"
            :class="{ 'is-selected': effectiveCurrency === option }"
          >
            <input
              type="radio"
              name="payment-currency"
              :value="option"
              :checked="effectiveCurrency === option"
              :disabled="providerLocked && providerForOption(option) !== subscription?.paymentProvider"
              @change="setCurrency(option)"
            />
            <span>
              <strong>{{ t(`billing.currency.option.${option}`) }}</strong>
              <small>{{ t('billing.pay.optionLine', { price: priceFor(selectedPlan, option), cycle: effectiveInterval === 'year' ? t('billing.interval.perYearSpaced') : t('billing.interval.perMonthSpaced'), provider: providerForOption(option) === 'mercadopago' ? (mercadoPagoPaymentMethod === 'pix' ? t('billing.pay.providerPix') : t('billing.pay.providerMp')) : providerForOption(option) === 'paddle' ? t('billing.pay.providerPaddle') : t('billing.pay.providerStripe') }) }}</small>
            </span>
          </label>
          <div v-if="effectiveCurrency === 'BRL'" class="pix-payment-methods" role="group" :aria-label="t('billing.pay.methodGroup')">
            <button
              type="button"
              :class="{ 'is-selected': mercadoPagoPaymentMethod === 'preapproval' }"
              :aria-pressed="mercadoPagoPaymentMethod === 'preapproval'"
              @click="mercadoPagoPaymentMethod = 'preapproval'"
            >
              <strong>{{ t('billing.pay.methodCard') }}</strong>
              <small>{{ t('billing.pay.methodCardHint') }}</small>
            </button>
            <button
              type="button"
              :class="{ 'is-selected': mercadoPagoPaymentMethod === 'pix' }"
              :aria-pressed="mercadoPagoPaymentMethod === 'pix'"
              @click="mercadoPagoPaymentMethod = 'pix'"
            >
              <strong>{{ t('billing.pay.methodPix') }}</strong>
              <small>{{ t('billing.pay.methodPixHint') }}</small>
            </button>
          </div>
        </fieldset>

        <p v-if="planExceedsUsage" class="auth-error" role="alert">
          {{ t('billing.pay.exceeds') }}
        </p>
        <p
          v-else-if="subscription?.status === 'past_due'"
          class="payment-security-note"
        >
          {{ t('billing.pay.pastDueNote') }}
        </p>
        <p v-else class="payment-security-note">
          {{ selectedProvider === 'mercadopago'
            ? (mercadoPagoPaymentMethod === 'pix' ? t('billing.pay.processorPix') : t('billing.pay.processorMp'))
            : selectedProvider === 'paddle' ? t('billing.pay.processorPaddle') : t('billing.pay.processorStripe') }}
          {{ t('billing.pay.cardNotStored') }}
        </p>

        <p v-if="effectiveCurrency === 'EUR'" class="payment-security-note payment-tax-note">{{ t('common.taxNoteEur') }}</p>

        <div class="payment-actions">
          <button
            v-if="subscription?.status === 'paused' && subscription.paymentProvider === 'paddle'"
            class="button button-primary"
            type="button"
            :disabled="openingPortal"
            @click="openBillingPortal"
          >
            {{ openingPortal ? t('billing.sub.openingPortal') : t('billing.pay.manage') }}
          </button>
          <button
            v-else-if="subscription?.status === 'past_due' && subscription.paymentProvider === 'stripe'"
            class="button button-primary"
            type="button"
            :disabled="openingPortal"
            @click="openBillingPortal"
          >
            {{ openingPortal ? t('billing.sub.openingPortal') : t('billing.pay.updateStripe') }}
          </button>
          <NuxtLink
            v-else-if="subscription?.status === 'past_due'"
            class="button button-primary"
            to="/subscription"
          >
            {{ t('billing.pay.manage') }}
          </NuxtLink>
          <button
            v-else-if="subscription?.status !== 'active' && subscription?.status !== 'paused'"
            class="button button-primary"
            type="button"
            :disabled="startingCheckout || planExceedsUsage"
            @click="startCheckout"
          >
            {{ startingCheckout ? t('billing.pay.connecting') : t('billing.pay.continueWith', { provider: providerName(selectedProvider) }) }}
          </button>
          <NuxtLink v-else-if="subscription?.status === 'active'" class="button button-primary" to="/dashboard">
            {{ t('billing.pay.accessFiles') }} <IconSymbol name="arrow-right" />
          </NuxtLink>

          <NuxtLink
            v-if="subscription?.status !== 'active' && subscription?.status !== 'past_due' && subscription?.status !== 'paused'"
            class="button button-plan"
            to="/subscription"
          >
            {{ t('billing.pay.switchPlan') }}
          </NuxtLink>
          <button
            v-if="subscription?.status === 'active' && subscription.paymentProvider === 'stripe'"
            class="button button-plan"
            type="button"
            :disabled="openingPortal"
            @click="openBillingPortal"
          >
            {{ t('billing.pay.manage') }}
          </button>
          <NuxtLink
            v-else-if="subscription?.status === 'active'"
            class="button button-plan"
            to="/subscription"
          >
            {{ t('billing.pay.manage') }}
          </NuxtLink>
          <button
            v-if="route.query.checkout === 'success' && subscription?.status !== 'active'"
            class="payment-refresh-button"
            type="button"
            @click="refreshPaymentStatus"
          >
            {{ t('billing.pay.refreshStatus') }}
          </button>
        </div>
      </article>

      <div v-else-if="!loading" class="payment-order-card payment-invalid-plan">
        <p>{{ t('billing.pay.invalidPlan') }}</p>
        <NuxtLink class="button button-primary" to="/subscription">{{ t('billing.pay.viewPlans') }}</NuxtLink>
      </div>
    </section>
  </main>
</template>
