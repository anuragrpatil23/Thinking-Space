import {
  getBacklinksForPathPrefix,
  getLinkingNotesUnderPath,
  getVaultAssetIndexPaths,
  getVaultFileIndexPaths,
  updateLinkSourcePaths,
  updateLinkTargets,
} from '@/services/lego_blocks/integrations/dbBlock'
import { changeFileBlock } from '@/services/lego_blocks/integrations/changeFileBlock'
import { getVaultFS, type VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { rewriteMovedPathsInMarkdownBlock } from '@/services/lego_blocks/integrations/movedPathLinksBlock'
import { moveNotesOnHomeBoardBlock } from '@/services/lego_blocks/integrations/homeCanvasStorageBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { setCachedFilePaths } from '@/services/lego_blocks/integrations/vaultNoteIndexerBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { moveOnCanvasBlock } from '@/services/lego_blocks/units/canvasFileLinksBlock'
import { leafLinkPathBlock, normalizeLinkPathBlock } from '@/services/lego_blocks/units/linkPathBlock'
import {
  forgetMoveBlock,
  forgetSettledMovesBlock,
  holdMoveBlock,
  isMendedAlreadyBlock,
  isMoveHeldBlock,
  markBeforeMendingBlock,
  settleMoveBlock,
  takeOverOldMovesBlock,
  unfinishedMovesBlock,
  writeDownMoveBlock,
  type MovedLinksBlock,
} from '@/services/lego_blocks/integrations/movedLinksJournalBlock'
import { onFileSavedBlock, saveOpenFilesBlock, saveOpenNotesBlock, tellFileMovedBlock } from '@/services/lego_blocks/units/openFilesBlock'
import { inTurnBlock } from '@/services/lego_blocks/units/tabWritesBlock'
import { remapPathAfterMoveBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'
import { moveReadingMarkSourcesOrch } from './readingMarksOrch'
import { moveReadingPositionsOrch } from './pdfReadingPositionSyncOrch'
import { syncSingleFile } from './vaultSyncOrch'

/** How long a note that has not been downloaded may take before it is told as not mended. */
const NOTE_COMES_WITHIN_MS = 10_000

/** Notes iCloud is still bringing: they are not waited for a second time, and mended when they are here. */
const coming = new Set<string>()
const NOT_HERE_YET = 'Not downloaded from iCloud yet'

/** A note's text; on the phone, an error when it does not come soon. What comes later is not written, but tried again then. */
async function readSoon(fs: VaultFS, path: string): Promise<string> {
  if (!fs.readAside) return fs.read(path)
  if (coming.has(path)) throw new Error(NOT_HERE_YET)
  const reading = fs.readAside(path)
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      coming.add(path)
      reading.then(finishSoon, () => undefined).finally(() => coming.delete(path))
      reject(new Error(NOT_HERE_YET))
    }, NOTE_COMES_WITHIN_MS)
  })
  return Promise.race([reading, late]).finally(() => clearTimeout(timer))
}

/** Several that arrive together are one round. */
let soon: ReturnType<typeof setTimeout> | undefined
function finishSoon(): void {
  clearTimeout(soon)
  soon = setTimeout(() => { finishMovedLinksOrch().catch(error => console.warn('[files] a move is not finished; the next start tries again', error)) }, 1_000)
}

/** The notes this window saved since its last move, where they were then. A link just written is not in the index yet:
 *  that hears of a save from the folder's watcher, and on the phone, which has none, when the app is come back to. */
const justSaved = new Set<string>()
onFileSavedBlock((path) => { if (/\.md$/i.test(path)) justSaved.add(normalizeLinkPathBlock(path)) })

const isNote = (path: string) => /\.md$/i.test(path)

