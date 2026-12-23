// The page that says where the work on a topic stands has two readers. The
// person wants one sentence, what is next and what is theirs to decide; the
// session that goes on needs the rest too. So it has one shape: a sentence,
// then short lists under headings. `thinkspc threads state` and `pause` hold a
// session to it, and a tab can then show each reader their part.

/** The headings the person reads; the others are for whoever goes on. */
export const THREAD_STATE_FOR_PERSON_BLOCK: readonly string[] = ['Next', 'To decide']

const LEAD_AT_MOST = 200
const LINE_AT_MOST = 300

export interface ThreadStatePageBlock {
  /** The one sentence. */
  lead: string
  /** Under each heading, its words. None in a page from before there was a shape. */
  parts: Array<{ title: string; text: string }>
}

export function readThreadStatePageBlock(text: string): ThreadStatePageBlock {
  const [lead, ...rest] = text.trim().split(/^#{1,4}[ \t]+/m)
  return {
    lead: lead.trim(),
    parts: rest.map((part) => {
      const [title, ...lines] = part.split('\n')
      return { title: title.trim(), text: lines.join('\n').trim() }
    }).filter(part => part.text !== ''),
  }
}

/** What is wrong with a page, in words for the session that wrote it; null when nothing is. */
export function threadStatePageProblemBlock(text: string): string | null {
  const { lead, parts } = readThreadStatePageBlock(text)
  const shape = 'Write one sentence for the person, then "- " lists under "## Next", "## To decide" (only what is theirs to decide), "## Done" and "## Files". Leave out a heading with nothing under it.'
  if (lead === '' || lead.includes('\n') || lead.length > LEAD_AT_MOST) return `It starts with one sentence of at most ${LEAD_AT_MOST} characters. ${shape}`
  if (!parts.some(({ title }) => title === 'Next')) return `It has no "## Next"; "- Nothing" is an answer too. ${shape}`
  const lines = parts.flatMap(part => part.text.split('\n')).filter(line => line.trim() !== '')
  if (lines.some(line => !/^\s*- /.test(line))) return `Under a heading there are only lines that start with "- ". ${shape}`
  if (lines.some(line => line.length > LINE_AT_MOST)) return `One line is longer than ${LINE_AT_MOST} characters: one thing for each line. ${shape}`
  return null
}
