// The vault graph's focus: which note and neighbourhood stand out for the pointer and for the note the
// person picked. It eases in and out (~160ms) rather than cutting to black.

import type { VaultGraphViewBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

const DIM_EASE_MS = 160

export function vaultGraphFocusBlock({ view, neighboursOf, redraw, onHover, onSelect }: {
  view: VaultGraphViewBlock
  neighboursOf(id: string): Set<string>
  redraw(): void
  onHover(node: VaultGraphNode | null): void
  /** A plain click picked a note, or let go of it */
  onSelect(node: VaultGraphNode | null): void
}) {
  let frame = 0

  // Ease the focus dim toward `target` (0 idle / 1 focused), redrawing
  // each frame. Clears the focus set once fully idle.
  function ease(target: number) {
    cancelAnimationFrame(frame)
    let last = performance.now()
    const tick = (now: number) => {
      const step = (now - last) / DIM_EASE_MS
      last = now
      view.dimEase = target > view.dimEase ? Math.min(target, view.dimEase + step) : Math.max(target, view.dimEase - step)
      redraw()
      if (view.dimEase !== target) {
        frame = requestAnimationFrame(tick)
      } else if (target === 0) {
        view.focusId = null
        view.focusNeighbors = new Set()
        redraw()
      }
    }
    frame = requestAnimationFrame(tick)
  }

  function focus(id: string) {
    view.focusId = id
    view.focusNeighbors = neighboursOf(id)
    ease(1)
  }

  /** Let go of the picked note; the pointer's stays. */
  function deselect() {
    if (!view.selectedId) return
    view.selectedId = null
    view.selectedNeighbors = new Set()
    onSelect(null)
    if (!view.hover) ease(0)
    else redraw()
  }

  return {
    hover(node: VaultGraphNode | null) {
      view.hover = node
      // Hover ended but a selection stands — fall back to it instead of
      // clearing, so its neighborhood keeps its focus.
      const id = node?.id ?? view.selectedId
      if (id) focus(id)
      else ease(0)
      onHover(node)
    },
    toggle(node: VaultGraphNode) {
      if (view.selectedId === node.id) return deselect()
      view.selectedId = node.id
      view.selectedNeighbors = neighboursOf(node.id)
      onSelect(node)
      focus(node.id)
    },
    deselect,
    end() { cancelAnimationFrame(frame) },
  }
}
