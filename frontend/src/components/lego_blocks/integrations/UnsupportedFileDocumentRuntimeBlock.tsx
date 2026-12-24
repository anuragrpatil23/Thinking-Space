import { useCallback, useContext, useState } from 'react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { X, FileText } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { getOpenInSystemLabelOrch, openVaultPathWithDefaultAppOrch } from '@/services/orchestrators/fileSystemOrch'
import { DocumentProblemBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import { cn } from '@/lib/utils'
import { isLinkedDocumentPathBlock, linkedDocumentBreadcrumbBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import type { MarkdownDocumentBlockProps } from '@/components/lego_blocks/integrations/MarkdownDocumentBlock'
import { OPEN_IN_FILES_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

/** A file the app cannot show: what it is and how to open it elsewhere. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export function UnsupportedFileDocumentRuntimeBlock({
  path,
  onOpenPath,
  onClose,
  showCloseButton = false,
  className,
}: MarkdownDocumentBlockProps) {
  const inSheet = useContext(DocumentInSheetContext)
  const filename = path.split('/').pop() || path
  const breadcrumb = isLinkedDocumentPathBlock(path) ? linkedDocumentBreadcrumbBlock(path) : path.split('/').slice(0, -1).join(' / ')
  const openInSystemLabel = getOpenInSystemLabelOrch()
  const canOpenInSystem = openInSystemLabel !== null && !isLinkedDocumentPathBlock(path)
  const [openInSystemError, setOpenInSystemError] = useState<string | null>(null)

  const handleOpenInDefaultApp = useCallback(() => {
    if (!canOpenInSystem) return
    setOpenInSystemError(null)
    void openVaultPathWithDefaultAppOrch(path).catch((err) => {
      setOpenInSystemError(err instanceof Error ? err.message : 'Failed to open file in default app')
    })
  }, [canOpenInSystem, path])

  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-paper p-2', className)}>
      <div className="ts-doc-header border-b border-border/50 px-6 py-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{filename}</span>
            </div>
            {breadcrumb && <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground">{breadcrumb}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onOpenPath && !inSheet && (
              <IconButtonBlock icon={APP_ICONS.openOutside} label={OPEN_IN_FILES_BLOCK} size="sm" onClick={() => onOpenPath(path)} />
            )}
            {showCloseButton && onClose && <DocumentExplorerButtonBlock path={path} onClose={onClose} />}
            {showCloseButton && onClose && (
              <IconButtonBlock icon={X} label="Close" size="sm" onClick={onClose} />
            )}
          </div>
        </div>
      </div>

      <DocumentProblemBlock message={openInSystemError} className="mx-6 mt-3" />

      <div className="min-h-0 flex-1 px-6 py-5">
        <EmptyStateBlock
          fill
          icon={FileText}
          title="This kind of file opens in another app"
          description={canOpenInSystem ? 'Thinking Space cannot show it yet.' : 'Thinking Space cannot show it yet. The desktop app can open it in the right app for you.'}
          action={canOpenInSystem ? { label: 'Open in its own app', onClick: handleOpenInDefaultApp, icon: APP_ICONS.openOutside } : undefined}
        />
      </div>
    </div>
  )
}
