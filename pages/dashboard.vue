<script setup lang="ts">
import { getAuthError } from '~/utils/auth-errors'
import { animateFileItems, animateItemShift, captureItemPositions } from '~/utils/file-item-animation'
import { formatSize as formatByteSize } from '~/utils/format-size'
import type { ShareDuration } from '~/utils/file-sharing'
import { FILE_CATEGORIES, getFileCategory, type FileCategory } from '~/utils/file-types'
import { clearStoredSession, isUnauthorizedError, isJwtExpired } from '~/utils/session'

const { t, tp, locale } = useT()

useHead({ title: computed(() => t('dash.title')) })

// Mensagens em português do servidor (relocate/trash) -> chave de tradução; demais usam getAuthError.
const SERVER_MESSAGE_KEYS: Record<string, string> = {
  'A pasta de destino não existe': 'dash.server.destMissing',
  'Informe um nome válido': 'dash.server.invalidName',
  'Tipo de item inválido': 'dash.server.invalidKind',
  'Arquivo inválido ou fora da sua conta': 'dash.server.invalidFile',
  'O arquivo já está nessa pasta com esse nome': 'dash.server.sameLocation',
  'Já existe um arquivo com esse nome no destino': 'dash.server.fileExists',
  'A pasta raiz não pode ser movida ou renomeada': 'dash.server.rootFolder',
  'Uma pasta não pode ser movida para dentro dela mesma': 'dash.server.intoSelf',
  'Já existe uma pasta com esse nome no destino': 'dash.server.folderExists',
  'A pasta não existe ou está vazia': 'dash.server.folderMissing',
  'A pasta foi copiada, mas alguns arquivos originais não foram removidos; atualize a lista antes de continuar': 'dash.server.partialCopy',
}

function serverError(caught: unknown, fallback: string) {
  const message = getAuthError(caught, fallback, t).message
  const key = SERVER_MESSAGE_KEYS[message]
  return key ? t(key) : message
}

function categoryLabel(category: FileCategory) {
  return t(`dash.category.${category}`)
}

type DashboardCollection = 'all' | 'recent' | 'favorites'
type SortOption = 'modified-desc' | 'modified-asc' | 'name-asc' | 'name-desc' | 'size-asc' | 'size-desc'
type UserSession = { name: string; email: string }
type StorageSummary = {
  subscription: {
    name: string
    storage: string
    quotaBytes: number
    status: 'active' | 'trial' | 'expired' | 'incomplete' | 'past_due' | 'paused' | 'canceled'
    trialEndsAt?: number
  } | null
  usedBytes: number
  trashBytes: number
  usageByCategory: Record<FileCategory, { bytes: number; count: number }>
  largestFiles: Array<{ key: string; name: string; folder: string; size: number }>
}
type CloudFile = {
  id: string
  name: string
  folder: string
  size: number
  modified: number
  mime: string
  blob?: Blob
}
type CloudFolder = {
  path: string
  name: string
  parent: string
  size?: number
  modified?: number
}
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
type UploadProgress = {
  totalFiles: number
  completedFiles: number
  totalBytes: number
  processedBytes: number
  currentName: string
  currentLoaded: number
  currentTotal: number
}
type ManagementTarget = {
  kind: 'file' | 'folder'
  source: string
  name: string
  parentFolder: string
}

const DB_NAME = 'cloud-seller-files'
const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000
const FILE_DRAG_TYPE = 'application/x-cloud-seller-file'
const route = useRoute()
const session = ref<UserSession | null>(null)
const files = ref<CloudFile[]>([])
const folders = ref<CloudFolder[]>([])
const currentFolder = ref('/')
const search = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const uploadButton = ref<HTMLButtonElement | null>(null)
const fileList = ref<HTMLElement | null>(null)
const uploadMessage = ref('')
const isUploading = ref(false)
const uploadProgress = ref<UploadProgress | null>(null)
const currentFilePercent = computed(() => {
  const progress = uploadProgress.value
  return progress?.currentTotal
    ? Math.min(100, Math.round(progress.currentLoaded / progress.currentTotal * 100))
    : 0
})
const totalUploadPercent = computed(() => {
  const progress = uploadProgress.value
  if (!progress) return 0
  return progress.totalBytes
    ? Math.min(100, Math.round((progress.processedBytes + progress.currentLoaded) / progress.totalBytes * 100))
    : Math.round((progress.completedFiles + currentFilePercent.value / 100) / progress.totalFiles * 100)
})
const isDraggingFiles = ref(false)
const showFolderModal = ref(false)
const newFolderName = ref('')
const awsMode = ref(true)
const storageSummary = ref<StorageSummary | null>(null)
const desktopBackups = ref<DesktopBackup[]>([])
const activeBackupCount = computed(() => desktopBackups.value.filter(device => device.active).length)
const protectedFileCount = computed(() => desktopBackups.value.reduce((total, device) => total + device.filesBackedUp, 0))
const latestDesktopBackup = computed(() => {
  const dates = desktopBackups.value
    .map(device => device.lastBackupAt)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => b.localeCompare(a))
  return dates[0] ? formatDesktopDate(dates[0]) : t('dash.backup.never')
})
const previewFileItem = ref<CloudFile | null>(null)
const previewUrl = ref('')
const previewContentType = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const currentCollection = ref<DashboardCollection>(
  route.query.view === 'recent' || route.query.view === 'favorites' ? route.query.view : 'all',
)
const viewMode = ref<'list' | 'grid'>('list')
const sortOption = ref<SortOption>('modified-desc')
const typeFilter = ref<FileCategory | 'all'>('all')
const showOrganizationControls = ref(false)
const favoriteFileIds = ref<string[]>([])
const selectedFileIds = ref<string[]>([])
const draggedFileIds = ref<string[]>([])
const dropTargetFolder = ref<string | null>(null)
const movingDroppedFiles = ref(false)
const bulkActionRunning = ref(false)
const bulkProgress = ref('')
const trashDialog = ref<HTMLDialogElement | null>(null)
const trashConfirmation = ref<{ message: string; resolve: (confirmed: boolean) => void } | null>(null)
const managementTarget = ref<ManagementTarget | null>(null)
const managementMode = ref<'rename' | 'move'>('rename')
const managementName = ref('')
const destinationFolder = ref('/')
const managingItem = ref(false)
const readOnlyStorage = computed(() => storageSummary.value?.subscription?.status === 'expired')
const shareFileItem = ref<CloudFile | null>(null)
const shareDuration = ref<ShareDuration>(86400)
const shareUrl = ref('')
const shareError = ref('')
const shareCopied = ref(false)
const shareLoading = ref(false)
const shareMaxDownloads = ref(0)
const extras = useFileExtras()
const showVault = ref(false)
const showDuplicates = ref(false)
const tagsFile = ref<CloudFile | null>(null)
const versionsFile = ref<CloudFile | null>(null)
const tagFilter = ref('')
const vaultKeySet = computed(() => new Set(extras.vault.value.keys))
const tagById = computed(() => new Map(extras.tagDefs.value.map(tag => [tag.id, tag])))

function fileTags(file: CloudFile) {
  return (extras.tags.value[file.id] || []).flatMap(id => tagById.value.get(id) ?? [])
}
let db: IDBDatabase | null = null
let trialExpiryTimer: number | undefined
let desktopBackupSyncTimer: number | undefined

function authHeaders() {
  return extras.headers()
}

function favoriteStorageKey() {
  const identity = session.value?.email.trim().toLowerCase() || 'unknown'
  return `cloud-seller-favorites:${identity}`
}

function loadFavorites() {
  const stored = localStorage.getItem(favoriteStorageKey())
  if (!stored) {
    favoriteFileIds.value = []
    return
  }

  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(id => typeof id === 'string')) {
      throw new Error('Invalid favorites data')
    }
    favoriteFileIds.value = parsed
  } catch (caught) {
    console.error('Could not read saved favorites', caught)
    favoriteFileIds.value = []
    uploadMessage.value = t('dash.msg.favoritesLoad')
  }
}

function isFavorite(file: CloudFile) {
  return favoriteFileIds.value.includes(file.id)
}

function saveFavorites(next: string[]) {
  try {
    localStorage.setItem(favoriteStorageKey(), JSON.stringify(next))
    favoriteFileIds.value = next
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.msg.favoritesSave'))
  }
}

function toggleFavorite(file: CloudFile) {
  const next = isFavorite(file)
    ? favoriteFileIds.value.filter(id => id !== file.id)
    : [...favoriteFileIds.value, file.id]
  saveFavorites(next)
}

function remapFavoritePrefix(oldPrefix: string, newPrefix: string) {
  const next = favoriteFileIds.value.map(id => id.startsWith(oldPrefix) ? `${newPrefix}${id.slice(oldPrefix.length)}` : id)
  saveFavorites(next)
}

function toggleFileSelection(file: CloudFile) {
  selectedFileIds.value = selectedFileIds.value.includes(file.id)
    ? selectedFileIds.value.filter(id => id !== file.id)
    : [...selectedFileIds.value, file.id]
}

function toggleAllVisibleFiles() {
  const visibleIds = new Set(currentFiles.value.map(file => file.id))
  selectedFileIds.value = allVisibleFilesSelected.value
    ? selectedFileIds.value.filter(id => !visibleIds.has(id))
    : [...new Set([...selectedFileIds.value, ...visibleIds])]
}

function clearSelection() {
  selectedFileIds.value = []
}

