import { ExternalLink, FileSpreadsheet, FolderOpen, Pencil, Save, X } from 'lucide-react'
import { useDocumentRenameBlock } from '@/components/lego_blocks/hooks/shared/useDocumentRenameBlock'
import type { OpenOutsideBlock } from '@/components/lego_blocks/hooks/shared/useOpenOutsideBlock'
import type { TableFileBlock } from '@/components/lego_blocks/hooks/shared/useTableFileBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import InlineEditorBlock, { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { canChangeVaultPathsOrch } from '@/services/orchestrators/fileSystemOrch'

/** A table's name, which can be changed while editing, and its buttons. */
export function TableDocumentHeaderBlock({ path, file, outside, google, onOpenPath, onOpenPathForEdit, onClose }: {
  path: string
  file: TableFileBlock
  outside: OpenOutsideBlock
  /** For a Google Sheet: its address, once it has one. */
  google: { openUrl: string | null } | null
  onOpenPath?: (path: string) => void
  onOpenPathForEdit?: (path: string) => void
  /** Left out, there is no close button. */
  onClose?: () => void
}) {
  const { isEditing, saveFirst } = file
  const folders = path.split('/')
  const filename = folders.pop() || path
  const canRename = canChangeVaultPathsOrch() && !!(onOpenPathForEdit || onOpenPath)
  const rename = useDocumentRenameBlock({
    path, filename, isEditing, canRenameInHeader: canRename, saveAll: saveFirst, onOpenPath, onOpenPathForEdit, what: 'table',
  })
  const { systemLabel } = outside
  /* On a phone the name comes first: while editing, Cancel and Save are all that stays. */
  const besideEditing = isEditing ? 'max-sm:hidden' : undefined

  return (
    <div className="ts-doc-header border-b border-border/50 px-6 py-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex w-full min-w-0 items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-muted-foreground" />
            {isEditing && rename.isHeaderRenameActive ? (
              <InlineEditorBlock
                value={rename.filenameDraft}
                onChange={(next) => {
                  rename.setFilenameDraft(next)
                  rename.setRenameError(null)
                }}
                onBlur={(typed) => { void rename.commitHeaderRename(typed) }}
                onCommit={(typed) => { void rename.commitHeaderRename(typed) }}
                onCancel={rename.cancelHeaderRename}
                autoFocus
                selectOnFocus
                markdown={false}
                disabled={rename.renaming || file.saving}
                className="min-w-0 flex-1 overflow-hidden font-medium"
                ariaLabel="File name"
              />
            ) : isEditing && canRename ? (
              <button
                type="button"
                onClick={rename.startHeaderRename}
                onPointerEnter={preloadInlineEditorBlock}
                className="min-w-0 flex-1 truncate text-left font-medium"
                title="Rename file"
              >
                {filename}
              </button>
            ) : (
              <span className="truncate font-medium">{filename}</span>
            )}
          </div>
          {folders.length > 0 && <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground">{folders.join(' / ')}</div>}
          {[rename.renameError, outside.problem].map((problem, at) => problem && (
            <div key={at} className="mt-1 truncate text-label leading-4 text-destructive">{problem}</div>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {google && (
            <Button size="sm" variant="outline" className={besideEditing}
              type="button"
              onClick={() => (google.openUrl ? outside.openAddress(google.openUrl, 'Failed to open Google Sheets') : outside.showInSystem())}
              disabled={!google.openUrl && systemLabel === null}
              title={google.openUrl ? 'Open in Google Sheets' : systemLabel !== null ? `Open file in ${systemLabel}` : 'Google Sheets link unavailable'}
            >
              <ExternalLink />
              <span className="hidden sm:inline">Google Sheets</span>
            </Button>
          )}
          <Button size="sm" variant="outline" className={besideEditing}
            type="button"
            onClick={outside.showInSystem}
            disabled={systemLabel === null}
            title={systemLabel !== null ? `Open file in ${systemLabel}` : 'Open in system file manager is unavailable on web'}
          >
            <FolderOpen />
            <span className="hidden sm:inline">{systemLabel ?? 'System'}</span>
          </Button>
          {!isEditing && (
            <IconButtonBlock size="sm" icon={Pencil} label="Edit table" onClick={file.startEditing} disabled={file.loading || !!file.error || !file.document} />
          )}
          {isEditing && (
            <>
              <Button type="button" size="sm" variant="outline" onClick={file.cancelEditing}>Cancel</Button>
              <Button type="button" size="sm" busy={file.saving} onClick={() => { void file.save() }} disabled={!file.hasChanges}>
                <Save />
                Save
              </Button>
            </>
          )}
          {onClose && (
            <>
              <DocumentExplorerButtonBlock path={path} onClose={onClose} saveFirst={saveFirst} className={besideEditing} />
              <IconButtonBlock size="sm" icon={X} label="Close" className={besideEditing} onClick={() => { void saveFirst().then((saved) => { if (saved) onClose() }) }} />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
