<script setup lang="ts">
const emit = defineEmits<{ close: []; changed: [] }>()

const { t } = useT()
const { vault, authenticateVault, lockVault } = useFileExtras()
const password = ref('')
const confirmation = ref('')
const busy = ref(false)
const error = ref('')

const setupMode = computed(() => !vault.value.configured)

async function submit() {
  error.value = ''
  if (setupMode.value && password.value !== confirmation.value) {
    error.value = t('extra.vault.mismatch')
    return
  }
  busy.value = true
  try {
    await authenticateVault(setupMode.value ? 'setup' : 'unlock', password.value)
    password.value = confirmation.value = ''
    emit('changed')
  } catch (caught) {
    const status = (caught as { statusCode?: number })?.statusCode
    error.value = status === 401 ? t('extra.vault.wrong') : status === 429 ? t('extra.vault.tooMany') : t('extra.vault.failed')
  } finally {
    busy.value = false
  }
}

async function lock() {
  await lockVault()
  emit('changed')
  emit('close')
}
</script>

<template>
  <div class="folder-modal-backdrop" role="presentation" @click.self="emit('close')">
    <form class="folder-modal" role="dialog" aria-modal="true" @submit.prevent="submit" @keydown.esc.stop="emit('close')">
      <span class="eyebrow">{{ t('extra.vault.eyebrow') }}</span>
      <h2>{{ t('extra.vault.title') }}</h2>
      <template v-if="vault.unlocked">
        <p class="share-success">{{ t('extra.vault.unlocked', { count: vault.keys.length }) }}</p>
        <p>{{ t('extra.vault.help') }}</p>
        <div class="folder-modal-actions">
          <button type="button" class="folder-button" @click="emit('close')">{{ t('dash.preview.close') }}</button>
          <button type="button" class="upload-button" @click="lock">{{ t('extra.vault.lock') }}</button>
        </div>
      </template>
      <template v-else>
        <p>{{ setupMode ? t('extra.vault.setupText') : t('extra.vault.unlockText') }}</p>
        <label class="modal-field">
          <span>{{ t('extra.vault.password') }}</span>
          <input v-model="password" type="password" autocomplete="off" minlength="8" maxlength="128" required autofocus />
        </label>
        <label v-if="setupMode" class="modal-field">
          <span>{{ t('extra.vault.confirm') }}</span>
          <input v-model="confirmation" type="password" autocomplete="off" minlength="8" maxlength="128" required />
        </label>
        <p v-if="setupMode" class="share-warning">{{ t('extra.vault.noRecovery') }}</p>
        <p v-if="error" class="share-error" role="alert">{{ error }}</p>
        <div class="folder-modal-actions">
          <button type="button" class="folder-button" @click="emit('close')">{{ t('dash.modal.cancel') }}</button>
          <button type="submit" class="upload-button" :disabled="busy">{{ setupMode ? t('extra.vault.create') : t('extra.vault.unlock') }}</button>
        </div>
      </template>
    </form>
  </div>
</template>
