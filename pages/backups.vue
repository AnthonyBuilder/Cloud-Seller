<script setup lang="ts">
import { animateFileItems, animateItemShift, captureItemPositions } from '~/utils/file-item-animation'
import { clearStoredSession, isJwtExpired, isUnauthorizedError } from '~/utils/session'

type DesktopBackup = {
  deviceId: string
  deviceName: string
  active: boolean
  folders: string[]
  lastBackupAt?: string
  lastError?: string
  nextBackupAt?: string
  filesBackedUp: number
  updatedAt: string
}

const { t } = useT()
const devices = ref<DesktopBackup[]>([])
const deviceList = ref<HTMLElement | null>(null)
const loading = ref(true)
const syncing = ref(false)
const error = ref('')
const deactivatingDeviceId = ref('')
const deactivateDialog = ref<HTMLDialogElement | null>(null)
const pendingDevice = ref<DesktopBackup | null>(null)
let hasLoadedDevices = false
let syncTimer: number | undefined

useHead({ title: 'Backups - Nuvora' })

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('cloud-seller-id-token')}` }
}

function formatDate(value?: string) {
  if (!value) return 'Ainda não realizado'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ainda não realizado'
  return date.toLocaleString('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })
}

const activeCount = computed(() => devices.value.filter(device => device.active).length)
const protectedFiles = computed(() => devices.value.reduce((total, device) => total + device.filesBackedUp, 0))
const lastBackup = computed(() => {
  const dates = devices.value
    .map(device => device.lastBackupAt)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => b.localeCompare(a))
  return formatDate(dates[0])
})

async function refreshBackups() {
  syncing.value = true
  error.value = ''
  try {
    const result = await $fetch<{ devices: DesktopBackup[] }>('/api/desktop/status', {
      headers: authHeaders(),
    })
    const existingIds = new Set(devices.value.map(device => device.deviceId))
    const enteringIds = hasLoadedDevices
      ? result.devices.filter(device => !existingIds.has(device.deviceId)).map(device => `device:${device.deviceId}`)
      : []
    devices.value = result.devices
    hasLoadedDevices = true
    if (enteringIds.length) {
      await nextTick()
      animateFileItems(deviceList.value, enteringIds, 'enter')
    }
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    const statusMessage = typeof caught === 'object' && caught && 'statusMessage' in caught
      ? String((caught as { statusMessage?: unknown }).statusMessage || '')
      : ''
    const message = typeof caught === 'object' && caught && 'message' in caught
      ? String((caught as { message?: unknown }).message || '')
      : ''
    error.value = statusMessage
      || message
      || 'Não foi possível sincronizar os computadores e backups.'
  } finally {
    loading.value = false
    syncing.value = false
  }
}

async function requestDeactivation(device: DesktopBackup) {
  if (device.active || deactivatingDeviceId.value || pendingDevice.value) return
  pendingDevice.value = device
  await nextTick()
  if (!pendingDevice.value) return
  try {
    if (!deactivateDialog.value) throw new Error('Deactivation dialog is unavailable')
    deactivateDialog.value.returnValue = ''
    deactivateDialog.value.showModal()
  } catch {
    pendingDevice.value = null
    error.value = t('dash.backup.confirmUnavailable')
  }
}

function finishDeactivation() {
  const pending = pendingDevice.value
  const confirmed = deactivateDialog.value?.returnValue === 'confirm'
  pendingDevice.value = null
  if (!pending || !confirmed) return

  const current = devices.value.find(device => device.deviceId === pending.deviceId)
  if (!current || current.active) {
    error.value = t('dash.backup.deactivateUnavailable')
    return
  }
  void deactivateDevice(current)
}

async function deactivateDevice(device: DesktopBackup) {
  deactivatingDeviceId.value = device.deviceId
  error.value = ''
  try {
    await $fetch('/api/desktop/status', {
      method: 'DELETE',
      headers: authHeaders(),
      body: { deviceId: device.deviceId },
    })
    const exit = animateFileItems(deviceList.value, [`device:${device.deviceId}`], 'leave')
    try {
      await exit.finished
      const previous = captureItemPositions(deviceList.value)
      devices.value = devices.value.filter(item => item.deviceId !== device.deviceId)
      await nextTick()
      animateItemShift(deviceList.value, previous)
    } finally {
      exit.cleanup()
    }
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    error.value = 'Não foi possível desativar este computador.'
  } finally {
    deactivatingDeviceId.value = ''
  }
}

onMounted(async () => {
  const idToken = localStorage.getItem('cloud-seller-id-token')
  if (!idToken || isJwtExpired(idToken)) {
    clearStoredSession()
    await navigateTo('/login?reauth=1')
    return
  }
  await refreshBackups()
  syncTimer = window.setInterval(() => {
    void refreshBackups()
  }, 30_000)
})

onUnmounted(() => {
  pendingDevice.value = null
  if (syncTimer !== undefined) window.clearInterval(syncTimer)
})
</script>

<template>
  <main class="dashboard-page">
    <aside class="dashboard-sidebar">
      <NuxtLink class="brand" to="/dashboard" aria-label="Voltar ao dashboard">
        <span class="brand-mark"><IconSymbol name="cloud-upload" /></span>
        <span>nuvora<span class="brand-dot">.</span></span>
      </NuxtLink>
      <nav class="dashboard-nav" aria-label="Navegação principal">
        <NuxtLink to="/dashboard"><IconSymbol name="grid" /> Arquivos</NuxtLink>
        <NuxtLink to="/dashboard?view=recent"><IconSymbol name="clock" /> Recentes</NuxtLink>
        <NuxtLink to="/dashboard?view=favorites"><IconSymbol name="star" /> Favoritos</NuxtLink>
        <NuxtLink to="/trash"><IconSymbol name="trash" /> Lixeira</NuxtLink>
        <NuxtLink to="/backups" class="active"><IconSymbol name="cloud-upload" /> Backups</NuxtLink>
        <NuxtLink to="/conta"><IconSymbol name="user" /> Minha conta</NuxtLink>
      </nav>
    </aside>

    <section class="dashboard-main backup-manager-page">
      <header class="dashboard-header">
        <div class="dashboard-heading-copy">
          <p>Proteção dos seus computadores</p>
          <h1>Meus backups</h1>
          <p class="dashboard-subtitle">Acompanhe pastas protegidas, sincronização e próxima execução.</p>
        </div>
        <div class="dashboard-header-tools">
          <LocaleSwitcher />
          <ThemeToggle />
          <button class="upload-button" type="button" :disabled="syncing" @click="refreshBackups">
            {{ syncing ? 'Sincronizando…' : 'Sincronizar' }}
          </button>
        </div>
      </header>

      <p v-if="error" class="backup-manager-error" role="alert">{{ error }}</p>
      <p v-if="loading" class="backup-manager-loading">Carregando backups…</p>

      <template v-else>
        <section class="backup-manager-overview" aria-label="Resumo dos backups">
          <article><span>Computadores ativos</span><strong>{{ activeCount }}</strong></article>
          <article><span>Arquivos protegidos</span><strong>{{ protectedFiles }}</strong></article>
          <article><span>Último backup</span><strong>{{ lastBackup }}</strong></article>
        </section>

        <section v-if="devices.length" ref="deviceList" class="backup-manager-list" aria-labelledby="backup-devices-title">
          <div class="backup-manager-list-heading">
            <div>
              <span class="eyebrow">DISPOSITIVOS</span>
              <h2 id="backup-devices-title">Computadores sincronizados</h2>
            </div>
            <span>{{ devices.length }} dispositivo{{ devices.length === 1 ? '' : 's' }}</span>
          </div>
          <article
            v-for="device in devices"
            :key="device.deviceId"
            :data-file-animation-key="`device:${device.deviceId}`"
            class="backup-manager-device"
          >
            <div class="backup-manager-device-heading">
              <span class="backup-status-dot" :class="{ active: device.active }"></span>
              <div>
                <strong>{{ device.deviceName }}</strong>
                <small>{{ device.active ? 'Proteção ativa' : 'Proteção inativa' }}</small>
              </div>
              <span class="backup-manager-status" :class="{ active: device.active }">
                {{ device.active ? 'Ativo' : 'Inativo' }}
              </span>
              <button
                v-if="!device.active"
                class="backup-device-deactivate"
                type="button"
                :disabled="Boolean(deactivatingDeviceId)"
                @click="requestDeactivation(device)"
              >
                {{ deactivatingDeviceId === device.deviceId ? 'Desativando…' : 'Desativar' }}
              </button>
            </div>
            <dl>
              <div><dt>Último backup</dt><dd>{{ formatDate(device.lastBackupAt) }}</dd></div>
              <div><dt>Próximo agendamento</dt><dd>{{ formatDate(device.nextBackupAt) }}</dd></div>
              <div><dt>Arquivos protegidos</dt><dd>{{ device.filesBackedUp }}</dd></div>
            </dl>
            <div class="backup-manager-folders">
              <span>Pastas protegidas</span>
              <ul v-if="device.folders.length">
                <li v-for="folder in device.folders" :key="folder">{{ folder }}</li>
              </ul>
              <p v-else>Nenhuma pasta selecionada.</p>
            </div>
            <p v-if="device.lastError" class="backup-status-error">{{ device.lastError }}</p>
          </article>
        </section>

        <section v-else class="backup-manager-empty">
          <span><IconSymbol name="cloud-upload" /></span>
          <h2>Configure seu primeiro backup</h2>
          <p>Instale o aplicativo de backup, conecte sua conta e selecione as pastas que deseja proteger.</p>
          <NuxtLink class="button button-primary" to="/backup">Baixar aplicativo</NuxtLink>
        </section>
      </template>
    </section>

    <dialog
      ref="deactivateDialog"
      class="folder-modal backup-confirmation"
      aria-labelledby="backup-deactivate-title"
      aria-describedby="backup-deactivate-message"
      @close="finishDeactivation"
    >
      <h2 id="backup-deactivate-title">{{ t('dash.backup.deactivateTitle') }}</h2>
      <p id="backup-deactivate-message">{{ t('dash.backup.deactivateConfirm', { name: pendingDevice?.deviceName || '' }) }}</p>
      <div class="folder-modal-actions">
        <button type="button" class="folder-button" autofocus @click="deactivateDialog?.close()">{{ t('dash.modal.cancel') }}</button>
        <button type="button" class="upload-button" @click="deactivateDialog?.close('confirm')">{{ t('dash.backup.deactivateAction') }}</button>
      </div>
    </dialog>
  </main>
</template>
