/* Finding words in a document read part by part (a PDF's pages, a book's
   chapters). No DOM and no format in here.

   Capitals and accents do not matter, any run of spaces or line ends is one
   space, and a hyphen between letters is ignored with the line end after it,
   so a word split at the end of a line is found whole. */

export interface FoundTextBlock { from: number; to: number }

const LETTER = /\p{L}/u
const MARK = /\p{M}/gu
const HYPHEN = /[-\u2010\u2011]/
const SOFT_HYPHEN = '\u00ad'

function foldBlock(text: string): { folded: string; starts: number[]; ends: number[] } {
  let folded = ''
  const starts: number[] = []
  const ends: number[] = []
  const put = (piece: string, from: number, to: number) => {
    for (let i = 0; i < piece.length; i += 1) { starts.push(from); ends.push(to) }
    folded += piece
  }
  for (let at = 0; at < text.length;) {
    const char = String.fromCodePoint(text.codePointAt(at)!)
    const next = at + char.length
    if (char === SOFT_HYPHEN) {
      at = next
    } else if (/\s/.test(char)) {
      if (folded && !folded.endsWith(' ')) put(' ', at, next)
      at = next
    } else if (HYPHEN.test(char) && LETTER.test(folded.slice(-1))) {
      let after = next
      while (after < text.length && /\s/.test(text[after])) after += 1
      const lineEnds = /\n/.test(text.slice(next, after))
      if (LETTER.test(text.charAt(after)) && (after === next || lineEnds)) at = after
      else { put('-', at, next); at = next }
    } else {
      put(char < '\u0080' ? char.toLowerCase() : char.normalize('NFKD').replace(MARK, '').toLowerCase(), at, next)
      at = next
    }
  }
  return { folded, starts, ends }
}

/** What was typed, ready to look for; '' when there is nothing to look for. */
export function findNeedleBlock(typed: string): string {
  return foldBlock(typed).folded.trim()
}

/** Every place `needle` (from findNeedleBlock) stands in `text`, as offsets into `text`. */
export function findInTextBlock(text: string, needle: string): FoundTextBlock[] {
  if (!needle || !text) return []
  const { folded, starts, ends } = foldBlock(text)
  const found: FoundTextBlock[] = []
  for (let at = folded.indexOf(needle); at !== -1; at = folded.indexOf(needle, at + needle.length)) {
    found.push({ from: starts[at], to: ends[at + needle.length - 1] })
  }
  return found
}

export interface DocumentFindSpotBlock { part: number; index: number }

export interface DocumentFindStateBlock {
  total: number
  /** Place of the spot in the whole document, from 0; -1 when there is none. */
  position: number
  done: boolean
  /** False once every part has been read and none held a letter: a scan. */
  hasText: boolean
}

/* Parts read at once. More would hold more page text for no visible gain. */
export const FIND_PARTS_AT_ONCE_BLOCK = 4

/* One search. It reads from where the reader is to the end, then from the
   start, so the first thing shown is the next one on. It keeps one number per
   part and no text: a 900-page book costs 900 numbers, and a spot's place is
   read again when it is gone to. */
export function startDocumentFindBlock(options: {
  parts: number
  startPart: number
  read: (part: number) => Promise<{ count: number; hasText: boolean }>
  onChange: (state: DocumentFindStateBlock) => void
  onShow: (spot: DocumentFindSpotBlock) => void
}): { step: (direction: 1 | -1) => void; stop: () => void } {
  const { parts, startPart, read, onChange, onShow } = options
  const counts = new Array<number>(parts).fill(0)
  let spot: DocumentFindSpotBlock | null = null
  let stopped = false
  let done = false
  let hasText = false

  const tell = () => {
    let total = 0
    let before = 0
    counts.forEach((count, part) => {
      total += count
      if (spot && part < spot.part) before += count
    })
    onChange({ total, position: spot ? before + spot.index : -1, done, hasText: hasText || !done })
  }
  const show = (next: DocumentFindSpotBlock) => { spot = next; onShow(next) }

  void (async () => {
    for (let read4 = 0; read4 < parts && !stopped; read4 += FIND_PARTS_AT_ONCE_BLOCK) {
      const batch = Array.from({ length: Math.min(FIND_PARTS_AT_ONCE_BLOCK, parts - read4) }, (_, i) => (startPart + read4 + i) % parts)
      /* A part that cannot be read holds nothing to go to; the rest still do. */
      const results = await Promise.all(batch.map((part) => read(part).catch(() => ({ count: 0, hasText: true }))))
      if (stopped) return
      results.forEach((result, i) => {
        counts[batch[i]] = result.count
        hasText ||= result.hasText
        if (!spot && result.count > 0) show({ part: batch[i], index: 0 })
      })
      done = read4 + FIND_PARTS_AT_ONCE_BLOCK >= parts
      tell()
    }
  })()

  return {
    stop: () => { stopped = true },
    step: (direction) => {
      if (stopped || !spot) return
      const inside = spot.index + direction
      if (inside >= 0 && inside < counts[spot.part]) {
        show({ part: spot.part, index: inside })
      } else {
        let part = spot.part
        do part = (part + direction + parts) % parts
        while (counts[part] === 0)
        show({ part, index: direction > 0 ? 0 : counts[part] - 1 })
      }
      tell()
    },
  }
}
