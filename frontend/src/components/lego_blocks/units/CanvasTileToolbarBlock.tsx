import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { Move, Droplet, ArrowUpRight, Timer, Info, FolderInput } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { HOME_CANVAS_PATH } from '@/services/lego_blocks/integrations/homeCanvasStorageBlock'
import { useEffect, useState, type ComponentType, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import type {
  CanvasTile,
  PostItFontSize,
} from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { useCanvasThemeBlock, type CanvasThemeTokens } from '@/components/lego_blocks/hooks/shared/useCanvasThemeBlock'
import {
  POST_IT_COLORS,
  POST_IT_PALETTE,
  type PostItColor,
} from './postItPaletteBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

interface Props {
  tile: CanvasTile
  screenX: number
  screenY: number
  /** World-space scale, used to convert screen drag delta → world delta. */
  scale: number
  onMove: (id: string, x: number, y: number) => void
  onSetColor: (id: string, color: PostItColor) => void
  onSetFontSize: (id: string, fontSize: PostItFontSize) => void
  onSetTextColor: (id: string, textColor: PostItColor | undefined) => void
  onDuplicate: (id: string) => void
  onRemove: (id: string) => void
  onOpenInPage?: (filePath: string) => void
  /** Post-its only: open the save-to-vault dialog for this tile. */
  onSaveToVault?: (id: string) => void
  /** What else can be made of a post-it, each a button; none when nothing offers it. */
  noteActions?: Array<{ key: string; label: string; icon: ComponentType<{ size?: string | number }> }>
  onNoteAction?: (id: string, key: string) => void
  onRefreshWidget?: (id: string) => void
  onSetWidgetRefreshSec?: (id: string, refreshSec: number | undefined) => void
}

const WIDGET_REFRESH_OPTIONS: { label: string; value: number | undefined }[] = [
  { label: 'Off', value: undefined },
  { label: '5s', value: 5 },
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '1m', value: 60 },
  { label: '5m', value: 300 },
  { label: '15m', value: 900 },
  { label: '1h', value: 3600 },
]

function formatRefreshSec(sec: number | undefined): string {
  if (!sec) return 'Off'
  if (sec < 60) return `${sec}s`
  if (sec < 3600) return `${Math.round(sec / 60)}m`
  return `${Math.round(sec / 3600)}h`
}

const ICON_SIZE = 16

