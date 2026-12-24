// One line of a Claude Code or Codex transcript, read without making a copy of what nobody asks for.
// Most of a transcript is what tools gave back: whole files, pictures, records of requests. Parsed line by
// line, a start with a few busy sessions made and threw away 1.5 GB of it (weigh --vault real, 2026-12-24).

type Line = Record<string, unknown>

/** The only kinds of Claude line the session parse takes anything from, once it knows the session and its folder. */
const CLAUDE_KINDS = /"type":\s*"(?:user|assistant|ai-title|agent-name|custom-title)"/
/** A text longer than this is left out at first: no id, time, flag or path is near it. */
const LONG_TEXT = 4096
const BACKSLASH = 92

function parse(raw: string): Line | null {
  try {
    return JSON.parse(raw) as Line
  } catch {
    return null
  }
}

/** The line's JSON with every long text in it emptied; the line itself when there is none. */
function withoutLongTexts(raw: string): string {
  const parts: string[] = []
  let kept = 0
  for (let open = raw.indexOf('"'); open >= 0;) {
    let close = open
    for (let isInside = true; isInside;) {
      close = raw.indexOf('"', close + 1)
      if (close < 0) return raw
      let before = close - 1
      while (raw.charCodeAt(before) === BACKSLASH) before--
      isInside = (close - before) % 2 === 0 // an odd number of backslashes: the quote is part of the text
    }
    if (close - open > LONG_TEXT) {
      parts.push(raw.slice(kept, open + 1))
      kept = close
    }
    open = raw.indexOf('"', close + 1)
  }
  return kept === 0 ? raw : parts.join('') + raw.slice(kept)
}

/** Whether a message's own words are in it, not only what tools gave back (their texts lie one level deeper). */
function hasOwnWords(content: unknown): boolean {
  if (!Array.isArray(content)) return content !== undefined
  return content.some(block => typeof block === 'string' || (block as Line | null)?.type !== 'tool_result')
}

/**
 * The line as the session parse needs it, or null when it is not JSON or holds nothing for it. A tool's result
 * comes with its long texts emptied; everything a person or an agent said is whole. `isKnown`: the session's id
 * and folder were read from an earlier line, which may be of any kind.
 *
 * A quote inside a text is written \", so a kind is never found in what somebody wrote.
 */
export function readTranscriptLineBlock(raw: string, source: 'claude' | 'codex', isKnown: boolean): Line | null {
  if (source !== 'claude') return parse(raw)
  if (isKnown && !CLAUDE_KINDS.test(raw)) return null
  if (raw.length <= LONG_TEXT || !raw.includes('"type":"tool_result"')) return parse(raw)
  const short = withoutLongTexts(raw)
  const line = parse(short)
  if (short === raw || line?.type !== 'user') return short === raw ? line : parse(raw)
  return hasOwnWords((line.message as Line | undefined)?.content) ? parse(raw) : line
}
