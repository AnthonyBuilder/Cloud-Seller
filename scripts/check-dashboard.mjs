import assert from 'node:assert/strict'
import { isShareableFileKey, isShareDuration } from '../utils/file-sharing.ts'
import { animateFileItems } from '../utils/file-item-animation.ts'
import { formatSize } from '../utils/format-size.ts'
import { summarizeFolders } from '../utils/folder-summary.ts'
import { addLargestFile } from '../utils/largest-files.ts'
import { collectFavoriteFiles } from '../utils/favorite-files.ts'

assert.equal(formatSize(0, 'en-US'), '0 B')
assert.equal(formatSize(158_700_000, 'en-US'), '158.7 MB')
assert.equal(formatSize(100_000_000_000, 'en-US'), '100.0 GB')
assert.equal(formatSize(99_841_300_000, 'en-US'), '99.8 GB')
assert.equal(formatSize(99_841_300_000, 'pt-BR'), '99,8 GB')

const favoriteFiles = collectFavoriteFiles([
  { key: 'root.txt', name: 'root.txt', folder: '/', size: 2, modified: '2026-01-01T00:00:00.000Z' },
  { key: 'nested/file.txt', name: 'file.txt', folder: '/nested/', size: 7, modified: '2026-01-02T00:00:00.000Z' },
  { key: 'nested/unknown.txt', name: 'unknown.txt', folder: '/nested/', size: 0, modified: '' },
], ['nested/file.txt', 'nested/unknown.txt', 'missing.txt'])
assert.deepEqual(favoriteFiles.map(file => file.id), ['nested/file.txt', 'nested/unknown.txt'])
assert.equal(favoriteFiles[0].folder, '/nested/')
assert.equal(favoriteFiles[0].modified, Date.parse('2026-01-02T00:00:00.000Z'))
assert.equal(Number.isNaN(favoriteFiles[1].modified), true)

const prefix = 'users/user-1/'
assert.deepEqual(summarizeFolders([
  { Key: `${prefix}empty/`, Size: 0, LastModified: new Date('2026-01-01T00:00:00Z') },
  { Key: `${prefix}photos/`, Size: 0, LastModified: new Date('2026-01-01T00:00:00Z') },
  { Key: `${prefix}photos/a.jpg`, Size: 10, LastModified: new Date('2026-01-02T00:00:00Z') },
  { Key: `${prefix}photos/nested/b.jpg`, Size: 20, LastModified: new Date('2026-01-03T00:00:00Z') },
  { Key: `${prefix}photos-extra/x.jpg`, Size: 5 },
  { Key: `${prefix}root.txt`, Size: 100 },
], prefix, '/'), [
  { name: 'empty', path: '/empty/', size: 0, modified: '2026-01-01T00:00:00.000Z' },
  { name: 'photos', path: '/photos/', size: 30, modified: '2026-01-03T00:00:00.000Z' },
  { name: 'photos-extra', path: '/photos-extra/', size: 5, modified: '' },
])
assert.deepEqual(summarizeFolders([
  { Key: `${prefix}photos/nested/a.jpg`, Size: 7 },
], `${prefix}photos/`, '/photos/'), [
  { name: 'nested', path: '/photos/nested/', size: 7, modified: '' },
])
assert.equal(isShareableFileKey(`${prefix}Fotos/a.jpg`, prefix), true)
assert.equal(isShareableFileKey('users/user-10/a.jpg', prefix), false)
assert.equal(isShareableFileKey(prefix, prefix), false)
assert.equal(isShareableFileKey(`${prefix}Fotos/`, prefix), false)
assert.equal(isShareableFileKey(null, prefix), false)
for (const seconds of [3600, 86400, 604800]) assert.equal(isShareDuration(seconds), true)
for (const seconds of [0, 3601, 604801, '3600', null]) assert.equal(isShareDuration(seconds), false)

const largest = []
for (const [name, size] of [['zero', 0], ['one', 1], ['nested/two', 2], ['three', 3], ['four', 4], ['five', 5], ['six', 6]]) {
  addLargestFile(largest, `${prefix}${name}`, prefix, size)
}
assert.deepEqual(largest.map(file => file.size), [6, 5, 4, 3, 2])
assert.deepEqual(largest.at(-1), { key: `${prefix}nested/two`, name: 'two', folder: '/nested/', size: 2 })

let reducedMotion = false
globalThis.window = { matchMedia: () => ({ matches: reducedMotion }) }
const played = []
function animationItem(key) {
  return {
    dataset: { fileAnimationKey: key },
    inert: false,
    animate(keyframes, options) {
      const animation = { onfinish: null, oncancel: null, cancel() { this.oncancel?.() } }
      played.push({ key, keyframes, options, animation })
      return animation
    },
  }
}
const file = animationItem('file:one')
const other = animationItem('file:two')
const container = { ownerDocument: { hidden: false }, querySelectorAll: () => [file, other] }
const exit = animateFileItems(container, ['file:one'], 'leave')
assert.equal(played.length, 1)
assert.equal(file.inert, true)
assert.equal(other.inert, false)
assert.equal(played[0].options.fill, 'forwards')
assert.equal(played[0].keyframes.length, 2)
assert.equal(played[0].keyframes[1].opacity, 0)
assert.equal(played[0].keyframes[1].transform, 'translateY(-4px)')
played[0].animation.onfinish()
await exit.finished
exit.cleanup()
assert.equal(file.inert, false)

const enter = animateFileItems(container, ['file:two'], 'enter')
assert.equal(played.length, 2)
assert.equal(other.inert, false)
assert.equal(played[1].keyframes[0].opacity, 0)
assert.equal(played[1].keyframes[0].transform, 'translateY(4px)')
assert.equal(played[1].options.duration, 220)
played[1].animation.oncancel()
await enter.finished

reducedMotion = true
await animateFileItems(container, ['file:one'], 'leave').finished
assert.equal(played.length, 2)
assert.equal(file.inert, false)
reducedMotion = false
container.ownerDocument.hidden = true
await animateFileItems(container, ['file:one'], 'leave').finished
assert.equal(played.length, 2)
delete globalThis.window

console.log('DASHBOARD: ALL TESTS PASSED')
