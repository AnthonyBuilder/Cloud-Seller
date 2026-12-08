export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const user = await requireUser(event)
  const meta = await loadMeta(user.sub)
  const unlocked = isVaultUnlocked(event, user.sub)
  return {
    tagDefs: meta.tagDefs,
    tags: meta.tags,
    vault: { configured: Boolean(meta.vault), unlocked, keys: unlocked ? meta.vaultKeys : [] },
  }
})
