import { lazy, type ComponentType, type Dispatch, type SetStateAction } from 'react'
import type { SettingsTabId } from '@/components/orchestrators/SettingsOrch'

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

/** The owner's F9 tab (route `/webull`): the page. */
export const PrivateF9PageBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType<{ pageLabel?: string }> }>('../../../personal_extension/thinkingspace-personal/f9.tsx'))

/** The F9 tab's page in Settings. */
export interface PrivateF9SettingsPropsBlock {
  /** The tab's name and icon text, which the app's shell draws */
  tabLabel: string
  tabIconText: string
  onTabPreferencesChange?: (label: string, iconText: string) => Promise<void> | void
  busyAction: SettingsTabId | null
  setBusyAction: Dispatch<SetStateAction<SettingsTabId | null>>
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
}
export const PrivateF9SettingsBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType<PrivateF9SettingsPropsBlock> }>('../../../personal_extension/thinkingspace-personal/f9Settings.tsx'))

// What the folder does while the app is open, on any page (its syncs). Draws nothing. It is mounted
// at the top of the app, so failing to load must leave it out, never take the app down.
const loadBackground = Object.values(import.meta.glob<{ default: ComponentType }>('../../../personal_extension/thinkingspace-personal/background.tsx'))[0]
const NothingBlock: ComponentType = () => null
export const PrivateBackgroundBlock = loadBackground ? lazy(() => loadBackground().catch(() => ({ default: NothingBlock }))) : null

// Home canvas: sorting a note's lines into the owner's records.
export interface PrivateCanvasNoteSortPropsBlock {
  /** The note's whole text. */
  text: string
  /** When the note was made on the canvas (ms), if known. */
  createdAt?: number
  /** The note's text once lines have been sent away; '' removes the note. */
  onChangeText: (next: string) => void
  onClose: () => void
}
export const PrivateCanvasNoteSortBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType<PrivateCanvasNoteSortPropsBlock> }>('../../../personal_extension/thinkingspace-personal/canvasNoteSort.tsx'))

/** Textbooks: a view of Reading, with its own address. */
export const PrivateTextbooksBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType }>('../../../personal_extension/thinkingspace-personal/textbooks.tsx'))

/** si-research: a tab, and its page in Settings. */
export const PrivateSiResearchBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType }>('../../../personal_extension/thinkingspace-personal/siResearch.tsx'))
export const PrivateSiResearchSettingsBlock = privateLazyBlock(import.meta.glob<{ default: ComponentType }>('../../../personal_extension/thinkingspace-personal/siResearchSettings.tsx'))
