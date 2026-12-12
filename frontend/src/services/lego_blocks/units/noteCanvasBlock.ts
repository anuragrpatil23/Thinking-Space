// The canvas block a note may carry on disk.
//
// Notes once had a canvas view; it is gone, and nothing draws or adds tiles now.
// A note saved then can still hold its block, so it is hidden from what the
// reader and the composer show, put back as the same text when the note is
// saved, and counted when deciding whether a note is empty
// (docs/contracts/DURABILITY.md). It is never rebuilt from its tiles: that
// dropped a damaged block, and one without tiles, from the file.
//
// The canvas lives in the markdown body as a single fenced block:
//
//   ```thinkspace-canvas v1
//   { "tiles": [...] }
//   ```
//
// Tiles are CanvasTile[], the same shape the home canvas uses.

import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'

// Match ```thinkspace-canvas v1\n...\n```, whatever the version.
const FENCE_PATTERN = /(^|\n)([ \t]*)```thinkspace-canvas[ \t]+(v\d+)\n([\s\S]*?)\n```/

export interface ParsedNoteCanvasBlock {
  tiles: CanvasTile[]
  version: string | null
  // Body with the canvas fence removed, used by the reader and the composer so the
  // raw JSON payload never reaches markdown view.
  bodyWithoutCanvas: string
  // The fence exactly as it is in the file, or null when there is none.
  fence: string | null
}

export function parseNoteCanvasBlock(content: string): ParsedNoteCanvasBlock {
  const match = FENCE_PATTERN.exec(content)
  if (!match) {
    return { tiles: [], version: null, bodyWithoutCanvas: content, fence: null }
  }
  const version = match[3]
  const json = match[4]
  let parsed: unknown = null
  try {
    parsed = JSON.parse(json)
  } catch {
    parsed = null
  }
  const obj = (parsed && typeof parsed === 'object') ? (parsed as Record<string, unknown>) : {}
  const rawTiles = Array.isArray(obj.tiles) ? obj.tiles : []
  // Trust the CanvasTile schema — the canvas pipeline normalizes/clamps on
  // its own. We only filter out non-objects so a corrupt entry doesn't crash
  // the render.
  const tiles = rawTiles.filter((t): t is CanvasTile => !!t && typeof t === 'object')

  const before = content.slice(0, match.index + match[1].length)
  const after = content.slice(match.index + match[0].length)
  const bodyWithoutCanvas = `${before}${after.startsWith('\n') ? after.slice(1) : after}`

  return { tiles, version, bodyWithoutCanvas, fence: match[0].slice(match[1].length) }
}

/** Append the fence, adding exactly the separator that is missing.
 *
 *  This has to be the inverse of `parseNoteCanvasBlock`, which removes the
 *  fence *and* one following newline. When it was not — it unconditionally
 *  added a newline before the block — a note with a canvas gained one blank
 *  line on every keystroke, because the composer round-trips body → content on
 *  each change. Caught by the round-trip property test, 2026-08-22.
 *
 *  See docs/contracts/DURABILITY.md and docs/contracts/EDITOR.md (markdown on
 *  disk stays byte-identical). */
export function appendCanvasFence(content: string, block: string): string {
  if (content.length === 0) return `${block}\n`
  if (content.endsWith('\n\n')) return `${content}${block}\n`
  if (content.endsWith('\n')) return `${content}\n${block}\n`
  return `${content}\n\n${block}\n`
}
