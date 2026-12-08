<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'
import { clearStoredSession, isJwtExpired, isUnauthorizedError } from '~/utils/session'

const { t } = useT()

useHead({ title: computed(() => t('auth.account.title')) })

const loading = ref(true)
const working = ref(false)
const error = ref('')
const notice = ref('')
const mfaEnabled = ref(false)
const setup = ref<{ secret: string; otpauthUri: string } | null>(null)
const code = ref('')
const disablePassword = ref(false)
const password = ref('')
const email = ref('')
const accountName = ref('Cliente Nuvora')
const accountInitials = computed(() => accountName.value
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map(part => part.charAt(0).toUpperCase())
  .join('') || 'CS')
const accountPlan = ref('Essencial')
const accountStorage = ref('100 GB')
const accountUsedStorage = ref('Calculando...')
const accountPlanStatus = ref('Plano ativo')

async function loadProfileSummary() {
  try {
    const result = await $fetch<{
      subscription: {
        name: string
        storage: string
        status: 'active' | 'trial' | 'expired' | 'incomplete' | 'past_due' | 'paused' | 'canceled'
      } | null
      usedBytes: number
    }>('/api/subscription', { headers: authHeaders() })
    if (result.subscription) {
      accountPlan.value = result.subscription.name
      accountStorage.value = result.subscription.storage
      accountPlanStatus.value = result.subscription.status === 'active'
        ? 'Plano ativo'
        : result.subscription.status === 'trial'
          ? 'Período de teste'
          : result.subscription.status === 'expired'
            ? 'Plano expirado'
            : 'Pagamento pendente'
    } else {
      accountPlan.value = 'Sem plano'
      accountStorage.value = '100 GB gratuitos'
      accountPlanStatus.value = 'Sem assinatura'
    }
    const used = result.usedBytes
    accountUsedStorage.value = used === 0
      ? '0 B'
      : used < 1024 ** 2
        ? `${(used / 1024).toFixed(1)} KB`
        : used < 1024 ** 3
          ? `${(used / 1024 ** 2).toFixed(1)} MB`
          : `${(used / 1024 ** 3).toFixed(1)} GB`
  } catch {
    accountUsedStorage.value = 'Indisponível'
  }
}

function authHeaders() {
  return {
    Authorization: `Bearer ${localStorage.getItem('cloud-seller-id-token')}`,
    'x-access-token': localStorage.getItem('cloud-seller-access-token') || '',
  }
}

function handleError(caught: unknown, fallback: string) {
  if (isUnauthorizedError(caught) && !setup.value && !password.value) {
    clearStoredSession()
    void navigateTo('/login?reauth=1')
    return
  }
  error.value = getAuthError(caught, fallback, t).message
}

onMounted(async () => {
  const idToken = localStorage.getItem('cloud-seller-id-token')
  const accessToken = localStorage.getItem('cloud-seller-access-token')
  if (!idToken || !accessToken || isJwtExpired(idToken)) {
    clearStoredSession()
    await navigateTo('/login?reauth=1')
    return
  }
  try {
    const session = JSON.parse(localStorage.getItem('cloud-seller-session') || '{}') as { name?: string; email?: string }
    email.value = session.email || ''
    accountName.value = session.name?.trim() || email.value.split('@')[0] || 'Cliente Nuvora'
  } catch {
    email.value = ''
  }
  try {
    const result = await $fetch<{ enabled: boolean }>('/api/account/mfa/status', { headers: authHeaders() })
    mfaEnabled.value = result.enabled
  } catch (caught) {
    handleError(caught, t('auth.account.loadFailed'))
  } finally {
    await loadProfileSummary()
    loading.value = false
  }
})

async function startSetup() {
  error.value = ''
  notice.value = ''
  working.value = true
  try {
    setup.value = await $fetch<{ secret: string; otpauthUri: string }>('/api/account/mfa/setup', {
      method: 'POST',
      headers: authHeaders(),
    })
    code.value = ''
  } catch (caught) {
    handleError(caught, t('auth.account.setupFailed'))
  } finally {
    working.value = false
  }
}

