<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'
import { animateFileItems } from '~/utils/file-item-animation'
import { formatSize as formatByteSize } from '~/utils/format-size'
import { clearStoredSession, isJwtExpired, isUnauthorizedError } from '~/utils/session'

const { t, tp, locale } = useT()

useHead({ title: computed(() => t('dash.trash.title')) })

type TrashItem = {
  key: string
  name: string
  path: string
  size: number
  deletedAt: string
  expiresAt: string
}

const items = ref<TrashItem[]>([])
const retentionDays = ref(30)
const totalBytes = ref(0)
const selected = ref<string[]>([])
const trashList = ref<HTMLElement | null>(null)
const loading = ref(true)
const working = ref(false)
const error = ref('')
const notice = ref('')

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('cloud-seller-id-token')}` }
}

function handleError(caught: unknown, fallback: string) {
  if (isUnauthorizedError(caught)) {
    clearStoredSession()
    void navigateTo('/login?reauth=1')
    return
  }
  const message = getAuthError(caught, fallback, t).message
  error.value = message === 'Nenhum item selecionado' ? t('dash.server.noneSelected') : message
}

function formatSize(bytes: number) {
  return formatByteSize(bytes, locale.value)
}

function formatDate(value: string) {
  return new Date(value).toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'short' })
}

function daysLeft(value: string) {
  const days = Math.ceil((new Date(value).getTime() - Date.now()) / 86_400_000)
  return days <= 0 ? t('dash.trash.today') : tp('dash.trash.days', days)
}

const allSelected = computed(() => items.value.length > 0 && selected.value.length === items.value.length)

function toggleAll() {
  selected.value = allSelected.value ? [] : items.value.map(item => item.key)
}

async function load() {
  loading.value = true
  try {
    const result = await $fetch<{ retentionDays: number; totalBytes: number; items: TrashItem[] }>('/api/trash/list', {
      headers: authHeaders(),
    })
    items.value = result.items
    retentionDays.value = result.retentionDays
    totalBytes.value = result.totalBytes
    selected.value = selected.value.filter(key => result.items.some(item => item.key === key))
  } catch (caught) {
    handleError(caught, t('dash.trash.loadFail'))
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  const idToken = localStorage.getItem('cloud-seller-id-token')
  if (!idToken || isJwtExpired(idToken)) {
    clearStoredSession()
    await navigateTo('/login?reauth=1')
    return
  }
  await load()
})

async function run(route: 'restore' | 'remove', body: { keys?: string[]; all?: boolean }, message: (count: number) => string) {
  error.value = ''
  notice.value = ''
  working.value = true
  try {
    const result = await $fetch<{ restored?: number; removed?: number }>(`/api/trash/${route}`, {
      method: 'POST',
      headers: authHeaders(),
      body,
    })
    notice.value = message(result.restored ?? result.removed ?? 0)
    const changedCount = result.restored ?? result.removed ?? 0
    const affectedKeys = body.all ? items.value.map(item => item.key) : body.keys || []
    const exit = changedCount
      ? animateFileItems(trashList.value, affectedKeys.map(key => `trash:${key}`), 'leave')
      : undefined
    try {
      await exit?.finished
      await load()
    } finally {
      exit?.cleanup()
    }
  } catch (caught) {
    handleError(caught, t('dash.trash.actionFail'))
  } finally {
    working.value = false
  }
}

function restoreSelected() {
  if (!selected.value.length) return
  void run('restore', { keys: selected.value }, count => tp('dash.trash.restored', count))
}

function removeSelected() {
  if (!selected.value.length) return
  if (!window.confirm(tp('dash.trash.confirmRemove', selected.value.length))) return
  void run('remove', { keys: selected.value }, count => tp('dash.trash.removed', count))
}

function restoreAll() {
  void run('restore', { all: true }, count => tp('dash.trash.restored', count))
}

function emptyTrash() {
  if (!window.confirm(t('dash.trash.confirmEmpty'))) return
  void run('remove', { all: true }, count => tp('dash.trash.emptied', count))
}
</script>

<template>
  <main class="trash-page page-wrap">
    <LocaleSwitcher class="locale-switcher-floating" />
    <ThemeToggle class="theme-toggle-floating" />
    <NuxtLink class="brand" to="/dashboard" :aria-label="t('dash.trash.brandAria')">
      <span class="brand-mark" aria-hidden="true"><IconSymbol name="cloud-upload" /></span>
      <span>nuvora<span class="brand-dot">.</span></span>
    </NuxtLink>

    <header class="trash-header">
      <div>
        <span class="eyebrow">{{ t('dash.trash.eyebrow') }}</span>
        <h1>{{ t('dash.trash.heading') }}</h1>
        <p>
          {{ tp('dash.trash.intro', retentionDays, { size: formatSize(totalBytes) }) }}
        </p>
      </div>
      <NuxtLink class="button button-outline button-small" to="/dashboard">{{ t('dash.trash.back') }}</NuxtLink>
    </header>

    <p v-if="notice" class="auth-success" role="status">{{ notice }}</p>
    <p v-if="error" class="auth-error" role="alert">{{ error }}</p>
    <p v-if="loading" class="subscription-loading">{{ t('dash.trash.loading') }}</p>

    <template v-else>
      <p v-if="!items.length" class="trash-empty">{{ t('dash.trash.empty') }}</p>

      <template v-else>
        <div class="trash-actions">
          <button class="button button-outline button-small trash-select-mobile" type="button" :disabled="working" :aria-pressed="allSelected" @click="toggleAll">{{ allSelected ? t('dash.select.none') : t('dash.trash.selectAll') }}</button>
          <button class="button button-primary button-small" type="button" :disabled="working || !selected.length" @click="restoreSelected">{{ t('dash.trash.restoreSelected') }}</button>
          <button class="button button-outline button-small" type="button" :disabled="working || !selected.length" @click="removeSelected">{{ t('dash.trash.removeSelected') }}</button>
          <button class="button button-outline button-small" type="button" :disabled="working" @click="restoreAll">{{ t('dash.trash.restoreAll') }}</button>
          <button class="button button-outline button-small" type="button" :disabled="working" @click="emptyTrash">{{ t('dash.trash.emptyAction') }}</button>
        </div>

        <div ref="trashList" class="trash-table-wrap">
          <table class="trash-table">
            <thead>
              <tr>
                <th scope="col"><input type="checkbox" :checked="allSelected" :aria-label="t('dash.trash.selectAll')" @change="toggleAll" /></th>
                <th scope="col">{{ t('dash.trash.col.file') }}</th>
                <th scope="col">{{ t('dash.trash.col.origin') }}</th>
                <th scope="col">{{ t('dash.trash.col.size') }}</th>
                <th scope="col">{{ t('dash.trash.col.deleted') }}</th>
                <th scope="col">{{ t('dash.trash.col.expires') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in items"
                :key="item.key"
                :data-file-animation-key="`trash:${item.key}`"
              >
                <td :data-label="t('dash.trash.select', { name: item.name })"><input v-model="selected" type="checkbox" :value="item.key" :aria-label="t('dash.trash.select', { name: item.name })" /></td>
                <td class="trash-name">{{ item.name }}</td>
                <td class="trash-path" :data-label="t('dash.trash.col.origin')">{{ item.path }}</td>
                <td :data-label="t('dash.trash.col.size')">{{ formatSize(item.size) }}</td>
                <td :data-label="t('dash.trash.col.deleted')">{{ formatDate(item.deletedAt) }}</td>
                <td :data-label="t('dash.trash.col.expires')">{{ daysLeft(item.expiresAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>
  </main>
</template>
