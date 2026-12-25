import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

// Views of Reading that this build finds on disk, besides the ones it has of its own: each file in
// personal_extension/ whose name ends in `.readingView.tsx`. Its default export is a ReadingViewFoundBlock.
// With no such file Reading is as it was. The file is loaded with Reading, so it holds the few words
// below and loads its page lazily.

export interface ReadingViewFoundBlock {
  /** Names it in the address: /reading?view=<id>. */
  id: string
  /** Its row in Reading's sidebar. */
  label: string
  icon: LucideIcon
  /** How many things it holds: the number on its row, which is left out at 0. Asked again when the vault's files change. */
  count: () => Promise<number>
  /** `onShown` is called once its content stands, before it is painted: Back then returns to where it was left. */
  View: ComponentType<{ onShown: () => void }>
}

const TAKEN: ReadonlySet<string> = new Set(['review', 'highlights', 'textbooks'])

/** The views in files looked up by name, in the order of the files. One that is not whole, or takes a name in use, is left out. */
export function readingViewsInBlock(modules: Record<string, unknown>): ReadingViewFoundBlock[] {
  const found = new Map<string, ReadingViewFoundBlock>()
  for (const path of Object.keys(modules).sort()) {
    const view = (modules[path] as { default?: Partial<ReadingViewFoundBlock> } | null)?.default
    if (!view?.id || !view.label || !view.icon || !view.count || !view.View || TAKEN.has(view.id) || found.has(view.id)) {
      console.warn(`[reading] ${path} is not a view of Reading, or its id is taken.`)
      continue
    }
    found.set(view.id, view as ReadingViewFoundBlock)
  }
  return [...found.values()]
}

export const READING_VIEWS_FOUND_BLOCK = readingViewsInBlock(import.meta.glob('../../../personal_extension/**/*.readingView.tsx', { eager: true }))
