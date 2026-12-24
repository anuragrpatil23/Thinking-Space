/* Parse + serialize the trailing ```ink``` fenced block that carries
   pencil annotations inside a markdown note. Version 2 stores text anchors
   once and references them from Excalidraw-style freedraw strokes. */

import {
  deserializeInkStrokeBlock,
  serializeInkStrokeBlock,
  type InkStroke,
} from './inkStrokeBlock'

export interface InkFencedSplit {
  /* Markdown body with the ```ink``` block removed and trailing
     whitespace normalized. Safe to feed to the renderer. */
  body: string
  strokes: InkStroke[]
}

interface InkAnchorPayloadBlock {
  id: string
  text: string
  context: string
}

const INK_FENCE_RE = /(^|\n)```ink[ \t\r]*\n([\s\S]*?)\n```[ \t\r]*(?=\n|$)/g

/* The app writes one block, at the end. Something else can add words after it, and an app that knew only the last
   block has then written a second: all of them are read, and what stands between them is text. A block that cannot
   be read is text too, so that a new stroke is never written in its place. */
export function splitInkFencedBlock(source: string): InkFencedSplit {
  const strokes = new Map<string, InkStroke>()
  const parts: string[] = []
  let from = 0
  for (const match of source.matchAll(INK_FENCE_RE)) {
    const found = parseInkPayloadBlock(match[2])
    if (!found) continue
    for (const stroke of found) strokes.set(stroke.id, stroke)
    parts.push(source.slice(from, match.index))
    from = match.index + match[0].length
  }
  if (from === 0) return { body: source, strokes: [] }
  parts.push(source.slice(from))
  const body = parts.map((part) => part.replace(/\s+$/, '').replace(/^(?:[ \t]*\r?\n)+/, '')).filter(Boolean).join('\n\n')
  return { body, strokes: [...strokes.values()] }
}

/* The ink of a note that changed under this window: what the other one drew comes along, what it rubbed out goes.
   `stored` is every stroke this window has seen in the file: one that is gone from it was rubbed out elsewhere, also
   when that was some writes ago. `mine` is what is on its pages, and `rubbedOut` what was taken off them by hand: a
   stroke that is only missing from the pages stays in the file. */
export function mergeInkStrokesBlock({ stored, theirs, mine, rubbedOut }: {
  stored: ReadonlySet<string>
  theirs: readonly InkStroke[]
  mine: readonly InkStroke[]
  rubbedOut: ReadonlySet<string>
}): InkStroke[] {
  const ids = (strokes: readonly InkStroke[]) => new Set(strokes.map(({ id }) => id))
  const [now, own] = [ids(theirs), ids(mine)]
  return [
    ...mine.filter(({ id }) => now.has(id) || !stored.has(id)),
    ...theirs.filter(({ id }) => !rubbedOut.has(id) && !own.has(id)),
  ]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseAnchorsBlock(rawAnchors: unknown): Map<string, InkAnchorPayloadBlock> {
  const out = new Map<string, InkAnchorPayloadBlock>()
  if (!Array.isArray(rawAnchors)) return out
  for (const raw of rawAnchors) {
    if (!isRecord(raw)) continue
    if (typeof raw.id !== 'string' || typeof raw.text !== 'string' || typeof raw.context !== 'string') continue
    out.set(raw.id, { id: raw.id, text: raw.text, context: raw.context })
  }
  return out
}

/** Null when it is not ink this version can read. */
function parseInkPayloadBlock(payload: string): InkStroke[] | null {
  const trimmed = payload.trim()
  if (!trimmed) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch {
    return null
  }
  if (!isRecord(parsed) || parsed.version !== 2) return null
  if (!Array.isArray(parsed.strokes)) return null

  const anchors = parseAnchorsBlock(parsed.anchors)
  const out: InkStroke[] = []
  for (const raw of parsed.strokes) {
    if (!isRecord(raw) || typeof raw.anchorId !== 'string') continue
    const anchor = anchors.get(raw.anchorId)
    const stroke = deserializeInkStrokeBlock(raw, anchor ? {
      anchorText: anchor.text,
      anchorContext: anchor.context,
    } : null)
    if (stroke) out.push(stroke)
  }
  return out
}

function anchorKeyBlock(stroke: Pick<InkStroke, 'anchorText' | 'anchorContext'>): string {
  return `${stroke.anchorContext}\u0000${stroke.anchorText}`
}

function buildAnchorPayloadBlock(strokes: InkStroke[]): {
  anchors: InkAnchorPayloadBlock[]
  anchorIdByKey: Map<string, string>
} {
  const anchors: InkAnchorPayloadBlock[] = []
  const anchorIdByKey = new Map<string, string>()
  for (const stroke of strokes) {
    const key = anchorKeyBlock(stroke)
    if (anchorIdByKey.has(key)) continue
    const id = `a_${anchors.length + 1}`
    anchorIdByKey.set(key, id)
    anchors.push({
      id,
      text: stroke.anchorText,
      context: stroke.anchorContext,
    })
  }
  return { anchors, anchorIdByKey }
}

/* Emit `{body}\n\n```ink\n{json}\n````. JSON is pretty-printed with one
   anchor/stroke per line so small edits keep diffs readable. */
export function joinInkFencedBlock(body: string, strokes: InkStroke[]): string {
  const trimmedBody = body.replace(/\s+$/, '')
  if (strokes.length === 0) {
    return trimmedBody + (trimmedBody.endsWith('\n') ? '' : '\n')
  }

  const { anchors, anchorIdByKey } = buildAnchorPayloadBlock(strokes)
  const lines: string[] = ['{"version":2,"anchors":[']
  anchors.forEach((anchor, idx) => {
    const json = JSON.stringify(anchor)
    lines.push(idx === anchors.length - 1 ? json : `${json},`)
  })
  lines.push('],"strokes":[')
  strokes.forEach((stroke, idx) => {
    const anchorId = anchorIdByKey.get(anchorKeyBlock(stroke)) ?? 'a_1'
    const json = JSON.stringify(serializeInkStrokeBlock(stroke, anchorId))
    lines.push(idx === strokes.length - 1 ? json : `${json},`)
  })
  lines.push(']}')

  const payload = lines.join('\n')
  const separator = trimmedBody ? '\n\n' : ''
  return `${trimmedBody}${separator}\`\`\`ink\n${payload}\n\`\`\`\n`
}
