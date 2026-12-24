import { isAppGeneratedVaultPathBlock } from '@/services/lego_blocks/integrations/vaultGitignoreBlock'

/** Whether a file is a note somebody writes: markdown, and not the app's records of AI sessions, a tab's data, a
 *  template, a drawing or something hidden. `leftOut` are the starts of paths the person leaves out of their activity
 *  in Settings: what their own programs write each day is known only from there. */
export function isOwnNotePathBlock(path: string, leftOut: readonly string[] = []): boolean {
  if (!path.endsWith('.md') || path.endsWith('.excalidraw.md')) return false
  const folders = path.toLowerCase().split('/').slice(0, -1)
  if (path.startsWith('.') || path.includes('/.') || folders[0] === 'personal-tabs' || folders[0] === 'ai-activity') return false
  if (folders.some(folder => /^[^a-z0-9]*templates?$/.test(folder))) return false
  return !isAppGeneratedVaultPathBlock(path) && !leftOut.some(start => path.startsWith(start))
}
