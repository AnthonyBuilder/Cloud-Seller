import { GetObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { UpdateCommand } from '@aws-sdk/lib-dynamodb'

// Resgata um link autodestrutivo: cada acesso consome uma unidade do limite de forma atômica.
export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  setHeader(event, 'Referrer-Policy', 'no-referrer')
  setHeader(event, 'X-Robots-Tag', 'noindex')
  const token = String(getRouterParam(event, 'token') || '')
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) {
    throw createError({ statusCode: 404, statusMessage: 'Link inválido ou expirado' })
  }

  const { client: dynamo, table } = requireDynamo()
  let item: Record<string, unknown> | undefined
  try {
    const result = await dynamo.send(new UpdateCommand({
      TableName: table,
      Key: { userId: `share#${token}` },
      UpdateExpression: 'SET remaining = remaining - :one',
      ConditionExpression: 'attribute_exists(userId) AND remaining > :zero AND expiresAt > :now',
      ExpressionAttributeValues: { ':one': 1, ':zero': 0, ':now': Date.now() },
      ReturnValues: 'ALL_NEW',
    }))
    item = result.Attributes
  } catch (error) {
    if ((error as { name?: string }).name === 'ConditionalCheckFailedException') {
      throw createError({ statusCode: 410, statusMessage: 'Este link expirou ou já atingiu o limite de acessos' })
    }
    throw error
  }

  const key = String(item?.key || '')
  const name = key.split('/').pop() || 'download'
  const encodedName = encodeURIComponent(name).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  const url = await getSignedUrl(createS3Client(), new GetObjectCommand({
    Bucket: requireS3Bucket(),
    Key: key,
    ResponseContentDisposition: `attachment; filename="download"; filename*=UTF-8''${encodedName}`,
  }), { expiresIn: 60 })
  return sendRedirect(event, url, 302)
})
