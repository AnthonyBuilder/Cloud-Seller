import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

const TOKEN_TTL_MS = 15 * 60 * 1000

function secret() {
  const config = useRuntimeConfig()
  const value = process.env.VAULT_SECRET || config.s3SecretAccessKey || process.env.S3_SECRET_ACCESS_KEY
  if (!value) throw createError({ statusCode: 503, statusMessage: 'VAULT_SECRET não está configurado no servidor.' })
  return String(value)
}

export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') }
}

export function verifyPassword(password: string, vault: { salt: string; hash: string }) {
  const expected = Buffer.from(vault.hash, 'hex')
  const actual = scryptSync(password, vault.salt, 64)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

function sign(sub: string, expires: number) {
  return createHmac('sha256', secret()).update(`${sub}.${expires}`).digest('hex')
}

export function issueVaultToken(sub: string) {
  const expires = Date.now() + TOKEN_TTL_MS
  return { token: `${expires}.${sign(sub, expires)}`, expiresAt: expires }
}

export function isVaultUnlocked(event: H3Event, sub: string) {
  const [expiresText, signature] = String(getHeader(event, 'x-vault-token') || '').split('.')
  const expires = Number(expiresText)
  if (!signature || !Number.isFinite(expires) || expires < Date.now()) return false
  const expected = Buffer.from(sign(sub, expires))
  const actual = Buffer.from(signature)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

// Bloqueia o acesso a arquivos do cofre quando ele não foi desbloqueado nesta requisição.
export async function assertVaultAccess(event: H3Event, sub: string, keys: string[]) {
  const meta = await loadMeta(sub)
  if (!meta.vaultKeys.some(key => keys.includes(key))) return
  if (!isVaultUnlocked(event, sub)) {
    throw createError({ statusCode: 423, statusMessage: 'Este arquivo está no cofre. Desbloqueie o cofre para continuar.' })
  }
}
