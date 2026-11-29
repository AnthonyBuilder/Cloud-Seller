import { ScanCommand } from '@aws-sdk/lib-dynamodb'

export default defineEventHandler(async (event) => {
  let user
  try {
    user = await requireUser(event)
  } catch (error) {
    throw error
  }
  const config = useRuntimeConfig()
  const tableName = process.env.DYNAMODB_TABLE || config.dynamodbTable
  if (!tableName) throw createError({ statusCode: 503, message: 'Subscription storage is not configured' })

  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb')
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb')
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({
    region: process.env.DYNAMODB_REGION || getAwsRegion(),
    credentials: getAwsCredentials(),
  }))
  const response = await client.send(new ScanCommand({
    TableName: String(tableName),
    FilterExpression: 'sub = :sub AND begins_with(userId, :prefix)',
    ExpressionAttributeValues: {
      ':sub': user.sub,
      ':prefix': 'backup-status#',
    },
  }))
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
