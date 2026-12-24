import { useRef, useState } from 'react'
import UrlDocumentBlock from '@/components/lego_blocks/integrations/UrlDocumentBlock'
import type { CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import type { WebSiteBlock } from '@/services/lego_blocks/units/webSiteBlock'

export const PREVIEW_WIDTH = 1100
const PREVIEW_HEIGHT = 700

export interface WebRegionSpec {
  siteId: string
  region: { x: number; y: number; w: number; h: number }
  pageWidth: number
}

interface DragRect {
  startX: number
  startY: number
  curX: number
  curY: number
}

/** The site itself, under a sheet one drags a rectangle on. */
export default function CanvasWebRegionPickerBlock({ site, theme, onPick }: { site: WebSiteBlock; theme: CanvasThemeTokens; onPick: (spec: WebRegionSpec) => void }) {
  const [drag, setDrag] = useState<DragRect | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)

  const onOverlayPointerDown = (e: React.PointerEvent) => {
    if (!overlayRef.current) return
    const rect = overlayRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    setDrag({ startX: x, startY: y, curX: x, curY: y })
    overlayRef.current.setPointerCapture(e.pointerId)
  }

  const onOverlayPointerMove = (e: React.PointerEvent) => {
    if (!drag || !overlayRef.current) return
    const rect = overlayRef.current.getBoundingClientRect()
    setDrag({ ...drag, curX: e.clientX - rect.left, curY: e.clientY - rect.top })
  }

  const onOverlayPointerUp = () => {
    if (!drag) return
    const x = Math.min(drag.startX, drag.curX)
    const y = Math.min(drag.startY, drag.curY)
    const w = Math.abs(drag.curX - drag.startX)
    const h = Math.abs(drag.curY - drag.startY)
    if (w < 40 || h < 30) {
      // ignore stray clicks / tiny rects
      setDrag(null)
      return
    }
    onPick({
      siteId: site.id,
      region: { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) },
      pageWidth: PREVIEW_WIDTH,
    })
  }

  const dragRect = drag
    ? {
        left: Math.min(drag.startX, drag.curX),
        top: Math.min(drag.startY, drag.curY),
        width: Math.abs(drag.curX - drag.startX),
        height: Math.abs(drag.curY - drag.startY),
      }
    : null

  return (
    <div style={{ padding: 12 }}>
      <div
        style={{
          position: 'relative',
          width: PREVIEW_WIDTH,
          height: PREVIEW_HEIGHT,
          background: theme.tileBg,
          border: `1px solid ${theme.toolbarBorder}`,
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        <UrlDocumentBlock
          url={site.url}
          partition={site.partition}
          hideHeader
          className="absolute inset-0"
        />
        <div
          ref={overlayRef}
          onPointerDown={onOverlayPointerDown}
          onPointerMove={onOverlayPointerMove}
          onPointerUp={onOverlayPointerUp}
          style={{
            position: 'absolute',
            inset: 0,
            cursor: 'crosshair',
            // Transparent overlay sits above the webview to capture mouse
            // for region selection. Click-through is disabled here on purpose.
            background: 'transparent',
            zIndex: 10,
          }}
        />
        {dragRect && (
          <div
            style={{
              position: 'absolute',
              left: dragRect.left,
              top: dragRect.top,
              width: dragRect.width,
              height: dragRect.height,
              border: `2px solid ${theme.isDark ? 'rgba(255,255,255,0.9)' : 'rgba(20,20,24,0.85)'}`,
              background: theme.isDark
                ? 'rgba(255,255,255,0.08)'
                : 'rgba(20,20,24,0.08)',
              pointerEvents: 'none',
              zIndex: 11,
            }}
          />
        )}
      </div>
      <div
        style={{
          marginTop: 8,
          fontSize: 11,
          color: theme.popoverTextMuted,
          textAlign: 'center',
        }}
      >
        Drag a rectangle over the area you want to clip onto the board.
      </div>
    </div>
  )
}
