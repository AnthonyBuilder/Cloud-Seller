import { DeleteCommand } from '@aws-sdk/lib-dynamodb'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ deviceId?: unknown }>(event)
  const deviceId = String(body.deviceId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
  if (!deviceId) {
    throw createError({ statusCode: 400, statusMessage: 'Device identifier is required' })
  }

  const config = useRuntimeConfig()
  const tableName = process.env.DYNAMODB_TABLE || config.dynamodbTable
  if (!tableName) {
    throw createError({ statusCode: 503, statusMessage: 'DYNAMODB_TABLE não está configurado no servidor.' })
  }

  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb')
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({
    region: process.env.DYNAMODB_REGION
      || (config as { dynamodbRegion?: string }).dynamodbRegion
      || getAwsRegion(),
    credentials: getAwsCredentials(),
  }))

  await client.send(new DeleteCommand({
    TableName: String(tableName),
    Key: {
      userId: `backup-status#${user.sub}#${deviceId}`,
    },
  }))

  return { ok: true }
})
