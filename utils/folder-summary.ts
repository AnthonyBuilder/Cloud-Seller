type StorageObject = {
  Key?: string
  Size?: number
  LastModified?: Date
}

export function summarizeFolders(objects: StorageObject[], prefix: string, parent: string) {
  const folders = new Map<string, { name: string; path: string; size: number; modified: string }>()
  for (const object of objects) {
    if (!object.Key?.startsWith(prefix)) continue
    const relative = object.Key.slice(prefix.length)
    const separator = relative.indexOf('/')
    if (separator <= 0) continue
    const name = relative.slice(0, separator)
    let folder = folders.get(name)
    if (!folder) {
      folder = { name, path: `${parent}${name}/`, size: 0, modified: '' }
      folders.set(name, folder)
    }
    folder.size += object.Size ?? 0
    const modified = object.LastModified?.toISOString() ?? ''
    if (modified > folder.modified) folder.modified = modified
  }
  return Array.from(folders.values())
}
