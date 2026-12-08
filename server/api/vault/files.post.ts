export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  if (!isVaultUnlocked(event, user.sub)) {
    throw createError({ statusCode: 423, statusMessage: 'Desbloqueie o cofre para continuar' })
  }
  const body = await readBody<{ keys?: unknown; action?: unknown } | null>(event)
  const prefix = userPrefix(user.sub)
  const keys = Array.isArray(body?.keys)
    ? body.keys.filter((key): key is string => typeof key === 'string' && key.startsWith(prefix) && !key.endsWith('/')).slice(0, 500)
    : []
  if (!keys.length || (body?.action !== 'add' && body?.action !== 'remove')) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid vault payload' })
  }

  const meta = await loadMeta(user.sub)
  const next = new Set(meta.vaultKeys)
  for (const key of keys) body.action === 'add' ? next.add(key) : next.delete(key)
  await saveMeta(user.sub, { ...meta, vaultKeys: [...next].slice(0, 3000) })
  return { keys: [...next] }
})
