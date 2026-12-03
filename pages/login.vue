<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'
import { clearStoredSession, isJwtExpired, isUnauthorizedError } from '~/utils/session'

const { t } = useT()

useHead({ title: computed(() => t('auth.login.title')) })

const email = ref('')
const password = ref('')
const showPassword = ref(false)
const error = ref('')
const notice = ref('')
const confirmationRequired = ref(false)
const loading = ref(false)
const mode = ref<'login' | 'forgot' | 'reset' | 'mfa'>('login')
const mfaSession = ref('')
const mfaCode = ref('')
const resetCode = ref('')
const newPassword = ref('')
const rememberDevice = ref(true)

function getStoredSessionValue(key: string) {
  return localStorage.getItem(key) || sessionStorage.getItem(key)
}

function storeSessionValue(key: string, value: string) {
  const persistent = rememberDevice.value
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem(key)
  }
  ;(persistent ? localStorage : sessionStorage).setItem(key, value)
}

onMounted(async () => {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  if (params.get('reauth') === '1') {
    notice.value = t('auth.login.reauth')
  }
  if (params.get('registered') === '1') {
    notice.value = t('auth.login.registered')
  }

  if (code) {
    loading.value = true
    try {
      const response = await $fetch<{ id_token: string; access_token: string }>('/api/auth/token', {
        method: 'POST',
        body: { code },
      })
      localStorage.setItem('cloud-seller-id-token', response.id_token)
      localStorage.setItem('cloud-seller-access-token', response.access_token)
      localStorage.setItem('cloud-seller-session', JSON.stringify({
        name: 'Cliente',
        email: '',
      }))
      navigateTo('/subscription')
    } catch (caught) {
      error.value = t('auth.login.cognitoFailed')
    } finally {
      loading.value = false
    }
    return
  }

  const idToken = getStoredSessionValue('cloud-seller-id-token')
  if (getStoredSessionValue('cloud-seller-session') && idToken && !isJwtExpired(idToken)) {
    await navigateTo('/subscription')
  } else if (idToken) {
    clearStoredSession()
  }
})

async function login() {
  error.value = ''
  notice.value = ''
  confirmationRequired.value = false
  const normalizedEmail = email.value.trim().toLowerCase()

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !password.value) {
    error.value = t('auth.login.invalidInput')
    return
  }

  loading.value = true
  try {
    const response = await $fetch<{ idToken?: string; accessToken?: string; mfaRequired?: boolean; session?: string }>('/api/auth/login', {
      method: 'POST',
      body: { email: normalizedEmail, password: password.value },
    })
    if (response.mfaRequired && response.session) {
      mfaSession.value = response.session
      mfaCode.value = ''
      password.value = ''
      mode.value = 'mfa'
      return
    }
    if (!response.idToken || !response.accessToken) throw new Error('missing tokens')
    finishLogin(normalizedEmail, response.idToken, response.accessToken)
    password.value = ''
    await navigateTo('/subscription')
  } catch (caught) {
    const apiError = getAuthError(caught, t('auth.login.failed'), t)
    error.value = apiError.message
    confirmationRequired.value = apiError.code === 'USER_NOT_CONFIRMED'
  } finally {
    loading.value = false
  }
}

function finishLogin(normalizedEmail: string, idToken: string, accessToken: string) {
  storeSessionValue('cloud-seller-id-token', idToken)
  storeSessionValue('cloud-seller-access-token', accessToken)
  storeSessionValue('cloud-seller-session', JSON.stringify({
    name: normalizedEmail.split('@')[0],
    email: normalizedEmail,
  }))
}

async function submitMfa() {
  error.value = ''
  notice.value = ''
  const code = mfaCode.value.replace(/\s/g, '')
  if (!/^\d{6}$/.test(code)) {
    error.value = t('auth.login.mfaInvalid')
    return
  }

  loading.value = true
  try {
    const normalizedEmail = email.value.trim().toLowerCase()
    const response = await $fetch<{ idToken: string; accessToken: string }>('/api/auth/mfa-login', {
      method: 'POST',
      body: { email: normalizedEmail, session: mfaSession.value, code },
    })
    finishLogin(normalizedEmail, response.idToken, response.accessToken)
    mfaSession.value = ''
    mfaCode.value = ''
    await navigateTo('/subscription')
  } catch (caught) {
    const apiError = getAuthError(caught, t('auth.login.mfaFailed'), t)
    error.value = apiError.message
    if (isUnauthorizedError(caught)) {
      mode.value = 'login'
      mfaSession.value = ''
    }
  } finally {
    loading.value = false
  }
}

