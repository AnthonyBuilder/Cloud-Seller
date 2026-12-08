<script setup lang="ts">
import { clearStoredSession, isJwtExpired, isUnauthorizedError } from '~/utils/session'
import { getFileCategory, type FileCategory } from '~/utils/file-types'
import { formatSize as formatByteSize } from '~/utils/format-size'

type CloudFile = {
  id: string
  name: string
  folder: string
  size: number
  modified: number
  mime: string
  blob?: Blob
}

const { t, tp, locale } = useT()
const files = ref<CloudFile[]>([])
const favoriteIds = ref<string[]>([])
const search = ref('')
const loading = ref(true)
const error = ref('')
const viewMode = ref<'list' | 'grid'>('list')
const selectedIds = ref<string[]>([])
const downloading = ref(false)

useHead({ title: computed(() => t('dash.favorites.title')) })

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('cloud-seller-id-token')}` }
}

function identityEmail() {
  try {
    const session = JSON.parse(localStorage.getItem('cloud-seller-session') || '{}') as { email?: string }
    return session.email?.trim().toLowerCase() || 'unknown'
  } catch {
    return 'unknown'
  }
}

function favoriteStorageKey() {
  return `cloud-seller-favorites:${identityEmail()}`
}

function loadFavoriteIds() {
  try {
    const stored = JSON.parse(localStorage.getItem(favoriteStorageKey()) || '[]') as unknown
    favoriteIds.value = Array.isArray(stored)
      ? stored.filter((id): id is string => typeof id === 'string')
      : []
  } catch {
    favoriteIds.value = []
  }
}

function fileCategory(file: CloudFile): FileCategory {
  return getFileCategory(file.name)
}

function formatSize(bytes: number) {
  return formatByteSize(bytes, locale.value)
}

function formatDate(modified: number) {
  return Number.isNaN(modified) ? '—' : new Date(modified).toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'short' })
}

function categoryIcon(category: FileCategory) {
  if (category === 'image') return 'photo'
  if (category === 'video') return 'video'
  if (category === 'audio') return 'audio'
  if (category === 'pdf') return 'pdf'
  if (category === 'spreadsheet') return 'spreadsheet'
  if (category === 'archive') return 'archive'
  return 'document'
}

async function refreshFavorites() {
  loading.value = true
  error.value = ''
  loadFavoriteIds()
  try {
    const result = await $fetch<{
      files: Array<{ key: string; name: string; folder: string; size: number; modified: string }>
    }>('/api/files/list', { headers: authHeaders(), query: { all: 'true' } })
    files.value = result.files
      .filter(file => favoriteIds.value.includes(file.key))
      .map(file => ({
        id: file.key,
        name: file.name,
        folder: file.folder,
        size: file.size,
        modified: Date.parse(file.modified),
        mime: '',
      }))
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    error.value = t('dash.favorites.loadFail')
  } finally {
    loading.value = false
  }
}

function removeFavorite(file: CloudFile) {
  favoriteIds.value = favoriteIds.value.filter(id => id !== file.id)
  localStorage.setItem(favoriteStorageKey(), JSON.stringify(favoriteIds.value))
  files.value = files.value.filter(item => item.id !== file.id)
  selectedIds.value = selectedIds.value.filter(id => id !== file.id)
}

async function downloadFile(file: CloudFile) {
  try {
    const result = await $fetch<{ url: string }>('/api/files/download', {
      query: { key: file.id },
      headers: authHeaders(),
    })
    const link = document.createElement('a')
    link.href = result.url
    link.download = file.name
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch {
    error.value = t('dash.download.fail')
  }
}

async function downloadSelected() {
  if (downloading.value) return
  downloading.value = true
  try {
    for (const id of selectedIds.value) {
      const file = files.value.find(item => item.id === id)
      if (file) await downloadFile(file)
    }
  } finally {
    downloading.value = false
  }
}

const filteredFiles = computed(() => {
  const term = search.value.trim().toLowerCase()
  return term
    ? files.value.filter(file => file.name.toLowerCase().includes(term))
    : files.value
})

watch(search, () => { selectedIds.value = [] })

onMounted(async () => {
  const idToken = localStorage.getItem('cloud-seller-id-token')
  if (!idToken || isJwtExpired(idToken)) {
    clearStoredSession()
    await navigateTo('/login?reauth=1')
    return
  }
  await refreshFavorites()
})
</script>

<template>
  <main class="dashboard-page favorites-page">
    <aside class="dashboard-sidebar">
      <NuxtLink class="brand" to="/dashboard" :aria-label="t('dash.trash.brandAria')">
        <span class="brand-mark"><IconSymbol name="cloud-upload" /></span>
        <span>nuvora<span class="brand-dot">.</span></span>
      </NuxtLink>
      <DashboardNav />
    </aside>

    <section class="dashboard-main favorites-main">
      <header class="dashboard-header">
        <div class="dashboard-heading-copy">
          <p>{{ t('dash.favorites.subtitle') }}</p>
          <h1>{{ t('dash.nav.favorites') }}</h1>
          <p class="dashboard-subtitle">{{ tp('dash.favorites.count', filteredFiles.length) }}</p>
        </div>
        <div class="dashboard-header-tools">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <div class="favorites-toolbar">
        <label class="file-search">
          <IconSymbol name="search" />
          <input v-model="search" type="search" :aria-label="t('dash.favorites.search')" :placeholder="t('dash.favorites.search')" />
        </label>
        <div class="view-mode-control" role="group" :aria-label="t('dash.view.aria')">
          <button type="button" :class="{ active: viewMode === 'list' }" :aria-pressed="viewMode === 'list'" :aria-label="t('dash.view.list')" @click="viewMode = 'list'">
            <IconSymbol name="list" />
          </button>
          <button type="button" :class="{ active: viewMode === 'grid' }" :aria-pressed="viewMode === 'grid'" :aria-label="t('dash.view.grid')" @click="viewMode = 'grid'">
            <IconSymbol name="grid" />
          </button>
        </div>
      </div>

      <div v-if="selectedIds.length" class="bulk-toolbar">
        <span class="selected-count">{{ tp('dash.bulk.selected', selectedIds.length) }}</span>
        <button type="button" class="bulk-button" :disabled="downloading" @click="downloadSelected">
          <IconSymbol name="download" /> {{ t('dash.bulk.download') }}
        </button>
        <button type="button" class="bulk-clear-button" @click="selectedIds = []">{{ t('dash.bulk.clear') }}</button>
      </div>

      <p v-if="error" class="backup-manager-error" role="alert">{{ error }}</p>
      <p v-if="loading" class="backup-manager-loading" role="status">{{ t('dash.favorites.loading') }}</p>

      <section v-else-if="filteredFiles.length" class="favorites-files" :class="{ 'favorites-files-grid': viewMode === 'grid' }" :aria-label="t('dash.nav.favorites')">
        <div v-if="viewMode === 'list'" class="files-heading favorites-heading">
          <span>{{ t('dash.heading.name') }}</span>
          <span>{{ t('dash.heading.size') }}</span>
          <span>{{ t('dash.heading.modified') }}</span>
          <span />
        </div>
        <article v-for="file in filteredFiles" :key="file.id" class="favorites-file-card" :class="{ 'favorites-grid-item': viewMode === 'grid', 'is-selected': selectedIds.includes(file.id) }">
          <input v-model="selectedIds" class="file-select-checkbox" type="checkbox" :value="file.id" :aria-label="t('dash.trash.select', { name: file.name })" />
          <span class="file-type" :class="`type-${fileCategory(file)}`">
            <IconSymbol :name="categoryIcon(fileCategory(file))" />
          </span>
          <span class="favorites-file-info">
            <strong>{{ file.name }}</strong>
            <small>{{ file.folder === '/' ? t('dash.root') : file.folder }}</small>
          </span>
          <span class="favorites-file-size">{{ formatSize(file.size) }}</span>
          <span class="favorites-file-date">{{ formatDate(file.modified) }}</span>
          <div class="favorites-file-actions">
            <button type="button" :aria-label="t('dash.favorites.downloadAria', { name: file.name })" :title="t('dash.bulk.download')" @click="downloadFile(file)">
              <IconSymbol name="download" />
            </button>
            <button type="button" class="is-favorite" :aria-label="t('dash.favorites.removeAria', { name: file.name })" :title="t('dash.favorites.remove')" @click="removeFavorite(file)">
              <IconSymbol name="star" />
            </button>
          </div>
        </article>
      </section>

      <section v-else-if="!error" class="favorites-empty">
        <span><IconSymbol name="star" /></span>
        <h2>{{ search.trim() ? t('dash.empty.search.title') : t('dash.empty.favorites.title') }}</h2>
        <p>{{ search.trim() ? t('dash.empty.search.text') : t('dash.empty.favorites.text') }}</p>
        <button v-if="search.trim()" class="button button-primary" type="button" @click="search = ''">{{ t('dash.favorites.clearSearch') }}</button>
        <NuxtLink v-else class="button button-primary" to="/dashboard">{{ t('dash.favorites.goToFiles') }}</NuxtLink>
      </section>
      <button v-else class="button button-outline" type="button" @click="refreshFavorites">{{ t('dash.favorites.retry') }}</button>
    </section>
  </main>
</template>
