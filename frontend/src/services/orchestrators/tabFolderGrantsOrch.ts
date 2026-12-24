import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { listIfThereBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import {
  TAB_FOLDER_GRANTS_ROOT_BLOCK,
  checkTabDataFoldersBlock,
  cleanTabVaultPathBlock,
  grantedTabFoldersBlock,
  registerGrantedTabFoldersBlock,
  type TabDataFolderBlock,
} from '@/services/lego_blocks/units/tabDataFoldersBlock'

// The folders the person gave each personal tab in Settings, kept in the vault so every device
// has them and a new folder needs no code change: `personal-tabs/_granted/<id>.json`, holding
// `{ "folders": [{ "path": "Statements/2026", "indexed": false }] }`. Only Settings writes it
// (changeTabFolderGrantsOrch is not in the kit), and no tab's folders reach it. A file that cannot
// be read gives that tab no extra folders, and is reported, never rewritten on its own.

export const TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH = 'thinkingspace:tab-folder-grants-changed'

const fileOf = (tab: string) => `${TAB_FOLDER_GRANTS_ROOT_BLOCK}/${tab}.json`
const unreadable = new Map<string, string>()
let loading: Promise<void> | null = null

const foldersIn = (text: string): TabDataFolderBlock[] => {
  const folders = (JSON.parse(text) as { folders?: unknown }).folders ?? []
  const problem = checkTabDataFoldersBlock(folders)
  if (problem) throw new Error(problem)
  return folders as TabDataFolderBlock[]
}

/** Read what every tab was given. Called before a sync and before a tab opens; cheap (one small folder).
 *  Throws when the folder cannot be read just now: every tab then keeps what it had. */
export async function loadTabFolderGrantsOrch(fs: VaultFS = getVaultFS()): Promise<void> {
  const listed = await listIfThereBlock(fs, TAB_FOLDER_GRANTS_ROOT_BLOCK)
  await Promise.all(listed.files.filter(name => name.endsWith('.json')).map(async (name) => {
    const tab = name.slice(0, -5)
    try {
      registerGrantedTabFoldersBlock(tab, foldersIn(await fs.read(fileOf(tab))))
      unreadable.delete(tab)
    } catch (error) {
      registerGrantedTabFoldersBlock(tab, [])
      unreadable.set(tab, error instanceof Error ? error.message : String(error))
    }
  }))
}

/** The first load of this visit, shared: a tab waits for it before it opens. */
export function ensureTabFolderGrantsOrch(): Promise<void> {
  // One that failed is not kept: the next tab that opens asks again.
  return (loading ??= loadTabFolderGrantsOrch().catch(() => { loading = null }))
}

/** Why a tab's grants file could not be used, or null. */
export function tabFolderGrantsProblemOrch(tab: string): string | null {
  return unreadable.get(tab) ?? null
}

/** Change what a tab was given, as its file is now. Only Settings calls this, from the person's click; that also replaces a damaged file. */
export async function changeTabFolderGrantsOrch(tab: string, change: (folders: TabDataFolderBlock[]) => TabDataFolderBlock[]): Promise<void> {
  let cleaned: TabDataFolderBlock[] = []
  await changeFileBlock(fileOf(tab), (text) => {
    let now: TabDataFolderBlock[] = []
    try { now = text === null ? [] : foldersIn(text) } catch { /* damaged: what the person gives now takes its place */ }
    cleaned = change(now).map(folder => ({ ...folder, path: cleanTabVaultPathBlock(folder.path) ?? folder.path, indexed: folder.indexed !== false }))
    const problem = checkTabDataFoldersBlock(cleaned)
    if (problem) throw new Error(problem)
    return `${JSON.stringify({ folders: cleaned }, null, 2)}\n`
  })
  registerGrantedTabFoldersBlock(tab, cleaned)
  unreadable.delete(tab)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH, { detail: tab }))
}

/** Whether a folder is in the vault now, for "found / not found" in Settings. */
export async function tabFolderFoundOrch(path: string): Promise<boolean> {
  return getVaultFS().exists(path).catch(() => false)
}

/** The folders a tab was given, as recorded (after a load). */
export function tabFolderGrantsOrch(tab: string): TabDataFolderBlock[] {
  return grantedTabFoldersBlock(tab)
}