/** The notes that link to what is at `path`, and those that move with it: their `../` links lead from elsewhere then. */
async function notesTouchedByMove(path: string): Promise<{ notes: string[]; inside: string[] }> {
  // A picture is mostly named without its folder, `![[boat.png]]`, and listed so, with its accents as the note has them (linkIndexBlock)
  const names = [path, ...(isNote(path) ? [] : [leafLinkPathBlock(path)])]
  const [backlinks, inside] = await Promise.all([
    Promise.all([...new Set(names.flatMap(name => [name, name.normalize('NFC')]))].map(getBacklinksForPathPrefix)),
    getLinkingNotesUnderPath(path),
  ])
  return { notes: [...new Set(backlinks.flat().map(link => link.sourceFilePath).concat(inside))], inside }
}

/** The last moves this window finished: the index hears of a moved file only from the next sync. */
let lastFinished: { from: string; to: string }[] = []

/** An old place that is in use again: that move says nothing any more. */
async function forgetReusedPlaces(fs: VaultFS): Promise<void> {
  const gone = await Promise.all(lastFinished.map(({ from }) => isCertainlyMissingBlock(fs, from)))
  lastFinished = lastFinished.filter((_, at) => gone[at])
}

/** Where the file of an index's path is after the last moves. */
const afterLastMoves = (path: string) => lastFinished.reduce((place, { from, to }) => remapPathAfterMoveBlock(place, from, to), path)

