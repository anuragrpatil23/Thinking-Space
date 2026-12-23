import { appendTabLogRowsOrch, loadTabLogRowsOrch, saveTabFilesOrch, type TabSavedFileBlock } from '@/components/kit/DataKit'
import {
  DocumentError, canReadTabDocumentsOrch, readTabPdfTextOrch, readTabSheetOrch, readTabZipOrch,
  type TabDocumentSourceBlock,
} from '@/components/kit/DocumentKit'
import { fetchTabMailOrch } from '@/components/kit/ServiceKit'
import { linesInPdf, linesInSheet, named } from './readStatementBlock'
import { FILES, TAB, filesRead, lines, mails } from './statementsBlock'

// Files on their way in. Each is read by itself: one that cannot be read says why and the others
// go on. A line that is there already is left as it is, whichever file brings it again.

const SAVED = { passwords: 'saved' } as const
const KINDS = ['pdf', 'xlsx', 'xls', 'csv']
const kindOf = (name: string) => name.toLowerCase().split('.').pop() ?? ''

interface Outcome { file: string; found: number; fresh: number; why: string; locked: boolean }

function failed(file: string, error: unknown): Outcome {
  const why = error instanceof Error ? error.message : String(error)
  return { file, found: 0, fresh: 0, why, locked: error instanceof DocumentError && error.problem === 'needs-password' }
}

async function readOne(file: string, source: TabDocumentSourceBlock): Promise<Outcome> {
  try {
    const found = named(kindOf(file) === 'pdf' ? linesInPdf(await readTabPdfTextOrch(TAB, source, SAVED)) : linesInSheet(await readTabSheetOrch(TAB, source, SAVED)))
    const held = new Set((await loadTabLogRowsOrch(lines)).map(entry => entry.line))
    const fresh = found.filter(entry => !held.has(entry.line))
    await appendTabLogRowsOrch(lines, fresh.map(entry => ({ ...entry, file })))
    return { file, found: found.length, fresh: fresh.length, why: '', locked: false }
  } catch (error) {
    return failed(file, error)
  }
}

async function readPath(path: string): Promise<Outcome[]> {
  const file = path.split('/').pop() ?? path
  if (!canReadTabDocumentsOrch()) return [failed(file, new Error('Kept. The Mac app reads it: open this tab there and choose Read again.'))]
  if (KINDS.includes(kindOf(file))) return [await readOne(file, { path })]
  if (kindOf(file) !== 'zip') return [failed(file, new Error('Not a spreadsheet, a zip or a PDF.'))]
  try {
    const members = (await readTabZipOrch(TAB, path, SAVED)).filter(member => KINDS.includes(kindOf(member.name)) && !/(^|\/)(\.|__MACOSX)/.test(member.name))
    if (members.length === 0) return [failed(file, new Error('No spreadsheet or PDF is in this zip.'))]
    const out: Outcome[] = [{ file, found: 0, fresh: 0, why: '', locked: false }]
    for (const member of members) out.push(await readOne(`${file}#${member.name}`, { bytes: member.bytes }))
    // The zip's own row counts what its files gave.
    out[0] = { ...out[0], found: out.reduce((sum, one) => sum + one.found, 0), fresh: out.reduce((sum, one) => sum + one.fresh, 0) }
    return out
  } catch (error) {
    return [failed(file, error)]
  }
}

/** Read files that are in the tab's folder, one after the other, and keep what came of each. */
export async function readFilesOrch(paths: string[]): Promise<Outcome[]> {
  const out: Outcome[] = []
  for (const path of paths) {
    const outcomes = await readPath(path)
    await appendTabLogRowsOrch(filesRead, outcomes)
    out.push(...outcomes)
  }
  return out
}

/** After a drop: a file that was dropped before is read again, and brings nothing in twice. */
export const readSavedOrch = (saved: TabSavedFileBlock[]) => readFilesOrch(saved.flatMap(file => file.path ?? []))

/** "12 new lines", "Nothing new: all 12 lines were here", "2 files could not be read". */
export function saidOf(outcomes: Outcome[]): { text: string; tone: 'good' | 'bad' } {
  // A zip's own row repeats what its files gave.
  const each = outcomes.filter(one => one.why || !outcomes.some(other => other.file.startsWith(`${one.file}#`)))
  const fresh = each.reduce((sum, one) => sum + one.fresh, 0)
  const found = each.reduce((sum, one) => sum + one.found, 0)
  const unread = each.filter(one => one.why).length
  const said = [
    fresh > 0 ? `${fresh} new ${fresh === 1 ? 'line' : 'lines'}` : found > 0 ? `Nothing new: ${found === 1 ? 'the line was' : `all ${found} lines were`} here already` : '',
    unread > 0 ? `${unread} ${unread === 1 ? 'file' : 'files'} could not be read` : '',
  ].filter(Boolean)
  return { text: said.join('. ') || 'Nothing to read', tone: unread > 0 ? 'bad' : 'good' }
}

/** What mail with this label carries, kept and read like a dropped file. The mail is only read. */
export async function bringInMailOrch(label: string): Promise<{ outcomes: Outcome[]; more: boolean; none: boolean }> {
  const held = (await loadTabLogRowsOrch(mails)).map(entry => entry.mail)
  const { messages, more } = await fetchTabMailOrch(TAB, { search: `label:"${label}"`, extensions: [...KINDS, 'zip'], skipIds: held })
  const outcomes: Outcome[] = []
  for (const message of messages) {
    const saved = await saveTabFilesOrch(TAB, FILES, message.attachments)
    const lost = saved.find(file => file.outcome === 'failed')
    if (lost) throw new Error(`"${lost.name}" could not be saved${lost.reason ? `: ${lost.reason}` : ''}.`)
    outcomes.push(...await readSavedOrch(saved))
    // Only once its files are in the folder: a mail named here is not fetched again.
    await appendTabLogRowsOrch(mails, [{ mail: message.id, subject: message.subject, filed: false }])
  }
  return { outcomes, more, none: messages.length === 0 }
}
