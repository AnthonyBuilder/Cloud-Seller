<script setup lang="ts">
import { clearStoredSession, getStoredSessionValue, isJwtExpired } from '~/utils/session'

const appPaths = ['/dashboard', '/favoritos', '/backups', '/backup', '/trash', '/conta', '/subscription', '/payment']
const { t } = useT()
const route = useRoute()
const loggedIn = ref(false)
const sheet = ref<'create' | 'more' | null>(null)

const left = [
  { to: '/dashboard', label: 'dash.mobile.files', icon: 'grid' },
  { to: '/favoritos', label: 'dash.nav.favorites', icon: 'star' },
] as const
const right = [
  { to: '/backups', label: 'dash.mobile.backups', icon: 'cloud-upload' },
] as const
const more = [
  { to: '/trash', label: 'dash.nav.trash', icon: 'trash' },
  { to: '/subscription', label: 'dash.mobile.subscription', icon: 'credit-card' },
  { to: '/conta', label: 'dash.mobile.account', icon: 'user' },
  { to: '/backup', label: 'dash.mobile.desktop', icon: 'laptop' },
  { to: '/seguranca', label: 'dash.mobile.security', icon: 'shield' },
  { to: '/contato', label: 'dash.mobile.help', icon: 'share' },
] as const

const visible = computed(() => loggedIn.value && appPaths.includes(route.path))
const moreActive = computed(() => more.some(item => item.to === route.path))

function refreshSession() {
  const idToken = getStoredSessionValue('cloud-seller-id-token')
  loggedIn.value = Boolean(idToken && getStoredSessionValue('cloud-seller-session') && !isJwtExpired(idToken))
}

function toggle(name: 'create' | 'more') {
  sheet.value = sheet.value === name ? null : name
}

async function create(action: 'upload' | 'new-folder') {
  sheet.value = null
  if (route.path !== '/dashboard') {
    await navigateTo({ path: '/dashboard', query: { action } })
    return
  }
  window.dispatchEvent(new Event(`nuvora:${action}`))
}

function logout() {
  sheet.value = null
  clearStoredSession()
  void navigateTo('/login')
}

function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') sheet.value = null
}

onMounted(() => {
  refreshSession()
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch(() => route.fullPath, () => {
  sheet.value = null
  refreshSession()
})
</script>

<template>
  <template v-if="visible">
    <div v-if="sheet" class="app-sheet-backdrop" @click="sheet = null" />

    <div v-if="sheet === 'create'" id="app-create-menu" class="app-sheet" role="region" :aria-label="t('dash.mobile.create')">
      <button type="button" @click="create('upload')"><IconSymbol name="upload" /> {{ t('dash.upload.button') }}</button>
      <button type="button" @click="create('new-folder')"><IconSymbol name="folder" /> {{ t('dash.newFolder') }}</button>
      <NuxtLink to="/backup" @click="sheet = null"><IconSymbol name="laptop" /> {{ t('dash.mobile.computerBackup') }}</NuxtLink>
    </div>

    <div v-if="sheet === 'more'" id="app-more-menu" class="app-sheet app-sheet-grid" role="region" :aria-label="t('dash.mobile.moreOptions')">
      <NuxtLink v-for="item in more" :key="item.to" :to="item.to" :aria-current="route.path === item.to ? 'page' : undefined" @click="sheet = null"><IconSymbol :name="item.icon" /> {{ t(item.label) }}</NuxtLink>
      <div class="app-sheet-tools">
        <LocaleSwitcher />
        <ThemeToggle />
        <button type="button" class="app-sheet-logout" @click="logout"><IconSymbol name="close" /> {{ t('dash.logout') }}</button>
      </div>
    </div>

    <nav class="app-bottom-nav" :aria-label="t('dash.nav.aria')">
      <NuxtLink v-for="item in left" :key="item.to" :to="item.to" :class="{ active: route.path === item.to }" :aria-current="route.path === item.to ? 'page' : undefined" @click="sheet = null">
        <IconSymbol :name="item.icon" />
        <span>{{ t(item.label) }}</span>
      </NuxtLink>
      <button class="app-bottom-fab" type="button" :aria-label="t('dash.mobile.create')" :aria-controls="sheet === 'create' ? 'app-create-menu' : undefined" :aria-expanded="sheet === 'create'" :class="{ open: sheet === 'create' }" @click="toggle('create')">
        <IconSymbol name="plus" />
      </button>
      <NuxtLink v-for="item in right" :key="item.to" :to="item.to" :class="{ active: route.path === item.to }" :aria-current="route.path === item.to ? 'page' : undefined" @click="sheet = null">
        <IconSymbol :name="item.icon" />
        <span>{{ t(item.label) }}</span>
      </NuxtLink>
      <button type="button" class="app-bottom-more" :class="{ active: moreActive || sheet === 'more' }" :aria-controls="sheet === 'more' ? 'app-more-menu' : undefined" :aria-expanded="sheet === 'more'" @click="toggle('more')">
        <IconSymbol name="list" />
        <span>{{ t('dash.mobile.more') }}</span>
      </button>
    </nav>
  </template>
</template>
