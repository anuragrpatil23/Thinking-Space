import type { DebugDiskGroupBlock, DebugPartBlock } from '@/services/lego_blocks/units/debugHostSnapshotTypesBlock'

// The Debug panel's plain names for what runs and what is kept on disk.

/** What a part is called, and in a few words what it is for. */
export function debugPartWordsBlock({ kind, name }: Pick<DebugPartBlock, 'kind' | 'name'>): { name: string; what: string } {
  switch (kind) {
    case 'main': return { name: 'The app', what: 'files, windows and menus' }
    case 'page': return { name: 'The page', what: 'what you see and click' }
    case 'graphics': return { name: 'Graphics', what: 'draws the window' }
    case 'network': return { name: 'Network', what: 'talks to the internet' }
    case 'web': return { name: name ?? 'A web page', what: 'a web page shown in the app' }
    case 'helper': return { name: name ?? 'Helper', what: 'a helper of the app' }
    case 'started': return { name: name ?? 'A program', what: 'a program the app started' }
  }
}

export const DEBUG_DISK_GROUPS_BLOCK: Record<DebugDiskGroupBlock['id'], string> = {
  web: 'Web pages you opened',
  index: 'Index of your notes',
  app: 'The app’s own pages, kept ready',
  code: 'The app’s source code',
  logs: 'Logs',
  other: 'Settings, sign-ins and the rest',
  vault: 'In your vault’s .thinking-space folder',
}

const FOLDERS: Record<string, string> = {
  'thinking-space-links': 'Links opened in the app',
  'thinking-space-google': 'Google documents',
  'thinking-space-html-pages': 'HTML pages of your vault',
  revisions: 'Earlier versions of notes',
  'rss-feeds': 'Feed articles',
  'rss-topics': 'Feed topics',
  'search-index': 'Search index',
  'ai-activity-cache': 'AI activity',
  'reader-adblock': 'The reader’s ad blocker',
}

/** `sites`: the names of the sites in the person's list, by their storage (`WebSiteBlock.partition`). */
export function debugFolderNameBlock(folder: string, sites: ReadonlyMap<string, string>): string {
  const known = FOLDERS[folder] ?? sites.get(`persist:${folder}`)
  if (known) return known
  if (folder.startsWith('profile-') || folder.startsWith('thinking-space-links-')) return 'Other profiles'
  if (/^(ws|ai-site)-/.test(folder)) return 'Sites no longer in your list'
  return folder
}

/** The largest items under their plain names, those of one name together, and what the rest comes to. */
export function debugLargestItemsBlock(items: DebugDiskGroupBlock['items'], sites: ReadonlyMap<string, string>, most = 5): { shown: Array<{ name: string; bytes: number }>; others: number; othersBytes: number } {
  const byName = new Map<string, number>()
  for (const { name, bytes } of items) { const plain = debugFolderNameBlock(name, sites); byName.set(plain, (byName.get(plain) ?? 0) + bytes) }
  const all = [...byName].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes)
  const rest = all.slice(most)
  return { shown: all.slice(0, most), others: rest.length, othersBytes: rest.reduce((sum, { bytes }) => sum + bytes, 0) }
}
