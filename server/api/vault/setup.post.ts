export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ password?: unknown } | null>(event)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < 8 || password.length > 128) {
    throw createError({ statusCode: 400, statusMessage: 'A senha do cofre deve ter entre 8 e 128 caracteres' })
  }
  const meta = await loadMeta(user.sub)
  if (meta.vault) {
    throw createError({ statusCode: 409, statusMessage: 'O cofre já foi configurado' })
  }
  await saveMeta(user.sub, { ...meta, vault: hashPassword(password) })
  return { ok: true, ...issueVaultToken(user.sub) }
})
