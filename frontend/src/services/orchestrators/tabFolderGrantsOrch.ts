import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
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
// (saveTabFolderGrantsOrch is not in the kit), and no tab's folders reach it. A file that cannot
// be read gives that tab no extra folders, and is reported, never rewritten on its own.

export const TAB_FOLDER_GRANTS_CHANGED_EVENT_ORCH = 'thinkingspace:tab-folder-grants-changed'

const fileOf = (tab: string) => `${TAB_FOLDER_GRANTS_ROOT_BLOCK}/${tab}.json`
const unreadable = new Map<string, string>()
let loading: Promise<void> | null = null

/** Read what every tab was given. Called before a sync and before a tab opens; cheap (one small folder). */
export async function loadTabFolderGrantsOrch(fs: VaultFS = getVaultFS()): Promise<void> {
  const listed = await fs.list(TAB_FOLDER_GRANTS_ROOT_BLOCK).catch(() => ({ files: [] as string[], folders: [] as string[] }))
  await Promise.all(listed.files.filter(name => name.endsWith('.json')).map(async (name) => {
    const tab = name.slice(0, -5)
    try {
      const parsed = JSON.parse(await fs.read(fileOf(tab))) as { folders?: unknown }
      const problem = checkTabDataFoldersBlock(parsed.folders ?? [])
      if (problem) throw new Error(problem)
      registerGrantedTabFoldersBlock(tab, (parsed.folders ?? []) as TabDataFolderBlock[])
      unreadable.delete(tab)
    } catch (error) {
      registerGrantedTabFoldersBlock(tab, [])
      unreadable.set(tab, error instanceof Error ? error.message : String(error))
    }
  }))
}

/** The first load of this visit, shared: a tab waits for it before it opens. */
export function ensureTabFolderGrantsOrch(): Promise<void> {
  return (loading ??= loadTabFolderGrantsOrch().catch(() => undefined))
}

/** Why a tab's grants file could not be used, or null. */
export function tabFolderGrantsProblemOrch(tab: string): string | null {
  return unreadable.get(tab) ?? null
}

/** Replace what a tab was given. Only Settings calls this, from the person's click. */
export async function saveTabFolderGrantsOrch(tab: string, folders: TabDataFolderBlock[]): Promise<void> {
  const cleaned = folders.map(folder => ({ path: cleanTabVaultPathBlock(folder.path) ?? folder.path, indexed: folder.indexed !== false }))
  const problem = checkTabDataFoldersBlock(cleaned)
  if (problem) throw new Error(problem)
  const fs = getVaultFS()
  await fs.mkdir(TAB_FOLDER_GRANTS_ROOT_BLOCK).catch(() => undefined)
  await fs.write(fileOf(tab), `${JSON.stringify({ folders: cleaned }, null, 2)}\n`)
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