async function confirmSetup() {
  error.value = ''
  notice.value = ''
  if (!/^\d{6}$/.test(code.value.replace(/\s/g, ''))) {
    error.value = t('auth.account.codeInvalid')
    return
  }
  working.value = true
  try {
    await $fetch('/api/account/mfa/verify', {
      method: 'POST',
      headers: authHeaders(),
      body: { code: code.value.replace(/\s/g, '') },
    })
    mfaEnabled.value = true
    setup.value = null
    code.value = ''
    notice.value = t('auth.account.enabledNotice')
  } catch (caught) {
    handleError(caught, t('auth.account.enableFailed'))
  } finally {
    working.value = false
  }
}

async function disableMfa() {
  error.value = ''
  notice.value = ''
  if (!password.value) {
    error.value = t('auth.account.passwordRequired')
    return
  }
  working.value = true
  try {
    await $fetch('/api/account/mfa/disable', {
      method: 'POST',
      headers: authHeaders(),
      body: { password: password.value },
    })
    mfaEnabled.value = false
    disablePassword.value = false
    password.value = ''
    notice.value = t('auth.account.disabledNotice')
  } catch (caught) {
    handleError(caught, t('auth.account.disableFailed'))
  } finally {
    working.value = false
  }
}

function groupedSecret(secret: string) {
  return secret.replace(/(.{4})/g, '$1 ').trim()
}

