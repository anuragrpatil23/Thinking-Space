import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/lego_blocks/units/ui/tooltip'
import { configuredVaultNameBlock } from '@/services/lego_blocks/units/vaultNameBlock'

/**
 * The bottom bar under the explorer tree. Shows the current vault's name (no
 * icon); hovering reveals the full path + hint, clicking collapses the whole
 * tree. Falls back to an empty spacer when there's no vault root, so the bar's
 * reserved height is preserved.
 */
export default function ExplorerVaultFooterBlock({ vaultRoot, onCollapse }: { vaultRoot: string | null; onCollapse: () => void }) {
  if (!vaultRoot) {
    return (
      <div className="shrink-0 border-t border-border/50 px-2 py-1.5">
        <div className="h-7" aria-hidden="true" />
      </div>
    )
  }
  const name = configuredVaultNameBlock() ?? 'Your folder' // a browser tells only the folder's name, once it is open
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={onCollapse}
            aria-label={`${name} — collapse all folders`}
            className="flex h-10 w-full shrink-0 items-center border-t border-border/50 px-4 text-left text-label leading-4 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
          >
            <span className="truncate font-normal">{name}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs">
          <div className="space-y-0.5">
            <div>Your Thinking Space folder: {name}</div>
            {/[\\/]/.test(vaultRoot) && <div className="break-all text-caption text-muted-foreground">{vaultRoot}</div>}
            <div className="pt-0.5 text-caption text-muted-foreground">Click to collapse all folders</div>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
