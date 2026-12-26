import { FILES_PLACE_NAME_BLOCK } from '@/services/lego_blocks/units/appNameBlock'
import { FilePlus2, LayoutGrid, StickyNote } from 'lucide-react'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'

interface Props {
  /** Where on the window the right-click was. */
  position: { x: number; y: number }
  onAddPostIt: () => void
  onAddNote: () => void
  onAddWidget: () => void
  onClose: () => void
}

export default function CanvasContextMenuBlock({
  position,
  onAddPostIt,
  onAddNote,
  onAddWidget,
  onClose,
}: Props) {
  const theme = useCanvasThemeBlock()
  // The post-it first: on a touch screen this menu is the sure way to one, a double tap being easy to miss.
  const rows = [
    { label: 'Add post-it', icon: StickyNote, onClick: onAddPostIt },
    { label: `Add from ${FILES_PLACE_NAME_BLOCK}`, icon: FilePlus2, onClick: onAddNote },
    { label: 'Add widget…', icon: LayoutGrid, onClick: onAddWidget },
  ]
  return (
    <PopoverBlock anchor={position} onClose={onClose} role="menu" layer={150} className="rounded-lg">
    <div
      style={{
        minWidth: 160,
        padding: 4,
        background: theme.popoverBg,
        border: `1px solid ${theme.popoverBorder}`,
        borderRadius: 8,
      }}
    >
      {rows.map(({ label, icon: Icon, onClick }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          onClick={onClick}
          className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-body [@media(pointer:coarse)]:min-h-11"
          style={{ color: theme.popoverText }}
          onMouseEnter={e => (e.currentTarget.style.background = theme.popoverHighlight)}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <Icon size={14} style={{ opacity: 0.7 }} />
          <span>{label}</span>
        </button>
      ))}
    </div>
    </PopoverBlock>
  )
}
