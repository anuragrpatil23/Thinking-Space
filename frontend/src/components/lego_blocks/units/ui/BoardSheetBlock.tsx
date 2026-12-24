import { useState, type ReactNode } from 'react'
import FreeformCanvasBlock from '@/components/lego_blocks/units/ui/FreeformCanvasBlock'
import { BOARD_DOT_GRID_STYLE_BLOCK } from '@/components/lego_blocks/units/ui/boardPaletteBlock'
import { usePagePanelBlock } from '@/components/lego_blocks/hooks/usePagePanelBlock'

// The sheet a board sits on: a pan-and-zoom canvas (FreeformCanvasBlock), with
// the dotted background a person can turn off, remembered across every board.
// First used by F9's gap and Noticed boards and si-research's maps.

// The key keeps its first name (the gap boards'), so the setting people already have is not lost.
const DOTS_KEY_BLOCK = 'thinking-space:gaps:board-dots'

/** The board's dotted background, on or off, remembered across boards. */
export function useBoardDotsBlock(): [boolean, (next: boolean) => void] {
  const [dots, setDotsState] = useState(readDotsBlock)
  const setDots = (next: boolean) => {
    setDotsState(next)
    try { window.localStorage.setItem(DOTS_KEY_BLOCK, next ? 'on' : 'off') } catch { /* not remembered */ }
  }
  return [dots, setDots]
}

function readDotsBlock(): boolean {
  try {
    return window.localStorage.getItem(DOTS_KEY_BLOCK) !== 'off'
  } catch {
    return true
  }
}

// The board sheet: a pan-and-zoom canvas in the desktop app, a sideways-
// scrolling sheet elsewhere. The dotted background follows the toggle.
export function BoardSheetBlock({ canvas, dots, onDotsChange, fill = false, bare = false, children }: {
  canvas: boolean
  dots: boolean
  onDotsChange: (next: boolean) => void
  /** The board is the page (inside BoardPageBlock): no panel around it,
   *  the canvas fills what it is given. */
  fill?: boolean
  /** On the canvas: no sheet behind the board, the page's own background shows. */
  bare?: boolean
  children: ReactNode
}) {
  const inPanel = usePagePanelBlock() !== null
  // On the canvas the area itself carries the background and dots; the board
  // sits on it unframed.
  const sheet = canvas
    ? <div className="w-max py-6">{children}</div>
    : (
      <div
        className="overflow-x-auto rounded-panel bg-sheet px-6 py-6 shadow-hairline"
        style={dots ? BOARD_DOT_GRID_STYLE_BLOCK : undefined}
      >
        {children}
      </div>
    )
  if (canvas && fill) return <FreeformCanvasBlock fill inPanel={inPanel} bare={bare} dots={dots} onDotsChange={onDotsChange}>{sheet}</FreeformCanvasBlock>
  // Both run the page's full width, in a panel like the rest of it.
  return canvas
    // The full width of the page, in a panel like the rest of it
    ? <div className="overflow-hidden rounded-panel shadow-hairline"><FreeformCanvasBlock dots={dots} onDotsChange={onDotsChange}>{sheet}</FreeformCanvasBlock></div>
    : sheet
}
