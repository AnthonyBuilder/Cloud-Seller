import { randomBytes } from 'node:crypto'
import { GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { PutCommand } from '@aws-sdk/lib-dynamodb'
import { isShareableFileKey, isShareDuration } from '../../../utils/file-sharing'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const user = await requireUser(event)
  const body = await readBody<{ key?: unknown; expiresIn?: unknown; maxDownloads?: unknown } | null>(event)
  if (!body || !isShareableFileKey(body.key, userPrefix(user.sub))) {
    throw createError({ statusCode: 403, statusMessage: 'You cannot share this file' })
  }
  if (!isShareDuration(body.expiresIn)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid share link duration' })
  }

  await assertVaultAccess(event, user.sub, [body.key])

  const client = createS3Client()
  const bucket = requireS3Bucket()
  await client.send(new HeadObjectCommand({ Bucket: bucket, Key: body.key }))

  // Link autodestrutivo: o limite de acessos é controlado pelo servidor (/s/<token>), não pela URL do S3.
  if (body.maxDownloads !== undefined && body.maxDownloads !== null) {
    const max = Number(body.maxDownloads)
    if (!Number.isInteger(max) || max < 1 || max > 100) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid download limit' })
    }
    const token = randomBytes(24).toString('base64url')
    const expiresAt = Date.now() + body.expiresIn * 1000
    const { client: dynamo, table } = requireDynamo()
    await dynamo.send(new PutCommand({
      TableName: table,
      Item: {
        userId: `share#${token}`,
        sub: user.sub,
        key: body.key,
        remaining: max,
        maxDownloads: max,
        expiresAt,
        ttl: Math.floor(expiresAt / 1000) + 86400,
      },
    }))
    return { url: `${getRequestURL(event).origin}/s/${token}`, maxDownloads: max }
  }

  const credentials = await client.config.credentials()
  if (credentials.sessionToken && !credentials.expiration) {
    throw createError({ statusCode: 503, statusMessage: 'Cannot verify when temporary storage credentials expire' })
  }
  if (credentials.expiration && credentials.expiration.getTime() < Date.now() + body.expiresIn * 1000 + 60_000) {
    throw createError({ statusCode: 503, statusMessage: 'Storage credentials expire before the selected link duration' })
  }
  const name = body.key.split('/').pop() || 'download'
  const encodedName = encodeURIComponent(name).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  const url = await getSignedUrl(client, new GetObjectCommand({
    Bucket: bucket,
    Key: body.key,
    ResponseContentDisposition: `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
  }), { expiresIn: body.expiresIn })

  return { url }
})
