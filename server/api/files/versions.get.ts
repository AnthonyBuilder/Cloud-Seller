import { ListObjectVersionsCommand } from '@aws-sdk/client-s3'

// Requer versionamento ativado no bucket; sem ele só existe a versão atual.
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const user = await requireUser(event)
  const key = String(getQuery(event).key || '')
  if (!key.startsWith(userPrefix(user.sub)) || key.endsWith('/')) {
    throw createError({ statusCode: 403, statusMessage: 'You cannot access this file' })
  }
  await assertVaultAccess(event, user.sub, [key])

  const response = await createS3Client().send(new ListObjectVersionsCommand({
    Bucket: requireS3Bucket(),
    Prefix: key,
    MaxKeys: 100,
  }))
  const versions = (response.Versions || [])
    .filter(item => item.Key === key && item.VersionId)
    .map(item => ({
      versionId: item.VersionId!,
      size: item.Size || 0,
      modified: item.LastModified?.toISOString() || '',
      current: item.IsLatest === true,
    }))
    .sort((a, b) => b.modified.localeCompare(a.modified))
  return { versions, versioned: versions.some(item => item.versionId !== 'null') }
})
