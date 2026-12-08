type ListedFile = {
  key: string
  name: string
  folder: string
  size: number
  modified: string
}

export function collectFavoriteFiles(files: ListedFile[], favoriteIds: string[]) {
  const favorites = new Set(favoriteIds)
  return files.filter(file => favorites.has(file.key)).map(file => ({
    id: file.key,
    name: file.name,
    folder: file.folder,
    size: file.size,
    modified: Date.parse(file.modified),
    mime: '',
  }))
}
