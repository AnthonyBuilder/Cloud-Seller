<script setup lang="ts">
const props = defineProps<{ fileKey: string; fileName: string; readOnly?: boolean }>()
const emit = defineEmits<{ close: []; restored: [] }>()

type Version = { versionId: string; size: number; modified: string; current: boolean }

const { t, locale } = useT()
const { headers } = useFileExtras()
const versions = ref<Version[]>([])
const versioned = ref(true)
const loading = ref(true)
const restoring = ref('')
const error = ref('')

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value.toFixed(1)} ${units[unit]}`
}

function formatWhen(value: string) {
  return new Date(value).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'short' })
}

async function load() {
  try {
    const result = await $fetch<{ versions: Version[]; versioned: boolean }>('/api/files/versions', {
      headers: headers(),
      query: { key: props.fileKey },
    })
    versions.value = result.versions
    versioned.value = result.versioned
  } catch {
    error.value = t('extra.versions.failed')
  } finally {
    loading.value = false
  }
}

async function restore(version: Version) {
  restoring.value = version.versionId
  error.value = ''
  try {
    await $fetch('/api/files/versions/restore', {
      method: 'POST',
      headers: headers(),
      body: { key: props.fileKey, versionId: version.versionId },
    })
    emit('restored')
    await load()
  } catch {
    error.value = t('extra.versions.restoreFailed')
  } finally {
    restoring.value = ''
  }
}

onMounted(load)
</script>

<template>
  <div class="folder-modal-backdrop" role="presentation" @click.self="emit('close')">
    <div class="folder-modal" role="dialog" aria-modal="true" tabindex="-1" @keydown.esc.stop="emit('close')">
      <span class="eyebrow">{{ t('extra.versions.eyebrow') }}</span>
      <h2>{{ t('extra.versions.title') }}</h2>
      <p class="share-file-name">{{ fileName }}</p>
      <p v-if="loading">{{ t('extra.loading') }}</p>
      <p v-else-if="!versioned" class="share-warning">{{ t('extra.versions.disabled') }}</p>
      <ul v-else class="version-list">
        <li v-for="version in versions" :key="version.versionId">
          <span>
            <strong>{{ formatWhen(version.modified) }}</strong>
            <small>{{ formatSize(version.size) }}<template v-if="version.current"> · {{ t('extra.versions.current') }}</template></small>
          </span>
          <button
            v-if="!version.current"
            type="button"
            class="folder-button"
            :disabled="readOnly || Boolean(restoring)"
            @click="restore(version)"
          >{{ restoring === version.versionId ? t('extra.versions.restoring') : t('extra.versions.restore') }}</button>
        </li>
      </ul>
      <p v-if="error" class="share-error" role="alert">{{ error }}</p>
      <div class="folder-modal-actions">
        <button type="button" class="folder-button" @click="emit('close')">{{ t('dash.preview.close') }}</button>
      </div>
    </div>
  </div>
</template>
