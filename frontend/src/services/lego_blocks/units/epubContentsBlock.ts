import type { FoliateTocItem } from '@/vendor/foliate-js/view.js'

export interface TocEntryBlock {
  label: string
  href: string
  depth: number
}

/** A book's table of contents as one list. */
export function flattenTocBlock(items: readonly FoliateTocItem[] | undefined, depth = 0, out: TocEntryBlock[] = []): TocEntryBlock[] {
  for (const item of items ?? []) {
    if (item.href) out.push({ label: (item.label ?? '').trim() || 'Untitled', href: item.href, depth })
    flattenTocBlock(item.subitems, depth + 1, out)
  }
  return out
}
