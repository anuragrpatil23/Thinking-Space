import { FilePlus2, AppWindow } from 'lucide-react'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'

interface Props {
  /** Where on the window the right-click was. */
  position: { x: number; y: number }
  onAddNote: () => void
  onAddWidget: () => void
  onClose: () => void
}

export default function CanvasContextMenuBlock({
  position,
  onAddNote,
  onAddWidget,
  onClose,
}: Props) {
  const theme = useCanvasThemeBlock()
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
      <button
        onClick={onAddNote}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          width: '100%',
          padding: '8px 10px',
          border: 'none',
          background: 'transparent',
          color: theme.popoverText,
          fontSize: 13,
          cursor: 'default',
          borderRadius: 4,
          textAlign: 'left',
        }}
        onMouseEnter={e => (e.currentTarget.style.background = theme.popoverHighlight)}
        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
      >
        <FilePlus2 size={14} style={{ opacity: 0.7 }} />
        <span>Add from Thinking Space</span>
      </button>
      <button
        onClick={onAddWidget}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          width: '100%',
          padding: '8px 10px',
          border: 'none',
          background: 'transparent',
          color: theme.popoverText,
          fontSize: 13,
          cursor: 'default',
          borderRadius: 4,
          textAlign: 'left',
        }}
        onMouseEnter={e => (e.currentTarget.style.background = theme.popoverHighlight)}
        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
      >
        <AppWindow size={14} style={{ opacity: 0.7 }} />
        <span>Add web widget</span>
      </button>
    </div>
    </PopoverBlock>
  )
}
