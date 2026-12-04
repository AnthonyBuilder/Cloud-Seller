<script setup lang="ts">
import { clearStoredSession, getStoredSessionValue, isJwtExpired } from '~/utils/session'

const appPaths = ['/dashboard', '/favoritos', '/backups', '/backup', '/trash', '/conta', '/subscription', '/payment']
const route = useRoute()
const loggedIn = ref(false)
const sheet = ref<'create' | 'more' | null>(null)

const left = [
  { to: '/dashboard', label: 'Arquivos', icon: 'grid' },
  { to: '/favoritos', label: 'Favoritos', icon: 'star' },
] as const
const right = [
  { to: '/backups', label: 'Backups', icon: 'cloud-upload' },
] as const
const more = [
  { to: '/trash', label: 'Lixeira', icon: 'trash' },
  { to: '/subscription', label: 'Assinatura', icon: 'credit-card' },
  { to: '/conta', label: 'Conta', icon: 'user' },
  { to: '/backup', label: 'App desktop', icon: 'laptop' },
  { to: '/seguranca', label: 'Segurança', icon: 'shield' },
  { to: '/contato', label: 'Ajuda', icon: 'share' },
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
    await navigateTo(action === 'upload' ? { path: '/dashboard', query: { upload: '1' } } : '/dashboard')
    if (action === 'new-folder') setTimeout(() => window.dispatchEvent(new Event('nuvora:new-folder')), 700)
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

    <div v-if="sheet === 'create'" class="app-sheet" role="dialog" aria-label="Criar">
      <button type="button" @click="create('upload')"><IconSymbol name="upload" /> Enviar arquivos</button>
      <button type="button" @click="create('new-folder')"><IconSymbol name="folder" /> Nova pasta</button>
      <NuxtLink to="/backup"><IconSymbol name="laptop" /> Backup do computador</NuxtLink>
    </div>

    <div v-if="sheet === 'more'" class="app-sheet app-sheet-grid" role="dialog" aria-label="Mais opções">
      <NuxtLink v-for="item in more" :key="item.to" :to="item.to"><IconSymbol :name="item.icon" /> {{ item.label }}</NuxtLink>
      <div class="app-sheet-tools">
        <LocaleSwitcher />
        <ThemeToggle />
        <button type="button" class="app-sheet-logout" @click="logout"><IconSymbol name="close" /> Sair</button>
      </div>
    </div>

    <nav class="app-bottom-nav" aria-label="Navegação principal">
      <NuxtLink v-for="item in left" :key="item.to" :to="item.to" :class="{ active: route.path === item.to }">
        <IconSymbol :name="item.icon" />
        <span>{{ item.label }}</span>
      </NuxtLink>
      <button class="app-bottom-fab" type="button" aria-label="Criar" :aria-expanded="sheet === 'create'" :class="{ open: sheet === 'create' }" @click="toggle('create')">
        <IconSymbol name="plus" />
      </button>
      <NuxtLink v-for="item in right" :key="item.to" :to="item.to" :class="{ active: route.path === item.to }">
        <IconSymbol :name="item.icon" />
        <span>{{ item.label }}</span>
      </NuxtLink>
      <button type="button" class="app-bottom-more" :class="{ active: moreActive || sheet === 'more' }" :aria-expanded="sheet === 'more'" @click="toggle('more')">
        <IconSymbol name="list" />
        <span>Mais</span>
      </button>
    </nav>
  </template>
</template>
