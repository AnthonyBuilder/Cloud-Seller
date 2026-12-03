<script setup lang="ts">
import { clearStoredSession, getStoredSessionValue, isJwtExpired, isUnauthorizedError } from '~/utils/session'
import { getFileCategory, type FileCategory } from '~/utils/file-types'

type CloudFile = {
  id: string
  name: string
  folder: string
  size: number
  modified: number
  mime: string
  blob?: Blob
}

const { t } = useT()
const files = ref<CloudFile[]>([])
const favoriteIds = ref<string[]>([])
const search = ref('')
const loading = ref(true)
const error = ref('')
const viewMode = ref<'list' | 'grid'>('list')
const selectedIds = ref<string[]>([])

useHead({ title: 'Favoritos - Cloud Seller' })

function authHeaders() {
  return { Authorization: `Bearer ${getStoredSessionValue('cloud-seller-id-token')}` }
}

function identityEmail() {
  try {
    const session = JSON.parse(getStoredSessionValue('cloud-seller-session') || '{}') as { email?: string }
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
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`
}

function formatDate(modified: number) {
  return new Date(modified).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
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
      folders: Array<{ path: string; name: string; parent: string }>
      files: Array<{ key: string; name: string; folder: string; size: number; modified: number; type: string }>
    }>('/api/files/list', { headers: authHeaders() })
    files.value = result.files
      .filter(file => favoriteIds.value.includes(file.key))
      .map(file => ({
        id: file.key,
        name: file.name,
        folder: file.folder,
        size: file.size,
        modified: file.modified,
        mime: file.type,
      }))
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    error.value = 'Não foi possível carregar os favoritos.'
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
    window.open(result.url, '_blank', 'noopener,noreferrer')
  } catch {
    error.value = 'Não foi possível baixar este arquivo.'
  }
}

async function downloadSelected() {
  for (const id of selectedIds.value) {
    const file = files.value.find(item => item.id === id)
    if (file) await downloadFile(file)
  }
}

const filteredFiles = computed(() => {
  const term = search.value.trim().toLowerCase()
  return term
    ? files.value.filter(file => file.name.toLowerCase().includes(term))
    : files.value
})

onMounted(async () => {
  const idToken = getStoredSessionValue('cloud-seller-id-token')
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
      <NuxtLink class="brand" to="/dashboard" aria-label="Voltar ao dashboard">
        <span class="brand-mark"><IconSymbol name="cloud-upload" /></span>
        <span>cloud seller<span class="brand-dot">.</span></span>
      </NuxtLink>
      <nav class="dashboard-nav" aria-label="Navegação principal">
        <NuxtLink to="/dashboard"><IconSymbol name="grid" /> Meus arquivos</NuxtLink>
        <NuxtLink to="/dashboard?view=recent"><IconSymbol name="clock" /> Recentes</NuxtLink>
        <NuxtLink to="/favoritos" class="active"><IconSymbol name="star" /> Favoritos</NuxtLink>
        <NuxtLink to="/trash"><IconSymbol name="trash" /> Lixeira</NuxtLink>
        <NuxtLink to="/backups"><IconSymbol name="cloud-upload" /> App de backup</NuxtLink>
        <NuxtLink to="/conta"><IconSymbol name="user" /> Minha conta</NuxtLink>
      </nav>
    </aside>

    <section class="dashboard-main favorites-main">
      <header class="dashboard-header">
        <div class="dashboard-heading-copy">
          <p>Arquivos salvos para acesso rápido</p>
          <h1>Favoritos</h1>
          <p class="dashboard-subtitle">{{ filteredFiles.length }} arquivo{{ filteredFiles.length === 1 ? '' : 's' }} favorito{{ filteredFiles.length === 1 ? '' : 's' }}</p>
        </div>
        <div class="dashboard-header-tools">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
      </header>

      <div class="favorites-toolbar">
        <label class="file-search">
          <IconSymbol name="search" />
          <input v-model="search" type="search" placeholder="Buscar nos favoritos" />
        </label>
        <div class="view-mode-control" role="group" aria-label="Modo de visualização">
          <button type="button" :class="{ active: viewMode === 'list' }" :aria-pressed="viewMode === 'list'" @click="viewMode = 'list'">
            <IconSymbol name="list" />
          </button>
          <button type="button" :class="{ active: viewMode === 'grid' }" :aria-pressed="viewMode === 'grid'" @click="viewMode = 'grid'">
            <IconSymbol name="grid" />
          </button>
        </div>
      </div>

      <div v-if="selectedIds.length" class="bulk-toolbar">
        <span class="selected-count">{{ selectedIds.length }} selecionado{{ selectedIds.length === 1 ? '' : 's' }}</span>
        <button type="button" class="bulk-button" @click="downloadSelected">
          <IconSymbol name="download" /> Baixar
        </button>
        <button type="button" class="bulk-clear-button" @click="selectedIds = []">Limpar</button>
      </div>

      <p v-if="error" class="backup-manager-error" role="alert">{{ error }}</p>
      <p v-if="loading" class="backup-manager-loading">Carregando favoritos…</p>

      <section v-else-if="filteredFiles.length" class="favorites-files" :class="{ 'favorites-files-grid': viewMode === 'grid' }" aria-label="Arquivos favoritos">
        <div v-if="viewMode === 'list'" class="files-heading favorites-heading">
          <span>Nome</span>
          <span>Tamanho</span>
          <span>Modificado</span>
          <span />
        </div>
        <article v-for="file in filteredFiles" :key="file.id" class="favorites-file-card" :class="{ 'favorites-grid-item': viewMode === 'grid', 'is-selected': selectedIds.includes(file.id) }">
          <input v-model="selectedIds" class="file-select-checkbox" type="checkbox" :value="file.id" :aria-label="`Selecionar ${file.name}`" />
          <span class="file-type" :class="`type-${fileCategory(file)}`">
            <IconSymbol :name="categoryIcon(fileCategory(file))" />
          </span>
          <span class="favorites-file-info">
            <strong>{{ file.name }}</strong>
            <small>{{ file.folder === '/' ? 'Meu armazenamento' : file.folder }}</small>
          </span>
          <span class="favorites-file-size">{{ formatSize(file.size) }}</span>
          <span class="favorites-file-date">{{ formatDate(file.modified) }}</span>
          <div class="favorites-file-actions">
            <button type="button" aria-label="Baixar arquivo" title="Baixar" @click="downloadFile(file)">
              <IconSymbol name="download" />
            </button>
            <button type="button" class="is-favorite" aria-label="Remover dos favoritos" title="Remover dos favoritos" @click="removeFavorite(file)">
              <IconSymbol name="star" />
            </button>
          </div>
        </article>
      </section>

      <section v-else class="favorites-empty">
        <span><IconSymbol name="star" /></span>
        <h2>Nenhum favorito encontrado</h2>
        <p>Adicione estrelas aos arquivos no dashboard para vê-los aqui.</p>
        <NuxtLink class="button button-primary" to="/dashboard">Ir para meus arquivos</NuxtLink>
      </section>
    </section>
  </main>
</template>
