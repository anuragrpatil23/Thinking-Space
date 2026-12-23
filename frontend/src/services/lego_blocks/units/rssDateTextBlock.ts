import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
// How a feed row says when an article came out.

export function rssAgeTextBlock(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return ''
    const now = Date.now()
    const diffMs = now - date.getTime()
    const diffMin = Math.floor(diffMs / 60000)
    if (diffMin < 1) return 'just now'
    if (diffMin < 60) return `${diffMin}m`
    const diffHrs = Math.floor(diffMin / 60)
    if (diffHrs < 24) return `${diffHrs}h`
    const diffDays = Math.floor(diffHrs / 24)
    if (diffDays < 30) return `${diffDays}d`
    return date.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}

/** Absolute publish date + time for the row body, e.g. "Mar 5, 2:30 PM" (year
 *  added only when it isn't the current year). The corner still shows the terse
 *  relative age; this line is the exact timestamp the user asked to see. */
export function rssTimeTextBlock(dateStr: string | null): string {
  if (!dateStr) return ''
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return ''
    const includeYear = date.getFullYear() !== new Date().getFullYear()
    return date.toLocaleString(appLocaleBlock(), {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}
