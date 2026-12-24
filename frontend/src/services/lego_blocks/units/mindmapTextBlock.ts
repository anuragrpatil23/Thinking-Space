// How wide a line of a mind map is, and where it wraps. The width is worked out from the letters, not measured
// on screen, so the same note always gives the same map. Pure.

function estimateCharWidthPx(char: string, fontSize: number): number {
  if (char === '\u00A0' || /\s/u.test(char)) return fontSize * 0.3
  if (/[ilI1.,:;!'`|]/u.test(char)) return fontSize * 0.3
  if (/[mwMW@#%&Q]/u.test(char)) return fontSize * 0.82
  if (/[A-Z]/u.test(char)) return fontSize * 0.65
  if (/[0-9]/u.test(char)) return fontSize * 0.56
  if (char.codePointAt(0) != null && char.codePointAt(0)! > 0x7f) return fontSize * 0.62
  return fontSize * 0.52
}

export function mindmapLineWidthBlock(text: string, fontSize: number): number {
  let width = 0
  for (const char of Array.from(text)) {
    width += estimateCharWidthPx(char, fontSize)
  }
  return width
}

function wrapWordByWidth(word: string, maxWidthPx: number, fontSize: number): string[] {
  if (!word) return ['']
  const lines: string[] = []
  let current = ''
  let currentWidth = 0

  for (const char of Array.from(word)) {
    const charWidth = estimateCharWidthPx(char, fontSize)
    if (currentWidth + charWidth <= maxWidthPx || !current) {
      current += char
      currentWidth += charWidth
      continue
    }
    lines.push(current)
    current = char
    currentWidth = charWidth
  }

  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

function wrapLineByWidth(rawLine: string, maxWidthPx: number, fontSize: number): string[] {
  if (!rawLine.trim()) return ['']

  const tokens = rawLine.match(/\s+|[^\s]+/gu) ?? [rawLine]
  const lines: string[] = []
  let current = ''

  let index = 0
  while (index < tokens.length) {
    const token = tokens[index]
    const candidate = current + token
    const candidateWidth = mindmapLineWidthBlock(candidate, fontSize)
    const isWhitespace = /^\s+$/u.test(token)

    if (isWhitespace || candidateWidth <= maxWidthPx) {
      current = candidate
      index += 1
      continue
    }

    if (!current) {
      const wrapped = wrapWordByWidth(token, maxWidthPx, fontSize)
      const trailing = wrapped[wrapped.length - 1] ?? ''
      const head = wrapped.slice(0, -1)
      if (head.length > 0) lines.push(...head)
      current = trailing
      index += 1
      continue
    }

    lines.push(current.trimEnd())
    current = ''
  }

  if (current) lines.push(current.trimEnd())
  return lines
}

/** Wrap each line at the given width and keep the breaks the text has. */
export function wrapMindmapTextBlock(text: string, maxWidthPx: number, fontSize: number, preserveNbsp = false): string {
  if (!Number.isFinite(maxWidthPx) || maxWidthPx <= 0) {
    return text.replace(/\r/g, '')
  }

  const rawLines = text.replace(/\r/g, '').split('\n')
  const out: string[] = []

  for (const raw of rawLines) {
    if (preserveNbsp && raw === '\u00A0') {
      out.push('\u00A0')
      continue
    }

    if (!raw.trim()) {
      out.push('')
      continue
    }
    out.push(...wrapLineByWidth(raw, maxWidthPx, fontSize))
  }

  const joined = out.join('\n')
  return preserveNbsp ? joined : joined.trim()
}
