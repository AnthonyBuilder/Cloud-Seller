<script setup lang="ts">
import type { TagDef } from '~/composables/useFileExtras'

const props = defineProps<{ fileKey: string; fileName: string }>()
const emit = defineEmits<{ close: [] }>()

const { t } = useT()
const { tagDefs, tags, saveTags } = useFileExtras()
const PALETTE = ['#2f6bff', '#16a34a', '#f59e0b', '#ef4444', '#a855f7', '#0ea5e9', '#ec4899', '#64748b']
const newName = ref('')
const newColor = ref(PALETTE[0])
const saving = ref(false)
const error = ref('')

const selected = computed(() => new Set(tags.value[props.fileKey] || []))

async function persist(defs: TagDef[], map: Record<string, string[]>) {
  saving.value = true
  error.value = ''
  try {
    await saveTags(defs, map)
  } catch {
    error.value = t('extra.tags.failed')
  } finally {
    saving.value = false
  }
}

function toggle(id: string) {
  const next = new Set(selected.value)
  if (!next.delete(id)) next.add(id)
  return persist(tagDefs.value, { ...tags.value, [props.fileKey]: [...next] })
}

async function createTag() {
  const name = newName.value.trim()
  if (!name || tagDefs.value.some(tag => tag.name.toLowerCase() === name.toLowerCase())) return
  const tag: TagDef = { id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, color: newColor.value }
  newName.value = ''
  await persist([...tagDefs.value, tag], { ...tags.value, [props.fileKey]: [...selected.value, tag.id] })
}

function removeTag(id: string) {
  const map = Object.fromEntries(Object.entries(tags.value).map(([key, ids]) => [key, ids.filter(item => item !== id)]))
  return persist(tagDefs.value.filter(tag => tag.id !== id), map)
}
</script>

<template>
  <div class="folder-modal-backdrop" role="presentation" @click.self="emit('close')">
    <form class="folder-modal" role="dialog" aria-modal="true" @submit.prevent="createTag" @keydown.esc.stop="emit('close')">
      <span class="eyebrow">{{ t('extra.tags.eyebrow') }}</span>
      <h2>{{ t('extra.tags.title') }}</h2>
      <p class="share-file-name">{{ fileName }}</p>
      <div class="tag-picker">
        <p v-if="!tagDefs.length" class="tag-empty">{{ t('extra.tags.none') }}</p>
        <span v-for="tag in tagDefs" :key="tag.id" class="tag-option">
          <button
            type="button"
            class="tag-chip"
            :class="{ selected: selected.has(tag.id) }"
            :style="{ '--tag-color': tag.color }"
            :aria-pressed="selected.has(tag.id)"
            :disabled="saving"
            @click="toggle(tag.id)"
          >{{ tag.name }}</button>
          <button type="button" class="tag-remove" :aria-label="t('extra.tags.delete', { name: tag.name })" :disabled="saving" @click="removeTag(tag.id)">×</button>
        </span>
      </div>
      <label class="modal-field">
        <span>{{ t('extra.tags.new') }}</span>
        <input v-model="newName" type="text" maxlength="30" :placeholder="t('extra.tags.placeholder')" />
      </label>
      <div class="tag-colors" role="radiogroup" :aria-label="t('extra.tags.color')">
        <button
          v-for="color in PALETTE"
          :key="color"
          type="button"
          role="radio"
          class="tag-color"
          :class="{ selected: newColor === color }"
          :aria-checked="newColor === color"
          :aria-label="color"
          :style="{ background: color }"
          @click="newColor = color"
        />
      </div>
      <p v-if="error" class="share-error" role="alert">{{ error }}</p>
      <div class="folder-modal-actions">
        <button type="button" class="folder-button" @click="emit('close')">{{ t('dash.preview.close') }}</button>
        <button type="submit" class="upload-button" :disabled="saving || !newName.trim()">{{ t('extra.tags.create') }}</button>
      </div>
    </form>
  </div>
</template>