async function setDashboardCollection(collection: DashboardCollection) {
  currentCollection.value = collection
  currentFolder.value = '/'
  search.value = ''
  clearSelection()
  await navigateTo({
    path: '/dashboard',
    query: collection === 'all' ? {} : { view: collection },
  })
  try {
    await refreshStorage()
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.msg.viewLoad'))
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains('folders')) {
        database.createObjectStore('folders', { keyPath: 'path' })
      }
      if (!database.objectStoreNames.contains('files')) {
        database.createObjectStore('files', { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function getAll<T>(storeName: 'folders' | 'files'): Promise<T[]> {
  if (!db) return []
  return new Promise((resolve, reject) => {
    const request = db!.transaction(storeName, 'readonly').objectStore(storeName).getAll()
    request.onsuccess = () => resolve(request.result as T[])
    request.onerror = () => reject(request.error)
  })
}

async function saveRecord(storeName: 'folders' | 'files', value: CloudFolder | CloudFile) {
  if (!db) return
  await new Promise<void>((resolve, reject) => {
    const request = db!.transaction(storeName, 'readwrite').objectStore(storeName).put(value)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

async function deleteRecord(storeName: 'folders' | 'files', key: string) {
  if (!db) return
  await new Promise<void>((resolve, reject) => {
    const request = db!.transaction(storeName, 'readwrite').objectStore(storeName).delete(key)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

async function refreshStorage() {
  if (awsMode.value) {
    const result = await $fetch<{
      folder: string
      folders: { name: string; path: string; size: number; modified: string }[]
      files: { key: string; name: string; size: number; modified: string; folder?: string }[]
    }>('/api/files/list', {
      headers: authHeaders(),
      query: {
        folder: currentFolder.value,
        all: currentCollection.value === 'all' ? undefined : 'true',
      },
    })
    folders.value = result.folders.map(folder => ({
      path: folder.path,
      name: folder.name,
      parent: currentFolder.value,
      size: folder.size,
      modified: folder.modified ? new Date(folder.modified).getTime() : undefined,
    }))
    files.value = result.files.map(file => ({
      id: file.key,
      name: file.name,
      folder: file.folder || currentFolder.value,
      size: file.size,
      modified: file.modified ? new Date(file.modified).getTime() : Date.now(),
      mime: guessMime(file.name),
      blob: undefined,
    }))
    return
  }
  const localFolders = await getAll<CloudFolder>('folders')
  const localFiles = await getAll<CloudFile>('files')
  folders.value = localFolders.map(folder => {
    const descendants = localFiles.filter(file => file.folder.startsWith(folder.path))
    const latestFile = descendants.reduce((latest, file) => Math.max(latest, file.modified), 0)
    const latestFolder = localFolders.reduce((latest, item) =>
      item.path.startsWith(folder.path) ? Math.max(latest, item.modified ?? 0) : latest, 0)
    return {
      ...folder,
      size: descendants.reduce((total, file) => total + file.size, 0),
      modified: Math.max(latestFile, latestFolder) || undefined,
    }
  })
  files.value = localFiles
}

async function refreshStorageWithAnimation(leaving: string[] = [], entering: string[] = []) {
  const exit = animateFileItems(fileList.value, leaving, 'leave')
  try {
    await exit.finished
    const previous = captureItemPositions(fileList.value)
    await refreshStorage()
    await nextTick()
    animateItemShift(fileList.value, previous)
    animateFileItems(fileList.value, entering, 'enter')
  } finally {
    exit.cleanup()
  }
}

async function refreshSubscription() {
  const summary = await $fetch<StorageSummary>('/api/subscription', {
    headers: authHeaders(),
  })
  storageSummary.value = summary
  if (trialExpiryTimer !== undefined) window.clearTimeout(trialExpiryTimer)

  const trialEndsAt = summary.subscription?.status === 'trial'
    ? summary.subscription.trialEndsAt
    : undefined
  if (trialEndsAt) {
    trialExpiryTimer = window.setTimeout(() => {
      if (storageSummary.value?.subscription?.status === 'trial') {
        storageSummary.value.subscription.status = 'expired'
      }
    }, Math.max(trialEndsAt - Date.now(), 0) + 50)
  }
}

async function refreshDesktopBackups() {
  try {
    const result = await $fetch<{ devices: DesktopBackup[] }>('/api/desktop/status', {
      headers: authHeaders(),
    })
    desktopBackups.value = result.devices
  } catch (caught) {
    console.error('Could not load desktop backup status', caught)
  }
}

function guessMime(name: string) {
  const extension = name.split('.').pop()?.toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(extension || '')) return `image/${extension === 'jpg' ? 'jpeg' : extension}`
  if (extension === 'mp3') return 'audio/mpeg'
  if (extension === 'm4a') return 'audio/mp4'
  if (['oga', 'ogg'].includes(extension || '')) return 'audio/ogg'
  if (extension === 'wav') return 'audio/wav'
  if (extension === 'pdf') return 'application/pdf'
  if (extension === 'csv') return 'text/csv'
  if (extension === 'txt') return 'text/plain'
  if (['xlsx', 'xls'].includes(extension || '')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  return 'application/octet-stream'
}

function supportsPreview(file: CloudFile) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'txt', 'csv', 'm4a', 'mp3', 'oga', 'ogg', 'wav'].includes(extension || '')
}

function normalizePath(path: string) {
  return path === '/' ? '/' : `/${path.replace(/^\/+|\/+$/g, '')}/`
}

const currentFolders = computed(() => {
  if (currentCollection.value !== 'all') return []
  const term = search.value.trim().toLowerCase()
  return folders.value
    .filter(folder => folder.parent === currentFolder.value)
    .filter(folder => !term || folder.name.toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name))
})

const currentFiles = computed(() => {
  const term = search.value.trim().toLowerCase()
  const recentAfter = Date.now() - RECENT_WINDOW_MS
  return files.value
    .filter(file => currentCollection.value !== 'all' || file.folder === currentFolder.value)
    .filter(file => !term || file.name.toLowerCase().includes(term))
    .filter(file => typeFilter.value === 'all' || getFileCategory(file.name) === typeFilter.value)
    .filter(file => currentCollection.value !== 'recent' || file.modified >= recentAfter)
    .filter(file => currentCollection.value !== 'favorites' || favoriteFileIds.value.includes(file.id))
    .filter(file => !tagFilter.value || (extras.tags.value[file.id] || []).includes(tagFilter.value))
    .sort((a, b) => {
      const [sortKey, sortDirection] = sortOption.value.split('-')
      const comparison = sortKey === 'name'
        ? a.name.localeCompare(b.name)
        : sortKey === 'size'
          ? a.size - b.size
          : a.modified - b.modified
      return sortDirection === 'asc' ? comparison : -comparison
    })
})

const itemCount = computed(() => currentFolders.value.length + currentFiles.value.length)

const searchOpen = ref(false)
const searchActive = ref(0)
type SearchResult =
  | { kind: 'file'; key: string; name: string; location: string; file: CloudFile }
  | { kind: 'folder'; key: string; name: string; location: string; folder: CloudFolder }

const searchResults = computed<SearchResult[]>(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return []
  const folderResults: SearchResult[] = folders.value
    .filter(folder => folder.name.toLowerCase().includes(term))
    .map(folder => ({ kind: 'folder', key: `folder:${folder.path}`, name: folder.name, location: folder.parent, folder }))
  const fileResults: SearchResult[] = files.value
    .filter(file => file.name.toLowerCase().includes(term))
    .map(file => ({ kind: 'file', key: `file:${file.id}`, name: file.name, location: file.folder, file }))
  return [...folderResults, ...fileResults].slice(0, 8)
})

watch(search, () => {
  searchOpen.value = true
  searchActive.value = 0
})

function moveSearchActive(step: number) {
  const total = searchResults.value.length
  if (!total) return
  searchOpen.value = true
  searchActive.value = (searchActive.value + step + total) % total
}

async function pickSearchResult(result?: SearchResult) {
  if (!result) return
  searchOpen.value = false
  if (result.kind === 'folder') await openFolder(result.folder)
  else await openLargestFile(result.file)
}
const selectedFiles = computed(() => currentFiles.value.filter(file => selectedFileIds.value.includes(file.id)))
const allVisibleFilesSelected = computed(() =>
  currentFiles.value.length > 0 && currentFiles.value.every(file => selectedFileIds.value.includes(file.id)),
)
const categoryUsage = computed(() => FILE_CATEGORIES
  .map(category => ({
    category,
    label: categoryLabel(category),
    ...(storageSummary.value?.usageByCategory[category] || { bytes: 0, count: 0 }),
  }))
  .filter(category => category.count > 0)
  .sort((a, b) => b.bytes - a.bytes))
const totalFileCount = computed(() => categoryUsage.value.reduce((sum, item) => sum + item.count, 0))
const destinationFolders = computed(() => {
  const options = new Map<string, string>([['/', t('dash.root')]])
  if (currentFolder.value !== '/') {
    options.set(currentFolder.value, currentFolder.value.split('/').filter(Boolean).join(' / '))
  }
  for (const folder of folders.value) {
    options.set(folder.path, folder.path.split('/').filter(Boolean).join(' / '))
  }
  const target = managementTarget.value
  if (target?.parentFolder) {
    options.set(target.parentFolder, target.parentFolder === '/'
      ? t('dash.root')
      : target.parentFolder.split('/').filter(Boolean).join(' / '))
  }
  return Array.from(options, ([path, name]) => ({ path, name }))
    .filter(folder => target?.kind !== 'folder' || (folder.path !== target.source && !folder.path.startsWith(target.source)))
})
const storagePercent = computed(() => {
  const summary = storageSummary.value
  const quota = summary?.subscription?.quotaBytes || 0
  return summary && quota ? Math.min(100, (summary.usedBytes / quota) * 100) : 0
})
const formattedStoragePercent = computed(() => new Intl.NumberFormat(locale.value, {
  minimumFractionDigits: storagePercent.value > 0 && storagePercent.value < 1 ? 1 : 0,
  maximumFractionDigits: 1,
}).format(storagePercent.value))
const availableBytes = computed(() => {
  const summary = storageSummary.value
  return summary?.subscription ? Math.max(0, summary.subscription.quotaBytes - summary.usedBytes) : null
})
const uploadBlocked = computed(() => {
  const summary = storageSummary.value
  return !summary?.subscription
    || (summary.subscription.status !== 'active' && summary.subscription.status !== 'trial')
    || summary.usedBytes >= summary.subscription.quotaBytes
})
const subscriptionNeedsPlan = computed(() => {
  const status = storageSummary.value?.subscription?.status
  return !status || (status !== 'active' && status !== 'trial')
})

const breadcrumbs = computed(() => {
  if (currentFolder.value === '/') return [{ name: t('dash.root'), path: '/' }]
  const parts = currentFolder.value.split('/').filter(Boolean)
  const result = [{ name: t('dash.root'), path: '/' }]
  let path = '/'
  for (const part of parts) {
    path += `${part}/`
    result.push({ name: part, path })
  }
  return result
})

watch(() => route.query.view, (view) => {
  const collection: DashboardCollection = view === 'recent' || view === 'favorites' ? view : 'all'
  if (collection === currentCollection.value) return
  currentCollection.value = collection
  currentFolder.value = '/'
  search.value = ''
  clearSelection()
  void refreshStorage().catch((caught) => {
    uploadMessage.value = serverError(caught, t('dash.msg.viewLoad'))
  })
})

watch([search, typeFilter, sortOption], clearSelection)

onMounted(async () => {
  const stored = localStorage.getItem('cloud-seller-session')
  const idToken = localStorage.getItem('cloud-seller-id-token')
  if (!stored || !idToken || isJwtExpired(idToken)) {
    clearStoredSession()
    await navigateTo('/login?reauth=1')
    return
  }
  session.value = JSON.parse(stored) as UserSession
  loadFavorites()

  try {
    await refreshSubscription()
    await refreshDesktopBackups()
    desktopBackupSyncTimer = window.setInterval(() => {
      void refreshDesktopBackups()
    }, 30_000)
    if (!storageSummary.value?.subscription) {
      await navigateTo('/subscription')
      return
    }
    await refreshStorage()
    void extras.loadMeta().catch(() => {})
    const action = route.query.action
    if (action === 'upload' || action === 'new-folder') {
      const query = { ...route.query }
      delete query.action
      await navigateTo({ path: '/dashboard', query }, { replace: true })
      if (action === 'new-folder') {
        await createFolder()
      } else {
        uploadMessage.value = uploadBlocked.value ? t('dash.upload.blockedTitle') : t('dash.upload.chooseFiles')
        await nextTick()
        uploadButton.value?.focus()
      }
    }
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
      return
    }
    uploadMessage.value = t('dash.msg.storageLoad')
  }
})

async function reloadAfterExtras() {
  try {
    await refreshStorage()
    await extras.loadMeta()
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.msg.storageLoad'))
  }
}

async function toggleVaultFile(file: CloudFile) {
  if (!extras.vault.value.unlocked) {
    showVault.value = true
    return
  }
  try {
    await extras.setVaultFiles([file.id], vaultKeySet.value.has(file.id) ? 'remove' : 'add')
    await refreshStorage()
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('extra.vault.failed'))
  }
}

function onMobileUpload() {
  if (uploadBlocked.value) uploadMessage.value = t('dash.upload.blockedTitle')
  else if (isUploading.value) uploadMessage.value = t('dash.upload.sending')
  else fileInput.value?.click()
}
function onMobileNewFolder() { void createFolder() }

onMounted(() => {
  window.addEventListener('nuvora:upload', onMobileUpload)
  window.addEventListener('nuvora:new-folder', onMobileNewFolder)
})

onUnmounted(() => {
  trashConfirmation.value?.resolve(false)
  trashConfirmation.value = null
  window.removeEventListener('nuvora:upload', onMobileUpload)
  window.removeEventListener('nuvora:new-folder', onMobileNewFolder)
  if (desktopBackupSyncTimer !== undefined) {
    window.clearInterval(desktopBackupSyncTimer)
  }
  closePreview()
})

function logout() {
  clearStoredSession()
  navigateTo('/login')
}

async function openFolder(folder: CloudFolder) {
  currentFolder.value = normalizePath(folder.path)
  search.value = ''
  clearSelection()
  try {
    await refreshStorage()
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.msg.folderOpen'))
  }
}

async function goToBreadcrumb(path: string) {
  currentFolder.value = normalizePath(path)
  search.value = ''
  clearSelection()
  try {
    await refreshStorage()
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.msg.folderLoad'))
  }
}

async function openLargestFile(file: { folder: string; name: string }) {
  currentCollection.value = 'all'
  await navigateTo({ path: '/dashboard', query: {} })
  currentFolder.value = normalizePath(file.folder)
  search.value = file.name
  typeFilter.value = 'all'
  clearSelection()
  try {
    await refreshStorage()
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.msg.folderOpen'))
  }
}

function openShare(file: CloudFile) {
  shareFileItem.value = file
  shareDuration.value = 86400
  shareMaxDownloads.value = 0
  shareUrl.value = ''
  shareError.value = ''
  shareCopied.value = false
}

async function createShareLink() {
  const file = shareFileItem.value
  if (!file || shareLoading.value) return
  shareLoading.value = true
  shareError.value = ''
  shareUrl.value = ''
  shareCopied.value = false
  try {
    const result = await $fetch<{ url: string }>('/api/files/share', {
      method: 'POST',
      headers: authHeaders(),
      body: {
        key: file.id,
        expiresIn: shareDuration.value,
        ...(shareMaxDownloads.value ? { maxDownloads: shareMaxDownloads.value } : {}),
      },
    })
    if (shareFileItem.value === file) shareUrl.value = result.url
  } catch (caught) {
    if (isUnauthorizedError(caught)) {
      clearStoredSession()
      await navigateTo('/login?reauth=1')
    } else if (shareFileItem.value === file) {
      shareError.value = serverError(caught, t('dash.share.failed'))
    }
  } finally {
    shareLoading.value = false
  }
}

async function copyShareLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    shareCopied.value = true
    shareError.value = ''
  } catch {
    shareError.value = t('dash.share.copyFailed')
  }
}

async function createFolder() {
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  showFolderModal.value = true
  newFolderName.value = ''
  await nextTick()
  document.querySelector<HTMLInputElement>('#folder-name')?.focus()
}

async function confirmCreateFolder() {
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  const name = newFolderName.value.trim()
  if (!name) {
    uploadMessage.value = t('dash.msg.folderNameEmpty')
    return
  }

  const cleanName = name.replace(/[\\/]/g, '-')
  if (awsMode.value) {
    try {
      const result = await $fetch<{ path: string }>('/api/files/folder', {
        method: 'POST',
        headers: authHeaders(),
        body: { folder: currentFolder.value, name: cleanName },
      })
      showFolderModal.value = false
      await refreshStorageWithAnimation([], [`folder:${result.path}`])
      uploadMessage.value = t('dash.msg.folderCreated', { name: cleanName })
    } catch (error) {
      uploadMessage.value = t('dash.msg.folderCreateFail')
    }
    return
  }

  if (!db) return
  const path = `${currentFolder.value === '/' ? '/' : currentFolder.value}${cleanName}/`
  const normalized = normalizePath(path)

  if (folders.value.some(folder => folder.path === normalized)) {
    uploadMessage.value = t('dash.msg.folderExists')
    showFolderModal.value = false
    return
  }

  await saveRecord('folders', {
    path: normalized,
    name: cleanName,
    parent: currentFolder.value,
    modified: Date.now(),
  })
  await refreshStorageWithAnimation([], [`folder:${normalized}`])
  showFolderModal.value = false
  uploadMessage.value = t('dash.msg.folderCreated', { name: cleanName })
}

function isInternalFileDrag(event: DragEvent) {
  return Boolean(event.dataTransfer?.types.includes(FILE_DRAG_TYPE))
}

function startFileDrag(event: DragEvent, file: CloudFile) {
  if (readOnlyStorage.value || !event.dataTransfer) {
    event.preventDefault()
    return
  }
  const visibleSelectedIds = selectedFiles.value.map(selectedFile => selectedFile.id)
  const ids = visibleSelectedIds.includes(file.id)
    ? visibleSelectedIds
    : [file.id]
  event.dataTransfer.setData(FILE_DRAG_TYPE, JSON.stringify(ids))
  event.dataTransfer.effectAllowed = 'move'
  draggedFileIds.value = ids
}

function finishFileDrag() {
  draggedFileIds.value = []
  dropTargetFolder.value = null
}

function handleFolderDragEnter(event: DragEvent, folder: CloudFolder) {
  if (!isInternalFileDrag(event) || readOnlyStorage.value || movingDroppedFiles.value) return
  dropTargetFolder.value = folder.path
}

function handleFolderDragOver(event: DragEvent, folder: CloudFolder) {
  if (!isInternalFileDrag(event) || readOnlyStorage.value || movingDroppedFiles.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropTargetFolder.value = folder.path
}

function handleFolderDragLeave(event: DragEvent, folder: CloudFolder) {
  const target = event.relatedTarget
  if (event.currentTarget instanceof HTMLElement && target instanceof Node && event.currentTarget.contains(target)) return
  if (dropTargetFolder.value === folder.path) dropTargetFolder.value = null
}

function readDraggedFileIds(event: DragEvent) {
  const payload = event.dataTransfer?.getData(FILE_DRAG_TYPE)
  if (!payload) return []
  try {
    const parsed: unknown = JSON.parse(payload)
    return Array.isArray(parsed) && parsed.every(id => typeof id === 'string')
      ? [...new Set(parsed)]
      : []
  } catch {
    return []
  }
}

async function moveDroppedFiles(event: DragEvent, folder: CloudFolder) {
  if (!isInternalFileDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  const ids = readDraggedFileIds(event)
  finishFileDrag()
  if (!ids.length || movingDroppedFiles.value) return
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }

  const targets = ids
    .map(id => files.value.find(file => file.id === id))
    .filter((file): file is CloudFile => file !== undefined && file.folder !== folder.path)
  if (!targets.length) {
    uploadMessage.value = t('dash.dragDrop.alreadyThere')
    return
  }

  movingDroppedFiles.value = true
  const movedIds: string[] = []
  const failures: string[] = []
  try {
    for (const file of targets) {
      try {
        if (awsMode.value) {
          const result = await $fetch<{ key?: string }>('/api/files/relocate', {
            method: 'POST',
            headers: authHeaders(),
            body: {
              kind: 'file',
              source: file.id,
              destinationFolder: folder.path,
              newName: file.name,
            },
          })
          if (result.key) remapFavoritePrefix(file.id, result.key)
        } else {
          const collision = files.value.some(item =>
            item.id !== file.id && item.folder === folder.path && item.name === file.name,
          )
          if (collision) throw new Error(t('dash.manage.fileExists'))
          await saveRecord('files', { ...file, folder: folder.path })
        }
        movedIds.push(file.id)
      } catch (caught) {
        failures.push(`${file.name}: ${serverError(caught, t('dash.manage.fail'))}`)
      }
    }

    if (movedIds.length) {
      selectedFileIds.value = selectedFileIds.value.filter(id => !movedIds.includes(id))
      try {
        const leaving = currentCollection.value === 'all'
          ? targets.filter(file => movedIds.includes(file.id) && file.folder === currentFolder.value).map(file => `file:${file.id}`)
          : []
        await refreshStorageWithAnimation(leaving)
      } catch (caught) {
        failures.push(serverError(caught, t('dash.msg.storageLoad')))
      }
    }

    uploadMessage.value = failures.length
      ? movedIds.length
        ? t('dash.dragDrop.partial', {
          count: movedIds.length,
          folder: folder.name,
          failures: failures.join('; '),
        })
        : t('dash.dragDrop.failed', { failures: failures.join('; ') })
      : tp('dash.dragDrop.done', movedIds.length, { folder: folder.name })
  } finally {
    movingDroppedFiles.value = false
  }
}

function handleDragEnter(event: DragEvent) {
  if (isInternalFileDrag(event)) return
  if (event.dataTransfer?.types.includes('Files')) isDraggingFiles.value = true
}

function handleDragLeave(event: DragEvent) {
  const zone = event.currentTarget
  const target = event.relatedTarget
  if (zone instanceof HTMLElement && target instanceof Node && zone.contains(target)) return
  isDraggingFiles.value = false
}

async function handleFileDrop(event: DragEvent) {
  if (isInternalFileDrag(event)) return
  isDraggingFiles.value = false
  const droppedFiles = Array.from(event.dataTransfer?.files || [])
  if (!droppedFiles.length) return
  if (uploadBlocked.value) {
    uploadMessage.value = t('dash.msg.needPlan')
    return
  }
  await uploadFiles(droppedFiles)
}

function handleFileSelection(event: Event) {
  const input = event.target as HTMLInputElement
  void uploadFiles(Array.from(input.files || []), input)
}

function startUploadProgress(selectedFiles: File[]) {
  uploadProgress.value = {
    totalFiles: selectedFiles.length,
    completedFiles: 0,
    totalBytes: selectedFiles.reduce((total, file) => total + file.size, 0),
    processedBytes: 0,
    currentName: '',
    currentLoaded: 0,
    currentTotal: 0,
  }
}

function startCurrentFileProgress(file: File, index: number, selectedFiles: File[]) {
  const progress = uploadProgress.value
  if (!progress) return
  uploadProgress.value = {
    ...progress,
    completedFiles: index,
    processedBytes: selectedFiles.slice(0, index).reduce((total, item) => total + item.size, 0),
    currentName: file.name,
    currentLoaded: 0,
    currentTotal: Math.max(file.size, 1),
  }
}

function updateCurrentFileProgress(loaded: number, total: number) {
  const progress = uploadProgress.value
  if (!progress) return
  uploadProgress.value = {
    ...progress,
    currentLoaded: Math.min(loaded, total),
    currentTotal: Math.max(total, 1),
  }
}

function completeCurrentFileProgress(file: File) {
  updateCurrentFileProgress(Math.max(file.size, 1), Math.max(file.size, 1))
}

function putFileWithProgress(
  url: string,
  file: File,
  controller: AbortController,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let settled = false
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      controller.signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    const abort = () => xhr.abort()

    xhr.upload.addEventListener('progress', (event) => {
      updateCurrentFileProgress(event.loaded, Math.max(file.size, 1))
    })
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        completeCurrentFileProgress(file)
        finish()
      } else {
        finish(new Error('Upload rejected'))
      }
    }, { once: true })
    xhr.addEventListener('error', () => finish(new Error('Upload failed')), { once: true })
    xhr.addEventListener('abort', () => finish(new Error('Upload aborted')), { once: true })
    controller.signal.addEventListener('abort', abort, { once: true })

    if (controller.signal.aborted) {
      finish(new Error('Upload aborted'))
      return
    }

    try {
      xhr.open('PUT', url)
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
      xhr.send(file)
    } catch (caught) {
      finish(caught instanceof Error ? caught : new Error('Upload failed'))
    }
  })
}