async function requestPasswordReset() {
  error.value = ''
  notice.value = ''
  loading.value = true
  try {
    await $fetch('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: email.value.trim().toLowerCase() },
    })
    mode.value = 'reset'
    notice.value = t('auth.login.forgotSent')
  } catch (caught) {
    error.value = getAuthError(caught, t('auth.login.forgotFailed'), t).message
  } finally {
    loading.value = false
  }
}

async function resetPassword() {
  error.value = ''
  notice.value = ''

  if (!/^\d{6}$/.test(resetCode.value.trim())) {
    error.value = t('auth.login.resetCodeInvalid')
    return
  }
  if (newPassword.value.length < 12 || !/[A-Z]/.test(newPassword.value) || !/[a-z]/.test(newPassword.value) || !/[0-9]/.test(newPassword.value)) {
    error.value = t('auth.password.rules')
    return
  }

  loading.value = true
  try {
    await $fetch('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: email.value.trim().toLowerCase(),
        code: resetCode.value.trim(),
        password: newPassword.value,
      },
    })
    password.value = ''
    newPassword.value = ''
    resetCode.value = ''
    mode.value = 'login'
    notice.value = t('auth.login.resetDone')
  } catch (caught) {
    error.value = getAuthError(caught, t('auth.login.resetFailed'), t).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <LocaleSwitcher class="locale-switcher-floating" />
    <ThemeToggle class="theme-toggle-floating" />
    <a class="brand auth-brand" href="/" :aria-label="t('auth.brand.aria')">
      <span class="brand-mark" aria-hidden="true">
        <IconSymbol name="cloud-upload" />
      </span>
      <span>cloud seller<span class="brand-dot">.</span></span>
    </a>

    <section class="auth-layout">
      <aside class="auth-visual" aria-hidden="true">
        <div class="auth-visual-orb auth-visual-orb-one"></div>
        <div class="auth-visual-orb auth-visual-orb-two"></div>
        <div class="auth-visual-content">
          <span class="auth-visual-icon"><IconSymbol name="cloud-upload" /></span>
          <span class="eyebrow">{{ t('auth.eyebrow') }}</span>
          <p>{{ t('auth.login.p.login') }}</p>
          <ul class="auth-visual-benefits">
            <li><IconSymbol name="shield" /> Proteção por MFA</li>
            <li><IconSymbol name="cloud-upload" /> Sincronização automática</li>
            <li><IconSymbol name="folder" /> Seus arquivos em um só lugar</li>
          </ul>
        </div>
        <div class="auth-visual-grid">
          <span></span><span></span><span></span><span></span>
        </div>
      </aside>

      <section class="auth-card" aria-labelledby="login-title">
        <div>
          <span class="eyebrow">{{ t('auth.eyebrow') }}</span>
          <h1 id="login-title">
            {{ t(`auth.login.h1.${mode}`) }}
          </h1>
          <p>
            {{ t(`auth.login.p.${mode}`) }}
          </p>
        </div>

        <p v-if="notice" class="auth-success" role="status">{{ notice }}</p>
        <p v-if="error" class="auth-error" role="alert">{{ error }}</p>

        <form v-if="mode === 'login'" class="auth-form" @submit.prevent="login">
          <label>
            {{ t('auth.field.email') }}
            <input
              v-model="email"
              type="email"
              :placeholder="t('auth.field.emailPlaceholder')"
              autocomplete="username"
              autocapitalize="off"
              maxlength="254"
              required
            />
          </label>
          <label>
            {{ t('auth.field.password') }}
            <span class="auth-password-field">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :placeholder="t('auth.login.passwordPlaceholder')"
                autocomplete="current-password"
                required
              />
              <button
                class="auth-password-toggle"
                type="button"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? t('auth.password.hide') : t('auth.password.show') }}
              </button>
            </span>
          </label>
          <label class="auth-remember">
            <input v-model="rememberDevice" type="checkbox" />
            <span>Lembrar este dispositivo</span>
          </label>
          <button class="button button-primary auth-submit" type="submit" :disabled="loading">
            {{ loading ? t('auth.login.submitLoading') : t('auth.login.submit') }}
            <IconSymbol v-if="!loading" name="arrow-right" />
          </button>
          <button class="auth-link-button" type="button" :disabled="loading" @click="mode = 'forgot'; error = ''; notice = ''; confirmationRequired = false">
            {{ t('auth.login.forgotLink') }}
          </button>
        </form>

        <form v-else-if="mode === 'mfa'" class="auth-form" @submit.prevent="submitMfa">
          <label>
            {{ t('auth.login.mfaCodeLabel') }}
            <input
              v-model="mfaCode"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              placeholder="000000"
              maxlength="7"
              required
            />
          </label>
          <button class="button button-primary auth-submit" type="submit" :disabled="loading">
            {{ loading ? t('auth.login.mfaLoading') : t('auth.login.mfaSubmit') }}
            <IconSymbol v-if="!loading" name="arrow-right" />
          </button>
          <button class="auth-link-button" type="button" :disabled="loading" @click="mode = 'login'; error = ''; notice = ''; mfaSession = ''">
            {{ t('auth.login.back') }}
          </button>
        </form>

        <form v-else-if="mode === 'forgot'" class="auth-form" @submit.prevent="requestPasswordReset">
          <label>
            {{ t('auth.field.email') }}
            <input
              v-model="email"
              type="email"
              :placeholder="t('auth.field.emailPlaceholder')"
              autocomplete="email"
              autocapitalize="off"
              maxlength="254"
              required
            />
          </label>
          <button class="button button-primary auth-submit" type="submit" :disabled="loading">
            {{ loading ? t('auth.login.forgotLoading') : t('auth.login.forgotSubmit') }}
            <IconSymbol v-if="!loading" name="arrow-right" />
          </button>
          <button class="auth-link-button" type="button" :disabled="loading" @click="mode = 'login'; error = ''; notice = ''">
            {{ t('auth.login.back') }}
          </button>
        </form>

        <form v-else class="auth-form" @submit.prevent="resetPassword">
          <label>
            {{ t('auth.field.email') }}
            <input v-model="email" type="email" autocomplete="email" maxlength="254" required />
          </label>
          <label>
            {{ t('auth.login.resetCodeLabel') }}
            <input
              v-model="resetCode"
              type="text"
              inputmode="numeric"
              autocomplete="one-time-code"
              placeholder="000000"
              maxlength="6"
              pattern="[0-9]{6}"
              required
            />
          </label>
          <label>
            {{ t('auth.login.newPassword') }}
            <span class="auth-password-field">
              <input
                v-model="newPassword"
                :type="showPassword ? 'text' : 'password'"
                :placeholder="t('auth.login.newPasswordPlaceholder')"
                autocomplete="new-password"
                minlength="12"
                required
              />
              <button
                class="auth-password-toggle"
                type="button"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? t('auth.password.hide') : t('auth.password.show') }}
              </button>
            </span>
          </label>
          <p class="auth-hint">{{ t('auth.password.hint') }}</p>
          <button class="button button-primary auth-submit" type="submit" :disabled="loading">
            {{ loading ? t('auth.login.resetLoading') : t('auth.login.resetSubmit') }}
            <IconSymbol v-if="!loading" name="arrow-right" />
          </button>
        </form>

        <p v-if="confirmationRequired && mode === 'login'" class="auth-switch">
          <NuxtLink
            class="auth-link"
            :to="{ path: '/register', query: { confirm: '1', email: email.trim().toLowerCase() } }"
          >
            {{ t('auth.login.confirmEmail') }}
          </NuxtLink>
        </p>

        <p v-if="mode === 'login'" class="auth-switch">
          {{ t('auth.login.noAccount') }}
          <NuxtLink class="auth-link" to="/register">{{ t('auth.login.createAccount') }}</NuxtLink>
        </p>
        <p v-else-if="mode === 'reset'" class="auth-switch">
          <button class="auth-link-button" type="button" :disabled="loading" @click="mode = 'forgot'; error = ''; notice = ''">
            {{ t('auth.login.anotherCode') }}
          </button>
        </p>
      </section>
    </section>

    <p class="auth-footer">{{ t('auth.footer') }}</p>
  </main>
</template>
