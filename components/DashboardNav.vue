<script setup lang="ts">
const { t } = useT()
const route = useRoute()

const links = [
  { to: '/dashboard', label: 'dash.nav.files', icon: 'grid', active: () => route.path === '/dashboard' && !route.query.view },
  { to: '/dashboard?view=recent', label: 'dash.nav.recent', icon: 'clock', active: () => route.path === '/dashboard' && route.query.view === 'recent' },
  { to: '/favoritos', label: 'dash.nav.favorites', icon: 'star', active: () => route.path === '/favoritos' || (route.path === '/dashboard' && route.query.view === 'favorites') },
  { to: '/trash', label: 'dash.nav.trash', icon: 'trash', active: () => route.path === '/trash' },
  { to: '/backups', label: 'dash.nav.backup', icon: 'cloud-upload', active: () => route.path === '/backups' },
  { to: '/conta', label: 'dash.nav.account', icon: 'user', active: () => route.path === '/conta' },
] as const
</script>

<template>
  <nav class="dashboard-nav" :aria-label="t('dash.nav.aria')">
    <NuxtLink
      v-for="link in links"
      :key="link.to"
      :to="link.to"
      :class="{ active: link.active() }"
      :aria-current="link.active() ? 'page' : undefined"
    ><IconSymbol :name="link.icon" /> {{ t(link.label) }}</NuxtLink>
  </nav>
</template>
