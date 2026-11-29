import { ScanCommand } from '@aws-sdk/lib-dynamodb'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const config = useRuntimeConfig()
  const tableName = process.env.DYNAMODB_TABLE || config.dynamodbTable
  if (!tableName) {
    throw createError({ statusCode: 503, statusMessage: 'DYNAMODB_TABLE não está configurado no servidor.' })
  }

  let response
  try {
    const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
    const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb')
    const client = DynamoDBDocumentClient.from(new DynamoDBClient({
      region: process.env.DYNAMODB_REGION
        || (config as { dynamodbRegion?: string }).dynamodbRegion
        || process.env.S3_REGION
        || getAwsRegion(),
      credentials: getAwsCredentials(),
    }))
    response = await client.send(new ScanCommand({
      TableName: String(tableName),
      FilterExpression: '#subject = :sub AND begins_with(#userId, :prefix)',
      ExpressionAttributeNames: {
        '#subject': 'sub',
        '#userId': 'userId',
      },
      ExpressionAttributeValues: {
        ':sub': user.sub,
        ':prefix': 'backup-status#',
      },
      ConsistentRead: true,
    }))
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido'
    throw createError({
      statusCode: 503,
      statusMessage: `Não foi possível consultar os backups no DynamoDB: ${detail.slice(0, 240)}`,
      cause: error,
    })
  }
  const devices = (response.Items || [])
    .filter(item => typeof item.deviceId === 'string')
    .map(item => ({
      deviceId: item.deviceId,
      deviceName: item.deviceName || item.deviceId,
      active: item.active === true,
      folders: Array.isArray(item.folders) ? item.folders : [],
      lastBackupAt: item.lastBackupAt,
      lastError: item.lastError,
      nextBackupAt: item.nextBackupAt,
      filesBackedUp: Number(item.filesBackedUp) || 0,
      updatedAt: item.updatedAt,
    }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))

  return { devices }
})
