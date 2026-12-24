import { FolderInput, X } from 'lucide-react'
import type { RssMoveToVaultBlock as MoveBlock } from '@/components/lego_blocks/hooks/shared/useRssMoveToVaultBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import CascadingFolderPicker, { type CascadingFolderPickerChange } from './CascadingFolderPickerBlock'

const MOVE_RECENTS_KEY = 'ltm-rss-move-to-vault-recents'

/** Over the open article: which folder of the vault it goes to. */
export default function RssMoveToVaultBlock({ item, move, onMove }: {
  item: RssFeedItemBlock
  move: MoveBlock
  onMove: () => void
}) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-background">
      {/* Dialog header */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border/50 px-4 py-3">
        <FolderInput className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-reading leading-5 font-medium">
          Move to Vault Folder
        </span>
        <IconButtonBlock icon={X} label="Close" onClick={move.close} />
      </div>

      {/* Article preview */}
      <div className="shrink-0 border-b border-border/30 bg-muted/30 px-4 py-2">
        <div className="truncate text-label leading-4 font-medium">{item.title || '(Untitled)'}</div>
        <div className="truncate text-caption text-muted-foreground">{item.link}</div>
      </div>

      {/* Picker */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <CascadingFolderPicker
          onChange={(change: CascadingFolderPickerChange) => move.choose(change.destinationPath)}
          storageKey={MOVE_RECENTS_KEY}
          previewLabel="Article will be saved to"
          maxRecents={8}
        />
      </div>

      {/* Error */}
      {move.error && (
        <div className="shrink-0 px-4 py-2 text-label leading-4 text-destructive">{move.error}</div>
      )}

      {/* Actions */}
      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border/50 px-4 py-3">
        <Button type="button" variant="outline" onClick={move.close}>Cancel</Button>
        <Button
          type="button"
          onClick={() => onMove()}
          disabled={!move.folder && !move.isMoving}
          busy={move.isMoving}
        >Move here</Button>
      </div>
    </div>
  )
}
