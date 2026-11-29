<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'

const { t } = useT()

useHead({ title: computed(() => t('auth.register.title')) })

const route = useRoute()
const email = ref('')
const password = ref('')
const showPassword = ref(false)
const acceptTerms = ref(false)
const confirmationCode = ref('')
const step = ref<'signup' | 'confirm'>('signup')
const error = ref('')
const notice = ref('')
const loading = ref(false)

if (route.query.confirm === '1' && typeof route.query.email === 'string') {
  email.value = route.query.email.trim().toLowerCase()
  step.value = 'confirm'
  notice.value = t('auth.register.confirmNotice')
}

function showError(caught: unknown, fallback: string) {
  const apiError = getAuthError(caught, fallback, t)
  error.value = apiError.message
}

async function createAccount() {
  error.value = ''
  notice.value = ''
  const normalizedEmail = email.value.trim().toLowerCase()

  if (password.value.length < 12 || !/[A-Z]/.test(password.value) || !/[a-z]/.test(password.value) || !/[0-9]/.test(password.value)) {
    error.value = t('auth.password.rules')
    return
  }

  if (!acceptTerms.value) {
    error.value = t('auth.register.acceptRequired')
    return
  }

  loading.value = true
  try {
    const result = await $fetch<{ confirmed: boolean; destination: string }>('/api/auth/signup', {
      method: 'POST',
      body: { email: normalizedEmail, password: password.value, acceptedTerms: true, termsVersion: TERMS_VERSION },
    })
    email.value = normalizedEmail
    step.value = result.confirmed ? 'signup' : 'confirm'
    password.value = ''
    if (result.confirmed) {
      await navigateTo('/login?registered=1')
      return
    }
    notice.value = t('auth.register.codeSent', { destination: result.destination })
  } catch (caught) {
    showError(caught, t('auth.register.createFailed'))
  } finally {
    loading.value = false
  }
}

async function confirmAccount() {
  error.value = ''
  notice.value = ''
  loading.value = true

  try {
    await $fetch('/api/auth/confirm', {
      method: 'POST',
      body: { email: email.value.trim().toLowerCase(), code: confirmationCode.value.trim() },
    })
    await navigateTo('/login?registered=1')
  } catch (caught) {
    showError(caught, t('auth.register.confirmFailed'))
  } finally {
    loading.value = false
  }
}

async function resendCode() {
  error.value = ''
  notice.value = ''
  loading.value = true

  try {
    const result = await $fetch<{ destination: string }>('/api/auth/resend', {
      method: 'POST',
      body: { email: email.value.trim().toLowerCase() },
    })
    notice.value = t('auth.register.newCodeSent', { destination: result.destination })
  } catch (caught) {
    showError(caught, t('auth.register.resendFailed'))
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <LocaleSwitcher class="locale-switcher-floating" />
    <ThemeToggle class="theme-toggle-floating" />
    <NuxtLink class="brand auth-brand" to="/" :aria-label="t('auth.brand.aria')">
      <span class="brand-mark" aria-hidden="true">
        <IconSymbol name="cloud-upload" />
      </span>
      <span>cloud seller<span class="brand-dot">.</span></span>
    </NuxtLink>

    <section class="auth-card" aria-labelledby="register-title">
      <div>
        <span class="eyebrow">{{ t('auth.eyebrow') }}</span>
        <h1 id="register-title">{{ t(`auth.register.h1.${step}`) }}</h1>
        <p>{{ t(`auth.register.p.${step}`) }}</p>
      </div>

      <p v-if="notice" class="auth-success" role="status">{{ notice }}</p>
      <p v-if="error" class="auth-error" role="alert">{{ error }}</p>

      <form v-if="step === 'signup'" class="auth-form" @submit.prevent="createAccount">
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
        <label>
          {{ t('auth.field.password') }}
          <span class="auth-password-field">
            <input
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              :placeholder="t('auth.register.passwordPlaceholder')"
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
        <label class="auth-consent">
          <input v-model="acceptTerms" type="checkbox" required />
          <span>
            {{ t('auth.register.consentPre') }} <NuxtLink to="/termos" target="_blank">{{ t('auth.register.consentTerms') }}</NuxtLink>
            {{ t('auth.register.consentMid') }} <NuxtLink to="/privacidade" target="_blank">{{ t('auth.register.consentPrivacy') }}</NuxtLink>{{ t('auth.register.consentEnd') }}
          </span>
        </label>
        <button class="button button-primary auth-submit" type="submit" :disabled="loading">
          {{ loading ? t('auth.register.submitLoading') : t('auth.register.submit') }}
          <IconSymbol v-if="!loading" name="arrow-right" />
        </button>
      </form>

      <form v-else class="auth-form" @submit.prevent="confirmAccount">
        <label>
          {{ t('auth.register.codeLabel') }}
          <input
            v-model="confirmationCode"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            placeholder="000000"
            maxlength="6"
            pattern="[0-9]{6}"
            required
          />
        </label>
        <button class="button button-primary auth-submit" type="submit" :disabled="loading">
          {{ loading ? t('auth.register.confirmLoading') : t('auth.register.confirmSubmit') }}
          <IconSymbol v-if="!loading" name="arrow-right" />
        </button>
        <button class="auth-link-button" type="button" :disabled="loading" @click="resendCode">
          {{ t('auth.register.resend') }}
        </button>
      </form>

      <p class="auth-switch">
        {{ t('auth.register.haveAccount') }}
        <NuxtLink class="auth-link" to="/login">{{ t('auth.register.signIn') }}</NuxtLink>
      </p>
    </section>

    <p class="auth-footer">{{ t('auth.footer') }}</p>
  </main>
</template>
