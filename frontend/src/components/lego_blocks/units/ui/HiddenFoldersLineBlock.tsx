import { Eye, EyeOff } from 'lucide-react'
import { useHiddenFoldersBlock } from '@/components/lego_blocks/hooks/units/useHiddenFoldersBlock'
import { cn } from '@/lib/utils'
import { showHiddenFoldersBlock } from '@/services/lego_blocks/units/hiddenFoldersBlock'

/** Under the file list: that there are folders the person hid, and the way to them. Nothing when there are none. */
export function HiddenFoldersLineBlock({ className }: { className?: string }) {
  const { folders, areShown } = useHiddenFoldersBlock()
  if (folders.length === 0) return null
  const words = folders.length === 1 ? '1 hidden folder' : `${folders.length} hidden folders`
  const Icon = areShown ? EyeOff : Eye
  return (
    <button
      type="button"
      onClick={() => showHiddenFoldersBlock(!areShown)}
      className={cn('ltm-touch-row flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-label text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground', className)}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {areShown ? 'Hide them again' : `Show ${words}`}
    </button>
  )
}
