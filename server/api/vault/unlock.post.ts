const attempts = new Map<string, { count: number; resetAt: number }>()
const MAX_ATTEMPTS = 5
const WINDOW_MS = 10 * 60 * 1000

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const user = await requireUser(event)
  const body = await readBody<{ password?: unknown } | null>(event)
  const password = typeof body?.password === 'string' ? body.password : ''

  const state = attempts.get(user.sub)
  if (state && state.resetAt > Date.now() && state.count >= MAX_ATTEMPTS) {
    throw createError({ statusCode: 429, statusMessage: 'Muitas tentativas. Tente novamente em alguns minutos.' })
  }

  const meta = await loadMeta(user.sub)
  if (!meta.vault) throw createError({ statusCode: 409, statusMessage: 'O cofre ainda não foi configurado' })
  if (!verifyPassword(password, meta.vault)) {
    const current = state && state.resetAt > Date.now() ? state : { count: 0, resetAt: Date.now() + WINDOW_MS }
    attempts.set(user.sub, { ...current, count: current.count + 1 })
    throw createError({ statusCode: 401, statusMessage: 'Senha do cofre incorreta' })
  }
  attempts.delete(user.sub)
  return issueVaultToken(user.sub)
})
