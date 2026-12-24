// The vault graph: the notes as a map, with a panel docked beside it and a card for the note looked at.
// The picture is vaultGraphDrawingBlock's; the drawing library is loaded with it, never in the startup bundle.

import { useMemo, type ReactNode } from 'react'
import { useVaultGraphDrawingBlock, type VaultGraphDrawingAskBlock } from '@/components/lego_blocks/hooks/shared/useVaultGraphDrawingBlock'
import VaultGraphNoteCardBlock from '@/components/lego_blocks/units/VaultGraphNoteCardBlock'
import type { VaultGraphEmphasis } from '@/components/lego_blocks/units/vaultGraphViewBlock'

interface VaultGraphCanvasBlockProps extends Pick<VaultGraphDrawingAskBlock, 'data'> {
  /** Notes born after this instant are hidden. */
  scrubMs: number
  hiddenProjects: ReadonlySet<string>
  /** Stroke color per project — same palette the AI activity card resolves. */
  projectColors: ReadonlyMap<string, string>
  /** Theme flag — canvas-drawn labels swap fill/halo since they can't read
   *  CSS theme tokens. */
  isDark: boolean
  /** True while the timeline replay runs — enables the birth flash. */
  playing: boolean
  emphasis: VaultGraphEmphasis
  /** A camera fit request: zoom to the given node subset. `nonce` re-triggers
   *  the fit even when the ids are unchanged (re-clicking the same session). */
  zoomTo?: VaultGraphDrawingAskBlock['zoomTo']
  /** A control panel docked to the right edge in screen space — fixed size,
   *  independent scroll, never scales with the graph. The canvas is inset to
   *  the left of it so the panel never overlaps the nodes. */
  sidePanel?: ReactNode
  /** Fired only for modifier clicks (⌘ / ⌥). Plain clicks toggle the in-canvas
   *  selection and never leave the graph; the parent routes ⌘ → side panel and
   *  ⌥ → explorer off the event's modifier keys. */
  onNodeClick: VaultGraphDrawingAskBlock['onNodeClick']
  /** Clicking empty canvas — the parent uses it to clear the card session/day
   *  lens (the in-canvas node selection is cleared here regardless). */
  onBackgroundClick?: () => void
}

/** Width reserved on the right for the docked panel (panel width + gutters). */
const SIDE_PANEL_RESERVE = 468
const DAY_MS = 86_400_000

export default function VaultGraphCanvasBlock({
  data, scrubMs, hiddenProjects, projectColors, isDark, playing, emphasis, zoomTo, sidePanel, onNodeClick, onBackgroundClick,
}: VaultGraphCanvasBlockProps) {
  const flashWindowMs = Math.max(DAY_MS, (data.maxBirthMs - data.minBirthMs) * 0.02)
  const look = useMemo(
    () => ({ scrubMs, hidden: hiddenProjects, colors: projectColors, isDark, playing, flashWindowMs, emphasis }),
    [scrubMs, hiddenProjects, projectColors, isDark, playing, flashWindowMs, emphasis],
  )
  const { containerRef, hovered, selected } = useVaultGraphDrawingBlock({ data, look, zoomTo, onNodeClick, onBackgroundClick })
  // Live hover wins, else the standing selection.
  const detailNode = hovered ?? selected

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Canvas is inset to the left of the docked panel so the graph fits into
          the open space and the panel never overlaps the nodes. */}
      <div
        ref={containerRef}
        className="absolute inset-y-0 left-0"
        // touch-action none: the iOS shell puts `touch-action: pan-y` on the
        // page scroller, which lets the browser claim canvas touches for
        // scrolling — force-graph's d3-zoom then never sees pan/pinch.
        style={{ right: sidePanel ? SIDE_PANEL_RESERVE : 0, touchAction: 'none' }}
      />
      {/* Control panel docked to the right edge in screen space — fixed width,
          full height, its own scroll. Does not pan or zoom with the graph. */}
      {sidePanel && (
        <aside className="absolute inset-y-3 right-3 w-[440px] max-w-[calc(100%-1.5rem)]">
          {sidePanel}
        </aside>
      )}
      <VaultGraphNoteCardBlock
        node={detailNode}
        isPicked={detailNode !== null && selected?.id === detailNode.id}
        colour={detailNode ? projectColors.get(detailNode.project) : undefined}
        isDark={isDark}
      />
    </div>
  )
}
