const COLOR = /^#[0-9a-fA-F]{6}$/

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const prefix = userPrefix(user.sub)
  const body = await readBody<{ tagDefs?: unknown; tags?: unknown } | null>(event)
  if (!body || !Array.isArray(body.tagDefs) || !body.tags || typeof body.tags !== 'object') {
    throw createError({ statusCode: 400, statusMessage: 'Invalid tags payload' })
  }

  const tagDefs = body.tagDefs.slice(0, 50).flatMap((item: Record<string, unknown>) => {
    const id = String(item?.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
    const name = String(item?.name || '').trim().slice(0, 30)
    return id && name && COLOR.test(String(item?.color)) ? [{ id, name, color: String(item.color) }] : []
  })
  const known = new Set(tagDefs.map(tag => tag.id))
  const tags: Record<string, string[]> = {}
  for (const [key, ids] of Object.entries(body.tags as Record<string, unknown>).slice(0, 3000)) {
    if (!key.startsWith(prefix) || !Array.isArray(ids)) continue
    const valid = ids.filter((id): id is string => typeof id === 'string' && known.has(id)).slice(0, 10)
    if (valid.length) tags[key] = valid
  }

  const meta = await loadMeta(user.sub)
  await saveMeta(user.sub, { ...meta, tagDefs, tags })
  return { tagDefs, tags }
})
