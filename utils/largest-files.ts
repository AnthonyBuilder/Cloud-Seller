export type LargestFile = { key: string; name: string; folder: string; size: number }

export function addLargestFile(files: LargestFile[], key: string, prefix: string, size: number) {
  const relative = key.slice(prefix.length)
  const separator = relative.lastIndexOf('/')
  files.push({
    key,
    name: relative.slice(separator + 1),
    folder: separator < 0 ? '/' : `/${relative.slice(0, separator + 1)}`,
    size,
  })
  files.sort((a, b) => b.size - a.size || a.key.localeCompare(b.key))
  if (files.length > 5) files.pop()
}
