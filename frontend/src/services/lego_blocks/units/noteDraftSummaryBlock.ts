// An unsaved draft in one line: what it is, how it starts, how much there is,
// where it was headed and when it was last typed. Words only, for the person to
// know it again; nothing here decides whether a draft is kept.

import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { parseNoteCanvasBlock } from './noteCanvasBlock'
import { splitNoteContentExactBlock } from './noteComposerBlock'
import type { NoteDraftEntryBlock } from './noteDraftJournalBlock'

export interface NoteDraftSummaryBlock {
  what: 'Unsaved note' | 'Unsaved words' | 'Unsaved tasks' | 'Unsaved drawing'
  /** The draft's words on one line, without markdown's marks. Empty when it has none. */
  text: string
  /** What to say where there are no words. */
  instead: string
  /** "12 words", "1 task"; empty when there is nothing to count. */
  size: string
  /** Without `.md`. */
  place: string
  /** "typed 2:05 PM"; empty when the draft does not say. */
  typed: string
}

const NO_WORDS = 'no words, only its details'
const IMAGE = /!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g

/** Markdown as it reads: the words, on one line. */
export function plainDraftTextBlock(markdown: string): string {
  return markdown
    .replace(/^\s*(```|~~~).*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(IMAGE, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:>\s*)*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/gm, '')
    .replace(/^\s*(?:[-*_]\s*){3,}$/gm, '')
    .replace(/(\*\*|__|~~|==|`)(?=\S)(.+?)\1/g, '$2')
    .replace(/(^|[\s("'])([*_])(?=\S)([^*_]+?)\2(?=$|[\s)"'.,;:!?])/gm, '$1$3')
    .replace(/\s+/g, ' ')
    .trim()
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function typedBlock(updatedAt: string, now: Date): string {
  const at = new Date(updatedAt)
  if (Number.isNaN(at.getTime())) return ''
  const time = at.toLocaleTimeString(appLocaleBlock(), { hour: 'numeric', minute: '2-digit' })
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const daysAgo = Math.round((day(now) - day(at)) / 86_400_000)
  if (daysAgo === 0) return `typed ${time}`
  if (daysAgo === 1) return `typed yesterday, ${time}`
  return `typed ${at.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric', ...(at.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })}`
}

/** `unsaved`: the part its file does not have (`unsavedPartOfDraftBlock`). The line then quotes and
 *  counts that; without it, or when there is nothing in it to read, the whole draft. */
export function noteDraftSummaryBlock(entry: NoteDraftEntryBlock, now = new Date(), unsaved: string | null = null): NoteDraftSummaryBlock {
  if (unsaved !== null && (entry.kind ?? 'note') === 'note') {
    const part = noteDraftSummaryBlock({ ...entry, content: `\n${unsaved}` }, now)
    if (part.size || part.instead !== NO_WORDS) return part.text ? { ...part, what: 'Unsaved words' } : part
  }
  const place = entry.targetPath ? entry.targetPath.replace(/(\.excalidraw)?\.md$/i, '') : ''
  const typed = typedBlock(entry.updatedAt, now)
  if (entry.kind === 'excalidraw-delta') return { what: 'Unsaved drawing', text: '', instead: 'changes to a drawing', size: '', place, typed }

  const { fence, bodyWithoutCanvas } = parseNoteCanvasBlock(splitNoteContentExactBlock(entry.content).body)
  const text = plainDraftTextBlock(bodyWithoutCanvas)
  if (entry.kind === 'tasks') {
    const tasks = bodyWithoutCanvas.split('\n').map(plainDraftTextBlock).filter(Boolean)
    return { what: 'Unsaved tasks', text: tasks.join(', '), instead: 'no words', size: count(tasks.length, 'task', 'tasks'), place, typed }
  }
  const pictures = bodyWithoutCanvas.match(IMAGE)?.length ?? 0
  const also = [fence !== null && 'a drawing', pictures > 0 && (pictures === 1 ? 'a picture' : count(pictures, 'picture', 'pictures'))].filter(Boolean).join(' and ')
  const words = text ? count(text.split(' ').length, 'word', 'words') : ''
  return {
    what: 'Unsaved note',
    text,
    instead: also || NO_WORDS,
    size: words && also ? `${words} and ${also}` : words,
    place,
    typed,
  }
}
