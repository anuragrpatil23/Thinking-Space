// The folders lately picked, one list per storage key, newest first. Every picker that shows them listens for the event.

export function normalizeSegments(value: unknown): string[] {
  const parts = Array.isArray(value)
    ? value.flatMap(segment => (typeof segment === 'string' ? segment.split('/') : []))
    : (typeof value === 'string' ? value.split('/') : [])
  return parts
    .map(segment => segment.trim())
    .filter(Boolean)
}

export function parseRecents(raw: string | null): string[][] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(entry => normalizeSegments(entry))
      .filter(segments => segments.length > 0)
  } catch {
    return []
  }
}

export function addRecentFolderBlock(
  storageKey: string,
  segments: string[],
  max: number = 10,
) {
  const raw = localStorage.getItem(storageKey)
  let recents: string[][] = raw ? JSON.parse(raw) : []
  const path = normalizeSegments(segments).join('/')
  recents = recents.filter(r => normalizeSegments(r).join('/') !== path)
  recents.unshift(normalizeSegments(segments))
  if (recents.length > max) recents = recents.slice(0, max)
  localStorage.setItem(storageKey, JSON.stringify(recents))
  window.dispatchEvent(new CustomEvent('folder-recents-updated', { detail: storageKey }))
}
