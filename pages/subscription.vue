<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'
import { clearStoredSession, getStoredSessionValue, isUnauthorizedError } from '~/utils/session'

const { t, locale } = useT()
useHead({ title: () => t('billing.title.subscription') })

const route = useRoute()

type Plan = {
  id: string
  name: string
  storage: string
  priceUsd: number
  priceBrl: number
  priceEur: number
}

type Subscription = {
  planId: string
  name: string
  storage: string
  priceUsd: number
  priceBrl: number
  priceEur: number
  billingInterval?: 'month' | 'year'
  currency?: 'BRL' | 'USD' | 'EUR'
  paymentProvider?: 'stripe' | 'mercadopago'
  status: 'active' | 'trial' | 'expired' | 'incomplete' | 'past_due' | 'canceled'
  trialEndsAt?: number
}

const plans = ref<Plan[]>([])
const subscription = ref<Subscription | null>(null)
const usedBytes = ref(0)
const canStartTrial = ref(false)
const loading = ref(true)
const selecting = ref('')
const startingTrial = ref(false)
const refreshing = ref(false)
const openingPortal = ref(false)
const cancellingSubscription = ref(false)
const error = ref('')
const notice = ref('')
let trialExpiryTimer: number | undefined
const otherPlans = computed(() => plans.value.filter(plan => plan.id !== subscription.value?.planId))
const canChoosePaidPlan = computed(() => {
  const status = subscription.value?.status
  return status === 'canceled' || status === 'trial' || status === 'expired'
})

function authHeaders() {
  return { Authorization: `Bearer ${getStoredSessionValue('cloud-seller-id-token')}` }
}

