// Two devices changed one note while apart: iCloud makes one version the file and keeps the others beside it, where
// nobody sees them. Looked for when a note is opened or come back to, never in a walk over all of them. Each version's
// words go into the note, or whole into a copy beside it, and only then is it settled. docs/contracts/DURABILITY.md.

import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { joinVersionBlock } from '@/services/lego_blocks/units/joinVersionBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import { readMarkdownDocument, saveMarkdownDocument } from '@/services/orchestrators/markdownDocumentsOrch'
import { syncSingleFile } from '@/services/orchestrators/vaultSyncOrch'

interface VersionBlock { text: string; device: string; at: number }

/** The version whole, under a free name beside the note. Null when an earlier try, ended before it was settled, made it. */
async function keepBeside(path: string, { text, device, at }: VersionBlock): Promise<string | null> {
  const fs = getVaultFS()
  const [, stem, end] = /^(.*?)((?:\.excalidraw)?\.[^./]+)$/.exec(path) ?? [path, path, '']
  const from = device.replace(/[/\\:]/g, '-').trim() || 'another device'
  for (let count = 1; ; count += 1) {
    const copy = `${stem} (from ${from}, ${isoDayLocalBlock(at || Date.now())}${count > 1 ? `, ${count}` : ''})${end}`
    if (await fs.exists(copy)) {
      if (await fs.read(copy) === text) return null
      continue
    }
    await fs.create(copy, text)
    await syncSingleFile(copy).catch(() => undefined) // the next sync finds it
    return copy
  }
}

/**
 * What to tell the person, or null when there was nothing to join. Throws when it could not be done; the versions
 * then stay as they are, for the next time. `mayWrite` is asked last: nothing goes under what is being typed.
 */
export async function joinVersionsOrch(path: string, mayWrite: () => boolean): Promise<string | null> {
  const fs = getVaultFS()
  if (!fs.versions || !fs.settleVersions) return null
  const versions: VersionBlock[] = await fs.versions(path)
  if (versions.length === 0 || !mayWrite()) return null

  const now = await readMarkdownDocument(path)
  const isDrawing = /\.excalidraw\.md$/i.test(path)
  let content = now.content
  const copies: string[] = []
  const inNote: string[] = []
  for (const version of versions) {
    const joined = isDrawing && version.text !== content ? null : joinVersionBlock(content, version.text)
    if (joined !== null) { content = joined; inNote.push(version.text); continue }
    const copy = await keepBeside(path, version)
    if (copy) copies.push(copy)
  }
  if (content !== now.content) {
    if (!mayWrite()) return null
    await saveMarkdownDocument({ path, content, baseMtime: now.mtime, baseContent: now.content })
  }
  // iCloud may have put another text in the file since: then the version still has the only copy, and the next look joins it.
  const there = await fs.read(path)
  if (inNote.some(text => joinVersionBlock(there, text) !== there)) throw new Error('The note changed while another version was joined into it.')
  // Not settled is no loss: what is in the note already is not joined twice.
  await fs.settleVersions(path, versions.map(({ text }) => text)).catch(error => console.warn('[versions] joined, but not settled yet', error))

  const devices = [...new Set(versions.map(({ device }) => (device ? `“${device}”` : 'another device')))].join(' and ')
  const also = `This was also changed on ${devices}.`
  if (copies.length > 0) return `${also} That version is beside it: ${copies.map(copy => `“${copy.split('/').pop()!.replace(/\.md$/, '')}”`).join(', ')}.`
  return content === now.content ? null : `${also} Both texts are in it now.`
}
