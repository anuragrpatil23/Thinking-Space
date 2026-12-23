import { useState } from 'react'
import { Mail, MailCheck } from 'lucide-react'
import {
  Button, DataStateBlock, ListGroupBlock, ListRowBlock, TabPageBlock, formatTabCountBlock,
  showTabErrorNoticeBlock, showTabNoticeBlock,
} from '@/components/kit/UIKit'
import { FileDropBlock, updateTabLogRowOrch, useTabLogBlock, useTabSettingsBlock, type UseTabLogBlock } from '@/components/kit/DataKit'
import { markTabMailOrch, useTabMailLoginBlock } from '@/components/kit/ServiceKit'
import PasswordDialogBlock from './PasswordDialogBlock'
import { bringInMailOrch, readFilesOrch, readSavedOrch, saidOf } from './bringInOrch'
import { CHOICES, FILED, FILES, TAB, mails, pathOf, type FileRead, type filesRead } from './statementsBlock'

/** Where files come in, and what came of each. */
export default function FilesPageBlock({ read }: { read: UseTabLogBlock<typeof filesRead.columns> }) {
  const [choices] = useTabSettingsBlock(TAB, CHOICES)
  const login = useTabMailLoginBlock(TAB)
  const brought = useTabLogBlock(mails)
  const [busy, setBusy] = useState<'mail' | 'mark' | null>(null)
  const [locked, setLocked] = useState<FileRead | null>(null)
  // A zip that was read is shown by the files in it; one that was not, by itself.
  const shown = read.rows.filter(file => file.why || !read.rows.some(other => other.file.startsWith(`${file.file}#`))).reverse()
  const unmarked = brought.rows.filter(mail => !mail.filed)

  const doing = async (what: 'mail' | 'mark', failed: string, work: () => Promise<void>) => {
    setBusy(what)
    try { await work() } catch (error) { showTabErrorNoticeBlock(failed, error) } finally { setBusy(null) }
  }
  const bringInMail = () => doing('mail', 'Could not bring in your mail', async () => {
    const { outcomes, more, none } = await bringInMailOrch(choices.label)
    showTabNoticeBlock(none ? { text: `Nothing new under ${choices.label}` } : saidOf(outcomes))
    if (more) showTabNoticeBlock({ text: 'There is more mail: bring in again for the rest.' })
  })
  // Only here, on the person's press: bringing mail in changes nothing in the mailbox.
  const markFiled = () => doing('mark', 'Could not mark your mail', async () => {
    const { missing } = await markTabMailOrch(TAB, unmarked.map(mail => mail.mail), { label: FILED })
    for (const mail of unmarked) await updateTabLogRowOrch(mails, mail.id, { filed: true })
    const done = unmarked.length - missing.length
    showTabNoticeBlock({ text: `${formatTabCountBlock(done, 'mail')} marked as ${FILED}${missing.length ? `, ${missing.length} no longer there` : ''}`, tone: 'good' })
  })
  const again = async (file: FileRead) => { showTabNoticeBlock(saidOf(await readFilesOrch([pathOf(file)]))) }

  return (
    <TabPageBlock
      title="Files"
      description="What you bring in is kept as it is. A line that is here already is not taken twice."
      actions={login.saved && choices.label ? [
        { key: 'mail', label: `Bring in from ${choices.label}`, icon: Mail, busy: busy === 'mail', disabled: busy !== null, onClick: () => void bringInMail() },
        ...(unmarked.length > 0 ? [{ key: 'mark', label: `Mark ${formatTabCountBlock(unmarked.length, 'mail')} as ${FILED}`, icon: MailCheck, busy: busy === 'mark', disabled: busy !== null, onClick: () => void markFiled() }] : []),
      ] : []}
    >
      <FileDropBlock
        tab={TAB}
        folder={FILES}
        accept=".xlsx,.xls,.csv,.zip,.pdf"
        hint="Statements as a spreadsheet, a zip or a PDF"
        onSaved={saved => void readSavedOrch(saved).then(outcomes => { if (outcomes.length) showTabNoticeBlock(saidOf(outcomes)) }).catch(error => showTabErrorNoticeBlock('Could not read the files', error))}
      />
      <DataStateBlock status={read.status} error={read.error} onRetry={read.reload} unreadable={read.unreadable} isEmpty={shown.length === 0} empty={null}>
        <ListGroupBlock>
          {shown.map(file => (
            <ListRowBlock
              key={file.id}
              title={file.file.replace('#', ', ')}
              subtitle={file.why || (file.fresh === file.found ? formatTabCountBlock(file.found ?? 0, 'line') : `${formatTabCountBlock(file.found ?? 0, 'line')}, ${file.fresh || 'none'} of them new`)}
              trailing={file.locked
                ? <Button type="button" variant="outline" onClick={() => setLocked(file)}>Enter password</Button>
                : file.why ? <Button type="button" variant="outline" onClick={() => void again(file)}>Read again</Button> : undefined}
            />
          ))}
        </ListGroupBlock>
      </DataStateBlock>
      {locked && <PasswordDialogBlock file={locked} onClose={() => setLocked(null)} onSaved={() => { setLocked(null); void again(locked) }} />}
    </TabPageBlock>
  )
}
