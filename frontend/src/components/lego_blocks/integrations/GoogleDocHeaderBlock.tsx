import { FileText, FolderOpen, Save, X } from 'lucide-react'
import type { GoogleDocFileBlock } from '@/components/lego_blocks/hooks/shared/useGoogleDocFileBlock'
import type { OpenOutsideBlock } from '@/components/lego_blocks/hooks/shared/useOpenOutsideBlock'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'

/** A Google Doc file's name and its buttons. */
export function GoogleDocHeaderBlock({ path, file, outside, openUrl, isPhone, settingsShown, onToggleSettings, onClose }: {
  path: string
  file: GoogleDocFileBlock
  outside: OpenOutsideBlock
  /** The document's address, once it has one. */
  openUrl: string | null
  isPhone: boolean
  settingsShown: boolean
  onToggleSettings: () => void
  /** Left out, there is no close button. */
  onClose?: () => void
}) {
  const { isEditing } = file
  const { systemLabel } = outside
  const folders = path.split('/')
  const filename = folders.pop() || path

  return (
    <div className={cn(
      'ts-doc-header border-b border-border/50',
      isPhone ? 'px-4 py-3.5' : 'px-6 py-5',
    )}>
      <div className={cn(
        'flex items-start justify-between gap-3',
        isPhone && 'flex-col items-stretch',
      )}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">{filename}</span>
          </div>
          {folders.length > 0 && <div className="mt-0.5 truncate text-label leading-4 text-muted-foreground">{folders.join(' / ')}</div>}
        </div>

        <div className={cn(
          'flex shrink-0 items-center gap-1',
          isPhone && 'w-full min-w-0 flex-wrap justify-start gap-1.5',
        )}>
          {!isEditing && (
            <IconButtonBlock size="sm" icon={APP_ICONS.edit} label="Edit Google document settings" onClick={file.startEditing} />
          )}

          {isEditing && (
            <>
              <Button
                type="button"
                onClick={onToggleSettings}
                variant="outline" size="sm" on={settingsShown}
              >
                <APP_ICONS.options />
                Settings
              </Button>
              <Button
                type="button"
                onClick={file.cancelEditing}
                variant="outline" size="sm"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => { void file.save() }}
                disabled={!file.hasChanges && !file.saving}
                busy={file.saving}
                size="sm"
              >
                <Save />
                Save
              </Button>
            </>
          )}

          <Button size="sm" variant="outline"
            type="button"
            onClick={() => (openUrl ? outside.openAddress(openUrl, 'Failed to open Google Docs') : outside.showInSystem())}
            disabled={!openUrl && systemLabel === null}
            title={openUrl
              ? 'Open in Google Docs'
              : systemLabel !== null
                ? `Open file in ${systemLabel}`
                : 'Add file ID or open URL in Settings to enable Google Docs open'}
          >
            <APP_ICONS.openOutside />
            <span className="hidden sm:inline">Google Docs</span>
          </Button>

          <Button size="sm" variant="outline"
            type="button"
            onClick={outside.showInSystem}
            disabled={systemLabel === null}
            title={systemLabel !== null ? `Open file in ${systemLabel}` : 'Open in system file manager is unavailable on web'}
          >
            <FolderOpen />
            <span className="hidden sm:inline">{systemLabel ?? 'System'}</span>
          </Button>

          {onClose && <DocumentExplorerButtonBlock path={path} onClose={onClose} saveFirst={file.saveFirst} />}
          {onClose && (
            <IconButtonBlock size="sm" icon={X} label="Close" onClick={() => { void file.saveFirst().then((saved) => { if (saved) onClose() }) }} />
          )}
        </div>
      </div>
    </div>
  )
}