function formatTimestamp(ms: number | undefined): string {
  if (!ms) return 'Unknown'
  return new Date(ms).toLocaleString(appLocaleBlock(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

const TILE_TYPE_LABELS: Record<CanvasTile['type'], string> = {
  'post-it': 'Post-it',
  note: 'Note',
  'web-widget': 'Web widget',
  widget: 'Widget',
}

const FONT_SIZES: { key: Extract<PostItFontSize, 's' | 'm' | 'l'>; px: number }[] = [
  { key: 's', px: 11 },
  { key: 'm', px: 14 },
  { key: 'l', px: 18 },
]

/** What the size field takes, in pixels. */
const MIN_FONT_PX = 6
const MAX_FONT_PX = 96

// The toolbar's parts. Each holds what is open or half typed in it, and shows nothing for a card it is
// not for. They stay mounted all the same: the toolbar is one for every card, and what is open on it
// stays open when another card is chosen.

interface PartProps {
  tile: CanvasTile
  theme: CanvasThemeTokens
}

const buttonStyle = (theme: CanvasThemeTokens): CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 30,
  height: 30,
  borderRadius: 6,
  background: 'transparent',
  border: 'none',
  color: theme.toolbarText,
  cursor: 'default',
  transition: 'background 120ms ease, color 120ms ease',
  fontFamily: 'inherit',
})

/** A button whose panel is open, or that is being held. */
const pressedStyle = (theme: CanvasThemeTokens, isPressed: boolean): CSSProperties => ({
  color: isPressed ? theme.tileText : theme.toolbarText,
  background: isPressed ? theme.toolbarHighlight : 'transparent',
})

/** The small panel under a button. */
const popoverStyle = (theme: CanvasThemeTokens): CSSProperties => ({
  position: 'absolute',
  top: '100%',
  left: '50%',
  transform: 'translateX(-50%)',
  marginTop: 8,
  background: theme.popoverBg,
  border: `1px solid ${theme.popoverBorder}`,
  borderRadius: 8,
  display: 'flex',
  flexDirection: 'column',
  boxShadow: theme.isDark ? '0 8px 20px rgba(0,0,0,0.4)' : '0 8px 20px rgba(20,20,24,0.15)',
})

const popoverLabelStyle = (theme: CanvasThemeTokens): CSSProperties => ({
  fontSize: 10,
  color: theme.popoverTextMuted,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
})

const swatchStyle = (theme: CanvasThemeTokens, isChosen: boolean): CSSProperties => ({
  width: 22,
  height: 22,
  borderRadius: 4,
  border: isChosen
    ? `2px solid ${theme.isDark ? 'rgba(255,255,255,0.9)' : 'rgba(20,20,24,0.85)'}`
    : `1px solid ${theme.toolbarBorder}`,
  cursor: 'default',
  padding: 0,
})

/** A swatch for the words: the letter A in its colour. */
const letterSwatchStyle = (theme: CanvasThemeTokens, isChosen: boolean, color: string): CSSProperties => ({
  ...swatchStyle(theme, isChosen),
  background: 'transparent',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color,
  fontWeight: 600,
  fontSize: 12,
  fontFamily: 'inherit',
})

function ToolbarDivider({ theme }: { theme: CanvasThemeTokens }) {
  return <div style={{ width: 1, alignSelf: 'stretch', background: theme.toolbarBorder, marginInline: 4 }} />
}

function ToolbarMoveHandle({ tile, theme, scale, onMove }: PartProps & Pick<Props, 'scale' | 'onMove'>) {
  const [moveActive, setMoveActive] = useState(false)

  const startMove = (e: ReactPointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setMoveActive(true)
    const startX = e.clientX
    const startY = e.clientY
    const { id, x: origX, y: origY } = tile
    const onPointerMove = (ev: PointerEvent) => {
      onMove(id, origX + (ev.clientX - startX) / scale, origY + (ev.clientY - startY) / scale)
    }
    const onPointerUp = () => {
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerup', onPointerUp)
      setMoveActive(false)
    }
    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('pointerup', onPointerUp)
  }

  return (
    <button
      style={{
        ...buttonStyle(theme),
        ...pressedStyle(theme, moveActive),
        cursor: moveActive ? 'grabbing' : 'grab',
        touchAction: 'none',
      }}
      title="Drag to move"
      aria-label="Move: drag, or the arrow keys; with Shift they size it"
      aria-pressed={moveActive} data-canvas-move
      onPointerDown={startMove}
    >
      <Move size={ICON_SIZE} />
    </button>
  )
}

/** Post-its: the colour of the card and of its words. */
function ToolbarColors({ tile, theme, onSetColor, onSetTextColor }: PartProps & Pick<Props, 'onSetColor' | 'onSetTextColor'>) {
  const [colorOpen, setColorOpen] = useState(false)
  if (tile.type !== 'post-it') return null
  const { textColor } = tile
  const labelStyle = { ...popoverLabelStyle(theme), width: 32 }

  return (
    <>
      <ToolbarDivider theme={theme} />
      <div style={{ position: 'relative' }}>
        <button
          style={{ ...buttonStyle(theme), color: colorOpen ? theme.tileText : theme.toolbarText }}
          onClick={() => setColorOpen(v => !v)}
          title="Color"
        >
          <Droplet size={ICON_SIZE} />
        </button>
        {colorOpen && (
          <div style={{ ...popoverStyle(theme), padding: 8, gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={labelStyle}>Card</span>
              <div style={{ display: 'flex', gap: 4 }}>
                {POST_IT_COLORS.map(c => (
                  <button
                    key={c}
                    aria-label={`Card color ${c}`}
                    aria-pressed={tile.color === c}
                    onClick={() => onSetColor(tile.id, c)}
                    style={{ ...swatchStyle(theme, tile.color === c), background: POST_IT_PALETTE[c].background }}
                  />
                ))}
              </div>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                paddingTop: 6,
                borderTop: `1px solid ${theme.popoverBorder}`,
              }}
            >
              <span style={labelStyle}>Text</span>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  aria-label="Default text color"
                  aria-pressed={!textColor}
                  onClick={() => onSetTextColor(tile.id, undefined)}
                  style={letterSwatchStyle(theme, !textColor, theme.toolbarText)}
                >
                  A
                </button>
                {POST_IT_COLORS.map(c => (
                  <button
                    key={c}
                    aria-label={`Text color ${c}`}
                    aria-pressed={textColor === c}
                    onClick={() => onSetTextColor(tile.id, c)}
                    style={letterSwatchStyle(theme, textColor === c, POST_IT_PALETTE[c].cornerMark)}
                  >
                    A
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

/** Post-its and notes: three sizes for the words, or one typed in pixels. */
function ToolbarFontSize({ tile, theme, onSetFontSize }: PartProps & Pick<Props, 'onSetFontSize'>) {
  const supportsFontSize = tile.type === 'post-it' || tile.type === 'note'
  const activeFontSize = supportsFontSize ? tile.fontSize ?? 'm' : 'm'
  const isCustom = typeof activeFontSize === 'number'
  const savedInput = isCustom ? String(activeFontSize) : ''
  const [fontSizeInput, setFontSizeInput] = useState('')

  useEffect(() => {
    setFontSizeInput(typeof activeFontSize === 'number' ? String(activeFontSize) : '')
  }, [activeFontSize])

  if (!supportsFontSize) return null

  /** A size within bounds is used while it is typed; any other waits until the field is left. */
  const typeSize = (raw: string) => {
    setFontSizeInput(raw)
    if (raw === '') return
    const n = Number(raw)
    if (Number.isFinite(n) && n >= MIN_FONT_PX && n <= MAX_FONT_PX) onSetFontSize(tile.id, n)
  }

  const settleSize = () => {
    if (fontSizeInput === '') return
    const n = Number(fontSizeInput)
    if (!Number.isFinite(n)) {
      setFontSizeInput(savedInput)
      return
    }
    const clamped = Math.min(MAX_FONT_PX, Math.max(MIN_FONT_PX, Math.round(n)))
    setFontSizeInput(String(clamped))
    onSetFontSize(tile.id, clamped)
  }

  return (
    <>
      <ToolbarDivider theme={theme} />
      {FONT_SIZES.map(({ key, px }) => {
        const active = activeFontSize === key
        return (
          <button
            key={key}
            onClick={() => onSetFontSize(tile.id, key)}
            aria-pressed={active}
            title={`Text ${key.toUpperCase()}`}
            style={{
              ...buttonStyle(theme),
              width: 26,
              color: active ? theme.tileText : theme.toolbarTextMuted,
              background: active ? theme.toolbarHighlight : 'transparent',
              fontSize: px,
              fontWeight: 600,
              letterSpacing: '-0.02em',
            }}
          >
            A
          </button>
        )
      })}
      <InputBlock
        type="number"
        min={MIN_FONT_PX}
        max={MAX_FONT_PX}
        value={fontSizeInput}
        placeholder="px"
        onChange={e => typeSize(e.target.value)}
        onBlur={settleSize}
        title="Custom size in px (6–96)"
        controlSize="sm"
        className="ml-0.5 h-[26px] w-11 rounded-sm px-1.5 text-center text-caption tabular-nums"
        // The canvas's own colours (its toolbar can differ from the page); the frame, hover and focus are the shared field's.
        style={{
          borderColor: theme.toolbarBorder,
          background: isCustom ? theme.toolbarHighlight : 'transparent',
          color: isCustom ? theme.tileText : theme.toolbarTextMuted,
        }}
      />
    </>
  )
}

/** What can be done with this kind of card: a post-it's words saved or made into something, a note opened, a web card loaded again. */
function ToolbarCardActions({
  tile,
  theme,
  onSaveToVault,
  noteActions,
  onNoteAction,
  onOpenInPage,
  onRefreshWidget,
}: PartProps & Pick<Props, 'onSaveToVault' | 'noteActions' | 'onNoteAction' | 'onOpenInPage' | 'onRefreshWidget'>) {
  const style = buttonStyle(theme)

  if (tile.type === 'post-it' && tile.text.trim()) {
    return (
      <>
        {onSaveToVault && (
          <button style={style} onClick={() => onSaveToVault(tile.id)} title="Save to your folder">
            <FolderInput size={ICON_SIZE} />
          </button>
        )}
        {noteActions?.map(({ key, label, icon: Icon }) => (
          <button key={key} style={style} onClick={() => onNoteAction?.(tile.id, key)} title={label}>
            <Icon size={ICON_SIZE} />
          </button>
        ))}
      </>
    )
  }
  if (tile.type === 'note' && onOpenInPage) {
    return (
      <button style={style} onClick={() => onOpenInPage(tile.filePath)} title="Open in page">
        <ArrowUpRight size={ICON_SIZE} />
      </button>
    )
  }
  if (tile.type === 'web-widget' && onRefreshWidget) {
    return (
      <button style={style} onClick={() => onRefreshWidget(tile.id)} title="Refresh widget now">
        <APP_ICONS.refresh size={ICON_SIZE} />
      </button>
    )
  }
  return null
}

/** Web cards: how often it loads again by itself. */
function ToolbarRefreshInterval({ tile, theme, onSetWidgetRefreshSec }: PartProps & Pick<Props, 'onSetWidgetRefreshSec'>) {
  const [refreshIntervalOpen, setRefreshIntervalOpen] = useState(false)
  if (tile.type !== 'web-widget' || !onSetWidgetRefreshSec) return null

  return (
    <div style={{ position: 'relative' }}>
      <button
        style={{
          ...buttonStyle(theme),
          ...pressedStyle(theme, refreshIntervalOpen),
          width: 'auto',
          padding: '0 8px',
          gap: 4,
          fontSize: 11,
          fontWeight: 500,
        }}
        onClick={() => setRefreshIntervalOpen(v => !v)}
        title="Auto-refresh interval"
        aria-pressed={refreshIntervalOpen}
      >
        <Timer size={ICON_SIZE} />
        <span>{formatRefreshSec(tile.refreshSec)}</span>
      </button>
      {refreshIntervalOpen && (
        <div style={{ ...popoverStyle(theme), padding: 4, gap: 2, minWidth: 80, zIndex: 110 }}>
          {WIDGET_REFRESH_OPTIONS.map(opt => {
            const active = tile.refreshSec === opt.value
            return (
              <button
                key={opt.label}
                aria-pressed={active}
                onClick={() => {
                  onSetWidgetRefreshSec(tile.id, opt.value)
                  setRefreshIntervalOpen(false)
                }}
                style={{
                  padding: '6px 10px',
                  border: 'none',
                  background: active ? theme.popoverHighlight : 'transparent',
                  color: active ? theme.popoverText : theme.popoverTextMuted,
                  cursor: 'default',
                  borderRadius: 4,
                  fontSize: 12,
                  textAlign: 'left',
                  fontFamily: 'inherit',
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Every card: its kind, when it was made and changed, and the file it is in. */
function ToolbarDetails({ tile, theme }: PartProps) {
  const [infoOpen, setInfoOpen] = useState(false)
  const rows = [
    { label: 'Type', value: TILE_TYPE_LABELS[tile.type] },
    { label: 'Created', value: formatTimestamp(tile.createdAt) },
    { label: 'Updated', value: formatTimestamp(tile.updatedAt) },
    { label: 'Path', value: tile.type === 'note' ? tile.filePath : HOME_CANVAS_PATH },
  ]

  return (
    <div style={{ position: 'relative' }}>
      <button
        style={{ ...buttonStyle(theme), ...pressedStyle(theme, infoOpen) }}
        onClick={() => setInfoOpen(v => !v)}
        title="Details"
        aria-label="Tile details"
        aria-pressed={infoOpen}
      >
        <Info size={ICON_SIZE} />
      </button>
      {infoOpen && (
        <div style={{ ...popoverStyle(theme), padding: 10, gap: 8, width: 240, zIndex: 110 }}>
          {rows.map(row => (
            <div key={row.label} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={popoverLabelStyle(theme)}>{row.label}</span>
              <span
                style={{
                  fontSize: 12,
                  color: theme.popoverText,
                  fontFamily: row.label === 'Path' ? 'monospace' : 'inherit',
                  wordBreak: 'break-all',
                }}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** What stands over the chosen card on Home's canvas: move it, its colours and size, what can be done with it. */
export default function CanvasTileToolbarBlock({
  tile,
  screenX,
  screenY,
  scale,
  onMove,
  onSetColor,
  onSetFontSize,
  onSetTextColor,
  onDuplicate,
  onRemove,
  onOpenInPage,
  onSaveToVault,
  noteActions,
  onNoteAction,
  onRefreshWidget,
  onSetWidgetRefreshSec,
}: Props) {
  const theme = useCanvasThemeBlock()
  const part = { tile, theme }

  return (
    <div
      role="toolbar" aria-label="Card" data-canvas-toolbar
      style={{
        position: 'absolute',
        left: screenX,
        top: screenY,
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        padding: 4,
        background: theme.toolbarBg,
        border: `1px solid ${theme.toolbarBorder}`,
        borderRadius: 10,
        boxShadow: theme.isDark ? '0 10px 30px rgba(0,0,0,0.5)' : '0 10px 30px rgba(20,20,24,0.18)',
        zIndex: 100,
        pointerEvents: 'auto',
      }}
      onMouseDown={e => e.stopPropagation()}
    >
      <ToolbarMoveHandle {...part} scale={scale} onMove={onMove} />
      <ToolbarColors {...part} onSetColor={onSetColor} onSetTextColor={onSetTextColor} />
      <ToolbarFontSize {...part} onSetFontSize={onSetFontSize} />
      <ToolbarDivider theme={theme} />
      <ToolbarCardActions
        {...part}
        onSaveToVault={onSaveToVault}
        noteActions={noteActions}
        onNoteAction={onNoteAction}
        onOpenInPage={onOpenInPage}
        onRefreshWidget={onRefreshWidget}
      />
      <ToolbarRefreshInterval {...part} onSetWidgetRefreshSec={onSetWidgetRefreshSec} />
      <ToolbarDetails {...part} />
      <button style={buttonStyle(theme)} onClick={() => onDuplicate(tile.id)} title="Duplicate">
        <APP_ICONS.copy size={ICON_SIZE} />
      </button>
      <button
        style={{ ...buttonStyle(theme), color: theme.isDark ? 'rgba(255, 120, 120, 0.85)' : 'rgba(200, 40, 40, 0.9)' }}
        onClick={() => onRemove(tile.id)}
        title="Delete"
      >
        <APP_ICONS.delete size={ICON_SIZE} />
      </button>
    </div>
  )
}