function formatSize(bytes: number) {
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

function formatTrialEnd(timestamp?: number) {
  if (!timestamp) return ''
  return new Intl.DateTimeFormat(locale.value, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}

const { currency, setCurrency, available: availableCurrencies } = useCurrency()
const { interval, setInterval: setBillingInterval } = useBillingInterval()
const intervalSuffix = computed(() => (interval.value === 'year' ? t('billing.interval.perYear') : t('billing.interval.perMonth')))

function planName(plan: { id: string; name: string }) {
  const key = `billing.plan.${plan.id}`
  const label = t(key)
  return label === key ? plan.name : label
}

function currencyName(option: 'BRL' | 'USD' | 'EUR') {
  return t(`billing.currency.${option}`)
}

function formatPrice(plan: { priceBrl: number; priceUsd: number; priceEur: number }) {
  const monthly = currency.value === 'BRL' ? plan.priceBrl : currency.value === 'EUR' ? plan.priceEur : plan.priceUsd
  const cents = Math.round(monthly * 100) * (interval.value === 'year' ? ANNUAL_MONTHS_CHARGED : 1)
  return formatMoney(cents, currency.value, locale.value)
}

// Moeda que o assinante paga de fato (gravada no checkout; fallback: moeda do provedor).
const subscribedCurrency = computed<'BRL' | 'USD' | 'EUR'>(() => {
  const current = subscription.value
  return current?.currency || currencyForProvider(current?.paymentProvider || 'stripe')
})

// Preço que o assinante paga de fato (mesma moeda e ciclo contratado).
function formatSubscribed(current: { priceBrl: number; priceUsd: number; priceEur: number; billingInterval?: 'month' | 'year' }) {
  const code = subscribedCurrency.value
  const amount = code === 'BRL' ? current.priceBrl : code === 'EUR' ? current.priceEur : current.priceUsd
  const cents = Math.round(amount * 100) * (current.billingInterval === 'year' ? ANNUAL_MONTHS_CHARGED : 1)
  return `${formatMoney(cents, code, locale.value)}${current.billingInterval === 'year' ? t('billing.interval.perYear') : t('billing.interval.perMonth')}`
}

const paymentNote = computed(() => {
  const cycle = t(interval.value === 'year' ? 'billing.cycle.year' : 'billing.cycle.month')
  const key = currency.value === 'BRL' ? 'billing.note.brl' : currency.value === 'EUR' ? 'billing.note.eur' : 'billing.note.usd'
  return t(key, { cycle })
})

const showPricingControls = computed(() => !loading.value && (!subscription.value || canChoosePaidPlan.value))

function statusLabel(status: Subscription['status']) {
  const key = ['active', 'trial', 'expired', 'past_due', 'canceled'].includes(status) ? status : 'pending'
  return t(`billing.sub.status.${key}`)
}

function statusMessage(current: Subscription) {
  const stripe = current.paymentProvider !== 'mercadopago'
  switch (current.status) {
    case 'active':
      return t('billing.sub.msg.active', { provider: stripe ? 'Stripe' : 'Mercado Pago' })
    case 'trial':
      return t('billing.sub.msg.trial', { date: formatTrialEnd(current.trialEndsAt) })
    case 'expired':
      return t('billing.sub.msg.expired')
    case 'past_due':
      return t(stripe ? 'billing.sub.msg.pastDueStripe' : 'billing.sub.msg.pastDueMp')
    case 'canceled':
      return t('billing.sub.msg.canceled')
    default:
      return t('billing.sub.msg.pending')
  }
}

function showError(caught: unknown, fallback: string) {
  const raw = getAuthError(caught, fallback).message
  if (raw === 'Server Error') {
    const data = typeof caught === 'object' && caught && 'data' in caught
      ? (caught as { data?: { statusMessage?: unknown; message?: unknown } }).data
      : undefined
    error.value = typeof data?.statusMessage === 'string'
      ? data.statusMessage
      : typeof data?.message === 'string'
        ? data.message
        : fallback
  } else {
    error.value = raw
  }
}

async function loadSubscription() {
  const result = await $fetch<{
    plans: Plan[]
    subscription: Subscription | null
    usedBytes: number
    canStartFreeTrial: boolean
  }>('/api/subscription', { headers: authHeaders() })
  plans.value = result.plans
  subscription.value = result.subscription
  usedBytes.value = result.usedBytes
  canStartTrial.value = result.canStartFreeTrial
  const trialEndsAt = result.subscription?.status === 'trial'
    ? result.subscription.trialEndsAt
    : undefined
  if (typeof window !== 'undefined') {
    if (trialExpiryTimer !== undefined) window.clearTimeout(trialExpiryTimer)
    if (trialEndsAt) {
      trialExpiryTimer = window.setTimeout(
        () => { void refreshPaymentStatus() },
        Math.max(trialEndsAt - Date.now(), 0) + 50,
      )
    }
  }
  return result.subscription
}

onMounted(async () => {
  if (route.query.checkout === 'success') {
    notice.value = t('billing.sub.checkoutSuccess')
  } else if (route.query.checkout === 'cancelled') {
    notice.value = t('billing.sub.checkoutCancelled')
  }

  if (!getStoredSessionValue('cloud-seller-id-token')) {
    await navigateTo('/login')
    return
  }

  try {
    await loadSubscription()
    if (route.query.checkout === 'success') {
      for (let attempt = 0; attempt < 8 && subscription.value?.status !== 'active'; attempt++) {
        await new Promise(resolve => window.setTimeout(resolve, 1500))
        await loadSubscription()
      }
      notice.value = subscription.value?.status === 'active'
        ? t('billing.sub.paymentConfirmed')
        : t('billing.sub.paymentProcessing')
    }
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    showError(caught, t('billing.sub.errLoad'))
  } finally {
    loading.value = false
  }
})

async function choosePlan(plan: Plan) {
  selecting.value = plan.id
  await navigateTo({ path: '/payment', query: { plan: plan.id, interval: interval.value } })
}

async function startFreeTrial() {
  error.value = ''
  notice.value = ''
  startingTrial.value = true
  try {
    await $fetch('/api/subscription/trial', {
      method: 'POST',
      headers: authHeaders(),
    })
    await loadSubscription()
    notice.value = t('billing.sub.trialActive')
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    showError(caught, t('billing.sub.errTrial'))
  } finally {
    startingTrial.value = false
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
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    showError(caught, t('billing.sub.errPortal'))
  } finally {
    openingPortal.value = false
  }
}

async function cancelMercadoPagoSubscription() {
  if (!window.confirm(t('billing.sub.confirmCancelMp'))) return
  error.value = ''
  cancellingSubscription.value = true
  try {
    await $fetch('/api/billing/mercadopago/cancel', {
      method: 'POST',
      headers: authHeaders(),
    })
    await loadSubscription()
    notice.value = t('billing.sub.cancelledMp')
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    showError(caught, t('billing.sub.errCancelMp'))
  } finally {
    cancellingSubscription.value = false
  }
}

async function refreshPaymentStatus() {
  error.value = ''
  refreshing.value = true
  try {
    await loadSubscription()
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    showError(caught, t('billing.sub.errRefresh'))
  } finally {
    refreshing.value = false
  }
}

onBeforeUnmount(() => {
  if (trialExpiryTimer !== undefined) window.clearTimeout(trialExpiryTimer)
})
</script>

<template>
  <main class="subscription-page">
    <LocaleSwitcher class="locale-switcher-floating" />
    <ThemeToggle class="theme-toggle-floating" />
    <section class="subscription-content">
      <NuxtLink class="brand auth-brand" to="/" :aria-label="t('billing.brand.aria')">
        <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
        <span>cloud seller<span class="brand-dot">.</span></span>
      </NuxtLink>

      <header class="subscription-heading">
        <span class="eyebrow">{{ t('billing.sub.eyebrow') }}</span>
        <h1>{{ t('billing.sub.heading') }}</h1>
        <p>{{ t('billing.sub.lead') }}</p>
      </header>

      <nav class="subscription-topbar" aria-label="Opções da conta">
        <NuxtLink to="/dashboard"><IconSymbol name="grid" /> Arquivos</NuxtLink>
        <NuxtLink to="/backups"><IconSymbol name="cloud-upload" /> Backups</NuxtLink>
        <NuxtLink to="/conta"><IconSymbol name="user" /> Minha conta</NuxtLink>
      </nav>

      <div v-if="showPricingControls" class="pricing-controls">
        <div class="currency-switch" role="group" :aria-label="t('billing.interval.group')">
          <button type="button" class="currency-switch-option" :class="{ 'is-active': interval === 'month' }" :aria-pressed="interval === 'month'" @click="setBillingInterval('month')">{{ t('billing.interval.month') }}</button>
          <button type="button" class="currency-switch-option" :class="{ 'is-active': interval === 'year' }" :aria-pressed="interval === 'year'" @click="setBillingInterval('year')">{{ t('billing.interval.yearPromo') }}</button>
        </div>
        <div class="currency-switch" role="group" :aria-label="t('billing.currency.group')">
          <button
            v-for="option in availableCurrencies"
            :key="option"
            type="button"
            class="currency-switch-option"
            :class="{ 'is-active': currency === option }"
            :aria-pressed="currency === option"
            :title="currencyName(option)"
            :aria-label="`${option} - ${currencyName(option)}`"
            @click="setCurrency(option)"
          >
            {{ option }}
          </button>
        </div>
      </div>

      <p v-if="showPricingControls && currency === 'EUR'" class="plans-footnote subscription-tax-note">{{ t('common.taxNoteEur') }}</p>

      <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
      <p v-if="notice" class="auth-success" role="status">{{ notice }}</p>
      <p v-if="loading" class="subscription-loading">{{ t('billing.sub.loading') }}</p>

      <template v-else-if="subscription">
        <div
          class="subscription-plan-layout"
          :class="{ 'has-other-plans': canChoosePaidPlan }"
        >
          <div class="subscription-current-column">
            <article class="subscription-status-card">
              <div>
                <span>{{ subscription.status === 'trial' || subscription.status === 'expired' ? t('billing.sub.freePlan') : t('billing.sub.currentPlan') }}</span>
                <strong>{{ planName({ id: subscription.planId, name: subscription.name }) }} · {{ subscription.storage }}</strong>
                <small v-if="subscription.status === 'trial'">
                  {{ t('billing.sub.trialLine', { size: formatSize(usedBytes) }) }}
                </small>
                <small v-else-if="subscription.status === 'expired'">
                  {{ t('billing.sub.expiredLine', { size: formatSize(usedBytes) }) }}
                </small>
                <small v-else>
                  {{ t('billing.sub.paidLine', { price: formatSubscribed(subscription), size: formatSize(usedBytes) }) }}
                </small>
              </div>
              <span class="subscription-status" :class="`status-${subscription.status}`">
                {{ statusLabel(subscription.status) }}
              </span>
            </article>
            <p class="subscription-payment-note">
              {{ statusMessage(subscription) }}
            </p>
            <p v-if="subscription.status !== 'trial' && subscription.status !== 'expired' && subscribedCurrency === 'EUR'" class="subscription-payment-note subscription-tax-note">
              {{ t('common.taxNoteEur') }}
            </p>
            <div class="subscription-actions">
              <NuxtLink
                v-if="subscription.status === 'active' || subscription.status === 'trial' || subscription.status === 'expired'"
                class="button button-primary subscription-dashboard-link"
                to="/dashboard"
              >
                {{ t('billing.sub.accessFiles') }} <IconSymbol name="arrow-right" />
              </NuxtLink>
              <button
                v-if="(subscription.status === 'active' || subscription.status === 'past_due') && subscription.paymentProvider !== 'mercadopago'"
                class="button button-plan subscription-dashboard-link"
                type="button"
                :disabled="openingPortal"
                @click="openBillingPortal"
              >
                {{ openingPortal ? t('billing.sub.openingStripe') : subscription.status === 'past_due' ? t('billing.sub.updatePayment') : t('billing.sub.manage') }}
                <IconSymbol name="credit-card" />
              </button>
              <button
                v-else-if="subscription.status === 'active' || subscription.status === 'past_due'"
                class="button button-plan subscription-dashboard-link"
                type="button"
                :disabled="cancellingSubscription"
                @click="cancelMercadoPagoSubscription"
              >
                {{ cancellingSubscription ? t('billing.sub.cancelling') : t('billing.sub.cancel') }}
                <IconSymbol name="close" />
              </button>
              <NuxtLink
                v-else-if="subscription.status === 'incomplete'"
                class="button button-primary subscription-dashboard-link"
                :to="{ path: '/payment', query: { plan: subscription.planId } }"
              >
                {{ t('billing.sub.continuePayment') }} <IconSymbol name="credit-card" />
              </NuxtLink>
              <NuxtLink
                v-else-if="subscription.status === 'trial' || subscription.status === 'expired'"
                class="button button-primary subscription-dashboard-link"
                :to="{ path: '/payment', query: { plan: subscription.planId } }"
              >
                {{ t('billing.sub.subscribeStorage', { storage: subscription.storage }) }} <IconSymbol name="credit-card" />
              </NuxtLink>
              <NuxtLink
                v-else
                class="button button-primary subscription-dashboard-link"
                :to="{ path: '/payment', query: { plan: subscription.planId } }"
              >
                {{ t('billing.sub.reactivate') }} <IconSymbol name="credit-card" />
              </NuxtLink>
              <button
                v-if="subscription.status === 'incomplete' || subscription.status === 'past_due' || subscription.status === 'canceled'"
                class="subscription-refresh-button"
                type="button"
                :disabled="refreshing"
                @click="refreshPaymentStatus"
              >
                <IconSymbol name="refresh" />
                {{ refreshing ? t('billing.sub.refreshing') : t('billing.sub.refreshStatus') }}
              </button>
            </div>
          </div>

          <section
            v-if="canChoosePaidPlan"
            class="other-plans-section"
          >
            <header class="other-plans-heading">
              <span class="eyebrow">{{ subscription.status === 'trial' || subscription.status === 'expired' ? t('billing.sub.paidEyebrow') : t('billing.sub.otherEyebrow') }}</span>
              <h2>{{ subscription.status === 'trial' ? t('billing.sub.laterHeading') : subscription.status === 'expired' ? t('billing.sub.resumeHeading') : t('billing.sub.otherHeading') }}</h2>
              <p>{{ subscription.status === 'trial' ? t('billing.sub.laterLead') : subscription.status === 'expired' ? t('billing.sub.resumeLead') : t('billing.sub.otherLead') }}</p>
            </header>
            <div class="subscription-plan-grid">
              <article v-if="canStartTrial" class="plan-card subscription-plan plan-alternative free-trial-option">
                <div class="plan-alternative-heading">
                  <span class="plan-alternative-icon" aria-hidden="true">
                    <IconSymbol name="clock" />
                  </span>
                  <div>
                    <h2>{{ t('billing.sub.trialCardTitle') }}</h2>
                    <span>{{ t('billing.sub.trialCardSub') }}</span>
                  </div>
                </div>
                <p class="plan-price free-trial-option-price">{{ t('billing.sub.free') }}</p>
                <button
                  class="button button-primary"
                  type="button"
                  :disabled="startingTrial || Boolean(selecting)"
                  @click="startFreeTrial"
                >
                  {{ startingTrial ? t('billing.sub.activating') : t('billing.sub.activateTrial') }}
                </button>
              </article>
              <article
                v-for="plan in otherPlans"
                :key="plan.id"
                class="plan-card subscription-plan plan-alternative"
              >
                <div class="plan-alternative-heading">
                  <span class="plan-alternative-icon" aria-hidden="true">
                    <IconSymbol name="hard-drive" />
                  </span>
                  <div>
                    <h2>{{ planName(plan) }}</h2>
                    <span>{{ t('billing.sub.storageOf', { storage: plan.storage }) }}</span>
                  </div>
                </div>
                <p class="plan-price">{{ formatPrice(plan) }}<small>{{ intervalSuffix }}</small></p>
                <button
                  class="button button-plan"
                  type="button"
                  :disabled="Boolean(selecting) || startingTrial"
                  @click="choosePlan(plan)"
                >
                  {{ selecting === plan.id ? t('billing.sub.continuing') : t('billing.sub.choosePlan') }}
                  <IconSymbol v-if="selecting !== plan.id" name="arrow-right" />
                </button>
              </article>
            </div>
          </section>
        </div>
      </template>

      <div v-else-if="!loading" class="subscription-plan-grid subscription-chooser-grid">
        <article v-if="canStartTrial" class="plan-card subscription-plan free-trial-card">
          <span class="free-trial-badge">{{ t('billing.sub.trialBadge') }}</span>
          <div class="free-trial-heading">
            <span class="free-trial-icon"><IconSymbol name="clock" /></span>
            <h2>{{ t('billing.sub.freePlanTitle') }}</h2>
          </div>
          <p class="plan-price free-trial-price">{{ t('billing.sub.free') }}<small>{{ t('billing.sub.forOneDay') }}</small></p>
          <div class="plan-storage"><IconSymbol name="hard-drive" /> {{ t('billing.sub.duringTrial') }}</div>
          <p class="free-trial-description">
            {{ t('billing.sub.trialDescription') }}
          </p>
          <button
            class="button button-primary"
            type="button"
            :disabled="startingTrial || Boolean(selecting)"
            @click="startFreeTrial"
          >
            {{ startingTrial ? t('billing.sub.activating') : t('billing.sub.activateTrial') }}
          </button>
        </article>
        <article
          v-for="plan in plans"
          :key="plan.id"
          class="plan-card subscription-plan"
          :class="{ 'plan-featured': plan.id === 'pro' }"
        >
          <span v-if="plan.id === 'pro'" class="popular-label">{{ t('billing.sub.popular') }}</span>
          <h2>{{ planName(plan) }}</h2>
          <p class="plan-price">{{ formatPrice(plan) }}<small>{{ intervalSuffix }}</small></p>
          <div class="plan-storage"><IconSymbol name="cloud-upload" /> {{ t('billing.sub.storageOf', { storage: plan.storage }) }}</div>
          <p class="subscription-used">{{ t('billing.sub.currentFiles', { size: formatSize(usedBytes) }) }}</p>
          <button
            class="button"
            :class="plan.id === 'pro' ? 'button-primary' : 'button-plan'"
            type="button"
            :disabled="Boolean(selecting) || startingTrial"
            @click="choosePlan(plan)"
          >
            {{ selecting === plan.id ? t('billing.sub.continuing') : t('billing.sub.choosePlan') }}
          </button>
        </article>
      </div>

      <p v-if="!subscription" class="plans-footnote">
        {{ t('billing.sub.footnote', { note: paymentNote }) }}
      </p>
    </section>
  </main>
</template>
