import {
  getBacklinksForPathPrefix,
  getLinkingNotesUnderPath,
  getVaultAssetIndexRecords,
  getVaultFileIndexPaths,
  updateLinkSourcePaths,
  updateLinkTargets,
} from '@/services/lego_blocks/integrations/dbBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteMovedPathsInMarkdownBlock } from '@/services/lego_blocks/integrations/movedPathLinksBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { normalizeLinkPathBlock } from '@/services/lego_blocks/units/linkPathBlock'
import {
  forgetMoveBlock,
  holdMoveBlock,
  isMendedAlreadyBlock,
  isMoveHeldBlock,
  markBeforeMendingBlock,
  unfinishedMovesBlock,
  writeDownMoveBlock,
  type MovedLinksBlock,
} from '@/services/lego_blocks/units/movedLinksJournalBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { isSameOrChildPathBlock, remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { syncSingleFile } from './vaultSyncOrch'

/** How long a note that has not been downloaded may take before it is told as not mended. */
const NOTE_COMES_WITHIN_MS = 10_000

/** A note's text; on the phone, an error when it does not come soon. What comes later is not written. */
async function readSoon(fs: VaultFS, path: string): Promise<string> {
  if (!fs.readAside) return fs.read(path)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Not downloaded from iCloud yet')), NOTE_COMES_WITHIN_MS) })
  return Promise.race([fs.readAside(path), late]).finally(() => clearTimeout(timer))
}

/** The notes that link to what is at `path`, and those that move with it: their `../` links lead from elsewhere then. */
async function notesTouchedByMove(path: string): Promise<{ notes: string[]; inside: string[] }> {
  const [backlinks, inside] = await Promise.all([getBacklinksForPathPrefix(path), getLinkingNotesUnderPath(path)])
  return { notes: [...new Set([...backlinks.map(link => link.sourceFilePath), ...inside])], inside }
}

const movesAfter = (id: string) => unfinishedMovesBlock().filter(move => move.id > id)

/** The last moves this window finished: the index hears of a moved file only from the next sync. */
let lastFinished: { from: string; to: string }[] = []

/** Where the index's paths are after the last moves. A move whose old place is in use again says nothing any more. */
async function readAfterLastMoves(fs: VaultFS): Promise<(path: string) => string> {
  const gone = await Promise.all(lastFinished.map(({ from }) => isCertainlyMissingBlock(fs, from)))
  const holds = lastFinished.filter((_, at) => gone[at])
  return path => holds.reduce((place, { from, to }) => remapPathAfterMoveBlock(place, from, to), path)
}

/** Where the file is by now, when what it is in was moved again since the move `id`. */
async function placeNow(fs: VaultFS, path: string, id: string): Promise<string> {
  let place = path
  for (const { from, to } of movesAfter(id)) {
    const onward = remapPathAfterMoveBlock(place, from, to)
    if (onward !== place && await isCertainlyMissingBlock(fs, place)) place = onward
  }
  return place
}

/** The note as it is now, wherever it is: read again when it was moved while iCloud was bringing it. */
async function readWhereItIs(fs: VaultFS, path: string, id: string): Promise<{ place: string; content: string }> {
  for (;;) {
    const place = await placeNow(fs, path, id)
    const read = await readSoon(fs, place).then(content => ({ content }), (error: unknown) => ({ error }))
    if (place !== await placeNow(fs, path, id)) continue
    if ('error' in read) throw read.error
    return { place, content: read.content }
  }
}

/** After a file or folder moved: the notes that linked to it, and the link index, follow. Run twice, it changes nothing more. */
export async function rewriteMovedPathReferencesOrch(
  sourcePath: string,
  targetPath: string,
  { id, notes: writtenDown }: Pick<MovedLinksBlock, 'id' | 'notes'> = { id: '', notes: [] },
): Promise<{ updatedFiles: number }> {
  const from = normalizeLinkPathBlock(sourcePath)
  const to = normalizeLinkPathBlock(targetPath)
  if (!from || !to || from === to) return { updatedFiles: 0 }

  // What the index says may be from before the move or after it, and after later ones
  const later = movesAfter(id).reverse()
  const before = (path: string) => remapPathAfterMoveBlock(later.reduce((now, move) => remapPathAfterMoveBlock(now, move.to, move.from), path), to, from)
  const { notes, inside } = await notesTouchedByMove(from)
  const affected = [...new Set([...writtenDown, ...notes.map(before)])]
  const missed: string[] = []
  let updatedFiles = 0

  const fs = getVaultFS()
  const afterLastMoves = affected.length > 0 ? await readAfterLastMoves(fs) : null
  const notePaths = afterLastMoves ? (await getVaultFileIndexPaths()).map(afterLastMoves) : []
  if (afterLastMoves) {
    // Candidate paths for link resolution, as they were before the move
    const candidatePathsBeforeMove = [...new Set(notePaths.map(before))]
    const assets = inside.length > 0 || affected.some(path => remapPathAfterMoveBlock(path, from, to) !== path) ? (await getVaultAssetIndexRecords()).map(asset => afterLastMoves(asset.path)) : []
    const filesBeforeMove = new Set([...candidatePathsBeforeMove, ...assets.map(before)])

    let reason: unknown = null
    const mend = async (filePath: string) => {
      // A note inside what moved is at its new place already
      const moved = remapPathAfterMoveBlock(filePath, from, to)
      try {
        const { place, content } = await readWhereItIs(fs, moved, id)
        if (moved !== filePath && isMendedAlreadyBlock(id, filePath, content)) return
        const rewritten = rewriteMovedPathsInMarkdownBlock(content, filePath, from, to, candidatePathsBeforeMove, filesBeforeMove)
        if (rewritten === content) return
        if (id && moved !== filePath) markBeforeMendingBlock(id, filePath, content)
        await fs.write(place, rewritten, { expected: content })
        updatedFiles += 1
      } catch (error) {
        // The index can name a note that is gone; that one has no links to mend
        if (await isCertainlyMissingBlock(fs, await placeNow(fs, moved, id))) return
        missed.push(moved)
        reason ??= error
      }
    }
    // On the phone several at once: one note iCloud has yet to bring must not make every other one wait
    const atOnce = fs.readAside ? 8 : 1
    for (let at = 0; at < affected.length; at += atOnce) await Promise.all(affected.slice(at, at + atOnce).map(mend))
    if (missed.length > 0) {
      const more = missed.length > 5 ? ` and ${missed.length - 5} more` : ''
      tellFailureBlock(`${from} is now ${to}, but these notes still link to the old name: ${missed.slice(0, 5).join(', ')}${more}.`, reason, 'Files')
    }
  }
  // The notes are done; what follows is the index, which can be made again
  if (id) forgetMoveBlock(id)
  lastFinished = [...lastFinished.slice(-19), { from, to }]

  await updateLinkTargets(from, to)
  await updateLinkSourcePaths(from, to)
  if (affected.length === 0) return { updatedFiles }

  // Re-index affected files to refresh their link records with new content, which leads to the new paths
  setCachedFilePaths(new Set(notePaths.map(path => remapPathAfterMoveBlock(path, from, to))))
  // One that did not come is not asked for again here: the phone's own read would hold up every save until it does
  const left = fs.readAside ? new Set(missed) : null
  for (const filePath of affected) {
    const moved = remapPathAfterMoveBlock(filePath, from, to)
    if (left?.has(moved)) continue
    await syncSingleFile(await placeNow(fs, moved, id)).catch(() => {})
  }
  return { updatedFiles }
}

