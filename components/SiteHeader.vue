<script setup lang="ts">
const menuOpen = ref(false)
const isScrolled = ref(false)
const route = useRoute()
const { t } = useT()

watch(() => route.fullPath, () => {
  menuOpen.value = false
})

function updateScrollState() {
  isScrolled.value = window.scrollY > 24
}

onMounted(() => {
  updateScrollState()
  window.addEventListener('scroll', updateScrollState, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', updateScrollState)
})
</script>

<template>
  <header class="site-header page-wrap" :class="{ 'site-header-scrolled': isScrolled }">
    <NuxtLink class="brand" to="/" :aria-label="t('marketing.header.homeLabel')">
      <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
      <span>cloud seller<span class="brand-dot">.</span></span>
    </NuxtLink>

    <nav id="site-navigation" class="desktop-nav" :class="{ 'site-nav-open': menuOpen }" :aria-label="t('marketing.header.navLabel')">
      <NuxtLink to="/como-funciona">{{ t('marketing.header.howItWorks') }}</NuxtLink>
      <NuxtLink to="/seguranca">{{ t('marketing.header.security') }}</NuxtLink>
      <NuxtLink to="/sobre">{{ t('marketing.header.about') }}</NuxtLink>
      <NuxtLink to="/contato">{{ t('marketing.header.contact') }}</NuxtLink>
      <NuxtLink to="/#planos">{{ t('marketing.header.plans') }}</NuxtLink>
    </nav>

    <LocaleSwitcher class="header-locale-switcher" />
    <ThemeToggle class="header-theme-toggle" />

    <NuxtLink class="button button-small button-outline header-action" to="/login" :aria-label="t('marketing.header.accessLabel')" :title="t('marketing.header.accessLabel')">
      <span class="header-action-label">{{ t('marketing.header.signIn') }}</span>
      <IconSymbol name="user" />
    </NuxtLink>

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
