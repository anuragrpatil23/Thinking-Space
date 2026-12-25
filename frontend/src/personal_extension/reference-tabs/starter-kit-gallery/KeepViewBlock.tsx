import { useState, type ReactNode } from 'react'
import { Archive, Inbox, Trash2 } from 'lucide-react'
import {
  Button, DataStateBlock, EmptyStateBlock, ListGroupBlock, ListRowBlock, TabSectionBlock, TextFieldBlock, UnreadableFilesBlock,
  formatTabDayBlock, toTabDayBlock, showTabErrorNoticeBlock, showTabNoticeBlock,
} from '@/kit/UIKit'
import {
  FileDropBlock, defineTabJournalOrch, hashTabFileOrch, listTabFilesOrch, listTabFoldersOrch, moveTabFileOrch, openTabFileOrch, readTabVaultTextOrch, trashTabFilesOrch,
  useTabCachedBlock, useTabJournalBlock, useTabLoadBlock, type TabFileBlock,
} from '@/kit/DataKit'

// REFERENCE: original files of any kind (receipts, letters, exports), kept as they came. They
// arrive in one folder, and each is filed or thrown away by the person. What was thought about
// them goes in a journal, which is only ever added to.

const TAB = 'starter-kit-gallery'
const INBOX = `personal-tabs/${TAB}/inbox`
const FILED = `personal-tabs/${TAB}/filed`
const journal = defineTabJournalOrch({ tab: TAB, name: 'filing-journal' })

/** Which files say exactly the same as an earlier one, whatever they are called. */
async function sameAs(files: TabFileBlock[]): Promise<Record<string, string>> {
  const first = new Map<string, string>()
  const same: Record<string, string> = {}
  for (const file of files) {
    const print = await hashTabFileOrch(TAB, file.path)
    const earlier = first.get(print)
    if (earlier) same[file.path] = earlier
    else first.set(print, file.name)
  }
  return same
}

function Part({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <TabSectionBlock title={title}>
      <p className="-mt-0.5 max-w-[80ch] text-label leading-relaxed text-muted-foreground">{note}</p>
      {children}
    </TabSectionBlock>
  )
}

export default function KeepViewBlock() {
  const inbox = useTabLoadBlock({ tab: TAB, name: 'inbox', watch: INBOX, load: () => listTabFilesOrch(TAB, INBOX) })
  const filed = useTabLoadBlock({ tab: TAB, name: 'filed', watch: FILED, load: () => listTabFoldersOrch(TAB, FILED) })
  // Every byte of every file is read for this, so it is kept until the files change.
  const same = useTabCachedBlock({ tab: TAB, name: 'same-files', version: 1, inputs: inbox.value ?? undefined, compute: sameAs })
  const thoughts = useTabJournalBlock(journal)
  const [thought, setThought] = useState('')
  const [peek, setPeek] = useState<{ path: string; text: string } | null>(null)
  const files = inbox.value ?? []

  const reload = () => Promise.all([inbox.reload(), filed.reload()])
  const file = async (from: TabFileBlock) => {
    try {
      await moveTabFileOrch(TAB, from.path, `${FILED}/${toTabDayBlock(new Date()).slice(0, 7)}/${from.name}`)
      await reload()
    } catch (error) {
      showTabErrorNoticeBlock('Not filed', error)
    }
  }
  const trash = async (gone: TabFileBlock) => {
    try {
      // First thing in the click: the app refuses anything the person did not press for.
      const { trashed, kept, cancelled } = await trashTabFilesOrch(TAB, INBOX, [gone.path])
      if (!cancelled) showTabNoticeBlock(trashed.length ? { text: `${gone.name} is in the Trash` } : { text: kept[0]?.reason ?? 'It was left where it is.', tone: 'bad' })
      await reload()
    } catch (error) {
      showTabErrorNoticeBlock('Not moved to the Trash', error)
    }
  }
  const open = (at: TabFileBlock) => openTabFileOrch(TAB, at.path).catch((error: unknown) => showTabErrorNoticeBlock('Not opened', error))
  const look = async (at: TabFileBlock) => {
    try {
      setPeek({ path: at.path, text: (await readTabVaultTextOrch(at.path)) ?? 'It is no longer there.' })
    } catch (error) {
      showTabErrorNoticeBlock('Could not read it', error)
    }
  }

  return (
    <>
      <Part title="Files that arrive" note="FileDropBlock, listTabFilesOrch, listTabFoldersOrch, hashTabFileOrch with useTabCachedBlock, moveTabFileOrch, openTabFileOrch, trashTabFilesOrch, readTabVaultTextOrch. Kept byte for byte. Two that say the same are told apart from two with one name; filing copies, checks, then removes. Open hands a document to its own program, and like the Trash needs the desktop app.">
        <FileDropBlock tab={TAB} folder={INBOX} onSaved={() => void reload()} hint="Any file. It is kept in the tab's own folder." />
        <DataStateBlock status={inbox.status} error={inbox.error} onRetry={() => void inbox.reload()} isEmpty={files.length === 0} empty={<EmptyStateBlock compact icon={Inbox} title="Nothing waiting" />}>
          <ListGroupBlock footnote={filed.value?.length ? `Filed, by month: ${filed.value.join(', ')}.` : undefined}>
            {files.map(one => (
              <ListRowBlock
                key={one.path}
                title={one.name}
                subtitle={same.value?.[one.path] ? `The same as ${same.value[one.path]}` : peek?.path === one.path ? peek.text.slice(0, 200) : undefined}
                trailing={(
                  <>
                    {/\.(txt|csv|md)$/i.test(one.name) && <Button type="button" size="sm" variant="outline" onClick={() => void look(one)}>Peek</Button>}
                    <Button type="button" size="sm" variant="outline" onClick={() => void open(one)}>Open</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => void file(one)}><Archive />File</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => void trash(one)}><Trash2 />Trash</Button>
                  </>
                )}
              />
            ))}
          </ListGroupBlock>
        </DataStateBlock>
      </Part>

      <Part title="A journal" note="defineTabJournalOrch, useTabJournalBlock, UnreadableFilesBlock. What was thought on the day. Nothing in it is edited or removed: a change of mind is a new entry.">
        <UnreadableFilesBlock files={thoughts.unreadable} />
        <TextFieldBlock label="Today" value={thought} onChange={setThought} placeholder="Why it was filed" onEnter={() => { if (thought.trim()) void thoughts.append(thought.trim()).then((saved) => { if (saved) setThought('') }) }} />
        {thoughts.entries.length > 0 && (
          <ListGroupBlock>
            {[...thoughts.entries].reverse().map((entry, at) => <ListRowBlock key={thoughts.entries.length - at} title={entry.text} meta={formatTabDayBlock(entry.day)} />)}
          </ListGroupBlock>
        )}
      </Part>
    </>
  )
}
