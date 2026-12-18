import type { VaultEntry, VaultFS } from '@/services/lego_blocks/integrations/fsBlock'

/**
 * The files whose vault path starts with one of `prefixes`: the same list as
 * walking the whole vault and keeping those, without listing the rest of it.
 * A prefix is read as a path start, so 'notes/ai' also takes 'notes/ai-old/x.md';
 * only its folder part ('notes/') is walked. Where the vault cannot walk one
 * folder (iPhone, web), it walks the vault and keeps the same files.
 */
export async function walkVaultFoldersBlock(fs: VaultFS, prefixes: readonly string[], extensions: string[] = ['.md']): Promise<VaultEntry[]> {
  const wanted = (entry: VaultEntry) => prefixes.some(prefix => entry.path.startsWith(prefix))
  const folders = [...new Set(prefixes.map(prefix => prefix.slice(0, prefix.lastIndexOf('/') + 1)))]
  if (prefixes.length === 0) return []
  if (!fs.walkFolder || folders.includes('')) return (await fs.walkVault(extensions)).filter(wanted)
  // A folder inside another one on the list is already walked with it
  const outer = folders.filter(folder => !folders.some(other => other !== folder && folder.startsWith(other)))
  const found = new Map<string, VaultEntry>()
  for (const list of await Promise.all(outer.map(folder => fs.walkFolder!(folder, extensions)))) {
    for (const entry of list) if (wanted(entry)) found.set(entry.path, entry)
  }
  return [...found.values()]
}
