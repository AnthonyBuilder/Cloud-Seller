import { CopyObjectCommand } from '@aws-sdk/client-s3'
import { assertTrialNotExpired } from '../../../utils/subscriptions'

// Restaurar cria uma nova versão atual a partir da versão escolhida; nenhuma versão é apagada.
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  await assertTrialNotExpired(user.sub)
  const body = await readBody<{ key?: unknown; versionId?: unknown } | null>(event)
  const key = String(body?.key || '')
  const versionId = String(body?.versionId || '')
  if (!key.startsWith(userPrefix(user.sub)) || key.endsWith('/') || !/^[\w.-]{1,512}$/.test(versionId)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid restore request' })
  }
  await assertVaultAccess(event, user.sub, [key])

  const bucket = requireS3Bucket()
  const encodedKey = key.split('/').map(segment => encodeURIComponent(segment)).join('/')
  await createS3Client().send(new CopyObjectCommand({
    Bucket: bucket,
    Key: key,
    CopySource: `${bucket}/${encodedKey}?versionId=${encodeURIComponent(versionId)}`,
    MetadataDirective: 'COPY',
  }))
  return { ok: true }
})
