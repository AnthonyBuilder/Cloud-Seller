import { PutCommand } from '@aws-sdk/lib-dynamodb'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{
    deviceId?: unknown
    deviceName?: unknown
    active?: unknown
    folders?: unknown
    lastBackupAt?: unknown
    lastError?: unknown
    nextBackupAt?: unknown
    filesBackedUp?: unknown
  }>(event)

  const deviceId = String(body.deviceId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
  if (!deviceId) throw createError({ statusCode: 400, message: 'Device identifier is required' })

  const folders = Array.isArray(body.folders)
    ? body.folders.filter((folder): folder is string => typeof folder === 'string').slice(0, 100)
    : []
  const status = {
    userId: `backup-status#${user.sub}#${deviceId}`,
    sub: user.sub,
    deviceId,
    deviceName: String(body.deviceName || deviceId).slice(0, 80),
    active: body.active === true,
    folders,
    lastBackupAt: typeof body.lastBackupAt === 'string' ? body.lastBackupAt : undefined,
    lastError: typeof body.lastError === 'string' ? body.lastError.slice(0, 500) : undefined,
    nextBackupAt: typeof body.nextBackupAt === 'string' ? body.nextBackupAt : undefined,
    filesBackedUp: Number.isSafeInteger(body.filesBackedUp) ? Math.max(0, Number(body.filesBackedUp)) : 0,
    updatedAt: new Date().toISOString(),
  }

  const config = useRuntimeConfig()
  const tableName = process.env.DYNAMODB_TABLE || config.dynamodbTable
  if (!tableName) throw createError({ statusCode: 503, message: 'Subscription storage is not configured' })

  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb')
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({
    region: process.env.DYNAMODB_REGION
      || (config as { dynamodbRegion?: string }).dynamodbRegion
      || getAwsRegion(),
    credentials: getAwsCredentials(),
  }))
  try {
    await client.send(new PutCommand({ TableName: String(tableName), Item: status }))
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido'
    throw createError({
      statusCode: 503,
      statusMessage: `Não foi possível sincronizar o backup no DynamoDB: ${detail.slice(0, 240)}`,
      cause: error,
    })
  }
  return { ok: true }
})
