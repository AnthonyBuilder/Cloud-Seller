<script setup lang="ts">
import { getStoredSessionValue, isJwtExpired } from '~/utils/session'

const { t, locale } = useT()

useHead(() => ({
  title: t('marketing.home.meta.title'),
  meta: [
    { name: 'description', content: t('marketing.home.meta.description') },
  ],
}))

const planFeatured: Record<string, boolean> = {
  essencial: false,
  pro: true,
  familia: false,
}

const { currency, setCurrency, available: availableCurrencies } = useCurrency()
const { interval, setInterval: setBillingInterval } = useBillingInterval()
const catalog = usePlanCatalog()
const plans = computed(() => catalog.map(plan => ({
  id: plan.id,
  name: t(`marketing.plan.${plan.id}.name`),
  storage: plan.storage,
  description: t(`marketing.plan.${plan.id}.description`),
  featured: planFeatured[plan.id] ?? false,
  price: formatMoney(getPlanPriceCents(plan, currency.value, interval.value), currency.value, locale.value),
  perMonth: formatMoney(Math.round(getPlanPriceCents(plan, currency.value, interval.value) / (interval.value === 'year' ? 12 : 1)), currency.value, locale.value),
})))
const cycleLabel = computed(() => t(interval.value === 'year' ? 'marketing.home.plans.cycle.year' : 'marketing.home.plans.cycle.month'))
const paymentNote = computed(() => t(
  currency.value === 'BRL'
    ? 'marketing.home.plans.payment.brl'
    : currency.value === 'EUR' ? 'marketing.home.plans.payment.eur' : 'marketing.home.plans.payment.usd',
  { cycle: cycleLabel.value },
))
const addonMailto = computed(() => `mailto:cloudseller@icloud.com?subject=${encodeURIComponent(t('marketing.home.addon.mailSubject'))}`)

type ClientSubscription = {
  name: string
  storage: string
  quotaBytes: number
  status: 'active' | 'trial' | 'expired' | 'incomplete' | 'past_due' | 'paused' | 'canceled'
}

type ClientSummary = {
  subscription: ClientSubscription | null
  usedBytes: number
}

type BackupDevice = {
  active: boolean
  filesBackedUp: number
  lastBackupAt?: string
}

const loggedIn = ref(false)
const clientName = ref('Cliente')
const clientEmail = ref('')
const clientLoading = ref(false)
const clientSummary = ref<ClientSummary | null>(null)
const backupDevices = ref<BackupDevice[]>([])
const activeBackupCount = computed(() => backupDevices.value.filter(device => device.active).length)
const protectedFileCount = computed(() => backupDevices.value.reduce((total, device) => total + device.filesBackedUp, 0))
const storagePercent = computed(() => {
  const quota = clientSummary.value?.subscription?.quotaBytes || 0
  return quota ? Math.min(100, (clientSummary.value?.usedBytes || 0) / quota * 100) : 0
})
let homeObserver: IntersectionObserver | null = null

function formatSize(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const unit = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** unit).toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

function planStatusLabel(status?: ClientSubscription['status']) {
  if (status === 'active') return 'Assinatura ativa'
  if (status === 'trial') return 'Período de teste'
  if (status === 'expired') return 'Plano expirado'
  if (status === 'past_due') return 'Pagamento pendente'
  if (status === 'paused') return 'Assinatura pausada'
  if (status === 'canceled') return 'Assinatura cancelada'
  return 'Plano não ativo'
}

function setupHomeReveal() {
  const revealTargets = document.querySelectorAll<HTMLElement>(
    '.home-page .benefits, .home-page .steps-section, .home-page .plans-section, .home-page .closing, .home-page .client-home-heading, .home-page .client-home-overview, .home-page .client-home-storage, .home-page .client-home-options',
  )
  if (revealTargets.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    document.querySelector('.home-page')?.classList.add('home-motion-ready')
    homeObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('is-visible')
        homeObserver?.unobserve(entry.target)
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' })
    revealTargets.forEach((target) => {
      target.classList.add('home-reveal')
      homeObserver?.observe(target)
    })
  }
}

