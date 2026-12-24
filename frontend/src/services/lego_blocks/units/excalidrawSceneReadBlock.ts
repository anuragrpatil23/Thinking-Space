// Reading a drawing's scene out of its file, without the Excalidraw package.
// The document viewer needs the raw elements of a drawing (journal baseline,
// save guard) before the 1.1 MB canvas library has loaded, and must not pull it
// in for a plain note. Normalising a scene for display and writing it back do
// need the package: `excalidrawFileBlock`.

import { decompressFromBase64LzString } from '@/services/lego_blocks/units/lzStringBlock'

export interface ParsedExcalidrawScene {
  elements: unknown[]
  appState?: Record<string, unknown>
  files?: Record<string, unknown>
}

export function tryParseExcalidrawSceneJsonBlock(value: string): ParsedExcalidrawScene | null {
  try {
    const parsed = JSON.parse(value) as {
      elements?: unknown
      appState?: Record<string, unknown>
      files?: Record<string, unknown>
    }
    if (!Array.isArray(parsed.elements)) return null
    return {
      elements: parsed.elements,
      appState: parsed.appState,
      files: parsed.files,
    }
  } catch {
    return null
  }
}

interface CodeFenceMatch {
  start: number
  end: number
  type: string
  body: string
}

export function findExcalidrawCodeFencesBlock(content: string): CodeFenceMatch[] {
  const matches: CodeFenceMatch[] = []
  const openFenceRe = /(^|\n)```([a-zA-Z0-9_-]+)?[ \t]*\r?\n/gm
  const closeFenceRe = /\r?\n```[ \t]*(?=\r?\n|$)/g

  let openMatch: RegExpExecArray | null
  while ((openMatch = openFenceRe.exec(content)) !== null) {
    const fenceStart = openMatch.index + (openMatch[1]?.length ?? 0)
    const type = (openMatch[2] ?? '').trim().toLowerCase()
    const bodyStart = openFenceRe.lastIndex

    closeFenceRe.lastIndex = bodyStart
    const closeMatch = closeFenceRe.exec(content)
    if (!closeMatch) break

    matches.push({
      start: fenceStart,
      end: closeMatch.index + closeMatch[0].length,
      type,
      body: content.slice(bodyStart, closeMatch.index),
    })

    openFenceRe.lastIndex = closeMatch.index + closeMatch[0].length
  }

  return matches
}

function parseFromCodeFencesBlock(content: string): ParsedExcalidrawScene | null {
  const fences = findExcalidrawCodeFencesBlock(content)
  for (const fence of fences) {
    const fenceType = fence.type
    const block = fence.body.trim()

    if (fenceType === '' || fenceType === 'json') {
      const parsed = tryParseExcalidrawSceneJsonBlock(block)
      if (parsed) return parsed
      continue
    }

    if (fenceType === 'compressed-json') {
      const decompressed = decompressFromBase64LzString(block.replace(/\s+/g, ''))
      if (!decompressed) continue
      const parsed = tryParseExcalidrawSceneJsonBlock(decompressed)
      if (parsed) return parsed
    }
  }
  return null
}

/** The scene exactly as the file holds it. */
export function parseExcalidrawSceneRawBlock(content: string): ParsedExcalidrawScene | null {
  const raw = content.trim()
  if (!raw) return null

  const direct = tryParseExcalidrawSceneJsonBlock(raw)
  if (direct) return direct

  return parseFromCodeFencesBlock(content)
}
