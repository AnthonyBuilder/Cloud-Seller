export type TagDef = { id: string; name: string; color: string }

type Meta = {
  tagDefs: TagDef[]
  tags: Record<string, string[]>
  vault: { configured: boolean; unlocked: boolean; keys: string[] }
}

const VAULT_TOKEN_KEY = 'cloud-seller-vault-token'

// Etiquetas e cofre privado, sincronizados com o servidor (DynamoDB).
export function useFileExtras() {
  const tagDefs = useState<TagDef[]>('extras-tag-defs', () => [])
  const tags = useState<Record<string, string[]>>('extras-tags', () => ({}))
  const vault = useState('extras-vault', () => ({ configured: false, unlocked: false, keys: [] as string[] }))

  function baseHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${localStorage.getItem('cloud-seller-id-token')}` }
  }

  function vaultToken() {
    const stored = sessionStorage.getItem(VAULT_TOKEN_KEY) || ''
    const expires = Number(stored.split('.')[0])
    if (!stored || !Number.isFinite(expires) || expires < Date.now()) {
      sessionStorage.removeItem(VAULT_TOKEN_KEY)
      return ''
    }
    return stored
  }

  function headers(): Record<string, string> {
    const token = vaultToken()
    return token ? { ...baseHeaders(), 'x-vault-token': token } : baseHeaders()
  }

  async function loadMeta() {
    const meta = await $fetch<Meta>('/api/files/meta', { headers: headers() })
    tagDefs.value = meta.tagDefs
    tags.value = meta.tags
    vault.value = meta.vault
  }

  async function saveTags(nextDefs: TagDef[], nextTags: Record<string, string[]>) {
    const saved = await $fetch<{ tagDefs: TagDef[]; tags: Record<string, string[]> }>('/api/files/tags', {
      method: 'PUT',
      headers: headers(),
      body: { tagDefs: nextDefs, tags: nextTags },
    })
    tagDefs.value = saved.tagDefs
    tags.value = saved.tags
  }

  async function authenticateVault(path: 'setup' | 'unlock', password: string) {
    const result = await $fetch<{ token: string }>(`/api/vault/${path}`, {
      method: 'POST',
      headers: baseHeaders(),
      body: { password },
    })
    sessionStorage.setItem(VAULT_TOKEN_KEY, result.token)
    await loadMeta()
  }

  async function lockVault() {
    sessionStorage.removeItem(VAULT_TOKEN_KEY)
    await loadMeta()
  }

  async function setVaultFiles(keys: string[], action: 'add' | 'remove') {
    await $fetch('/api/vault/files', { method: 'POST', headers: headers(), body: { keys, action } })
    await loadMeta()
  }

  return { tagDefs, tags, vault, headers, loadMeta, saveTags, authenticateVault, lockVault, setVaultFiles }
}