function scrollToSecurity() {
  document.querySelector('#mfa-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function logout() {
  clearStoredSession()
  void navigateTo('/login')
}
</script>

<template>
  <main class="auth-page account-page">
    <LocaleSwitcher class="locale-switcher-floating" />
    <ThemeToggle class="theme-toggle-floating" />
    <NuxtLink class="brand auth-brand" to="/dashboard" :aria-label="t('auth.account.homeAria')">
      <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
      <span>nuvora<span class="brand-dot">.</span></span>
    </NuxtLink>
    <NuxtLink class="panel-return-link" to="/dashboard"><IconSymbol name="arrow-right" /> {{ t('dash.trash.back') }}</NuxtLink>

    <section class="auth-card account-card" aria-labelledby="account-title">
      <div class="account-profile-header">
        <div class="account-avatar" aria-hidden="true">{{ accountInitials }}</div>
        <div>
          <span class="eyebrow">{{ t('auth.account.eyebrow') }}</span>
          <h1 id="account-title">{{ accountName }}</h1>
          <p v-if="email">{{ email }}</p>
        </div>
      </div>

      <p v-if="notice" class="auth-success" role="status">{{ notice }}</p>
      <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
      <p v-if="loading" class="subscription-loading">{{ t('auth.account.loading') }}</p>

      <template v-else>
        <section class="account-overview" aria-label="Resumo da conta">
          <article><span>Plano</span><strong>{{ accountPlan }}</strong></article>
          <article><span>Segurança</span><strong :class="mfaEnabled ? 'account-on' : 'account-off'">{{ mfaEnabled ? 'MFA ativo' : 'MFA desligado' }}</strong></article>
          <article><span>Armazenamento</span><strong>{{ accountUsedStorage }} / {{ accountStorage }}</strong></article>
        </section>

        <section class="account-options" aria-label="Opções da conta">
          <article>
            <span class="account-option-icon"><IconSymbol name="credit-card" /></span>
            <div>
              <strong>Plano e pagamento</strong>
              <small>{{ accountPlanStatus }} · {{ accountStorage }}</small>
            </div>
            <NuxtLink to="/subscription" aria-label="Abrir plano e pagamento"><IconSymbol name="arrow-right" /></NuxtLink>
          </article>
          <article>
            <span class="account-option-icon"><IconSymbol name="cloud-upload" /></span>
            <div>
              <strong>Meus backups</strong>
              <small>Computadores e sincronização</small>
            </div>
            <NuxtLink to="/backups" aria-label="Abrir backups"><IconSymbol name="arrow-right" /></NuxtLink>
          </article>
          <article>
            <span class="account-option-icon"><IconSymbol name="shield" /></span>
            <div>
              <strong>Segurança da conta</strong>
              <small>{{ mfaEnabled ? 'Autenticação em duas etapas ativa' : 'Proteja sua conta com MFA' }}</small>
            </div>
            <button type="button" aria-label="Configurar segurança" @click="scrollToSecurity">
              <IconSymbol name="arrow-right" />
            </button>
          </article>
        </section>

        <section class="account-section" aria-labelledby="mfa-title">
          <h2 id="mfa-title">{{ t('auth.account.mfaTitle') }}</h2>
          <p class="account-status">
            {{ t('auth.account.status') }}
            <strong :class="mfaEnabled ? 'account-on' : 'account-off'">{{ mfaEnabled ? t('auth.account.statusOn') : t('auth.account.statusOff') }}</strong>
          </p>
          <p class="auth-hint">{{ t('auth.account.mfaHint') }}</p>

          <template v-if="!mfaEnabled && !setup">
            <button class="button button-primary" type="button" :disabled="working" @click="startSetup">
              {{ working ? t('auth.account.generating') : t('auth.account.enable') }}
            </button>
          </template>

          <form v-if="setup" class="auth-form" @submit.prevent="confirmSetup">
            <ol class="account-steps">
              <li>{{ t('auth.account.step1') }}</li>
              <li>{{ t('auth.account.step2') }}</li>
            </ol>
            <p class="account-secret" :aria-label="t('auth.account.secretAria')">{{ groupedSecret(setup.secret) }}</p>
            <a class="text-link" :href="setup.otpauthUri">{{ t('auth.account.openApp') }}</a>
            <label>
              {{ t('auth.account.codeLabel') }}
              <input
                v-model="code"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                placeholder="000000"
                maxlength="7"
                required
              />
            </label>
            <button class="button button-primary auth-submit" type="submit" :disabled="working">
              {{ working ? t('auth.account.verifying') : t('auth.account.confirmEnable') }}
            </button>
            <button class="auth-link-button" type="button" :disabled="working" @click="setup = null; code = ''">{{ t('auth.account.cancel') }}</button>
          </form>

          <template v-if="mfaEnabled">
            <button v-if="!disablePassword" class="button button-outline" type="button" @click="disablePassword = true">{{ t('auth.account.disable') }}</button>
            <form v-else class="auth-form" @submit.prevent="disableMfa">
              <label>
                {{ t('auth.account.confirmPassword') }}
                <input v-model="password" type="password" autocomplete="current-password" required />
              </label>
              <button class="button button-primary auth-submit" type="submit" :disabled="working">
                {{ working ? t('auth.account.disabling') : t('auth.account.disableSubmit') }}
              </button>
              <button class="auth-link-button" type="button" :disabled="working" @click="disablePassword = false; password = ''">{{ t('auth.account.cancel') }}</button>
            </form>
          </template>
        </section>

        <nav class="account-links" :aria-label="t('auth.account.shortcutsAria')">
          <NuxtLink to="/dashboard">{{ t('auth.account.linkFiles') }}</NuxtLink>
          <NuxtLink to="/trash">{{ t('auth.account.linkTrash') }}</NuxtLink>
          <NuxtLink to="/subscription">{{ t('auth.account.linkBilling') }}</NuxtLink>
          <NuxtLink to="/backups">{{ t('auth.account.linkBackup') }}</NuxtLink>
          <button class="auth-link-button" type="button" @click="logout">{{ t('auth.account.logout') }}</button>
        </nav>
      </template>
    </section>
  </main>
</template>