async function uploadFiles(selectedFiles: File[], input?: HTMLInputElement) {
  if (!selectedFiles.length || isUploading.value) {
    if (input) input.value = ''
    return
  }
  if (uploadBlocked.value) {
    uploadMessage.value = t('dash.msg.needPlan')
    if (input) input.value = ''
    return
  }

  isUploading.value = true
  startUploadProgress(selectedFiles)
  uploadMessage.value = tp('dash.upload.progress', selectedFiles.length)
  try {
    if (awsMode.value) {
      let added = 0
      const addedKeys: string[] = []
      const failures: string[] = []
      for (const [index, file] of selectedFiles.entries()) {
        startCurrentFileProgress(file, index, selectedFiles)
        let key = ''
        try {
          const result = await $fetch<{ url: string; key: string }>('/api/files/upload', {
            method: 'POST',
            headers: authHeaders(),
            body: { folder: currentFolder.value, name: file.name, mime: file.type, size: file.size },
          })
          key = result.key
          const controller = new AbortController()
          let heartbeatError = ''
          let heartbeatInFlight = false
          const heartbeatTimer = window.setInterval(async () => {
            if (heartbeatInFlight) return
            heartbeatInFlight = true
            try {
              await $fetch('/api/files/upload/heartbeat', {
                method: 'POST',
                headers: authHeaders(),
                body: { key },
              })
            } catch (caught) {
              heartbeatError = serverError(caught, t('dash.upload.leaseExpired'))
              controller.abort()
            } finally {
              heartbeatInFlight = false
            }
          }, 60_000)
          try {
            await putFileWithProgress(result.url, file, controller)
          } catch (caught) {
            if (heartbeatError) throw new Error(heartbeatError)
            throw caught
          } finally {
            window.clearInterval(heartbeatTimer)
          }
          if (heartbeatError) throw new Error(heartbeatError)
          await $fetch('/api/files/upload/finalize', {
            method: 'POST',
            headers: authHeaders(),
            body: { key, uploaded: true },
          })
          addedKeys.push(`file:${key}`)
          added++
        } catch (caught) {
          const detail = serverError(caught, t('dash.upload.failDefault'))
          uploadMessage.value = t('dash.upload.failFile', { name: file.name, detail })
          failures.push(`"${file.name}": ${detail}`)
          if (key) {
            try {
              await $fetch('/api/files/upload/finalize', {
                method: 'POST',
                headers: authHeaders(),
                body: { key, uploaded: false },
              })
            } catch (finalizeError) {
              console.error('Could not release the failed upload reservation', finalizeError)
            }
          }
        }
      }
      await refreshStorageWithAnimation([], addedKeys)
      await refreshSubscription()
      if (added) {
        uploadMessage.value = `${tp('dash.upload.doneAws', added)}${failures.length ? ` ${t('dash.upload.failures', { failures: failures.join('; ') })}` : ''}`
      }
      return
    }

    if (!db) {
      uploadMessage.value = t('dash.upload.localUnavailable')
      return
    }

    let added = 0
    const addedKeys: string[] = []
    for (const [index, file] of selectedFiles.entries()) {
      startCurrentFileProgress(file, index, selectedFiles)
      const id = crypto.randomUUID()
      await saveRecord('files', {
        id,
        name: file.name,
        folder: currentFolder.value,
        size: file.size,
        modified: file.lastModified || Date.now(),
        mime: file.type || 'application/octet-stream',
        blob: file,
      })
      addedKeys.push(`file:${id}`)
      completeCurrentFileProgress(file)
      added++
    }
    await refreshStorageWithAnimation([], addedKeys)
    uploadMessage.value = tp('dash.upload.doneLocal', added)
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.upload.storageFail'))
  } finally {
    if (input) input.value = ''
    isUploading.value = false
    uploadProgress.value = null
  }
}

