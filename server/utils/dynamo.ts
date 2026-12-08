import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb'

export function requireDynamo() {
  const config = useRuntimeConfig()
  const tableName = process.env.DYNAMODB_TABLE || config.dynamodbTable
  if (!tableName) {
    throw createError({ statusCode: 503, statusMessage: 'DYNAMODB_TABLE não está configurado no servidor.' })
  }
  const client = DynamoDBDocumentClient.from(new DynamoDBClient({
    region: process.env.DYNAMODB_REGION
      || (config as { dynamodbRegion?: string }).dynamodbRegion
      || getAwsRegion(),
    credentials: getAwsCredentials(),
  }), { marshallOptions: { removeUndefinedValues: true } })
  return { client, table: String(tableName) }
}
