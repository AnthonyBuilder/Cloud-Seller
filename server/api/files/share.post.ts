import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { isShareableFileKey, isShareDuration } from '../../../utils/file-sharing'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const user = await requireUser(event)
  const body = await readBody<{ key?: unknown; expiresIn?: unknown } | null>(event)
  if (!body || !isShareableFileKey(body.key, userPrefix(user.sub))) {
    throw createError({ statusCode: 403, statusMessage: 'You cannot share this file' })
  }
  if (!isShareDuration(body.expiresIn)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid share link duration' })
  }

  const client = createS3Client()
  const bucket = requireS3Bucket()
  const credentials = await client.config.credentials()
  if (credentials.sessionToken && !credentials.expiration) {
    throw createError({ statusCode: 503, statusMessage: 'Cannot verify when temporary storage credentials expire' })
  }
  if (credentials.expiration && credentials.expiration.getTime() < Date.now() + body.expiresIn * 1000 + 60_000) {
    throw createError({ statusCode: 503, statusMessage: 'Storage credentials expire before the selected link duration' })
  }
  await client.send(new HeadObjectCommand({ Bucket: bucket, Key: body.key }))
  const name = body.key.split('/').pop() || 'download'
  const encodedName = encodeURIComponent(name).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  const url = await getSignedUrl(client, new GetObjectCommand({
    Bucket: bucket,
    Key: body.key,
    ResponseContentDisposition: `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
  }), { expiresIn: body.expiresIn })

  return { url }
})