onMounted(async () => {
  const idToken = getStoredSessionValue('cloud-seller-id-token')
  const stored = getStoredSessionValue('cloud-seller-session')
  loggedIn.value = Boolean(idToken && stored && !isJwtExpired(idToken))
  if (loggedIn.value) await nextTick()
  setupHomeReveal()
  if (!loggedIn.value) return

  try {
    const session = JSON.parse(stored || '{}') as { name?: string; email?: string }
    clientName.value = session.name?.trim() || 'Cliente'
    clientEmail.value = session.email?.trim() || ''
  } catch {
    clientName.value = 'Cliente'
  }

  clientLoading.value = true
  const headers = { Authorization: `Bearer ${idToken}` }
  const [summary, backups] = await Promise.allSettled([
    $fetch<ClientSummary>('/api/subscription', { headers }),
    $fetch<{ devices: BackupDevice[] }>('/api/desktop/status', { headers }),
  ])
  if (summary.status === 'fulfilled') clientSummary.value = summary.value
  if (backups.status === 'fulfilled') backupDevices.value = backups.value.devices
  clientLoading.value = false
})

onBeforeUnmount(() => {
  homeObserver?.disconnect()
})
</script>

<template>
  <main class="home-page">
    <SiteHeader />

    <section v-if="loggedIn" class="client-home page-wrap" aria-label="Painel inicial do cliente">
      <div class="client-home-heading">
        <div>
          <span class="eyebrow">PAINEL DO CLIENTE</span>
          <h1>Olá, {{ clientName }}</h1>
          <p>{{ clientEmail || 'Gerencie seus arquivos, plano e proteções em um só lugar.' }}</p>
        </div>
        <NuxtLink class="button button-primary" to="/dashboard">
          Abrir meus arquivos <IconSymbol name="arrow-right" />
        </NuxtLink>
      </div>

      <section class="client-home-overview" aria-label="Resumo da conta">
        <article>
          <span class="client-home-icon"><IconSymbol name="credit-card" /></span>
          <div>
            <small>Plano atual</small>
            <strong>{{ clientLoading ? 'Carregando...' : clientSummary?.subscription?.name || 'Sem plano ativo' }}</strong>
            <span>{{ planStatusLabel(clientSummary?.subscription?.status) }}</span>
          </div>
          <NuxtLink to="/subscription" aria-label="Gerenciar assinatura"><IconSymbol name="arrow-right" /></NuxtLink>
        </article>
        <article>
          <span class="client-home-icon"><IconSymbol name="cloud-upload" /></span>
          <div>
            <small>Armazenamento</small>
            <strong>{{ formatSize(clientSummary?.usedBytes || 0) }} / {{ clientSummary?.subscription?.storage || '—' }}</strong>
            <span>{{ storagePercent.toFixed(0) }}% utilizado</span>
          </div>
          <NuxtLink to="/subscription" aria-label="Ver armazenamento"><IconSymbol name="arrow-right" /></NuxtLink>
        </article>
        <article>
          <span class="client-home-icon"><IconSymbol name="cloud-check" /></span>
          <div>
            <small>Backup</small>
            <strong>{{ activeBackupCount }} ativo{{ activeBackupCount === 1 ? '' : 's' }}</strong>
            <span>{{ protectedFileCount }} arquivo{{ protectedFileCount === 1 ? '' : 's' }} protegido{{ protectedFileCount === 1 ? '' : 's' }}</span>
          </div>
          <NuxtLink to="/backups" aria-label="Gerenciar backups"><IconSymbol name="arrow-right" /></NuxtLink>
        </article>
      </section>

      <div class="client-home-storage">
        <div>
          <span>Uso do armazenamento</span>
          <strong>{{ storagePercent.toFixed(0) }}%</strong>
        </div>
        <div class="client-home-storage-bar"><span :style="{ width: `${storagePercent}%` }" /></div>
      </div>

      <nav class="client-home-options" aria-label="Opções da conta">
        <NuxtLink to="/dashboard">
          <span><IconSymbol name="grid" /></span>
          <div><strong>Meus arquivos</strong><small>Enviar, organizar e baixar</small></div>
          <IconSymbol name="arrow-right" />
        </NuxtLink>
        <NuxtLink to="/subscription">
          <span><IconSymbol name="credit-card" /></span>
          <div><strong>Plano e pagamento</strong><small>Capacidade, ciclo e cobrança</small></div>
          <IconSymbol name="arrow-right" />
        </NuxtLink>
        <NuxtLink to="/backups">
          <span><IconSymbol name="cloud-upload" /></span>
          <div><strong>Backup automático</strong><small>Computadores e pastas protegidas</small></div>
          <IconSymbol name="arrow-right" />
        </NuxtLink>
        <NuxtLink to="/conta">
          <span><IconSymbol name="shield" /></span>
          <div><strong>Conta e segurança</strong><small>MFA, dados e configurações</small></div>
          <IconSymbol name="arrow-right" />
        </NuxtLink>
        <NuxtLink to="/favoritos">
          <span><IconSymbol name="star" /></span>
          <div><strong>Favoritos</strong><small>Acessos rápidos aos arquivos</small></div>
          <IconSymbol name="arrow-right" />
        </NuxtLink>
        <NuxtLink to="/trash">
          <span><IconSymbol name="trash" /></span>
          <div><strong>Lixeira</strong><small>Restaurar ou excluir itens</small></div>
          <IconSymbol name="arrow-right" />
        </NuxtLink>
      </nav>
    </section>

    <section v-else class="hero page-wrap">
      <div class="hero-copy">
        <div class="eyebrow"><span class="status-dot" /> {{ t('marketing.home.hero.eyebrow') }}</div>
        <h1>{{ t('marketing.home.hero.title1') }}<br /><span>{{ t('marketing.home.hero.title2') }}</span></h1>
        <p class="hero-description">
          {{ t('marketing.home.hero.description') }}
        </p>
        <div class="hero-actions">
          <a class="button button-primary" href="#planos">
            {{ t('marketing.home.hero.cta') }}
            <IconSymbol name="arrow-right" />
          </a>
          <a class="text-link" href="#beneficios">{{ t('marketing.home.hero.learn') }} <IconSymbol name="arrow-down" /></a>
        </div>
        <div class="social-proof">
          <div class="avatar-stack" aria-hidden="true">
            <span>MA</span><span>LC</span><span>JP</span><span>+</span>
          </div>
          <p><strong>{{ t('marketing.home.hero.proofStrong') }}</strong><br />{{ t('marketing.home.hero.proofText') }}</p>
        </div>
      </div>

      <div class="hero-art" :aria-label="t('marketing.home.art.aria')">
        <div class="orbit orbit-one" />
        <div class="orbit orbit-two" />
        <div class="floating-card file-card">
          <span class="file-icon photo-icon">
            <IconSymbol name="photo" />
          </span>
          <span><strong>{{ t('marketing.home.art.fileName') }}</strong><small>{{ t('marketing.home.art.fileMeta') }}</small></span>
          <span class="check-mark" :aria-label="t('marketing.home.art.synced')"><IconSymbol name="check" /></span>
        </div>
        <div class="cloud-illustration">
          <div class="cloud-shadow" />
          <svg viewBox="0 0 300 220" fill="none" aria-hidden="true" focusable="false">
            <path d="M67 176h164c25 0 45-20 45-45 0-24-18-43-42-45-10-33-41-57-77-57-32 0-60 19-72 47-5-2-11-3-17-3-25 0-45 20-45 45 0 32 19 58 44 58Z" fill="url(#cloudFill)" stroke="#C5DDF8" stroke-opacity=".9" stroke-width="2.5" stroke-linejoin="round" />
            <path d="M116 157h68m-34-16V88m0 0-23 23m23-23 23 23" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" />
            <defs>
              <linearGradient id="cloudFill" x1="72" y1="42" x2="240" y2="184" gradientUnits="userSpaceOnUse">
                <stop stop-color="#5D94CC" stop-opacity=".45" />
                <stop offset="1" stop-color="#D2E8FF" stop-opacity=".12" />
              </linearGradient>
            </defs>
          </svg>
        </div>
        <div class="floating-card storage-card">
          <span class="storage-symbol"><IconSymbol name="cloud-check" /></span>
          <span><strong>{{ t('marketing.home.art.storageTitle') }}</strong><small>{{ t('marketing.home.art.storageText') }}</small></span>
          <span class="online-dot" />
        </div>
        <div class="art-caption"><span class="caption-line" /> {{ t('marketing.home.art.caption') }}</div>
      </div>
    </section>

    <template v-if="!loggedIn">
    <section id="beneficios" class="benefits page-wrap">
      <div class="section-heading">
        <span class="eyebrow">{{ t('marketing.home.benefits.eyebrow') }}</span>
        <h2>{{ t('marketing.home.benefits.title1') }} <span>{{ t('marketing.home.benefits.title2') }}</span></h2>
      </div>
      <div class="benefit-grid">
        <article class="benefit-item">
          <span class="benefit-icon violet-icon"><IconSymbol name="laptop" /></span>
          <h3>{{ t('marketing.home.benefits.access.title') }}</h3>
          <p>{{ t('marketing.home.benefits.access.text') }}</p>
        </article>
        <article id="seguranca" class="benefit-item">
          <span class="benefit-icon blue-icon"><IconSymbol name="shield" /></span>
          <h3>{{ t('marketing.home.benefits.privacy.title') }}</h3>
          <p>{{ t('marketing.home.benefits.privacy.text') }}</p>
        </article>
        <article class="benefit-item">
          <span class="benefit-icon peach-icon"><IconSymbol name="hard-drive" /></span>
          <h3>{{ t('marketing.home.benefits.space.title') }}</h3>
          <p>{{ t('marketing.home.benefits.space.text') }}</p>
        </article>
      </div>
    </section>

    <section class="steps-section page-wrap">
      <div class="section-heading">
        <span class="eyebrow">{{ t('marketing.home.steps.eyebrow') }}</span>
        <h2>{{ t('marketing.home.steps.title') }}</h2>
        <p>{{ t('marketing.home.steps.subtitle') }}</p>
      </div>
      <div class="steps-grid">
        <article class="info-card step-card">
          <div class="step-card-top">
            <span class="step-number">01</span>
            <span class="info-card-icon"><IconSymbol name="share" /></span>
          </div>
          <h3>{{ t('marketing.home.steps.one.title') }}</h3>
          <p>{{ t('marketing.home.steps.one.text') }}</p>
        </article>
        <article class="info-card step-card">
          <div class="step-card-top">
            <span class="step-number">02</span>
            <span class="info-card-icon"><IconSymbol name="hard-drive" /></span>
          </div>
          <h3>{{ t('marketing.home.steps.two.title') }}</h3>
          <p>{{ t('marketing.home.steps.two.text') }}</p>
        </article>
        <article class="info-card step-card">
          <div class="step-card-top">
            <span class="step-number">03</span>
            <span class="info-card-icon"><IconSymbol name="cloud-upload" /></span>
          </div>
          <h3>{{ t('marketing.home.steps.three.title') }}</h3>
          <p>{{ t('marketing.home.steps.three.text') }}</p>
        </article>
      </div>
      <NuxtLink class="text-link steps-link" to="/como-funciona">
        {{ t('marketing.home.steps.link') }} <IconSymbol name="arrow-right" />
      </NuxtLink>
    </section>

    <section id="planos" class="plans-section">
      <div class="page-wrap">
        <div class="section-heading plans-heading">
          <span class="eyebrow">{{ t('marketing.home.plans.eyebrow') }}</span>
          <h2>{{ t('marketing.home.plans.title') }}</h2>
          <p>{{ t('marketing.home.plans.subtitle') }}</p>
        </div>
        <div class="pricing-controls">
          <div class="currency-switch" role="group" :aria-label="t('marketing.home.plans.cycleLabel')">
            <button type="button" class="currency-switch-option" :class="{ 'is-active': interval === 'month' }" :aria-pressed="interval === 'month'" @click="setBillingInterval('month')">{{ t('marketing.home.plans.monthly') }}</button>
            <button type="button" class="currency-switch-option" :class="{ 'is-active': interval === 'year' }" :aria-pressed="interval === 'year'" @click="setBillingInterval('year')">{{ t('marketing.home.plans.yearly') }}</button>
          </div>
          <div class="currency-switch" role="group" :aria-label="t('marketing.home.plans.currencyLabel')">
            <button
              v-for="option in availableCurrencies"
              :key="option"
              type="button"
              class="currency-switch-option"
              :class="{ 'is-active': currency === option }"
              :aria-pressed="currency === option"
              @click="setCurrency(option)"
            >
              {{ t(`marketing.home.plans.currency.${option}`) }}
            </button>
          </div>
        </div>
        <div class="plan-grid">
          <article
            v-for="plan in plans"
            :key="plan.name"
            class="plan-card"
            :class="{ 'plan-featured': plan.featured }"
          >
            <span v-if="plan.featured" class="popular-label">{{ t('marketing.home.plans.popular') }}</span>
            <h3>{{ plan.name }}</h3>
            <p class="plan-description">{{ plan.description }}</p>
            <p class="plan-price">{{ plan.price }}<small>{{ t(interval === 'year' ? 'marketing.home.plans.perYear' : 'marketing.home.plans.perMonth') }}</small></p>
            <p v-if="interval === 'year'" class="plan-alt-price">{{ t('marketing.home.plans.equivalent', { price: plan.perMonth }) }}</p>
            <div class="plan-storage"><IconSymbol name="cloud-upload" /> {{ t('marketing.home.plans.storage', { storage: plan.storage }) }}</div>
            <NuxtLink class="button" :class="plan.featured ? 'button-primary' : 'button-plan'" to="/register">
              {{ t('marketing.home.plans.cta') }} <IconSymbol name="arrow-right" />
            </NuxtLink>
            <p class="plan-note">{{ t('marketing.home.plans.note') }}</p>
          </article>
        </div>
        <aside class="backup-addon" aria-labelledby="backup-addon-title">
          <div class="backup-addon-icon">
            <IconSymbol name="cloud-check" />
          </div>
          <div class="backup-addon-copy">
            <span class="eyebrow">{{ t('marketing.home.addon.eyebrow') }}</span>
            <h3 id="backup-addon-title">{{ t('marketing.home.addon.title') }}</h3>
            <p>
              {{ t('marketing.home.addon.text') }}
            </p>
            <div class="backup-addon-benefits">
              <span><IconSymbol name="clock" /> {{ t('marketing.home.addon.scheduled') }}</span>
              <span><IconSymbol name="shield" /> {{ t('marketing.home.addon.protection') }}</span>
            </div>
          </div>
          <div class="backup-addon-action">
            <span>{{ t('marketing.home.addon.availability') }}</span>
            <a
              class="button button-addon"
              :href="addonMailto"
            >
              {{ t('marketing.home.addon.cta') }} <IconSymbol name="arrow-right" />
            </a>
          </div>
        </aside>
        <p class="plans-footnote">{{ paymentNote }} {{ t('marketing.home.plans.units') }}</p>
        <p v-if="currency === 'EUR'" class="plans-footnote">{{ t('common.taxNoteEur') }}</p>
      </div>
    </section>

    <section class="closing page-wrap">
      <div>
        <span class="eyebrow">{{ t('marketing.home.closing.eyebrow') }}</span>
        <h2>{{ t('marketing.home.closing.title1') }}<br />{{ t('marketing.home.closing.title2') }}</h2>
      </div>
      <a class="button button-light" href="#planos">{{ t('marketing.home.closing.cta') }} <IconSymbol name="arrow-right" /></a>
    </section>
    </template>

    <SiteFooter />
  </main>
</template>
