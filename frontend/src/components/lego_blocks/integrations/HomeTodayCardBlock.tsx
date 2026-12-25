import { HOME_TILE_SHADOW_BLOCK } from '@/components/lego_blocks/units/HomeTileBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import type { CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import { useTodaysNoteBlock } from '@/components/lego_blocks/hooks/shared/useTodaysNoteBlock'
import { todaysNotePathBlock } from '@/services/lego_blocks/units/noteComposerBlock'

/** One line of today's note on the iPhone's first screen: a touch reads it, the button writes. */
export default function HomeTodayCardBlock({ theme, onRead, onWrite }: {
  theme: CanvasThemeTokens
  onRead: (path: string) => void
  onWrite: () => void
}) {
  const note = useTodaysNoteBlock()
  const words = !note ? '' : note.state === 'unwritten' ? 'Write today\u2019s first line' : note.line || 'Open today\u2019s note'
  // Asked at the touch: the page may have been left open past midnight, and yesterday's note is not today's.
  const open = () => {
    if (note && note.state !== 'unwritten' && note.path === todaysNotePathBlock()) onRead(note.path)
    else onWrite()
  }
  return (
    <div
      className="relative"
      style={{
        borderRadius: 22,
        background: theme.anchorPanelBg,
        border: `1px solid ${theme.anchorPanelBorder}`,
        boxShadow: HOME_TILE_SHADOW_BLOCK,
      }}
    >
      <button
        type="button"
        onClick={open}
        data-one-line
        className="block w-full px-[18px] pb-[15px] pt-[13px] text-left outline-none focus-visible:ring-1 focus-visible:ring-foreground/40"
        style={{ borderRadius: 22 }}
      >
        <span className="block truncate pr-10 text-caption font-medium text-muted-foreground">Today</span>
        <span className={`mt-1 block truncate text-lead ${note?.state === 'unwritten' ? 'text-muted-foreground' : 'text-foreground'}`}>{words || '\u00a0'}</span>
      </button>
      <IconButtonBlock icon={APP_ICONS.newNote} label={'Write in today\u2019s note'} className="absolute right-1 top-0 [&_svg]:h-[18px] [&_svg]:w-[18px]" onClick={onWrite} />
    </div>
  )
}
