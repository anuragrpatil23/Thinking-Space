import { useRef, useState, type DragEvent } from 'react'
import { Upload } from 'lucide-react'
import { useTabLayoutBlock } from '@/components/lego_blocks/hooks/useTabLayoutBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { saveTabFilesOrch, type TabSavedFileBlock } from '@/services/orchestrators/tabFilesOrch'
import { cn } from '@/lib/utils'

/** Past this, a dropped file is refused before it is read: the vault is not for anything this large. */
const MAX_FILE_BYTES = 200 * 1024 * 1024

function summary(saved: TabSavedFileBlock[]): string {
  const count = (outcome: TabSavedFileBlock['outcome']) => saved.filter(file => file.outcome === outcome).length
  const kept = count('saved') + count('renamed')
  const parts = [
    kept > 0 && `Saved ${kept === 1 ? '1 file' : `${kept} files`}`,
    count('renamed') > 0 && `${count('renamed')} under a new name, as one with its name was there`,
    count('already-there') > 0 && `${count('already-there')} already there`,
    count('failed') > 0 && `${count('failed')} could not be saved`,
  ].filter(Boolean)
  return parts.join('; ') || 'Nothing to save'
}

/**
 * A place to drop files (or pick them), which saves them unchanged into one of
 * the tab's folders: an inbox for statements, receipts, exports. It never
 * writes over a file (saveTabFilesOrch) and says what it did, in a notice and
 * to `onSaved`; `quiet` for a tab that reads the files and says what came of them
 * itself: one notice, not two. `folder` must be inside the tab's folders (its `dataFolders`).
 */
export function FileDropBlock({ tab, folder, onSaved, quiet = false, label, hint, accept, className }: {
  tab: string
  /** Vault-relative, inside the tab's folders: "Money/inbox". */
  folder: string
  /** Told what happened to each file, once they are saved. */
  onSaved?: (saved: TabSavedFileBlock[]) => void
  /** No notice that the files were saved, because `onSaved` gives one. A file that could not be saved is still said. */
  quiet?: boolean
  label?: string
  /** A quiet line under the label: which files belong here. */
  hint?: string
  /** For the picker, as on a file input: ".pdf,.xlsx,.zip". Dropping takes anything. */
  accept?: string
  className?: string
}) {
  const { isPhone } = useTabLayoutBlock()
  const picker = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)

  const save = async (list: FileList | null) => {
    const files = [...(list ?? [])]
    if (files.length === 0 || busy) return
    const tooLarge = files.filter(file => file.size > MAX_FILE_BYTES)
    const fitting = files.filter(file => file.size <= MAX_FILE_BYTES)
    setBusy(true)
    try {
      const read = await Promise.all(fitting.map(async file => ({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })))
      const saved = [
        ...(await saveTabFilesOrch(tab, folder, read)),
        ...tooLarge.map((file): TabSavedFileBlock => ({ name: file.name, path: null, outcome: 'failed', reason: 'over 200 MB' })),
      ]
      const failed = saved.some(file => file.outcome === 'failed')
      if (failed || !quiet) showTabNoticeBlock({ text: summary(saved), tone: failed ? 'bad' : 'good' })
      onSaved?.(saved)
    } catch (error) {
      showTabErrorNoticeBlock('Could not save the files', error)
    } finally {
      setBusy(false)
      if (picker.current) picker.current.value = ''
    }
  }

  const hasFiles = (event: DragEvent) => [...event.dataTransfer.types].includes('Files')

  return (
    <div
      onDragOver={(event) => {
        if (!hasFiles(event)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        if (!over) setOver(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return
        event.preventDefault()
        setOver(false)
        void save(event.dataTransfer.files)
      }}
      aria-busy={busy || undefined}
      className={cn(
        'flex flex-col items-center gap-2 rounded-panel border-2 border-dashed px-4 py-6 text-center transition-colors',
        over ? 'border-primary bg-primary/5' : 'border-border',
        className,
      )}
    >
      <Upload aria-hidden className="h-5 w-5 text-muted-foreground" />
      <div className="text-body font-medium text-foreground">{busy ? 'Saving…' : label ?? (isPhone ? 'Add files' : 'Drop files here')}</div>
      {hint && <div className="text-caption text-muted-foreground">{hint}</div>}
      <Button type="button" variant="outline" disabled={busy} onClick={() => picker.current?.click()}>Choose files</Button>
      <input ref={picker} type="file" multiple accept={accept} className="hidden" onChange={event => void save(event.currentTarget.files)} />
    </div>
  )
}
