<script setup lang="ts">
import { isLocale } from '~/utils/locale'

const { locale, setLocale, locales } = useLocale()
const { t } = useT()

function onChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (isLocale(value)) setLocale(value)
}
</script>

<template>
  <label class="locale-switcher">
    <svg class="icon-symbol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9S14.6 18.4 12 21c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3Z" />
    </svg>
    <span class="sr-only">{{ t('common.language') }}</span>
    <select :value="locale" :aria-label="t('common.language')" @change="onChange">
      <option v-for="item in locales" :key="item.code" :value="item.code" :title="item.label">{{ item.short }}</option>
    </select>
  </label>
</template>