function downloadFile(file: CloudFile) {
  if (awsMode.value) {
    void (async () => {
      try {
        const result = await $fetch<{ url: string }>('/api/files/download', {
          headers: authHeaders(),
          query: { key: file.id },
        })
        window.location.assign(result.url)
      } catch {
        uploadMessage.value = t('dash.download.fail')
      }
    })()
    return
  }

  if (!file.blob) return
  const url = URL.createObjectURL(file.blob)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function triggerDownload(file: CloudFile, url: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

async function downloadSelectedFiles() {
  const targets = [...selectedFiles.value]
  if (!targets.length || bulkActionRunning.value) return

  bulkActionRunning.value = true
  const failures: string[] = []
  let downloaded = 0
  try {
    for (let index = 0; index < targets.length; index++) {
      const file = targets[index]
      bulkProgress.value = t('dash.bulk.preparing', { current: index + 1, total: targets.length })
      try {
        if (awsMode.value) {
          const result = await $fetch<{ url: string }>('/api/files/download', {
            headers: authHeaders(),
            query: { key: file.id },
          })
          triggerDownload(file, result.url)
        } else if (file.blob) {
          const url = URL.createObjectURL(file.blob)
          triggerDownload(file, url)
          window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        } else {
          throw new Error(t('dash.bulk.localMissing'))
        }
        downloaded++
        await new Promise(resolve => window.setTimeout(resolve, 350))
      } catch (caught) {
        failures.push(`${file.name}: ${serverError(caught, t('dash.bulk.downloadFail'))}`)
      }
    }
    uploadMessage.value = failures.length
      ? t('dash.bulk.partial', { done: downloaded, total: targets.length, failures: failures.join('; ') })
      : tp('dash.bulk.downloaded', downloaded)
  } finally {
    bulkActionRunning.value = false
    bulkProgress.value = ''
  }
}

async function confirmTrash(message: string): Promise<boolean> {
  if (trashConfirmation.value) return false
  const dialog = trashDialog.value
  if (!dialog) throw new Error('Trash confirmation dialog is unavailable')

  const result = new Promise<boolean>(resolve => {
    trashConfirmation.value = { message, resolve }
  })
  await nextTick()
  if (trashConfirmation.value) {
    try {
      dialog.returnValue = ''
      dialog.showModal()
    } catch (error) {
      trashConfirmation.value = null
      throw error
    }
  }
  return result
}

function finishTrashConfirmation() {
  const confirmation = trashConfirmation.value
  trashConfirmation.value = null
  confirmation?.resolve(trashDialog.value?.returnValue === 'confirm')
}

async function deleteSelectedFiles() {
  const targets = [...selectedFiles.value]
  if (!targets.length || bulkActionRunning.value) return
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  if (!await confirmTrash(tp('dash.bulk.confirm', targets.length))) return
  if (readOnlyStorage.value || bulkActionRunning.value) {
    if (readOnlyStorage.value) uploadMessage.value = t('dash.msg.readOnly')
    return
  }

  bulkActionRunning.value = true
  const deletedIds = new Set<string>()
  const failures: string[] = []
  try {
    for (const file of targets) {
      try {
        if (awsMode.value) {
          await $fetch('/api/files/delete', {
            method: 'DELETE',
            headers: authHeaders(),
            body: { key: file.id },
          })
        } else {
          await deleteRecord('files', file.id)
        }
        deletedIds.add(file.id)
      } catch (caught) {
        failures.push(`${file.name}: ${serverError(caught, t('dash.bulk.deleteFail'))}`)
      }
    }

    if (deletedIds.size) {
      selectedFileIds.value = selectedFileIds.value.filter(id => !deletedIds.has(id))
      try {
        await refreshStorageWithAnimation([...deletedIds].map(id => `file:${id}`))
        await refreshSubscription()
      } catch (caught) {
        failures.push(t('dash.bulk.listRefresh', { detail: serverError(caught, t('dash.bulk.refreshFail')) }))
      }
    }

    uploadMessage.value = failures.length
      ? tp('dash.bulk.trashedFailures', deletedIds.size, { failures: failures.join('; ') })
      : tp('dash.bulk.trashed', deletedIds.size)
  } finally {
    bulkActionRunning.value = false
  }
}

async function previewFile(file: CloudFile) {
  closePreview()
  previewFileItem.value = file
  previewLoading.value = true
  previewError.value = ''
  try {
    if (awsMode.value) {
      const result = await $fetch<{ url: string; contentType: string }>('/api/files/download', {
        headers: authHeaders(),
        query: { key: file.id, preview: 'true' },
      })
      previewUrl.value = result.url
      previewContentType.value = result.contentType
    } else if (file.blob) {
      previewUrl.value = URL.createObjectURL(file.blob)
      previewContentType.value = file.mime
    } else {
      throw new Error(t('dash.preview.unavailable'))
    }
  } catch (caught) {
    previewError.value = serverError(caught, t('dash.preview.fail'))
  } finally {
    previewLoading.value = false
  }
}

function closePreview() {
  if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value)
  previewFileItem.value = null
  previewUrl.value = ''
  previewContentType.value = ''
  previewLoading.value = false
  previewError.value = ''
}

async function deleteFile(file: CloudFile) {
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  if (!await confirmTrash(t('dash.file.confirmTrash', { name: file.name }))) return
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  try {
    if (awsMode.value) {
      await $fetch('/api/files/delete', {
        method: 'DELETE',
        headers: authHeaders(),
        body: { key: file.id },
      })
      await refreshStorageWithAnimation([`file:${file.id}`])
      uploadMessage.value = t('dash.file.deleted', { name: file.name })
      try {
        await refreshSubscription()
      } catch (caught) {
        uploadMessage.value += ` ${serverError(caught, t('dash.bulk.refreshFail'))}`
      }
      return
    }
    await deleteRecord('files', file.id)
    await refreshStorageWithAnimation([`file:${file.id}`])
    uploadMessage.value = t('dash.file.deleted', { name: file.name })
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.file.deleteFailed'))
  }
}

async function deleteFolder(folder: CloudFolder) {
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  if (!await confirmTrash(t('dash.folder.confirmTrash', { name: folder.name }))) return
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  try {
    if (awsMode.value) {
      await $fetch('/api/files/folder', {
        method: 'DELETE',
        headers: authHeaders(),
        body: { path: folder.path },
      })
      await refreshStorageWithAnimation([`folder:${folder.path}`])
      uploadMessage.value = t('dash.folder.deleted', { name: folder.name })
      try {
        await refreshSubscription()
      } catch (caught) {
        uploadMessage.value += ` ${serverError(caught, t('dash.bulk.refreshFail'))}`
      }
      return
    }

    const descendantFolders = folders.value.filter(item =>
      item.path.startsWith(folder.path)
    )
    const descendantFiles = files.value.filter(item =>
      item.folder === folder.path || item.folder.startsWith(folder.path)
    )

    for (const descendant of descendantFolders) await deleteRecord('folders', descendant.path)
    for (const descendant of descendantFiles) await deleteRecord('files', descendant.id)
    await refreshStorageWithAnimation([`folder:${folder.path}`])
    uploadMessage.value = t('dash.folder.deleted', { name: folder.name })
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.folder.deleteFailed'))
  }
}

function startManagement(target: CloudFile, kind: 'file', mode: 'rename' | 'move'): void
function startManagement(target: CloudFolder, kind: 'folder', mode: 'rename' | 'move'): void
function startManagement(target: CloudFile | CloudFolder, kind: ManagementTarget['kind'], mode: 'rename' | 'move') {
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    return
  }
  const isFile = 'id' in target
  managementTarget.value = {
    kind,
    source: isFile ? target.id : target.path,
    name: target.name,
    parentFolder: isFile ? target.folder : target.parent,
  }
  managementMode.value = mode
  managementName.value = target.name
  destinationFolder.value = isFile ? target.folder : target.parent
}

