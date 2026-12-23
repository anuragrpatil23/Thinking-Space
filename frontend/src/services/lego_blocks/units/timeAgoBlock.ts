import { formatTabTimeAgoBlock } from './tabFormatBlock'

/** `formatTabTimeAgoBlock` for a time in ms: "just now", "12 min ago", "3 h ago", then the day. */
export function timeAgoBlock(at: number, now: number = Date.now()): string {
  return Number.isFinite(at) ? formatTabTimeAgoBlock(new Date(at).toISOString(), new Date(now)) : ''
}
