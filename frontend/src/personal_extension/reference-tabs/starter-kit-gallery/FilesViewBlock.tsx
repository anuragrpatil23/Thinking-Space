import { useState, type ReactNode } from 'react'
import { FileText } from 'lucide-react'
import {
  BannerBlock,
  Button,
  DataStateBlock,
  EmptyStateBlock,
  ListGroupBlock,
  ListRowBlock,
  TabSectionBlock,
  TabVaultFileChangedBlock,
  TextAreaFieldBlock,
  WorkspacePanelBlock,
  WorkspaceSegmentedBlock,
  formatTabDayFromNowBlock,
  listTabVaultFilesOrch,
  readTabVaultNoteOrch,
  toTabDayBlock,
  useOpenVaultFileBlock,
  useTabChoiceBlock,
  useTabLoadBlock,
  useTabTaskBlock,
  writeTabVaultTextOrch,
} from '@/components/kit'

// REFERENCE: a note that is not the tab's own record, but any file in the vault. Something else may
// change it at any time (another device, an agent, Obsidian), so each save says what was read, and
// when the file says something else by then the person chooses. To try it: type here, change the
// note somewhere else, then save.

const TAB = 'starter-kit-gallery'
const FOLDER = `personal-tabs/${TAB}`
const NOTE = `${FOLDER}/packing-list.md`
const FIRST = '---\ntrip: The coast\nleaving: 2027-05-14\n---\n\nTent\nStove\nRain jacket\n'

function Part({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <TabSectionBlock title={title}>
      <p className="-mt-0.5 max-w-[80ch] text-label leading-relaxed text-muted-foreground">{note}</p>
      {children}
    </TabSectionBlock>
  )
}

export default function FilesViewBlock() {
  const openFile = useOpenVaultFileBlock()
  const [order, setOrder] = useTabChoiceBlock(`${TAB}:files-order`, 'newest', ['newest', 'name'])
  const note = useTabLoadBlock({ tab: TAB, name: 'note', watch: NOTE, load: () => readTabVaultNoteOrch(NOTE) })
  const files = useTabLoadBlock({ tab: TAB, name: 'files', watch: FOLDER, load: () => listTabVaultFilesOrch(FOLDER, { deep: true, extensions: ['.md'] }) })

  // What is typed, and what the file said when typing began.
  const [draft, setDraft] = useState<{ text: string; was: string | null } | null>(null)
  const [meanwhile, setMeanwhile] = useState<TabVaultFileChangedBlock | null>(null)
  const saved = note.value?.text ?? null
  const save = useTabTaskBlock(async (text: string, was: string | null) => {
    try {
      await writeTabVaultTextOrch(TAB, NOTE, text, { was })
    } catch (error) {
      if (!(error instanceof TabVaultFileChangedBlock)) throw error
      setMeanwhile(error)
      return
    }
    setMeanwhile(null)
    setDraft(null)
    await note.reload()
  })
  const takeTheirs = () => {
    setMeanwhile(null)
    setDraft(null)
    void note.reload()
  }
  const listed = [...files.value ?? []].sort((a, b) => (order === 'name' ? a.name.localeCompare(b.name) : b.modified.localeCompare(a.modified)))

  return (
    <>
      <Part title="A note in the vault" note="useTabLoadBlock, readTabVaultNoteOrch, writeTabVaultTextOrch. The page follows the file when something else changes it. A save never writes over a change it has not seen: it says so and asks.">
        <DataStateBlock
          status={note.status}
          error={note.error}
          onRetry={() => void note.reload()}
          isEmpty={saved === null && draft === null}
          empty={(
            <EmptyStateBlock icon={FileText} title="No note yet" action={<Button type="button" onClick={() => void save.run(FIRST, null)} busy={save.busy} busyLabel="Making it…">Make the note</Button>}>
              It will be {NOTE}.
            </EmptyStateBlock>
          )}
        >
          <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
            {typeof note.value?.fields.trip === 'string' && <p className="text-label text-muted-foreground">Trip: {note.value.fields.trip}</p>}
            <TextAreaFieldBlock label="The whole file" value={draft?.text ?? saved ?? ''} onChange={text => setDraft({ text, was: draft ? draft.was : saved })} rows={9} />
            {meanwhile && (
              <BannerBlock tone="warn" title={meanwhile.now === null ? 'The note was removed while you typed' : 'The note was changed while you typed'}>
                <p className="whitespace-pre-wrap">{meanwhile.now ?? 'Nothing is there now.'}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => void save.run(draft?.text ?? '', meanwhile.now)}>Save mine instead</Button>
                  <Button type="button" size="sm" variant="outline" onClick={takeTheirs}>Take what is there</Button>
                </div>
              </BannerBlock>
            )}
            {save.error && <BannerBlock tone="bad" title="Not saved">{save.error}</BannerBlock>}
            <div><Button type="button" disabled={!save.busy && (draft === null || meanwhile !== null)} onClick={() => { if (draft) void save.run(draft.text, draft.was) }} busy={save.busy} busyLabel="Saving…">Save</Button></div>
          </WorkspacePanelBlock>
        </DataStateBlock>
      </Part>

      <Part title="The files in a folder" note="listTabVaultFilesOrch, useTabChoiceBlock. Any folder of the vault, with when each file changed. The order chosen is remembered on this device.">
        <WorkspaceSegmentedBlock ariaLabel="Order" value={order} onChange={setOrder} options={[{ value: 'newest', label: 'Newest first' }, { value: 'name', label: 'By name' }]} />
        <DataStateBlock status={files.status} error={files.error} onRetry={() => void files.reload()} isEmpty={listed.length === 0} empty={<EmptyStateBlock compact icon={FileText} title="No notes in this folder yet" />}>
          <ListGroupBlock>
            {listed.map(file => <ListRowBlock key={file.path} title={file.name} subtitle={formatTabDayFromNowBlock(toTabDayBlock(new Date(file.modified)))} onClick={() => openFile(file.path)} />)}
          </ListGroupBlock>
        </DataStateBlock>
      </Part>
    </>
  )
}
