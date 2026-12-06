export const SHARE_DURATIONS = [3600, 86400, 604800] as const
export type ShareDuration = typeof SHARE_DURATIONS[number]

export function isShareDuration(value: unknown): value is ShareDuration {
  return typeof value === 'number' && SHARE_DURATIONS.some(duration => duration === value)
}

export function isShareableFileKey(key: unknown, userPrefix: string): key is string {
  return typeof key === 'string'
    && key.startsWith(userPrefix)
    && key.length > userPrefix.length
    && !key.endsWith('/')
}
