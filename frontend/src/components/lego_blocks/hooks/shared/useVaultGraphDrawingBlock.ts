// Keeps a drawing of the vault graph (vaultGraphDrawingBlock) in a box for as long as its data is the
// same, tells it what changed, and says which note is under the pointer and which one is picked.

import { useEffect, useRef, useState } from 'react'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { vaultGraphDrawingBlock, type VaultGraphDrawingBlock } from '@/components/lego_blocks/units/vaultGraphDrawingBlock'
import type { VaultGraphPlacesBlock } from '@/components/lego_blocks/units/vaultGraphPlacesBlock'
import { vaultGraphViewBlock, type VaultGraphLookBlock } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import type { VaultGraphData, VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

export interface VaultGraphDrawingAskBlock {
  data: VaultGraphData
  /** The same object for as long as nothing in it changed */
  look: VaultGraphLookBlock
  /** Frame these notes; a new `nonce` frames them again */
  zoomTo?: { ids: ReadonlySet<string>; nonce: number } | null
  onNodeClick: (node: VaultGraphNode, event: MouseEvent) => void
  onBackgroundClick?: () => void
}

export function useVaultGraphDrawingBlock(ask: VaultGraphDrawingAskBlock) {
  const { data, look, zoomTo } = ask
  const containerRef = useRef<HTMLDivElement | null>(null)
  const drawingRef = useRef<VaultGraphDrawingBlock | null>(null)
  // Kept mounted behind other places: nothing is laid out or drawn while hidden (ENERGY.md).
  const routeActiveRef = useRouteActivityListenerBlock(active => drawingRef.current?.setShown(active))
  // Where each note settled, so a rebuild (fresh data while the graph stays mounted) keeps them.
  const placesRef = useRef<VaultGraphPlacesBlock>(new Map())
  const [hovered, setHovered] = useState<VaultGraphNode | null>(null)
  // Persistent selection from a plain click — outlives hover and survives
  // pan/zoom, so the picked note's connections stay lit while you explore.
  const [selected, setSelected] = useState<VaultGraphNode | null>(null)

  // Read by the drawing whenever it needs them, so that none of these rebuilds it.
  const viewRef = useRef(vaultGraphViewBlock(look))
  Object.assign(viewRef.current, look, { selectedId: selected?.id ?? null })
  const askRef = useRef(ask)
  askRef.current = ask

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let disposed = false

    // In the graph route chunk, never the startup bundle.
    void Promise.all([import('force-graph'), import('@/services/lego_blocks/integrations/vaultGraphLayoutBlock')]).then(
      ([{ default: ForceGraph }, { layoutVaultGraphBlock }]) => {
        if (disposed) return
        drawingRef.current = vaultGraphDrawingBlock({ ForceGraph, layout: layoutVaultGraphBlock }, container, {
          data,
          view: viewRef.current,
          places: placesRef.current,
          shown: () => routeActiveRef.current,
          wanted: () => askRef.current.zoomTo?.ids,
          onHover: setHovered,
          onSelect: setSelected,
          onLeave: (node, event) => askRef.current.onNodeClick(node, event),
          onBackground: () => askRef.current.onBackgroundClick?.(),
        })
      })

    const resizeObserver = new ResizeObserver(() => drawingRef.current?.fillBox())
    resizeObserver.observe(container)

    return () => {
      disposed = true
      resizeObserver.disconnect()
      drawingRef.current?.end()
      drawingRef.current = null
    }
    // Drawn anew only when the dataset object itself is replaced (the ref never changes).
  }, [data, routeActiveRef])

  // The view above has them already; this only says that the picture is not what it was.
  useEffect(() => { drawingRef.current?.redraw() }, [look])

  useEffect(() => {
    if (zoomTo && zoomTo.ids.size > 0) drawingRef.current?.frameNotes(zoomTo.ids, 600)
  }, [zoomTo])

  return { containerRef, hovered, selected }
}
