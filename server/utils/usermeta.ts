import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb'

export type TagDef = { id: string; name: string; color: string }
export type UserMeta = {
  tagDefs: TagDef[]
  tags: Record<string, string[]>
  vaultKeys: string[]
  vault?: { salt: string; hash: string }
}

const metaId = (sub: string) => `meta#${sub}`

export async function loadMeta(sub: string): Promise<UserMeta> {
  const { client, table } = requireDynamo()
  const result = await client.send(new GetCommand({ TableName: table, Key: { userId: metaId(sub) }, ConsistentRead: true }))
  const item = result.Item || {}
  return {
    tagDefs: Array.isArray(item.tagDefs) ? item.tagDefs : [],
    tags: item.tags && typeof item.tags === 'object' ? item.tags : {},
    vaultKeys: Array.isArray(item.vaultKeys) ? item.vaultKeys : [],
    vault: item.vault,
  }
}

export async function saveMeta(sub: string, meta: UserMeta) {
  const { client, table } = requireDynamo()
  await client.send(new PutCommand({
    TableName: table,
    Item: { userId: metaId(sub), sub, ...meta, updatedAt: new Date().toISOString() },
  }))
}