/** Where the file is by now, when what it is in was moved again since the move `id`. */
async function placeNow(fs: VaultFS, path: string, id: string): Promise<string> {
  let place = path
  for (const { from, to } of await unfinishedMovesBlock(id)) {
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

const isCanvas = (path: string) => /\.canvas$/i.test(path)

/** Obsidian's canvases that show what moved follow it. Answers the ones that could not, by their paths before the move:
 *  the move stays written down for them. Not from the phone, as the board on Home: iCloud may have yet to bring them. */
async function moveOnCanvases(fs: VaultFS, { id, from, to }: Pick<MovedLinksBlock, 'id' | 'from' | 'to'>, before: (path: string) => string): Promise<{ missed: string[]; reason: unknown }> {
  const missed: string[] = []
  let reason: unknown = null
  if (fs.readAside) return { missed, reason }
  const others = (await getVaultAssetIndexPaths()).map(path => before(afterLastMoves(path)))
  const canvases = others.filter(isCanvas)
  const notes = canvases.length > 0 ? (await getVaultFileIndexPaths()).map(path => before(afterLastMoves(path))) : []
  // A card's words name pictures too, as a note's do
  const candidates = isNote(from) ? notes : [...new Set([...notes, ...others])]
  for (const path of new Set(canvases)) {
    try {
      const place = await placeNow(fs, remapPathAfterMoveBlock(path, from, to), id)
      await changeFileBlock(place, now => now && moveOnCanvasBlock(now, from, to, text => rewriteMovedPathsInMarkdownBlock(text, path, from, to, candidates)), fs)
    } catch (error) {
      missed.push(path)
      reason ??= error
    }
  }
  return { missed, reason }
}

/** After a file or folder moved: the notes that linked to it, and the link index, follow. Run twice, it changes nothing more. */
export async function rewriteMovedPathReferencesOrch(
  sourcePath: string,
  targetPath: string,
  { id, notes: writtenDown, isLate = false }: Pick<MovedLinksBlock, 'id' | 'notes' | 'isLate'> = { id: '', notes: [] },
): Promise<{ updatedFiles: number }> {
  const from = normalizeLinkPathBlock(sourcePath)
  const to = normalizeLinkPathBlock(targetPath)
  if (!from || !to || from === to) return { updatedFiles: 0 }

  // What the index says may be from before the move or after it, and after later ones
  const later = (await unfinishedMovesBlock(id)).reverse()
  const before = (path: string) => remapPathAfterMoveBlock(later.reduce((now, move) => remapPathAfterMoveBlock(now, move.to, move.from), path), to, from)
  const { notes, inside } = await notesTouchedByMove(from)
  // A canvas is no note: moveOnCanvases
  const affected = [...new Set([...writtenDown, ...notes.map(before)])].filter(path => !isCanvas(path))
  const missed: string[] = []
  let updatedFiles = 0

  const fs = getVaultFS()
  await forgetReusedPlaces(fs)
  const notePaths = affected.length > 0 ? (await getVaultFileIndexPaths()).map(afterLastMoves) : []
  if (affected.length > 0) {
    // Candidate paths for link resolution, as they were before the move
    const notesBeforeMove = [...new Set(notePaths.map(before))]
    const assets = !isNote(from) || inside.length > 0 || affected.some(path => remapPathAfterMoveBlock(path, from, to) !== path) ? (await getVaultAssetIndexPaths()).map(afterLastMoves) : []
    const filesBeforeMove = new Set([...notesBeforeMove, ...assets.map(before)])
    const candidatePathsBeforeMove = isNote(from) ? notesBeforeMove : [...filesBeforeMove]

    let reason: unknown = null
    const mend = async (filePath: string) => {
      // A note inside what moved is at its new place already
      const moved = remapPathAfterMoveBlock(filePath, from, to)
      try {
        const { place, content } = await readWhereItIs(fs, moved, id)
        if (moved !== filePath && await isMendedAlreadyBlock(id, filePath, content)) return
        const rewritten = rewriteMovedPathsInMarkdownBlock(content, filePath, from, to, candidatePathsBeforeMove, filesBeforeMove)
        if (rewritten === content) return
        if (id && moved !== filePath) await markBeforeMendingBlock(id, filePath, content)
        await fs.write(place, rewritten, { expected: content })
        updatedFiles += 1
      } catch (error) {
        // The index can name a note that is gone; that one has no links to mend
        if (await isCertainlyMissingBlock(fs, await placeNow(fs, moved, id))) return
        missed.push(filePath)
        reason ??= error
      }
    }
    // On the phone several at once: one note iCloud has yet to bring must not make every other one wait
    const atOnce = fs.readAside ? 8 : 1
    for (let at = 0; at < affected.length; at += atOnce) await Promise.all(affected.slice(at, at + atOnce).map(mend))
    // Said once, when it happens; after that they are tried again in silence
    if (missed.length > 0 && !isLate) {
      const said = missed.map(path => remapPathAfterMoveBlock(path, from, to))
      const more = missed.length > 5 ? ` and ${missed.length - 5} more` : ''
      tellFailureBlock(`${from} is now ${to}, but these notes still link to the old name: ${said.slice(0, 5).join(', ')}${more}. They are tried again when they can be read.`, reason, 'Files')
    }
  }
  const canvases = await moveOnCanvases(fs, { id, from, to }, before)
  if (canvases.missed.length > 0 && !isLate) tellFailureBlock(`${from} is now ${to}, but these canvases still show the old name: ${canvases.missed.join(', ')}. They are tried again at the next start.`, canvases.reason, 'Files')
  await moveNotesOnHomeBoardBlock(from, to).catch((error: unknown) => {
    if (!isLate) tellFailureBlock(`${from} is now ${to}, but its card on Home still says the old name.`, error, 'Files')
  })
  // The notes are done; what follows is the index, which can be made again
  if (id) await settleMoveBlock(id, [...missed, ...canvases.missed])
  if (!isLate) lastFinished = [...lastFinished.slice(-19), { from, to }]

  await updateLinkTargets(from, to)
  await updateLinkSourcePaths(from, to)
  if (affected.length === 0) return { updatedFiles }

  // Re-index affected files to refresh their link records with new content, which leads to the new paths
  setCachedFilePaths(new Set(notePaths.map(path => remapPathAfterMoveBlock(path, from, to))))
  // One that did not come is not asked for again here: the phone's own read would hold up every save until it does
  const left = fs.readAside ? new Set(missed) : null
  for (const filePath of affected) {
    const moved = remapPathAfterMoveBlock(filePath, from, to)
    if (left?.has(filePath)) continue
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
  await forgetSettledMovesBlock()
  const fs = getVaultFS()
  /** The notes of the moves already finished here: the index may have lost their links to a place that is gone. */
  let carried: string[] = []
  for (const { id, from, to, notes, isLate } of await unfinishedMovesBlock()) {
    if (id >= until) return
    if (isLate && notes.length === 0 && carried.length === 0) continue
    if (await isMoveHeldBlock(id)) continue
    if ((await getVaultFileIndexPaths()).length === 0) return
    const target = await placeNow(fs, to, id)
    const [old, now] = [await lookFor(fs, from), await lookFor(fs, target)]
    if (old === 'unknown' || now === 'unknown') return
    if (now === 'there' && (old === 'gone' || target === from)) {
      const all = [...new Set([...carried, ...notes])]
      await rewriteMovedPathReferencesOrch(from, to, { id, notes: all, isLate })
      carried = all.map(path => remapPathAfterMoveBlock(path, from, to))
      continue
    }
    // Only the old one is there: it never moved, or was moved back. Otherwise nobody can say which one a link means.
    await forgetMoveBlock(id)
    if (old === now && !(isLate && now === 'gone')) tellFailureBlock(`${from} became ${to}, and before the notes that link to it were changed, one of the two changed again. Some notes may link to the wrong name.`, null, 'Files')
  }
}

/** One at a time, in this window and the others: two that mend one note at once would lose one of the changes. */
const inTurnWithOthers = <T>(work: () => Promise<T>) => inTurnBlock('links that follow a move', work)

/** At the start, once the index is in step with the vault: mends what an app that ended after a move had not. */
export async function finishMovedLinksOrch(): Promise<void> {
  await takeOverOldMovesBlock()
  if ((await unfinishedMovesBlock()).length > 0) await inTurnWithOthers(() => finishCutOffMoves())
}

/** Moves with `move`, and has the links follow, also when the app ends in between. `mended` is for who wants to wait for them. */
export async function moveWithLinksOrch(sourcePath: string, targetPath: string, move: () => Promise<unknown>): Promise<{ mended: Promise<unknown> }> {
  const from = normalizeLinkPathBlock(sourcePath)
  const to = normalizeLinkPathBlock(targetPath)
  const edited = await saveOpenFilesBlock(from)
  const openNotes = await saveOpenNotesBlock()
  const { id, letGo } = await holdMoveBlock()
  let notes: string[] = []
  try {
    notes = (await notesTouchedByMove(from)).notes
  } catch (error) {
    console.warn('[files] the index could not say which notes link here', error)
  }
  // Looked through like the others; one without the link stays as it is
  const alsoSaved = [...justSaved]
  notes = [...new Set([...notes, ...alsoSaved, ...openNotes.map(normalizeLinkPathBlock)])]
  await writeDownMoveBlock({ id, from, to, notes })
  await forgetReusedPlaces(getVaultFS()) // before the move: after it, this place is gone too
  try {
    await move()
  } catch (error) {
    // Kept only when it may have moved all the same
    if (await isCertainlyMissingBlock(getVaultFS(), targetPath)) await forgetMoveBlock(id)
    letGo()
    throw error
  }
  for (const path of alsoSaved) justSaved.delete(path)
  void moveReadingPositionsOrch(from, to).catch(error => console.warn('[files] the reading places did not follow', error))
  void moveReadingMarkSourcesOrch(from, to).catch(error => console.warn('[files] the highlights did not follow', error))
  tellFileMovedBlock(from, to, edited)
  const mended = inTurnWithOthers(async () => {
    // One cut off before this comes first: this one may have moved the same file on
    await finishCutOffMoves(id).catch(error => console.warn('[files] an earlier move is not finished', error))
    await rewriteMovedPathReferencesOrch(from, to, { id, notes })
  }).finally(letGo)
  return { mended }
}
