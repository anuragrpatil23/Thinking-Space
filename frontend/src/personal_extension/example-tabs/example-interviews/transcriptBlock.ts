// Reads a transcript as people have them: this tab's own form, what Otter and Zoom export, and
// subtitles (.vtt). The text is never rewritten: a turn knows where it starts in the note, so a
// marked passage is a place in the person's own file.

export interface Turn {
  /** "08:12", or '' when the transcript has no times. */
  at: string
  speaker: string
  /** The one asking. Their words are shown quietly and not marked by the AI. */
  asks: boolean
  text: string
  /** Where `text` begins in the whole transcript. */
  start: number
}

const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}`
/** `[08:12] Interviewer: How…` and `08:12 Interviewer: How…` */
const INLINE = new RegExp(String.raw`^\[?(${TIME})(?:\.\d+)?\]?\s+([^:\n]{1,40}):[ \t]*(?=\S)`)
/** `Interviewer: How…` with no time. */
const NAMED = /^([A-Z][\w .'-]{0,30}):[ \t]+(?=\S)/
/** Otter: `Speaker 1  0:12`, the words on the lines after it. */
const HEADING = new RegExp(String.raw`^(\S[^\n:]{0,39}?)\s{1,}(${TIME})\s*$`)
/** Subtitles: `00:00:12.000 --> 00:00:15.000`. */
const CUE = new RegExp(String.raw`^(${TIME})(?:[.,]\d+)?\s+-->`)
const ASKS = /^(interviewer|researcher|moderator|q|int|i)$/i

const short = (time: string) => time.replace(/^00:(?=\d\d:)/, '')

export function readTranscript(body: string): Turn[] {
  const turns: Turn[] = []
  let current: Turn | null = null
  let pendingTime = ''
  let at = 0
  const open = (time: string, speaker: string, text: string, start: number) => {
    current = { at: short(time), speaker, asks: false, text, start }
    turns.push(current)
  }
  for (const line of body.split('\n')) {
    const start = at
    at += line.length + 1
    const cue = CUE.exec(line)
    if (cue) {
      // The number over the next subtitle was taken as the last words of this one.
      const last = turns[turns.length - 1]
      if (last) last.text = last.text.replace(/\n\s*\d+\s*$/, '')
      pendingTime = cue[1]
      current = null
      continue
    }
    if (/^WEBVTT/.test(line) || (pendingTime === '' && !line.trim() && !current)) continue
    const inline = INLINE.exec(line)
    if (inline) { open(inline[1], inline[2].trim(), line.slice(inline[0].length), start + inline[0].length); continue }
    const heading = HEADING.exec(line)
    if (heading) { open(heading[2], heading[1].trim(), '', at); continue }
    const named = NAMED.exec(line)
    if (named) { open(pendingTime, named[1].trim(), line.slice(named[0].length), start + named[0].length); pendingTime = ''; continue }
    if (!current) {
      if (line.trim() && !/^\d+$/.test(line.trim())) { open(pendingTime, '', line, start); pendingTime = '' }
      continue
    }
    const turn: Turn = current
    // Kept exactly as in the note, line breaks included, so positions stay true.
    if (turn.text === '') { turn.text = line; turn.start = start } else turn.text = body.slice(turn.start, start + line.length)
  }
  const kept = turns.map(turn => ({ ...turn, text: turn.text.replace(/\s+$/, '') })).filter(turn => turn.text)
  // Who asks: by name if a name says so, else whoever speaks first, when there are two or more.
  const names = [...new Set(kept.map(turn => turn.speaker))]
  const asker = names.find(name => ASKS.test(name)) ?? (names.length > 1 ? kept[0].speaker : null)
  return kept.map(turn => ({ ...turn, asks: asker !== null && turn.speaker === asker }))
}

/** The turn a place in the transcript is in. */
export function turnAt(turns: Turn[], position: number): Turn | null {
  return turns.find(turn => position >= turn.start && position <= turn.start + turn.text.length) ?? null
}
