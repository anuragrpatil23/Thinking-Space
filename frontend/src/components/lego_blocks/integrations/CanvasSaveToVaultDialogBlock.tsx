import { useEffect, useMemo, useState } from 'react'
import { InlineEditorBlock, preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import FolderTreePickerBlock from '@/components/lego_blocks/integrations/FolderTreePickerBlock'
import { cn } from '@/lib/utils'
import { postItSaveDefaultsOrch } from '@/services/orchestrators/postItVaultSaveOrch'

// "Save to vault" for a canvas post-it: pick a folder, confirm the name.
//
// Deliberately small. The New Note composer composes `<project>/<kind folder>`
// because it is *starting* a note; a post-it already has its text and only needs
// a home, so this is the tree plus the folders you actually save to (the same
// recents/usage the composer keeps, so both surfaces learn from each other).

interface Props {
  text: string
  onSave: (folderPath: string, filename: string) => Promise<void>
  onClose: () => void
}

export default function CanvasSaveToVaultDialogBlock({ text, onSave, onClose }: Props) {
  const defaults = useMemo(() => postItSaveDefaultsOrch(text), [text])
  const [folder, setFolder] = useState(defaults.quickFolders[0] ?? '')
  const [filename, setFilename] = useState(defaults.filename)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { preloadInlineEditorBlock() }, [])

  const canSave = !saving && folder.trim().length > 0 && filename.trim().length > 0

  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    setError(null)
    try {
      await onSave(folder, filename)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setSaving(false)
    }
  }

  return (
    <DialogBlock
      title="Save to vault"
      busy={saving}
      onClose={onClose}
      footer={(
        <>
          <Button type="button" size="sm" variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" size="sm" onClick={() => void handleSave()} disabled={!canSave} className="gap-1.5">
            {saving && <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" />}
            Save
          </Button>
        </>
      )}
    >
      {defaults.quickFolders.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-caption font-semibold text-muted-foreground">Recent folders</span>
          <div className="flex flex-col">
            {defaults.quickFolders.map(path => (
              <button
                key={path}
                type="button"
                onClick={() => setFolder(path)}
                className={cn('truncate rounded-md px-2 py-1 text-left font-mono text-xs hover:bg-muted', path === folder && 'bg-muted')}
                title={path}
              >
                {path}
              </button>
            ))}
          </div>
        </div>
      )}

      <FolderTreePickerBlock value={folder} onChange={setFolder} maxHeightClassName="max-h-[34vh]" />

      <label className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-muted-foreground">File name</span>
        <div className="flex h-9 w-full items-center rounded-lg border border-input bg-background px-2.5 font-mono text-sm text-foreground focus-within:border-foreground/30">
          <InlineEditorBlock
            className="min-w-0 flex-1 overflow-hidden"
            value={filename}
            onChange={setFilename}
            onCommit={() => { void handleSave() }}
            ariaLabel="File name"
            markdown={false}
          />
        </div>
      </label>

      <div className="break-all font-mono text-caption text-muted-foreground">
        {folder ? `→ ${folder}/${filename.trim() || '…'}` : 'Pick a folder'}
      </div>

      {error && <div className="text-xs text-destructive">{error}</div>}
    </DialogBlock>
  )
}