function closeManagement() {
  managementTarget.value = null
  managingItem.value = false
}

async function saveManagement() {
  const target = managementTarget.value
  if (!target || managingItem.value) return
  if (readOnlyStorage.value) {
    uploadMessage.value = t('dash.msg.readOnly')
    closeManagement()
    return
  }

  const newName = managementName.value.trim().replace(/[\\/]/g, '-')
  if (!newName || newName === '.' || newName === '..') {
    uploadMessage.value = t('dash.manage.invalidName')
    return
  }

  const destination = normalizePath(destinationFolder.value)
  if (newName === target.name && destination === target.parentFolder) {
    closeManagement()
    return
  }
  if (target.kind === 'folder' && (destination === target.source || destination.startsWith(target.source))) {
    uploadMessage.value = t('dash.manage.intoSelf')
    return
  }

  managingItem.value = true
  try {
    if (awsMode.value) {
      const result = await $fetch<{ key?: string; sourcePrefix?: string; destinationPrefix?: string }>('/api/files/relocate', {
        method: 'POST',
        headers: authHeaders(),
        body: {
          kind: target.kind,
          source: target.source,
          destinationFolder: destination,
          newName,
        },
      })
      if (target.kind === 'file' && result.key) {
        remapFavoritePrefix(target.source, result.key)
      } else if (result.sourcePrefix && result.destinationPrefix) {
        remapFavoritePrefix(result.sourcePrefix, result.destinationPrefix)
      }
    } else if (target.kind === 'file') {
      const file = files.value.find(item => item.id === target.source)
      if (!file) throw new Error(t('dash.manage.fileGone'))
      const collision = files.value.some(item =>
        item.id !== file.id && item.folder === destination && item.name === newName,
      )
      if (collision) throw new Error(t('dash.manage.fileExists'))
      await saveRecord('files', { ...file, name: newName, folder: destination })
    } else {
      const sourcePath = normalizePath(target.source)
      const destinationPath = normalizePath(`${destination === '/' ? '' : destination}${newName}`)
      if (folders.value.some(folder => folder.path === destinationPath && folder.path !== sourcePath)) {
        throw new Error(t('dash.manage.folderExists'))
      }
      const affectedFolders = folders.value.filter(folder =>
        folder.path === sourcePath || folder.path.startsWith(sourcePath),
      )
      const affectedFiles = files.value.filter(file =>
        file.folder === sourcePath || file.folder.startsWith(sourcePath),
      )
      for (const folder of affectedFolders) {
        const path = `${destinationPath}${folder.path.slice(sourcePath.length)}`
        const parent = path.slice(0, path.lastIndexOf('/', path.length - 2) + 1) || '/'
        await deleteRecord('folders', folder.path)
        await saveRecord('folders', { ...folder, path, parent })
      }
      for (const file of affectedFiles) {
        await saveRecord('files', {
          ...file,
          folder: `${destinationPath}${file.folder.slice(sourcePath.length)}`,
        })
      }
    }

    const movingFromCurrentFolder = destination !== target.parentFolder
      && currentCollection.value === 'all'
      && currentFolder.value === target.parentFolder
    await refreshStorageWithAnimation(movingFromCurrentFolder ? [`${target.kind}:${target.source}`] : [])
    clearSelection()
    uploadMessage.value = t(target.kind === 'file' ? 'dash.manage.fileUpdated' : 'dash.manage.folderUpdated', { name: target.name })
    closeManagement()
    try {
      await refreshSubscription()
    } catch (caught) {
      uploadMessage.value += ` ${serverError(caught, t('dash.bulk.refreshFail'))}`
    }
  } catch (caught) {
    uploadMessage.value = serverError(caught, t('dash.manage.fail'))
  } finally {
    managingItem.value = false
  }
}

