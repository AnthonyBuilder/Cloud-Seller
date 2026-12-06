import assert from 'node:assert/strict'
import { isShareableFileKey, isShareDuration } from '../utils/file-sharing.ts'
import { formatSize } from '../utils/format-size.ts'
import { summarizeFolders } from '../utils/folder-summary.ts'
import { addLargestFile } from '../utils/largest-files.ts'

assert.equal(formatSize(0, 'en-US'), '0 B')
assert.equal(formatSize(158_700_000, 'en-US'), '158.7 MB')
assert.equal(formatSize(100_000_000_000, 'en-US'), '100.0 GB')
assert.equal(formatSize(99_841_300_000, 'en-US'), '99.8 GB')
assert.equal(formatSize(99_841_300_000, 'pt-BR'), '99,8 GB')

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
console.log('DASHBOARD: ALL TESTS PASSED')
