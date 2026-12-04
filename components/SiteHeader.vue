<script setup lang="ts">
import { clearStoredSession, getStoredSessionValue, isJwtExpired } from '~/utils/session'

const menuOpen = ref(false)
const accountMenuOpen = ref(false)
const isScrolled = ref(false)
const loggedIn = ref(false)
const sessionName = ref('')
const sessionEmail = ref('')
const route = useRoute()
const { t } = useT()

watch(menuOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    menuOpen.value = false
    accountMenuOpen.value = false
  }
}

watch(() => route.fullPath, () => {
  menuOpen.value = false
  accountMenuOpen.value = false
})

function updateScrollState() {
  isScrolled.value = window.scrollY > 24
}

function logout() {
  clearStoredSession()
  accountMenuOpen.value = false
  void navigateTo('/login')
}

onMounted(() => {
  const idToken = getStoredSessionValue('cloud-seller-id-token')
  const stored = getStoredSessionValue('cloud-seller-session')
  loggedIn.value = Boolean(idToken && stored && !isJwtExpired(idToken))
  if (loggedIn.value && stored) {
    try {
      const session = JSON.parse(stored) as { name?: string; email?: string }
      sessionName.value = session.name || 'Cliente'
      sessionEmail.value = session.email || ''
    } catch {
      sessionName.value = 'Cliente'
    }
  }
  updateScrollState()
  window.addEventListener('scroll', updateScrollState, { passive: true })
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', updateScrollState)
  window.removeEventListener('keydown', onKey)
  document.body.style.overflow = ''
})
</script>

<template>
  <div v-if="menuOpen" class="site-nav-backdrop" @click="menuOpen = false" />
  <header class="site-header page-wrap" :class="{ 'site-header-scrolled': isScrolled }">
    <NuxtLink class="brand" to="/" :aria-label="t('marketing.header.homeLabel')">
      <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
      <span>nuvora<span class="brand-dot">.</span></span>
    </NuxtLink>

    <nav id="site-navigation" class="desktop-nav" :class="{ 'site-nav-open': menuOpen }" :aria-label="t('marketing.header.navLabel')">
      <NuxtLink to="/como-funciona">{{ t('marketing.header.howItWorks') }}</NuxtLink>
      <NuxtLink to="/seguranca">{{ t('marketing.header.security') }}</NuxtLink>
      <NuxtLink to="/sobre">{{ t('marketing.header.about') }}</NuxtLink>
      <NuxtLink to="/contato">{{ t('marketing.header.contact') }}</NuxtLink>
      <NuxtLink to="/#planos">{{ t('marketing.header.plans') }}</NuxtLink>
      <div class="nav-mobile-tools">
        <LocaleSwitcher />
        <ThemeToggle />
      </div>
      <NuxtLink v-if="!loggedIn" class="button nav-mobile-cta" to="/register">Criar conta</NuxtLink>
      <template v-if="loggedIn">
        <span class="nav-app-label">Minha conta</span>
        <NuxtLink class="nav-app-link" to="/dashboard"><IconSymbol name="grid" /> Meus arquivos</NuxtLink>
        <NuxtLink class="nav-app-link" to="/favoritos"><IconSymbol name="star" /> Favoritos</NuxtLink>
        <NuxtLink class="nav-app-link" to="/backups"><IconSymbol name="cloud-upload" /> Backups</NuxtLink>
        <NuxtLink class="nav-app-link" to="/trash"><IconSymbol name="trash" /> Lixeira</NuxtLink>
        <NuxtLink class="nav-app-link" to="/subscription"><IconSymbol name="credit-card" /> Assinatura</NuxtLink>
        <NuxtLink class="nav-app-link" to="/conta"><IconSymbol name="user" /> Minha conta</NuxtLink>
        <button class="nav-app-link nav-app-logout" type="button" @click="logout"><IconSymbol name="close" /> Sair</button>
      </template>
    </nav>

    <LocaleSwitcher class="header-locale-switcher" />
    <ThemeToggle class="header-theme-toggle" />

    <NuxtLink v-if="loggedIn" class="button button-small button-outline header-action" to="/dashboard" aria-label="Abrir meus arquivos" title="Abrir meus arquivos">
      <span class="header-action-label">Meu painel</span>
      <IconSymbol name="grid" />
    </NuxtLink>
    <NuxtLink v-else class="button button-small button-outline header-action" to="/login" :aria-label="t('marketing.header.accessLabel')" :title="t('marketing.header.accessLabel')">
      <span class="header-action-label">{{ t('marketing.header.signIn') }}</span>
      <IconSymbol name="user" />
    </NuxtLink>

    <div v-if="loggedIn" class="site-account-menu">
      <button
        class="site-account-button"
        type="button"
        :aria-expanded="accountMenuOpen"
        aria-label="Abrir opções da conta"
        @click="accountMenuOpen = !accountMenuOpen"
      >
        {{ sessionName.charAt(0).toUpperCase() || 'C' }}
      </button>
      <div v-if="accountMenuOpen" class="site-account-popover">
        <div>
          <strong>{{ sessionName }}</strong>
          <span>{{ sessionEmail || 'Conta Nuvora' }}</span>
        </div>
        <NuxtLink to="/dashboard"><IconSymbol name="grid" /> Meus arquivos</NuxtLink>
        <NuxtLink to="/favoritos"><IconSymbol name="star" /> Favoritos</NuxtLink>
        <NuxtLink to="/conta"><IconSymbol name="user" /> Minha conta</NuxtLink>
        <NuxtLink to="/subscription"><IconSymbol name="credit-card" /> Assinatura</NuxtLink>
        <NuxtLink to="/backups"><IconSymbol name="cloud-upload" /> Backups</NuxtLink>
        <NuxtLink to="/trash"><IconSymbol name="trash" /> Lixeira</NuxtLink>
        <button type="button" @click="logout"><IconSymbol name="close" /> Sair</button>
      </div>
    </div>

    <button
      class="menu-toggle"
      type="button"
      :aria-expanded="menuOpen"
      aria-controls="site-navigation"
      :aria-label="menuOpen ? t('marketing.header.menuClose') : t('marketing.header.menuOpen')"
      @click="menuOpen = !menuOpen"
    >
      <span />
      <span />
      <span />
    </button>
  </header>
</template>
