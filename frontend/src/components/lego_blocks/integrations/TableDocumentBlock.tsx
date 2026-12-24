import { memo, useEffect, useMemo } from 'react'
import { useOpenOutsideBlock } from '@/components/lego_blocks/hooks/shared/useOpenOutsideBlock'
import { useTableDocumentEditsBlock } from '@/components/lego_blocks/hooks/shared/useTableDocumentEditsBlock'
import { useTableFileBlock } from '@/components/lego_blocks/hooks/shared/useTableFileBlock'
import { GoogleSheetSettingsBlock } from '@/components/lego_blocks/integrations/GoogleSheetSettingsBlock'
import GoogleWorkspaceViewerBlock from '@/components/lego_blocks/integrations/GoogleWorkspaceViewerBlock'
import { TableDocumentHeaderBlock } from '@/components/lego_blocks/integrations/TableDocumentHeaderBlock'
import { TableSheetGridBlock } from '@/components/lego_blocks/integrations/TableSheetGridBlock'
import { DocumentFailedBlock, DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import TableCellNoteBlock from '@/components/lego_blocks/units/TableCellNoteBlock'
import { TableFormatToolbarBlock } from '@/components/lego_blocks/units/TableFormatToolbarBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { EmptyStateBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { ViewTabsBlock } from '@/components/lego_blocks/units/ui/ViewTabsBlock'
import { cn } from '@/lib/utils'
import { resolveGoogleSheetOpenUrlBlock } from '@/services/lego_blocks/units/googleSheetTableCodecBlock'
import { tableColumnNameBlock } from '@/services/lego_blocks/units/tableDocumentEditBlock'

interface TableDocumentBlockProps {
  path: string
  initialMode?: 'view' | 'edit'
  onSaved?: (result: { output_path: string; revision_path: string | null }) => void
  onOpenPath?: (path: string) => void
  onOpenPathForEdit?: (path: string) => void
  onClose?: () => void
  showCloseButton?: boolean
  className?: string
}

/** A table file on its own page: CSV, TSV, Excel, or a file that stands for a Google Sheet. */
function TableDocumentBlock({
  path, initialMode = 'view', onSaved, onOpenPath, onOpenPathForEdit, onClose, showCloseButton = false, className,
}: TableDocumentBlockProps) {
  const file = useTableFileBlock({ path, initialMode, onSaved })
  const { draft, isEditing, loading, error } = file
  const edits = useTableDocumentEditsBlock(file)
  const { sheet, range } = edits
  const outside = useOpenOutsideBlock(path)
  useEffect(() => { if (isEditing) preloadInlineEditorBlock() }, [isEditing])

  const shown = isEditing ? draft : file.document
  const isGoogleSheet = shown?.kind === 'gsheet'
  const googleUrl = useMemo(() => resolveGoogleSheetOpenUrlBlock(shown?.google), [shown?.google])
  const ready = !loading && !error

  // What was typed goes along: it is saved before the other app reads the file.
  const openInApp = async () => {
    if (await file.saveFirst()) outside.openInApp('The file could not be opened in another app.')
  }

  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-paper', isGoogleSheet ? 'p-0' : 'p-2', className)}>
      <TableDocumentHeaderBlock
        path={path}
        file={file}
        outside={outside}
        google={isGoogleSheet ? { openUrl: googleUrl } : null}
        onOpenPath={onOpenPath}
        onOpenPathForEdit={onOpenPathForEdit}
        onClose={showCloseButton ? onClose : undefined}
      />

      {isEditing && !isGoogleSheet && (
        <TableFormatToolbarBlock format={edits.chosen?.format ?? {}} disabled={draft?.kind !== 'xlsx'} onChange={edits.format} />
      )}

      {!isGoogleSheet && (
        <div className="border-b border-border/30 bg-background px-5 py-2">
          <ViewTabsBlock
            ariaLabel="Sheets"
            tabs={draft?.sheets.map(({ id, name }) => ({ id, label: name })) ?? []}
            value={draft?.activeSheetId ?? ''}
            onChange={edits.openSheet}
            add={isEditing ? { label: 'Sheet', onAdd: edits.addSheet } : undefined}
          />
        </div>
      )}

      {isEditing && draft?.kind === 'gsheet' && (
        <GoogleSheetSettingsBlock
          google={draft.google}
          onChange={(patch) => file.change((current) => ({ ...current, google: { ...current.google, kind: 'google_sheet', ...patch } }))}
        />
      )}

      {draft?.kind === 'xlsx' && sheet && !sheet.locked && (
        <TableCellNoteBlock
          table={draft}
          cell={edits.chosen}
          name={`${tableColumnNameBlock(range.start.col)}${range.start.row + 1}`}
          isEditing={isEditing}
          hasChanges={file.hasChanges}
          onReplaceFormula={edits.replaceFormula}
        />
      )}

      <div className={cn('min-h-0 flex-1', isGoogleSheet ? 'overflow-hidden' : 'overflow-auto')}>
        {loading && <LoadingStateBlock bare rows={10} label="Opening the table" />}
        {error && <DocumentFailedBlock what="This table" message={error} />}
        {ready && isGoogleSheet && !googleUrl && (
          <EmptyStateBlock fill title="Not linked to a Google Sheet yet" description="Add the spreadsheet's address or ID in this file's settings." />
        )}
        {ready && isGoogleSheet && googleUrl && (
          <div className="h-full min-h-0">
            <GoogleWorkspaceViewerBlock title={`Google sheet ${path.split('/').pop() || path}`} url={googleUrl} />
          </div>
        )}
        {ready && sheet?.locked && <p className="p-6 text-body text-muted-foreground">{sheet.locked}</p>}
        {ready && !isGoogleSheet && draft && sheet && !sheet.locked && (
          <TableSheetGridBlock
            path={path}
            table={draft}
            sheet={sheet}
            edits={edits}
            isEditing={isEditing}
            onOpenOutside={outside.systemLabel !== null ? () => { void openInApp() } : undefined}
          />
        )}
      </div>

      {(file.saveError || file.saved) && (
        <div className="border-t border-border/50 px-5 py-2.5 text-reading leading-5">
          <DocumentProblemBlock message={file.saveError} onLoadLatest={file.takeLatest} />
          {file.saved && <StateLineBlock kind="done" inline>Saved.</StateLineBlock>}
        </div>
      )}
    </div>
  )
}

export default memo(TableDocumentBlock)
