// ⚠ SECURITY-CRITICAL: reads a vault file for an untrusted HTML page shown in a
// frame (web, iPhone, iPad). It gives the bytes of a file in the page's own folder
// or below and nothing else, within limits. Reading more, or saying more, gives
// any HTML file in the vault the person's other notes. For user-requested changes:
// explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md § Security-critical files).

import type { VaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { isCertainlyMissingBlock } from '@/services/lego_blocks/integrations/readIfThereBlock'
import { fewAtOnceBlock } from '@/services/lego_blocks/units/fewAtOnceBlock'
import {
  FRAME_SIBLING_LIMITS_BLOCK as LIMITS,
  frameSiblingFolderBlock,
  frameSiblingPartsBlock,
  type FrameSiblingAnswerBlock,
} from '@/services/lego_blocks/units/frameSiblingFilesBlock'
import { pageFileMimeBlock } from '@/services/lego_blocks/units/pageFileMimeBlock'

const refused = (why: string): FrameSiblingAnswerBlock => ({ refused: why })

/**
 * Answers for one showing of one page, or null for a page that gets no files.
 * The limits are counted here, so they last as long as the page is shown,
 * whatever it does to its own script or by loading itself again. The vault is
 * the one open now: a page still on screen after another vault is opened does
 * not reach into that one.
 */
export function frameSiblingReaderBlock(fs: VaultFS, pagePath: string): ((asked: unknown) => Promise<FrameSiblingAnswerBlock>) | null {
  const home = frameSiblingFolderBlock(pagePath)
  if (home === null) return null
  const inTurn = fewAtOnceBlock(LIMITS.readsAtOnce)
  const realFolders = new Set<string>()
  let requests = 0, inFlight = 0, given = 0

  /**
   * Every folder on the way is one its own folder lists as a folder. A link is
   * not: Chrome neither lists nor opens one, and the phone lists it as a file but
   * would follow it out of the page's folder.
   */
  const goesThroughRealFolders = async (parts: string[]): Promise<boolean> => {
    let folder = home
    for (const part of parts.slice(0, -1)) {
      const below = folder ? `${folder}/${part}` : part
      if (!realFolders.has(below)) {
        const { folders } = await fs.list(folder)
        if (!folders.some(name => name.normalize() === part.normalize())) return false
        realFolders.add(below)
      }
      folder = below
    }
    return true
  }

  const read = async (parts: string[]): Promise<FrameSiblingAnswerBlock> => {
    const path = [...(home ? [home] : []), ...parts].join('/')
    try {
      if (!(await goesThroughRealFolders(parts))) return { missing: true }
      const { size, isDirectory } = await fs.stat(path)
      if (isDirectory) return { missing: true }
      // before the read: a file too large must not come into memory at all
      if (!(size <= LIMITS.fileBytes)) return refused('This file is over 20 MB.')
      if (given + size > LIMITS.totalBytes) return refused('This page has been given 200 MB, the most it may have. Open it again to go on.')
      given += size
      const bytes = await fs.readBytes(path)
      // Fewer or more bytes than the file was said to have: it is being written, or on
      // the phone it is a link, whose own size is asked for and whose target is read.
      if (bytes.byteLength !== size) return refused('This file changed while it was read, or is a link.')
      const whole = bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice()
      return { bytes: whole.buffer as ArrayBuffer, type: pageFileMimeBlock(path) }
    } catch {
      return (await isCertainlyMissingBlock(fs, path).catch(() => false)) ? { missing: true } : refused('This file could not be read.')
    }
  }

  return async asked => {
    requests += 1
    if (requests > LIMITS.requests) return refused('This page has asked for 2000 files, the most it may. Open it again to go on.')
    const found = frameSiblingPartsBlock(asked)
    if ('refused' in found) return found
    if (inFlight >= LIMITS.inFlight) return refused('Too many files asked for at once.')
    inFlight += 1
    try {
      return await inTurn(() => read(found.parts))
    } finally {
      inFlight -= 1
    }
  }
}