type FoundBlock = 'there' | 'gone' | 'unknown'
async function lookFor(fs: VaultFS, path: string): Promise<FoundBlock> {
  if (await isCertainlyMissingBlock(fs, path)) return 'gone'
  return await fs.exists(path).catch(() => false) ? 'there' : 'unknown'
}

/** The moves an ended app left, the oldest first, up to `until`. What cannot be told now stays for the next start. */
async function finishCutOffMoves(until = '\uffff'): Promise<void> {
  const fs = getVaultFS()
  /** The notes of the moves already finished here: the index may have lost their links to a place that is gone. */
  let carried: string[] = []
  for (const { id, from, to, notes } of unfinishedMovesBlock()) {
    if (id >= until) return
    if (await isMoveHeldBlock(id)) continue
    if ((await getVaultFileIndexPaths()).length === 0) return
    const target = await placeNow(fs, to, id)
    const [old, now] = [await lookFor(fs, from), await lookFor(fs, target)]
    if (old === 'unknown' || now === 'unknown') return
    if (now === 'there' && (old === 'gone' || target === from)) {
      const all = [...new Set([...carried, ...notes])]
      await rewriteMovedPathReferencesOrch(from, to, { id, notes: all })
      carried = all.map(path => remapPathAfterMoveBlock(path, from, to))
      continue
    }
    // Only the old one is there: it never moved, or was moved back. Otherwise nobody can say which one a link means.
    forgetMoveBlock(id)
    if (old === now) tellFailureBlock(`The app ended while ${from} was becoming ${to}, and both have changed since. Some notes may link to the wrong name.`, null, 'Files')
  }
}

/** One at a time, in this window and the others: two that mend one note at once would lose one of the changes. */
const inTurnWithOthers = <T>(work: () => Promise<T>) => inTurnBlock('links that follow a move', work)

/** At the start, once the index is in step with the vault: mends what an app that ended after a move had not. */
export async function finishMovedLinksOrch(): Promise<void> {
  if (unfinishedMovesBlock().length > 0) await inTurnWithOthers(() => finishCutOffMoves())
}

/** Moves with `move`, and has the links follow, also when the app ends in between. `mended` is for who wants to wait for them. */
export async function moveWithLinksOrch(sourcePath: string, targetPath: string, move: () => Promise<unknown>): Promise<{ mended: Promise<unknown> }> {
  const from = normalizeLinkPathBlock(sourcePath)
  const to = normalizeLinkPathBlock(targetPath)
  const { id, letGo } = await holdMoveBlock()
  let notes: string[] = []
  try {
    notes = (await notesTouchedByMove(from)).notes
  } catch (error) {
    console.warn('[files] the index could not say which notes link here', error)
  }
  writeDownMoveBlock(id, from, to, notes)
  // It is there to be moved, so an earlier move from this place says nothing any more
  lastFinished = lastFinished.filter(last => !isSameOrChildPathBlock(from, last.from))
  try {
    await move()
  } catch (error) {
    // Kept only when it may have moved all the same
    if (await isCertainlyMissingBlock(getVaultFS(), targetPath)) forgetMoveBlock(id)
    letGo()
    throw error
  }
  const mended = inTurnWithOthers(async () => {
    // One cut off before this comes first: this one may have moved the same file on
    await finishCutOffMoves(id).catch(error => console.warn('[files] an earlier move is not finished', error))
    await rewriteMovedPathReferencesOrch(from, to, { id, notes })
  }).finally(letGo)
  return { mended }
}
