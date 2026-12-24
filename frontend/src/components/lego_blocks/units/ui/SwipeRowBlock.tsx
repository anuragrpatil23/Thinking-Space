import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { hapticBlock } from '@/services/lego_blocks/units/hapticBlock'

// A row of a phone list with Mail's gestures: swipe right for one action
// (read), swipe left to show a few (save, more), and press and hold for a
// menu. Only a finger does this; a mouse or trackpad gets the plain row, so
// the Mac is unchanged. The page still scrolls up and down as usual
// (touch-action: pan-y); a drag counts as a swipe only once it is clearly
// sideways. Motion is transform only and stops with Reduce Motion
// (docs/contracts/APPLE-HIG.md, "Motion").

export interface SwipeActionBlock {
  key: string
  label: string
  icon?: ReactNode
  /** accent: the main one (read); warning: keep or flag; muted: more */
  tone: 'accent' | 'warning' | 'muted' | 'destructive'
  onAction: () => void
}

const TONE: Record<SwipeActionBlock['tone'], string> = {
  accent: 'bg-control-on text-white',
  warning: 'bg-warning-solid text-white',
  muted: 'bg-muted-foreground text-white',
  destructive: 'bg-destructive-solid text-white',
}

/** Width of one revealed action, and how far a drag must go to count. */
const ACTION_WIDTH = 76
const AXIS_SLOP = 8
const LONG_PRESS_MS = 480
/** iOS takes a drag from the very left edge as Back; leave it alone. */
const EDGE_GUARD = 24

function SwipeButtonBlock({ action, onPress, className, width }: { action: SwipeActionBlock; onPress: (action: SwipeActionBlock) => void; className: string; width?: number }) {
  return (
    <button type="button" onClick={() => onPress(action)} className={cn('flex flex-col items-center justify-center gap-1 text-caption font-medium', TONE[action.tone], className)} style={{ width }}>
      {action.icon}
      {action.label}
    </button>
  )
}

export function SwipeRowBlock({ children, leading, trailing = [], onLongPress, moreLabel, onCard = false, className }: {
  children: ReactNode
  leading?: SwipeActionBlock
  trailing?: SwipeActionBlock[]
  /** Told where the finger is, for a menu that opens there. */
  onLongPress?: (at: { x: number; y: number }) => void
  /** Names the way to the same menu for VoiceOver, which cannot hold a row ("More for Garden plan"). Nobody sees it. */
  moreLabel?: string
  /** It stands in a card, whose colour it takes; else it has the page's. */
  onCard?: boolean
  className?: string
}) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const start = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; base: number; id: number } | null>(null)
  const pressTimer = useRef<number | null>(null)
  // A swipe or a long press is not also a tap on the row
  const swallowClick = useRef(false)
  // How far the finger went, before the give past the actions
  const rawOffset = useRef(0)
  const openWidth = trailing.length * ACTION_WIDTH
  // When the actions go (say the list starts selecting), an open row closes
  const hasActions = Boolean(leading) || trailing.length > 0
  useEffect(() => { if (!hasActions) setOffset(0) }, [hasActions])

  const clearPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current)
    pressTimer.current = null
  }
  useEffect(() => clearPress, [])

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // A tap after a swipe is a tap again (iOS sends no click after a drag)
    swallowClick.current = false
    if (event.pointerType !== 'touch' || event.clientX < EDGE_GUARD) return
    start.current = { x: event.clientX, y: event.clientY, axis: null, base: offset, id: event.pointerId }
    if (onLongPress) {
      const at = { x: event.clientX, y: event.clientY }
      pressTimer.current = window.setTimeout(() => {
        pressTimer.current = null
        if (start.current?.axis) return
        swallowClick.current = true
        start.current = null
        setOffset(0)
        onLongPress(at)
        hapticBlock('hold')
      }, LONG_PRESS_MS)
    }
  }
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const s = start.current
    if (!s || event.pointerId !== s.id) return
    const dx = event.clientX - s.x
    const dy = event.clientY - s.y
    if (!s.axis) {
      if (Math.abs(dx) < AXIS_SLOP && Math.abs(dy) < AXIS_SLOP) return
      clearPress()
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (s.axis === 'x') {
        // The row keeps the finger if it strays off it; a pointer the browser
        // no longer knows (it ended already) cannot be held, and that is fine
        try { event.currentTarget.setPointerCapture?.(event.pointerId) } catch { /* nothing to hold */ }
        setDragging(true)
      }
    }
    if (s.axis !== 'x') return
    let next = s.base + dx
    rawOffset.current = next
    if (!leading) next = Math.min(0, next)
    if (trailing.length === 0) next = Math.max(0, next)
    // Past the actions the row gives more slowly, as iOS does
    const limit = next < 0 ? openWidth : ACTION_WIDTH
    if (Math.abs(next) > limit) next = Math.sign(next) * (limit + (Math.abs(next) - limit) * 0.35)
    setOffset(next)
  }
  const finish = useCallback((width: number) => {
    const s = start.current
    start.current = null
    clearPress()
    setDragging(false)
    if (!s || s.axis !== 'x') return
    swallowClick.current = true
    if (offset > ACTION_WIDTH * 0.8 && leading) {
      leading.onAction()
      setOffset(0)
    } else if (offset < 0 && trailing.length > 0 && -rawOffset.current > width * 0.6) {
      // A long swipe left does the first action, as in Mail
      trailing[0].onAction()
      setOffset(0)
    } else {
      setOffset(offset < -openWidth / 2 ? -openWidth : 0)
    }
  }, [offset, leading, trailing, openWidth])

  const act = (action: SwipeActionBlock) => {
    setOffset(0)
    action.onAction()
  }

  return (
    <div className={cn('relative overflow-hidden', className)}>
      {leading && offset > 0 && <SwipeButtonBlock action={leading} onPress={act} className="absolute inset-y-0 left-0" width={Math.max(offset, ACTION_WIDTH)} />}
      {trailing.length > 0 && offset < 0 && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: Math.max(-offset, openWidth) }}>
          {trailing.map(action => <SwipeButtonBlock key={action.key} action={action} onPress={act} className="flex-1" />)}
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finish(event.currentTarget.offsetWidth)}
        onPointerCancel={(event) => finish(event.currentTarget.offsetWidth)}
        onClickCapture={(event) => {
          // A tap on an open row closes it; a swipe or long press is not a tap
          if (swallowClick.current || offset !== 0) {
            swallowClick.current = false
            event.preventDefault()
            event.stopPropagation()
            setOffset(0)
          }
        }}
        onContextMenu={onLongPress ? (event) => event.preventDefault() : undefined}
        className={cn(
          onCard ? 'bg-card' : 'bg-paper',
          'relative [touch-action:pan-y] [-webkit-touch-callout:none]',
          !dragging && 'transition-transform duration-200 ease-out motion-reduce:transition-none',
        )}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
      >
        {children}
      </div>
      {onLongPress && moreLabel && (
        <button
          type="button" tabIndex={-1} className="sr-only"
          onClick={(event) => {
            const row = event.currentTarget.parentElement?.getBoundingClientRect()
            if (row) onLongPress({ x: row.left + row.width / 2, y: row.top + row.height / 2 })
          }}
        >
          {moreLabel}
        </button>
      )}
    </div>
  )
}
