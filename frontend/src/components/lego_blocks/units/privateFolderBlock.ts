import { lazy, type ComponentType } from 'react'

// The app's only way into the owner's private folder (personal_extension/thinkingspace-personal),
// a repository of its own that most checkouts do not have. Each entry is one file at the top of
// that folder, looked up on disk with import.meta.glob (Vite needs the pattern written out at each
// call): with the folder missing a pattern matches nothing, the entry is null, and what it would
// have shown is left out. A plain import would stop the app starting for everyone else
// (tests/privateFolderSeam.test.ts).
//
// Keep this list short. What only the private folder needs belongs in it, and a tab for one
// person needs no entry here at all: it is found by personalTabsBlock.

function privateLazyBlock<P>(modules: Record<string, () => Promise<{ default: ComponentType<P> }>>) {
  const load = Object.values(modules)[0]
  return load ? lazy(load) : null
}

// Home canvas: what can be made of a note besides a note in the vault.
export interface PrivateCanvasNoteSheetPropsBlock {
  /** The note's whole text. */
  text: string
  /** When the note was made on the canvas (ms), if known. */
  createdAt?: number
  /** The note's text once something was made of it; '' removes the note. */
  onChangeText: (next: string) => void
  onClose: () => void
}
/** Its lines sorted into the owner's records. */
export const PrivateCanvasNoteSortBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType<PrivateCanvasNoteSheetPropsBlock> }>('../../../personal_extension/thinkingspace-personal/canvasNoteSort.tsx'))
/** Made into an idea to be worked on. */
export const PrivateCanvasNoteIdeaBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType<PrivateCanvasNoteSheetPropsBlock> }>('../../../personal_extension/thinkingspace-personal/canvasNoteIdea.tsx'))

/** Textbooks: a view of Reading, with its own address. */
export const PrivateTextbooksBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType }>('../../../personal_extension/thinkingspace-personal/textbooks.tsx'))
