// A canvas without the pointer. Tab goes from card to card, and what it reaches out of sight is brought in.
// On a card: Enter picks it (a post-it opens for typing, any other goes on to its toolbar), the arrow keys
// move it, with Shift they size it. Option-F10 goes to the picked card's toolbar, Escape back to the card.
// One listener on the surface; the cards only say who they are (`canvasTileStopBlock`).

import { useEffect, useRef, type RefObject } from 'react'

import type { CanvasTile, UseCanvasTilesResult } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import { isMovingByKeyboardBlock } from '@/services/lego_blocks/units/keyboardNavBlock'

const STEP = 20
const WAYS: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }

interface CanvasKeysOptions {
  containerRef: RefObject<HTMLElement>
  board: Pick<UseCanvasTilesResult, 'tiles' | 'focusedId' | 'focusTile' | 'moveTile' | 'resizeTile'>
  screenToWorld: (clientX: number, clientY: number) => { x: number; y: number }
  centerOnWorld: (worldX: number, worldY: number) => void
}

function nameOf(tile: CanvasTile): string {
  if (tile.type === 'post-it') return `Post-it: ${tile.text.trim().split('\n')[0].slice(0, 80) || 'empty'}`
  if (tile.type === 'note') return `Note: ${tile.filePath.split('/').pop()?.replace(/\.md$/, '')}`
  return tile.type === 'widget' ? tile.name : 'Web card'
}

/** What makes a card a stop for Tab, with a name. */
export const canvasTileStopBlock = (tile: CanvasTile) => ({ 'data-tile-id': tile.id, role: 'group', tabIndex: 0, 'aria-label': nameOf(tile) })

export function useCanvasKeysBlock(options: CanvasKeysOptions): void {
  const now = useRef(options)
  now.current = options

  const { containerRef } = options
  useEffect(() => {
    const surface = containerRef.current
    if (!surface) return
    const cardOf = (id: string) => [...surface.querySelectorAll<HTMLElement>('[data-tile-id]')].find(card => card.dataset.tileId === id)
    const toToolbar = () => surface.querySelector<HTMLElement>('[data-canvas-toolbar] button')?.focus({ preventScroll: true })

    const onKey = (event: KeyboardEvent) => {
      if (!isMovingByKeyboardBlock() || event.metaKey || event.ctrlKey || event.defaultPrevented) return
      const { board } = now.current
      const target = event.target as HTMLElement
      if (event.altKey) {
        if (event.key === 'F10' && board.focusedId) { event.preventDefault(); toToolbar() }
        return
      }
      if (event.key === 'Escape') {
        const id = board.focusedId
        // Once the card is let go of: its toolbar or its editor, which had the focus, is gone by then.
        if (id) requestAnimationFrame(() => { if (document.activeElement === document.body) cardOf(id)?.focus({ preventScroll: true }) })
        return
      }
      const isHandle = target.closest('[data-canvas-move]') !== null
      const tile = board.tiles.find(one => one.id === (isHandle ? board.focusedId : target.dataset.tileId))
      if (!tile) return
      const way = WAYS[event.key]
      if (way) {
        event.preventDefault()
        if (event.shiftKey) board.resizeTile(tile.id, tile.w + way[0], tile.h + way[1])
        else board.moveTile(tile.id, tile.x + way[0], tile.y + way[1])
      } else if (event.key === 'Enter' && !isHandle) {
        event.preventDefault()
        board.focusTile(tile.id)
        if (tile.type !== 'post-it') requestAnimationFrame(toToolbar)
      }
    }

    // The browser scrolls what has the focus into sight, and this surface is moved, not scrolled.
    const onFocus = (event: FocusEvent) => {
      if (!isMovingByKeyboardBlock()) return
      surface.scrollTo(0, 0)
      const [at, seen] = [(event.target as HTMLElement).getBoundingClientRect(), surface.getBoundingClientRect()]
      if (at.left < seen.left || at.top < seen.top || at.right > seen.right || at.bottom > seen.bottom) {
        const { x, y } = now.current.screenToWorld(at.left + at.width / 2, at.top + at.height / 2)
        now.current.centerOnWorld(x, y)
      }
    }

    // On the way in: a post-it's editor keeps its Escape to itself.
    surface.addEventListener('keydown', onKey, true)
    surface.addEventListener('focusin', onFocus)
    return () => {
      surface.removeEventListener('keydown', onKey, true)
      surface.removeEventListener('focusin', onFocus)
    }
  }, [containerRef])
}
