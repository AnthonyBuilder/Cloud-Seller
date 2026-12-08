<script setup lang="ts">
const props = defineProps<{ readOnly?: boolean }>()
const emit = defineEmits<{ close: []; changed: [] }>()

type Entry = { key: string; name: string; folder: string; size: number; modified: string; etag: string }
type Group = { id: string; size: number; entries: Entry[] }

const { t } = useT()
const { headers } = useFileExtras()
const groups = ref<Group[]>([])
const selected = ref<string[]>([])
const loading = ref(true)
const removing = ref(false)
const error = ref('')

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value.toFixed(1)} ${units[unit]}`
}

const selectedEntries = computed(() => groups.value.flatMap(group => group.entries).filter(entry => selected.value.includes(entry.key)))
const reclaimable = computed(() => selectedEntries.value.reduce((total, entry) => total + entry.size, 0))
const potential = computed(() => groups.value.reduce((total, group) => total + group.size * (group.entries.length - 1), 0))

async function scan() {
  loading.value = true
  error.value = ''
  try {
    const result = await $fetch<{ files: Entry[] }>('/api/files/list', { headers: headers(), query: { all: 'true' } })
    const byHash = new Map<string, Entry[]>()
    for (const file of result.files) {
      // Os ETags de upload multiparte (com "-") não identificam o conteúdo, então ficam de fora.
      if (!file.size || !file.etag || file.etag.includes('-') || file.key.includes('/trash/')) continue
      const id = `${file.size}:${file.etag}`
      byHash.set(id, [...(byHash.get(id) || []), file])
    }
    groups.value = [...byHash.entries()]
      .filter(([, entries]) => entries.length > 1)
      .map(([id, entries]) => ({
        id,
        size: entries[0].size,
        entries: entries.sort((a, b) => a.modified.localeCompare(b.modified)),
      }))
      .sort((a, b) => b.size * b.entries.length - a.size * a.entries.length)
    // Sugestão: manter a cópia mais antiga e marcar as demais.
    selected.value = groups.value.flatMap(group => group.entries.slice(1).map(entry => entry.key))
  } catch {
    error.value = t('extra.dupes.failed')
  } finally {
    loading.value = false
  }
}

async function removeSelected() {
  if (!selectedEntries.value.length || props.readOnly) return
  if (!window.confirm(t('extra.dupes.confirm', { count: selectedEntries.value.length }))) return
  removing.value = true
  error.value = ''
  try {
    for (const entry of selectedEntries.value) {
      await $fetch('/api/files/delete', { method: 'DELETE', headers: headers(), body: { key: entry.key } })
    }
    emit('changed')
    await scan()
  } catch {
    error.value = t('extra.dupes.removeFailed')
    emit('changed')
  } finally {
    removing.value = false
  }
}

onMounted(scan)
</script>

<template>
  <div class="folder-modal-backdrop" role="presentation" @click.self="emit('close')">
    <div class="folder-modal duplicates-modal" role="dialog" aria-modal="true" tabindex="-1" @keydown.esc.stop="emit('close')">
      <span class="eyebrow">{{ t('extra.dupes.eyebrow') }}</span>
      <h2>{{ t('extra.dupes.title') }}</h2>
      <p v-if="loading">{{ t('extra.dupes.scanning') }}</p>
      <p v-else-if="!groups.length" class="share-success">{{ t('extra.dupes.none') }}</p>
      <template v-else>
        <p>{{ t('extra.dupes.summary', { groups: groups.length, size: formatSize(potential) }) }}</p>
        <div class="duplicate-groups">
          <section v-for="group in groups" :key="group.id" class="duplicate-group">
            <header>{{ formatSize(group.size) }} · {{ t('extra.dupes.copies', { count: group.entries.length }) }}</header>
            <label v-for="entry in group.entries" :key="entry.key">
              <input v-model="selected" type="checkbox" :value="entry.key" />
              <span><strong>{{ entry.name }}</strong><small>{{ entry.folder }}</small></span>
            </label>
          </section>
        </div>
      </template>
      <p v-if="error" class="share-error" role="alert">{{ error }}</p>
      <div class="folder-modal-actions">
        <button type="button" class="folder-button" @click="emit('close')">{{ t('dash.preview.close') }}</button>
        <button
          v-if="groups.length"
          type="button"
          class="upload-button"
          :disabled="readOnly || removing || !selectedEntries.length"
          @click="removeSelected"
        >{{ removing ? t('extra.dupes.removing') : t('extra.dupes.remove', { size: formatSize(reclaimable) }) }}</button>
      </div>
    </div>
  </div>
</template>