function formatSize(bytes: number) {
  return formatByteSize(bytes, locale.value)
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat(locale.value, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(timestamp)
}

function formatTrialEnd(timestamp?: number) {
  if (!timestamp) return ''
  return new Intl.DateTimeFormat(locale.value, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}

function formatDesktopDate(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale.value, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
}

onBeforeUnmount(() => {
  if (trialExpiryTimer !== undefined) window.clearTimeout(trialExpiryTimer)
})

function fileCategory(file: CloudFile): FileCategory {
  return getFileCategory(file.name)
}

function fileIconName(file: CloudFile): 'photo' | 'pdf' | 'spreadsheet' | 'document' | 'video' | 'audio' | 'archive' {
  const category = fileCategory(file)
  if (category === 'image') return 'photo'
  if (category === 'video' || category === 'audio' || category === 'archive') return category
  if (category === 'pdf' || category === 'spreadsheet') return category
  return 'document'
}

function categoryIconName(category: FileCategory): 'photo' | 'pdf' | 'spreadsheet' | 'document' | 'video' | 'audio' | 'archive' {
  if (category === 'image') return 'photo'
  if (category === 'video' || category === 'audio' || category === 'archive') return category
  if (category === 'pdf' || category === 'spreadsheet') return category
  return 'document'
}
</script>

<template>
  <main class="dashboard-page">
    <aside class="dashboard-sidebar">
      <a class="brand" href="/" :aria-label="t('dash.brand.aria')">
        <span class="brand-mark"><IconSymbol name="cloud-upload" /></span>
        <span>nuvora<span class="brand-dot">.</span></span>
      </a>

      <DashboardNav />

      <div class="storage-summary">
        <span>{{ t('dash.storage.title') }}</span>
        <strong>{{ formatSize(storageSummary?.usedBytes || 0) }} <small>{{ t('dash.storage.of', { total: storageSummary?.subscription?.storage || '—' }) }}</small></strong>
        <div class="storage-bar"><span :style="{ width: `${storagePercent}%` }" /></div>
        <small v-if="storageSummary?.subscription?.status === 'active'">{{ t('dash.storage.active') }}</small>
        <small v-else-if="storageSummary?.subscription?.status === 'trial'">
          {{ t('dash.storage.trial', { date: formatTrialEnd(storageSummary.subscription.trialEndsAt) }) }}
        </small>
        <small v-else-if="storageSummary?.subscription?.status === 'expired'">{{ t('dash.storage.readOnly') }}</small>
        <small v-else-if="storageSummary?.subscription">{{ t('dash.storage.pending') }}</small>
        <NuxtLink class="storage-billing-link" to="/subscription">{{ t('dash.storage.billing') }}</NuxtLink>
      </div>

      <button class="logout-button" type="button" @click="logout">{{ t('dash.logout') }}</button>
    </aside>

    <section class="dashboard-main">
      <header class="dashboard-header">
        <div class="dashboard-heading-copy">
          <p>{{ t('dash.greeting', { name: session?.name || t('dash.greeting.fallback') }) }}</p>
          <div class="dashboard-title-row">
            <h1>{{ currentCollection === 'recent' ? t('dash.nav.recent') : currentCollection === 'favorites' ? t('dash.nav.favorites') : t('dash.nav.files') }}</h1>
            <span class="dashboard-item-count">{{ t(itemCount === 1 ? 'dash.itemCount.one' : 'dash.itemCount.other', { count: itemCount }) }}</span>
          </div>
          <p class="dashboard-subtitle">{{ t('dash.subtitle') }}</p>
        </div>
        <div class="dashboard-header-tools">
          <LocaleSwitcher />
          <ThemeToggle />
          <div class="user-avatar">{{ session?.name?.charAt(0).toUpperCase() || 'U' }}</div>
        </div>
      </header>

      <div
        v-if="storageSummary?.subscription?.status === 'trial'"
        class="subscription-alert subscription-trial-alert"
      >
        {{ t('dash.alert.trial', { date: formatTrialEnd(storageSummary.subscription.trialEndsAt) }) }}
        <NuxtLink to="/subscription">{{ t('dash.alert.trialLink') }}</NuxtLink>
      </div>
      <div
        v-else-if="subscriptionNeedsPlan"
        class="subscription-alert"
      >
        {{ storageSummary?.subscription?.status === 'expired'
          ? t('dash.alert.expired')
          : t('dash.alert.needPlan') }}
        <NuxtLink to="/subscription">{{ t('dash.alert.choosePlan') }}</NuxtLink>
      </div>
      <div
        v-else-if="storageSummary && storageSummary.subscription && storageSummary.usedBytes >= storageSummary.subscription.quotaBytes"
        class="subscription-alert"
      >
        {{ t('dash.alert.quota') }}
      </div>

      <section class="dashboard-overview-cards" :aria-label="t('dash.overview.label')">
        <article class="dashboard-overview-card">
          <span class="dashboard-overview-card-icon"><IconSymbol name="hard-drive" /></span>
          <div>
            <small>{{ t('dash.overview.used') }}</small>
            <strong>{{ formatSize(storageSummary?.usedBytes || 0) }}</strong>
            <span>{{ t('dash.storage.of', { total: storageSummary?.subscription?.storage || '—' }) }}</span>
          </div>
          <NuxtLink to="/subscription" :aria-label="t('dash.storage.billing')"><IconSymbol name="arrow-right" /></NuxtLink>
        </article>
        <article class="dashboard-overview-card">
          <span class="dashboard-overview-card-icon"><IconSymbol name="cloud-check" /></span>
          <div>
            <small>{{ t('dash.overview.available') }}</small>
            <strong>{{ availableBytes === null ? '—' : formatSize(availableBytes) }}</strong>
            <span>{{ t('dash.overview.freeSpace') }}</span>
          </div>
          <NuxtLink to="/subscription" :aria-label="t('dash.storage.billing')"><IconSymbol name="arrow-right" /></NuxtLink>
        </article>
        <article class="dashboard-overview-card">
          <span class="dashboard-overview-card-icon"><IconSymbol name="document" /></span>
          <div>
            <small>{{ t('dash.overview.files') }}</small>
            <strong>{{ totalFileCount }}</strong>
            <span>{{ currentCollection === 'recent' ? t('dash.nav.recent') : currentCollection === 'favorites' ? t('dash.nav.favorites') : t('dash.overview.allFiles') }}</span>
          </div>
          <button type="button" :aria-label="t('dash.upload.button')" :disabled="uploadBlocked || isUploading" @click="fileInput?.click()">
            <IconSymbol name="upload" />
          </button>
        </article>
      </section>

      <section v-if="storageSummary" class="storage-insights" :aria-label="t('dash.insights.label')">
        <div class="storage-insights-summary">
          <div class="storage-insights-heading">
            <div>
              <span class="storage-insights-eyebrow">{{ t('dash.insights.eyebrow') }}</span>
              <h2>{{ t('dash.insights.title') }}</h2>
            </div>
            <strong>{{ formattedStoragePercent }}%</strong>
          </div>
          <div
            class="storage-insights-bar"
            role="progressbar"
            :aria-label="t('dash.insights.title')"
            :aria-valuenow="Math.round(storagePercent * 10) / 10"
            aria-valuemin="0"
            aria-valuemax="100"
          ><span :style="{ width: `${storagePercent}%` }" /></div>
          <p>{{ t('dash.insights.usage', { used: formatSize(storageSummary.usedBytes), total: storageSummary.subscription?.storage || '—' }) }}</p>
          <NuxtLink to="/trash">{{ t('dash.insights.trash', { size: formatSize(storageSummary.trashBytes) }) }} <IconSymbol name="arrow-right" /></NuxtLink>
        </div>
        <div class="largest-files">
          <div class="largest-files-heading">
            <h2>{{ t('dash.insights.largest') }}</h2>
            <span>{{ t('dash.insights.topFive') }}</span>
          </div>
          <p v-if="!storageSummary.largestFiles.length" class="largest-files-empty">{{ t('dash.insights.empty') }}</p>
          <button v-for="file in storageSummary.largestFiles" :key="file.key" type="button" class="largest-file" @click="openLargestFile(file)">
            <span class="largest-file-icon"><IconSymbol name="document" /></span>
            <span class="largest-file-name"><strong>{{ file.name }}</strong><small>{{ file.folder }}</small></span>
            <span class="largest-file-size">{{ formatSize(file.size) }}</span>
            <IconSymbol name="arrow-right" />
          </button>
        </div>
      </section>

      <section class="file-explorer" :aria-label="t('dash.nav.files')">
      <div class="dashboard-toolbar">
        <div class="file-search-wrap">
        <label class="file-search">
          <IconSymbol name="search" />
          <input
            v-model="search"
            type="search"
            role="combobox"
            :aria-label="currentCollection === 'all' ? t('dash.search.inFolder') : t('dash.search.placeholder')"
            :aria-expanded="searchOpen && Boolean(search.trim())"
            aria-controls="search-results"
            :aria-activedescendant="searchOpen && search.trim() && searchResults.length ? `search-result-${searchActive}` : undefined"
            autocomplete="off"
            :placeholder="currentCollection === 'all' ? t('dash.search.inFolder') : t('dash.search.placeholder')"
            @focus="searchOpen = true"
            @blur="searchOpen = false"
            @keydown.down.prevent="moveSearchActive(1)"
            @keydown.up.prevent="moveSearchActive(-1)"
            @keydown.enter.prevent="searchOpen && pickSearchResult(searchResults[searchActive])"
            @keydown.esc="searchOpen = false"
          />
        </label>
        <ul v-if="searchOpen && search.trim()" id="search-results" class="search-results" role="listbox" @mousedown.prevent>
          <li v-if="!searchResults.length" class="search-results-empty">{{ t('dash.empty.search.title') }}</li>
          <li
            v-for="(result, index) in searchResults"
            :key="result.key"
            :id="`search-result-${index}`"
            role="option"
            :aria-selected="index === searchActive"
            :class="{ active: index === searchActive }"
            @mouseenter="searchActive = index"
            @click="pickSearchResult(result)"
          >
            <span class="search-result-icon"><IconSymbol :name="result.kind === 'folder' ? 'folder' : 'document'" /></span>
            <span class="search-result-text">
              <strong>{{ result.name }}</strong>
              <small>{{ result.location }}</small>
            </span>
            <span v-if="result.kind === 'file'" class="search-result-meta">{{ formatSize(result.file.size) }}</span>
          </li>
        </ul>
        </div>
        <div class="dashboard-actions">
          <template v-if="awsMode">
            <button class="folder-button" type="button" @click="showVault = true">
              <IconSymbol name="shield" /> {{ t('extra.toolbar.vault') }}
            </button>
            <button class="folder-button" type="button" @click="showDuplicates = true">
              <IconSymbol name="archive" /> {{ t('extra.toolbar.dupes') }}
            </button>
          </template>
          <button class="folder-button" type="button" @click="createFolder"><IconSymbol name="plus" /> {{ t('dash.newFolder') }}</button>
          <button
            ref="uploadButton"
            class="upload-button"
            type="button"
            :disabled="uploadBlocked || isUploading"
            :title="uploadBlocked ? t('dash.upload.blockedTitle') : undefined"
            @click="fileInput?.click()"
          >
            <IconSymbol name="upload" /> {{ isUploading ? t('dash.upload.sending') : t('dash.upload.button') }}
          </button>
          <input ref="fileInput" class="hidden-file-input" type="file" multiple @change="handleFileSelection" />
        </div>
      </div>

      <div class="file-explorer-location">
        <nav class="breadcrumbs" :aria-label="t('dash.breadcrumbs.aria')">
          <button
            v-for="(crumb, index) in breadcrumbs"
            :key="crumb.path"
            type="button"
            :disabled="index === breadcrumbs.length - 1"
            @click="goToBreadcrumb(crumb.path)"
          >
            {{ crumb.name }}
          </button>
        </nav>
        <span class="file-explorer-item-count">{{ tp('dash.itemCount', itemCount) }}</span>
      </div>

      <div class="file-options-toolbar">
        <button
          class="organization-toggle"
          type="button"
          aria-controls="organization-controls"
          :aria-expanded="showOrganizationControls"
          @click="showOrganizationControls = !showOrganizationControls"
        >
          <IconSymbol name="filter" />
          <span>{{ t('dash.organize') }}</span>
          <span v-if="typeFilter !== 'all'" class="organization-active-filter">
            {{ categoryLabel(typeFilter) }}
          </span>
        </button>
        <div
          id="organization-controls"
          class="organization-controls"
          :class="{ 'is-open': showOrganizationControls }"
        >
          <label class="file-select-control">
            <IconSymbol name="filter" />
            <span>{{ t('dash.filter.type') }}</span>
            <select v-model="typeFilter" :aria-label="t('dash.filter.aria')" @change="showOrganizationControls = false">
              <option value="all">{{ t('dash.filter.all') }}</option>
              <option v-for="category in FILE_CATEGORIES" :key="category" :value="category">
                {{ categoryLabel(category) }}
              </option>
            </select>
          </label>
          <label class="file-select-control sort-control">
            <span>{{ t('dash.sort.label') }}</span>
            <select v-model="sortOption" :aria-label="t('dash.sort.aria')" @change="showOrganizationControls = false">
              <option value="modified-desc">{{ t('dash.sort.modified-desc') }}</option>
              <option value="modified-asc">{{ t('dash.sort.modified-asc') }}</option>
              <option value="name-asc">{{ t('dash.sort.name-asc') }}</option>
              <option value="name-desc">{{ t('dash.sort.name-desc') }}</option>
              <option value="size-desc">{{ t('dash.sort.size-desc') }}</option>
              <option value="size-asc">{{ t('dash.sort.size-asc') }}</option>
            </select>
          </label>
        </div>
        <button
          v-if="currentFiles.length"
          class="bulk-select-toggle"
          type="button"
          :aria-pressed="allVisibleFilesSelected"
          @click="toggleAllVisibleFiles"
        >
          <IconSymbol :name="allVisibleFilesSelected ? 'close' : 'check'" />
          {{ allVisibleFilesSelected ? t('dash.select.none') : t('dash.select.all') }}
        </button>
        <div class="view-mode-control" role="group" :aria-label="t('dash.view.aria')">
          <button
            type="button"
            :class="{ active: viewMode === 'list' }"
            :aria-pressed="viewMode === 'list'"
            :aria-label="t('dash.view.list')"
            @click="viewMode = 'list'"
          >
            <IconSymbol name="list" />
          </button>
          <button
            type="button"
            :class="{ active: viewMode === 'grid' }"
            :aria-pressed="viewMode === 'grid'"
            :aria-label="t('dash.view.grid')"
            @click="viewMode = 'grid'"
          >
            <IconSymbol name="grid" />
          </button>
        </div>
      </div>

      <div v-if="selectedFiles.length" class="bulk-toolbar">
        <span v-if="selectedFiles.length" class="selected-count">{{ tp('dash.bulk.selected', selectedFiles.length) }}</span>
        <div v-if="selectedFiles.length" class="bulk-actions">
          <button type="button" class="bulk-button" :disabled="bulkActionRunning" @click="downloadSelectedFiles">
            <IconSymbol name="download" /> {{ t('dash.bulk.download') }}
          </button>
          <button
            type="button"
            class="bulk-button bulk-delete-button"
            :disabled="bulkActionRunning || readOnlyStorage"
            @click="deleteSelectedFiles"
          >
            <IconSymbol name="trash" /> {{ t('dash.bulk.delete') }}
          </button>
          <button type="button" class="bulk-clear-button" @click="clearSelection">{{ t('dash.bulk.clear') }}</button>
        </div>
        <span v-if="bulkProgress" class="bulk-progress" aria-live="polite">{{ bulkProgress }}</span>
      </div>

      <p v-if="uploadMessage" class="upload-message" role="status">{{ uploadMessage }}</p>
      <section
        v-if="uploadProgress"
        class="upload-progress-panel"
        :aria-label="t('dash.upload.progressPanel')"
      >
        <div class="upload-progress-heading">
          <div class="upload-progress-file">
            <strong :title="uploadProgress.currentName">{{ uploadProgress.currentName }}</strong>
            <span>{{ t('dash.upload.fileCounter', {
              current: Math.min(uploadProgress.completedFiles + 1, uploadProgress.totalFiles),
              total: uploadProgress.totalFiles,
            }) }}</span>
          </div>
          <strong class="upload-progress-percent">{{ currentFilePercent }}%</strong>
        </div>
        <div
          class="upload-progress-track"
          role="progressbar"
          :aria-label="t('dash.upload.currentFileProgress')"
          :aria-valuenow="currentFilePercent"
          aria-valuemin="0"
          aria-valuemax="100"
        ><span :style="{ width: `${currentFilePercent}%` }" /></div>
        <div class="upload-progress-batch-label">
          {{ t('dash.upload.batchProgress', { percent: totalUploadPercent }) }}
        </div>
        <div
          class="upload-progress-track upload-progress-track-batch"
          role="progressbar"
          :aria-label="t('dash.upload.batchProgressLabel')"
          :aria-valuenow="totalUploadPercent"
          aria-valuemin="0"
          aria-valuemax="100"
        ><span :style="{ width: `${totalUploadPercent}%` }" /></div>
      </section>
      <p class="drop-hint">
        <template v-if="currentCollection === 'recent'">{{ t('dash.hint.recent') }} </template>
        <template v-else-if="currentCollection === 'favorites'">{{ t('dash.hint.favorites') }} </template>
        {{ t('dash.hint.drop') }}
      </p>

      <div
        class="files-drop-zone"
        :class="{ 'is-dragging': isDraggingFiles }"
        @dragenter.prevent="handleDragEnter"
        @dragover.prevent
        @dragleave.prevent="handleDragLeave"
        @drop.prevent="handleFileDrop"
      >
        <div v-if="isDraggingFiles" class="drop-overlay" aria-live="polite">
          {{ t('dash.drop.overlay') }}
        </div>
        <div ref="fileList" class="files-panel" :class="{ 'files-panel-grid': viewMode === 'grid' }">
          <div v-if="extras.tagDefs.value.length" class="tag-filter-bar" role="toolbar" :aria-label="t('extra.file.tags')">
            <button type="button" class="tag-chip" :class="{ selected: !tagFilter }" @click="tagFilter = ''">{{ t('extra.toolbar.allTags') }}</button>
            <button
              v-for="tag in extras.tagDefs.value"
              :key="tag.id"
              type="button"
              class="tag-chip"
              :class="{ selected: tagFilter === tag.id }"
              :style="{ '--tag-color': tag.color }"
              :aria-pressed="tagFilter === tag.id"
              @click="tagFilter = tagFilter === tag.id ? '' : tag.id"
            >{{ tag.name }}</button>
          </div>
          <div v-if="viewMode === 'list'" class="files-heading">
            <span>{{ t('dash.heading.name') }}</span>
            <span>{{ t('dash.heading.size') }}</span>
            <span>{{ t('dash.heading.modified') }}</span>
            <span />
          </div>

          <article
            v-for="folder in currentFolders"
            :key="folder.path"
            :data-file-animation-key="`folder:${folder.path}`"
            class="file-row folder-row"
            :class="{ 'grid-item': viewMode === 'grid', 'is-drop-target': dropTargetFolder === folder.path }"
            @dragenter="handleFolderDragEnter($event, folder)"
            @dragover="handleFolderDragOver($event, folder)"
            @dragleave="handleFolderDragLeave($event, folder)"
            @drop="moveDroppedFiles($event, folder)"
          >
            <button class="folder-name" type="button" @click="openFolder(folder)">
              <span class="folder-icon"><IconSymbol name="folder" /></span>
              <strong>{{ folder.name }}</strong>
              <span v-if="dropTargetFolder === folder.path" class="folder-drop-label">{{ t('dash.drop.moveHere') }}</span>
            </button>
            <span class="file-size" :title="t('dash.folder.sizeHint')">{{ formatSize(folder.size ?? 0) }}</span>
            <span class="file-modified" :title="t('dash.folder.modifiedHint')">{{ folder.modified ? formatDate(folder.modified) : '—' }}</span>
            <div class="file-actions">
              <button
                class="icon-action-button"
                type="button"
                :disabled="readOnlyStorage"
                :aria-label="t('dash.folder.moveAria', { name: folder.name })"
                :title="t('dash.folder.move')"
                @click="startManagement(folder, 'folder', 'move')"
              >
                <IconSymbol name="move" />
              </button>
              <button
                class="icon-action-button"
                type="button"
                :disabled="readOnlyStorage"
                :aria-label="t('dash.folder.renameAria', { name: folder.name })"
                :title="t('dash.folder.rename')"
                @click="startManagement(folder, 'folder', 'rename')"
              >
                <IconSymbol name="edit" />
              </button>
              <button
                class="icon-action-button delete-button"
                type="button"
                :disabled="readOnlyStorage"
                :aria-label="t('dash.folder.trashAria', { name: folder.name })"
                :title="t('dash.folder.trash')"
                @click="deleteFolder(folder)"
              >
                <IconSymbol name="trash" />
              </button>
            </div>
          </article>

          <article
            v-for="file in currentFiles"
            :key="file.id"
            :data-file-animation-key="`file:${file.id}`"
            class="file-row"
            :class="{
              'grid-item': viewMode === 'grid',
              'is-selected': selectedFileIds.includes(file.id),
              'is-dragging': draggedFileIds.includes(file.id),
            }"
            :draggable="!readOnlyStorage"
            @dragstart="startFileDrag($event, file)"
            @dragend="finishFileDrag"
          >
            <div class="file-name">
              <input
                v-model="selectedFileIds"
                class="file-select-checkbox"
                type="checkbox"
                :value="file.id"
                :aria-label="t('dash.file.select', { name: file.name })"
              />
              <span class="file-type" :class="`type-${fileCategory(file)}`">
                <button
                  v-if="fileCategory(file) === 'image' && supportsPreview(file)"
                  class="file-thumbnail-button"
                  type="button"
                  :aria-label="t('dash.file.view', { name: file.name })"
                  @click="previewFile(file)"
                >
                  <FileThumbnail :file-key="file.id" :name="file.name" :blob="file.blob" />
                </button>
                <span v-else-if="fileCategory(file) === 'image'" class="file-image-fallback">
                  <IconSymbol name="photo" />
                </span>
                <IconSymbol v-else :name="fileIconName(file)" />
              </span>
              <span class="file-name-copy">
                <button
                  class="file-inline-rename"
                  type="button"
                  :aria-label="t('dash.file.renameAria', { name: file.name })"
                  :title="t('dash.file.rename')"
                  :disabled="readOnlyStorage"
                  @click="startManagement(file, 'file', 'rename')"
                >{{ file.name }}</button>
                <small v-if="isFavorite(file)" class="favorite-label"><IconSymbol name="star" /> {{ t('dash.file.favoriteLabel') }}</small>
                <small v-if="vaultKeySet.has(file.id)" class="favorite-label"><IconSymbol name="shield" /> {{ t('extra.file.vaultLabel') }}</small>
                <span v-if="fileTags(file).length" class="file-tags">
                  <span v-for="tag in fileTags(file)" :key="tag.id" class="tag-chip small selected" :style="{ '--tag-color': tag.color }">{{ tag.name }}</span>
                </span>
              </span>
            </div>
            <span class="file-size">{{ formatSize(file.size) }}</span>
            <span class="file-modified">{{ formatDate(file.modified) }}</span>
            <div class="file-actions">
              <button
                v-if="supportsPreview(file)"
                class="icon-action-button preview-button"
                type="button"
                :aria-label="fileCategory(file) === 'audio' ? t('dash.file.play', { name: file.name }) : t('dash.file.view', { name: file.name })"
                :title="fileCategory(file) === 'audio' ? t('dash.file.playTitle') : t('dash.file.viewTitle')"
                @click="previewFile(file)"
              >
                <IconSymbol :name="fileCategory(file) === 'audio' ? 'audio' : 'eye'" />
              </button>
              <button
                class="icon-action-button favorite-button"
                :class="{ 'is-favorite': isFavorite(file) }"
                type="button"
                :aria-pressed="isFavorite(file)"
                :aria-label="isFavorite(file) ? t('dash.file.unfavoriteAria', { name: file.name }) : t('dash.file.favoriteAria', { name: file.name })"
                :title="isFavorite(file) ? t('dash.file.unfavoriteTitle') : t('dash.file.favoriteTitle')"
                @click="toggleFavorite(file)"
              >
                <IconSymbol name="star" />
              </button>
              <button
                class="icon-action-button"
                type="button"
                :disabled="readOnlyStorage"
                :aria-label="t('dash.file.moveAria', { name: file.name })"
                :title="t('dash.file.move')"
                @click="startManagement(file, 'file', 'move')"
              >
                <IconSymbol name="move" />
              </button>
              <button
                class="icon-action-button"
                type="button"
                :disabled="readOnlyStorage"
                :aria-label="t('dash.file.renameAria', { name: file.name })"
                :title="t('dash.file.rename')"
                @click="startManagement(file, 'file', 'rename')"
              >
                <IconSymbol name="edit" />
              </button>
              <button class="icon-action-button download-button" type="button" :aria-label="t('dash.file.downloadAria', { name: file.name })" :title="t('dash.file.download')" @click="downloadFile(file)"><IconSymbol name="download" /></button>
              <button v-if="awsMode" class="icon-action-button" type="button" :aria-label="t('dash.share.aria', { name: file.name })" :title="t('dash.share.button')" @click="openShare(file)"><IconSymbol name="share" /></button>
              <template v-if="awsMode">
                <button class="icon-action-button" type="button" :title="t('extra.file.tags')" :aria-label="`${t('extra.file.tags')}: ${file.name}`" @click="tagsFile = file"><IconSymbol name="filter" /></button>
                <button class="icon-action-button" type="button" :title="t('extra.file.versions')" :aria-label="`${t('extra.file.versions')}: ${file.name}`" @click="versionsFile = file"><IconSymbol name="clock" /></button>
                <button
                  class="icon-action-button"
                  :class="{ 'is-favorite': vaultKeySet.has(file.id) }"
                  type="button"
                  :title="vaultKeySet.has(file.id) ? t('extra.file.removeVault') : t('extra.file.addVault')"
                  :aria-label="`${vaultKeySet.has(file.id) ? t('extra.file.removeVault') : t('extra.file.addVault')}: ${file.name}`"
                  @click="toggleVaultFile(file)"
                ><IconSymbol name="shield" /></button>
              </template>
              <button class="icon-action-button delete-button" type="button" :disabled="readOnlyStorage" :aria-label="t('dash.file.deleteAria', { name: file.name })" :title="t('dash.file.delete')" @click="deleteFile(file)"><IconSymbol name="trash" /></button>
            </div>
          </article>

          <div v-if="itemCount === 0" class="empty-files">
            <span class="empty-files-icon"><IconSymbol name="folder" /></span>
            <strong>
              {{ search
                ? t('dash.empty.search.title')
                : currentCollection === 'favorites'
                  ? t('dash.empty.favorites.title')
                  : currentCollection === 'recent'
                    ? t('dash.empty.recent.title')
                    : t('dash.empty.folder.title') }}
            </strong>
            <p>
              {{ search
                ? t('dash.empty.search.text')
                : currentCollection === 'favorites'
                  ? t('dash.empty.favorites.text')
                  : currentCollection === 'recent'
                    ? t('dash.empty.recent.text')
                    : t('dash.empty.folder.text') }}
            </p>
          </div>
        </div>
      </div>
      </section>

      <div class="dashboard-information-grid">
        <section class="backup-status-panel" aria-labelledby="backup-status-title">
          <div class="backup-status-heading">
            <div>
              <span class="eyebrow">{{ t('dash.backup.eyebrow') }}</span>
              <h2 id="backup-status-title">{{ t('dash.backup.title') }}</h2>
            </div>
            <NuxtLink class="text-link" to="/backups">{{ t('dash.backup.viewAll') }}</NuxtLink>
          </div>
          <div class="backup-overview">
            <article>
              <span class="backup-overview-icon">●</span>
              <div><small>{{ t('dash.backup.activeDevices') }}</small><strong>{{ activeBackupCount }}</strong></div>
            </article>
            <article>
              <span class="backup-overview-icon">#</span>
              <div><small>{{ t('dash.backup.protectedFiles') }}</small><strong>{{ protectedFileCount }}</strong></div>
            </article>
            <article>
              <span class="backup-overview-icon">↻</span>
              <div><small>{{ t('dash.backup.lastBackup') }}</small><strong>{{ latestDesktopBackup }}</strong></div>
            </article>
          </div>
          <div v-if="desktopBackups.length" class="backup-device-list">
            <article v-for="device in desktopBackups" :key="device.deviceId" class="backup-status-card">
              <div class="backup-status-name">
                <span class="backup-status-dot" :class="{ active: device.active }"></span>
                <div>
                  <strong>{{ device.deviceName }}</strong>
                  <small>{{ device.active ? t('dash.backup.active') : t('dash.backup.inactive') }}</small>
                </div>
              </div>
              <dl>
                <div><dt>{{ t('dash.backup.lastBackup') }}</dt><dd>{{ formatDesktopDate(device.lastBackupAt) }}</dd></div>
                <div><dt>{{ t('dash.backup.nextBackup') }}</dt><dd>{{ formatDesktopDate(device.nextBackupAt) }}</dd></div>
                <div><dt>{{ t('dash.backup.protectedFiles') }}</dt><dd>{{ device.filesBackedUp }}</dd></div>
              </dl>
              <p v-if="device.lastError" class="backup-status-error">{{ device.lastError }}</p>
              <p v-if="device.folders.length" class="backup-status-folders">
                {{ t('dash.backup.protectedFolders') }} {{ device.folders.join(', ') }}
              </p>
            </article>
          </div>
          <div v-else class="backup-empty-state">
            <span><IconSymbol name="cloud-upload" /></span>
            <div>
              <strong>{{ t('dash.backup.emptyTitle') }}</strong>
              <p>{{ t('dash.backup.emptyText') }}</p>
            </div>
            <NuxtLink class="button button-primary button-small" to="/backups">{{ t('dash.backup.configure') }}</NuxtLink>
          </div>
        </section>

        <section v-if="categoryUsage.length" class="category-usage" :aria-label="t('dash.usage.aria')">
          <article v-for="item in categoryUsage" :key="item.category" class="category-usage-card">
            <span class="category-usage-icon" :class="`type-${item.category}`">
              <IconSymbol :name="categoryIconName(item.category)" />
            </span>
            <span class="category-usage-copy">
              <strong>{{ item.label }}</strong>
              <small>{{ tp('dash.usage.files', item.count) }}</small>
            </span>
            <strong class="category-usage-size">{{ formatSize(item.bytes) }}</strong>
          </article>
          <span class="category-usage-total">{{ tp('dash.usage.total', totalFileCount) }}</span>
        </section>
      </div>
    </section>

    <dialog
      ref="trashDialog"
      class="folder-modal trash-confirmation"
      aria-labelledby="trash-confirmation-title"
      aria-describedby="trash-confirmation-message"
      @close="finishTrashConfirmation"
    >
      <h2 id="trash-confirmation-title">{{ t('dash.trash.confirmTitle') }}</h2>
      <p id="trash-confirmation-message">{{ trashConfirmation?.message }}</p>
      <div class="folder-modal-actions">
        <button type="button" class="folder-button" autofocus @click="trashDialog?.close()">{{ t('dash.modal.cancel') }}</button>
        <button type="button" class="upload-button" @click="trashDialog?.close('confirm')">{{ t('dash.trash.confirmAction') }}</button>
      </div>
    </dialog>

    <div v-if="shareFileItem" class="folder-modal-backdrop" role="presentation" @click.self="shareFileItem = null">
      <form class="folder-modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-modal-title" @submit.prevent="createShareLink" @keydown.esc.stop="shareFileItem = null">
        <span class="eyebrow">{{ t('dash.share.eyebrow') }}</span>
        <h2 id="share-modal-title">{{ t('dash.share.title') }}</h2>
        <p class="share-file-name">{{ shareFileItem.name }}</p>
        <p class="share-warning">{{ t('dash.share.warning') }}</p>
        <label class="modal-field">
          <span>{{ t('dash.share.duration') }}</span>
          <select v-model.number="shareDuration" :disabled="shareLoading" autofocus @change="shareUrl = ''; shareCopied = false">
            <option :value="3600">{{ t('dash.share.hour') }}</option>
            <option :value="86400">{{ t('dash.share.day') }}</option>
            <option :value="604800">{{ t('dash.share.week') }}</option>
          </select>
        </label>
        <label class="modal-field">
          <span>{{ t('extra.share.limit') }}</span>
          <select v-model.number="shareMaxDownloads" :disabled="shareLoading" @change="shareUrl = ''; shareCopied = false">
            <option :value="0">{{ t('extra.share.unlimited') }}</option>
            <option :value="1">{{ t('extra.share.once') }}</option>
            <option v-for="count in [3, 5, 10]" :key="count" :value="count">{{ t('extra.share.n', { count }) }}</option>
          </select>
        </label>
        <label v-if="shareUrl" class="modal-field share-link-field">
          <span>{{ t('dash.share.link') }}</span>
          <input :value="shareUrl" type="text" readonly @focus="($event.target as HTMLInputElement).select()" />
        </label>
        <p v-if="shareError" class="share-error" role="alert">{{ shareError }}</p>
        <p v-if="shareCopied" class="share-success" role="status">{{ t('dash.share.copied') }}</p>
        <div class="folder-modal-actions">
          <button type="button" class="folder-button" @click="shareFileItem = null">{{ t('dash.preview.close') }}</button>
          <button v-if="shareUrl" type="button" class="folder-button" @click="copyShareLink">{{ t('dash.share.copy') }}</button>
          <button type="submit" class="upload-button" :disabled="shareLoading">
            {{ shareLoading ? t('dash.share.creating') : shareUrl ? t('dash.share.newLink') : t('dash.share.create') }}
          </button>
        </div>
      </form>
    </div>

    <VaultModal v-if="showVault" @close="showVault = false" @changed="reloadAfterExtras" />
    <DuplicatesModal v-if="showDuplicates" :read-only="readOnlyStorage" @close="showDuplicates = false" @changed="reloadAfterExtras" />
    <TagsModal v-if="tagsFile" :file-key="tagsFile.id" :file-name="tagsFile.name" @close="tagsFile = null" />
    <VersionsModal v-if="versionsFile" :file-key="versionsFile.id" :file-name="versionsFile.name" :read-only="readOnlyStorage" @close="versionsFile = null" @restored="reloadAfterExtras" />

    <div v-if="showFolderModal" class="folder-modal-backdrop" role="presentation" @click.self="showFolderModal = false">
      <form class="folder-modal" @submit.prevent="confirmCreateFolder">
        <span class="eyebrow">{{ t('dash.modal.folder.eyebrow') }}</span>
        <h2>{{ t('dash.modal.folder.title') }}</h2>
        <input id="folder-name" v-model="newFolderName" type="text" :placeholder="t('dash.modal.folder.placeholder')" maxlength="80" />
        <div class="folder-modal-actions">
          <button type="button" class="folder-button" @click="showFolderModal = false">{{ t('dash.modal.cancel') }}</button>
          <button type="submit" class="upload-button">{{ t('dash.modal.folder.create') }}</button>
        </div>
      </form>
    </div>

    <div v-if="managementTarget" class="folder-modal-backdrop" role="presentation" @click.self="closeManagement">
      <form class="folder-modal management-modal" @submit.prevent="saveManagement">
        <span class="eyebrow">{{ managementMode === 'move' ? t('dash.modal.move.eyebrow') : t('dash.modal.rename.eyebrow') }}</span>
        <h2>{{ managementMode === 'move' ? t('dash.modal.move.title') : t('dash.modal.rename.title') }}</h2>
        <label class="modal-field">
          <span>{{ t('dash.modal.field.name') }}</span>
          <input
            v-model="managementName"
            type="text"
            maxlength="160"
            required
            autofocus
            @focus="($event.target as HTMLInputElement).select()"
          />
        </label>
        <label v-if="managementMode === 'move'" class="modal-field">
          <span>{{ t('dash.modal.field.moveTo') }}</span>
          <select v-model="destinationFolder">
            <option v-for="folder in destinationFolders" :key="folder.path" :value="folder.path">
              {{ folder.name }}
            </option>
          </select>
        </label>
        <div class="folder-modal-actions">
          <button type="button" class="folder-button" :disabled="managingItem" @click="closeManagement">{{ t('dash.modal.cancel') }}</button>
          <button type="submit" class="upload-button" :disabled="managingItem">
            <IconSymbol :name="managementMode === 'move' ? 'move' : 'check'" />
            {{ managingItem ? t('dash.modal.saving') : managementMode === 'move' ? t('dash.modal.move.save') : t('dash.modal.rename.save') }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="previewFileItem" class="preview-modal-backdrop" role="presentation" @click.self="closePreview">
      <section
        class="preview-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="t('dash.preview.aria', { name: previewFileItem.name })"
      >
        <header class="preview-modal-header">
          <h2>{{ previewFileItem.name }}</h2>
          <button class="preview-close-button" type="button" :aria-label="t('dash.preview.closeAria')" @click="closePreview">
            {{ t('dash.preview.close') }}
          </button>
        </header>
        <div class="preview-content">
          <p v-if="previewLoading" class="preview-status">{{ t('dash.preview.loading') }}</p>
          <p v-else-if="previewError" class="preview-status preview-error">{{ previewError }}</p>
          <audio
            v-else-if="previewContentType.startsWith('audio/')"
            class="preview-audio"
            controls
            preload="metadata"
          >
            <source :src="previewUrl" :type="previewContentType" />
            {{ t('dash.preview.audioUnsupported') }}
          </audio>
          <img
            v-else-if="previewContentType.startsWith('image/')"
            class="preview-image"
            :src="previewUrl"
            :alt="previewFileItem.name"
            referrerpolicy="no-referrer"
          />
          <iframe
            v-else-if="previewContentType === 'application/pdf'"
            class="preview-frame"
            :src="previewUrl"
            :title="t('dash.preview.aria', { name: previewFileItem.name })"
            referrerpolicy="no-referrer"
          />
          <iframe
            v-else
            class="preview-frame preview-text-frame"
            :src="previewUrl"
            :title="t('dash.preview.aria', { name: previewFileItem.name })"
            referrerpolicy="no-referrer"
            sandbox=""
          />
        </div>
      </section>
    </div>
  </main>
</template>
