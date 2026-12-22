/** "just now", "2 minutes ago", "3 hours ago", then the day. `at` and `now` in ms. */
export function timeAgoBlock(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} ${minutes < 120 ? 'hour' : 'hours'} ago`
  return new Date(at).toLocaleDateString()
}
