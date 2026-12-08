import { ListObjectsV2Command } from '@aws-sdk/client-s3'
import { summarizeFolders } from '../../../utils/folder-summary'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const query = getQuery(event)
  const allFiles = query.all === 'true'
  const folder = safeFolder(query.folder)
  const userPath = userPrefix(user.sub)
  const prefix = allFiles
    ? userPath
    : `${userPath}${folder === '/' ? '' : folder.slice(1)}`

  const client = createS3Client()
  const objects = []
  let continuationToken: string | undefined
  do {
    const response = await client.send(new ListObjectsV2Command({
      Bucket: requireS3Bucket(),
      Prefix: prefix,
      ContinuationToken: continuationToken,
    }))
    objects.push(...(response.Contents || []))
    continuationToken = response.NextContinuationToken
  } while (continuationToken)

  if (!isVaultUnlocked(event, user.sub)) {
    const hidden = new Set((await loadMeta(user.sub)).vaultKeys)
    if (hidden.size) {
      for (let index = objects.length - 1; index >= 0; index--) {
        if (hidden.has(objects[index].Key || '')) objects.splice(index, 1)
      }
    }
  }

  if (allFiles) {
    const files = objects
      .filter(item => item.Key && !item.Key.endsWith('/'))
      .map(item => {
        const key = item.Key!
        const relative = key.slice(userPath.length)
        const separator = relative.lastIndexOf('/')
        return {
          key,
          name: relative.slice(separator + 1),
          folder: separator < 0 ? '/' : `/${relative.slice(0, separator + 1)}`,
          size: item.Size || 0,
          modified: item.LastModified?.toISOString() || '',
          etag: item.ETag || '',
        }
      })
    return { folder: '/', folders: [], files }
  }

  const folders = summarizeFolders(objects, prefix, folder)

  const files = objects
    .filter(item => item.Key && item.Key !== prefix && !item.Key.slice(prefix.length).includes('/'))
    .map(item => ({
      key: item.Key!,
      name: item.Key!.slice(prefix.length),
      size: item.Size || 0,
      modified: item.LastModified?.toISOString() || '',
      etag: item.ETag || '',
    }))

  return { folder, folders, files }
})
