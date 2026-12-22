import { memo, useEffect, useRef } from 'react'
import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { useCanvasThemeBlock } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import MarkdownDocumentBlock from '@/components/lego_blocks/integrations/MarkdownDocumentLazyBlock'
import CanvasWebWidgetBlock from './CanvasWebWidgetBlock'
import { POST_IT_PALETTE } from './postItPaletteBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import LightMarkdownTextBlock from '@/components/lego_blocks/units/LightMarkdownTextBlock'
import { ComposerBlock, type ComposerBlockHandle } from '@/components/lego_blocks/units/ui/ComposerBlock'

interface Props {
  tile: CanvasTile
  focused: boolean
  scale: number
  /** True when the tile is off-canvas viewport; used to suspend web widgets. */
  offscreen: boolean
  /** Increment to force-reload a web-widget tile's underlying webview. */
  reloadKey: number
  onFocus: (id: string) => void
  onBlur: () => void
  onHoverChange: (id: string | null) => void
  onChange: (id: string, text: string) => void
  onResize: (id: string, w: number, h: number) => void
  onRemove: (id: string) => void
}

// A card at rest shows its markdown drawn (bold, italic, bullets, and
// ~~struck~~ for something finished but kept in sight); while it is being typed
// in, the marks show and can be taken out. Text sits PAD in from every edge,
// the same as the corner's radius, so it lines up with the curve; the colour
// is a bar down the inside of the left edge, the same mark an organizer
// record has, not a dot in the corner.
const RADIUS = 14
const PAD = 14
function CanvasTileBlockImpl({
  tile,
  focused,
  scale,
  offscreen,
  reloadKey,
  onFocus,
  onBlur,
  onHoverChange,
  onChange,
  onResize,
  onRemove,
}: Props) {
  const editorRef = useRef<ComposerBlockHandle | null>(null)

  useEffect(() => {
    if (tile.type === 'post-it') preloadInlineEditorBlock()
  }, [tile.type])

  useEffect(() => {
    if (focused && tile.type === 'post-it') {
      editorRef.current?.focus()
    }
  }, [focused, tile.type])

  // Click tile body → focus. Movement is driven by the toolbar's drag handle.
  const handleBodyMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!focused) onFocus(tile.id)
  }

  const handleResizePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation()
    e.preventDefault()
    const startX = e.clientX
    const startY = e.clientY
    const origW = tile.w
    const origH = tile.h
    const id = tile.id

    const onPointerMove = (ev: PointerEvent) => {
      const dw = (ev.clientX - startX) / scale
      const dh = (ev.clientY - startY) / scale
      onResize(id, origW + dw, origH + dh)
    }
    const onPointerUp = () => {
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerup', onPointerUp)
    }
    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('pointerup', onPointerUp)
  }

  const handleEscape = () => {
    if (tile.type === 'post-it' && tile.text.trim() === '') {
      onRemove(tile.id)
    } else {
      onBlur()
      const active = document.activeElement
      if (active instanceof HTMLElement) active.blur()
    }
  }

  const theme = useCanvasThemeBlock()
  const isPostIt = tile.type === 'post-it'
  // Notes saved from a post-it keep its colour as the corner mark.
  const markColor = tile.type === 'post-it' || tile.type === 'note' ? tile.color : undefined
  const palette = markColor ? POST_IT_PALETTE[markColor] : null
  const postItFontSizePx = (() => {
    if (!isPostIt) return 13
    if (typeof tile.fontSize === 'number') return tile.fontSize
    if (tile.fontSize === 's') return 11
    if (tile.fontSize === 'l') return 17
    return 13
  })()

  const baseStyle: React.CSSProperties = {
    position: 'absolute',
    left: tile.x,
    top: tile.y,
    width: tile.w,
    height: tile.h,
    padding: isPostIt ? PAD : 0,
    transition: 'border-color 150ms ease, box-shadow 150ms ease',
    zIndex: focused ? 10 : 1,
    cursor: focused ? (isPostIt ? 'text' : 'default') : 'pointer',
    overflow: 'hidden',
  }

  const skinStyle: React.CSSProperties = {
    borderRadius: RADIUS,
    background: theme.tileBg,
    // Editing lifts the card and tints its edge faintly in its own colour, so
    // the card being typed in is plain on a dark canvas too. The darker grey
    // border it had read as a form field, heavier than the note in it.
    border: `1px solid ${focused ? (isPostIt && palette ? `${palette.cornerMark}66` : theme.tileBorderFocused) : theme.tileBorder}`,
    boxShadow: focused ? theme.tileShadowFocused : theme.tileShadow,
    ...(isPostIt && palette ? { paddingLeft: PAD + 4 } : {}),
  }

  return (
    <div
      data-canvas-tile="true"
      onMouseDown={handleBodyMouseDown}
      onMouseEnter={() => onHoverChange(tile.id)}
      onMouseLeave={() => onHoverChange(null)}
      style={{ ...baseStyle, ...skinStyle }}
    >
      {palette && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: PAD,
            bottom: PAD,
            left: 6,
            width: 3,
            borderRadius: 2,
            background: palette.cornerMark,
            opacity: 0.9,
            pointerEvents: 'none',
          }}
        />
      )}

      {tile.type === 'web-widget' ? (
        <CanvasWebWidgetBlock tile={tile} suspended={offscreen} reloadKey={reloadKey} />
      ) : isPostIt ? (
        focused ? (
          <ComposerBlock
            ref={editorRef}
            variant="quiet"
            // The placeholder in the card's secondary colour, as it is at rest.
            className="h-full w-full [&_.cm-placeholder]:!text-[color:var(--tile-muted)]"
            style={{
              '--tile-muted': theme.tileTextMuted,
              color:
                isPostIt && tile.textColor
                  ? POST_IT_PALETTE[tile.textColor].cornerMark
                  : theme.tileText,
              fontSize: postItFontSizePx,
              lineHeight: 1.5,
            } as React.CSSProperties}
            value={tile.text}
            onChange={next => onChange(tile.id, next)}
            onCancel={handleEscape}
            autoFocus
            placeholder="Type something…"
            ariaLabel="Post-it text"
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              color: tile.text
                ? isPostIt && tile.textColor
                  ? POST_IT_PALETTE[tile.textColor].cornerMark
                  : theme.tileText
                : theme.tileTextMuted,
              fontSize: postItFontSizePx,
              lineHeight: 1.5,
              overflow: 'hidden',
              pointerEvents: 'none',
            }}
          >
            {tile.text ? <LightMarkdownTextBlock text={tile.text} tone="inherit" /> : 'Type something…'}
          </div>
        )
      ) : tile.type === 'note' ? (
        <NoteTileContent filePath={tile.filePath} fontSize={tile.fontSize ?? 'm'} />
      ) : null}

      {/* Resize affordance — invisible hit-target at bottom-right corner. */}
      <div
        onPointerDown={handleResizePointerDown}
        aria-label="Resize"
        style={{
          position: 'absolute',
          bottom: 0,
          right: 0,
          width: 16,
          height: 16,
          cursor: 'nwse-resize',
        }}
      />
    </div>
  )
}

