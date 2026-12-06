import assert from 'node:assert/strict'
import { isShareableFileKey, isShareDuration } from '../utils/file-sharing.ts'
import { addLargestFile } from '../utils/largest-files.ts'

const prefix = 'users/user-1/'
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
