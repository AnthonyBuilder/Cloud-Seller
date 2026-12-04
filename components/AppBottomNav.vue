<script setup lang="ts">
import { getStoredSessionValue, isJwtExpired } from '~/utils/session'

const appPaths = ['/dashboard', '/favoritos', '/backups', '/backup', '/trash', '/conta', '/subscription', '/payment']
const route = useRoute()
const loggedIn = ref(false)

const items = [
  { to: '/dashboard', label: 'Arquivos', icon: 'grid' },
  { to: '/favoritos', label: 'Favoritos', icon: 'star' },
  { to: '/backups', label: 'Backups', icon: 'cloud-upload' },
  { to: '/trash', label: 'Lixeira', icon: 'trash' },
  { to: '/conta', label: 'Conta', icon: 'user' },
] as const

const visible = computed(() => loggedIn.value && appPaths.includes(route.path))

function refreshSession() {
  const idToken = getStoredSessionValue('cloud-seller-id-token')
  loggedIn.value = Boolean(idToken && getStoredSessionValue('cloud-seller-session') && !isJwtExpired(idToken))
}

onMounted(refreshSession)
watch(() => route.fullPath, refreshSession)
</script>

<template>
  <nav v-if="visible" class="app-bottom-nav" aria-label="Navegação principal">
    <NuxtLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      :class="{ active: route.path === item.to }"
    >
      <IconSymbol :name="item.icon" />
      <span>{{ item.label }}</span>
    </NuxtLink>
  </nav>
</template>
