import { useCallback, useState } from 'react'
import { X, FileText } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { getOpenInSystemLabelOrch, openVaultPathWithDefaultAppOrch } from '@/services/orchestrators/fileSystemOrch'
import { cn } from '@/lib/utils'
import { isLinkedDocumentPathBlock, linkedDocumentBreadcrumbBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import type { MarkdownDocumentBlockProps } from '@/components/lego_blocks/integrations/MarkdownDocumentBlock'

/** A file the app cannot show: what it is and how to open it elsewhere. Moved out of MarkdownDocumentBlock.tsx unchanged (2026-12-18). */
export function UnsupportedFileDocumentRuntimeBlock({
  path,
  onOpenPath,
  onClose,
  showCloseButton = false,
  className,
}: MarkdownDocumentBlockProps) {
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
            {breadcrumb && <div className="mt-0.5 truncate text-xs text-muted-foreground">{breadcrumb}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onOpenPath && (
              <button
                type="button"
                onClick={() => onOpenPath(path)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Open in Thinking Space explorer"
              >
                <APP_ICONS.openOutside className="h-4 w-4" />
              </button>
            )}
            {showCloseButton && onClose && (
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 transition-colors hover:bg-muted"
                title="Close"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {openInSystemError && (
        <div className="mx-6 mt-3 rounded-lg border border-destructive-vivid/30 bg-destructive-vivid/10 px-3 py-2 text-sm text-destructive-strong">
          {openInSystemError}
        </div>
      )}

      <div className="min-h-0 flex-1 px-6 py-5">
        <div className="flex h-full min-h-[220px] items-center justify-center">
          <div className="w-full max-w-xl rounded-2xl border border-border/60 bg-muted/20 p-8 text-center">
            <button
              type="button"
              onClick={handleOpenInDefaultApp}
              disabled={!canOpenInSystem}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border/70 bg-background/95 px-5 py-2.5 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-background"
              title={canOpenInSystem ? 'Open file in default app' : 'Opening files directly is unavailable on web'}
            >
              <APP_ICONS.openOutside className="h-4 w-4" />
              Open in Default App
            </button>
            <p className="mt-4 text-sm text-muted-foreground">
              This file type is not supported in-app right now. Please open it in your default app.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