function deriveNoteTitle(filePath: string): string {
  const name = filePath.split('/').pop() ?? filePath
  return name.replace(/\.md$/i, '')
}

function NoteTileContent({
  filePath,
  fontSize,
}: {
  filePath: string
  fontSize: 's' | 'm' | 'l' | number
}) {
  const theme = useCanvasThemeBlock()
  const title = deriveNoteTitle(filePath)
  const fontPx = (() => {
    if (typeof fontSize === 'number') return fontSize
    if (fontSize === 's') return 11
    if (fontSize === 'l') return 15
    return 12
  })()
  return (
    <div
      className={theme.isDark ? 'dark' : ''}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        // Consumed by the `[data-canvas-tile] .prose` CSS override below to
        // shrink markdown content to fit a tile-sized viewport.
        ['--canvas-md-font-size' as string]: `${fontPx}px`,
      }}
    >
      <div
        title={filePath}
        style={{
          padding: '8px 14px',
          borderBottom: `1px solid ${theme.tileBorder}`,
          background: theme.toolbarBg,
          color: theme.tileTextMuted,
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.01em',
          whiteSpace: 'normal',
          wordBreak: 'break-word',
          lineHeight: 1.35,
          flexShrink: 0,
        }}
      >
        {title}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <MarkdownDocumentBlock path={filePath} active topBarHidden />
      </div>
    </div>
  )
}

const CanvasTileBlock = memo(CanvasTileBlockImpl)
export default CanvasTileBlock
