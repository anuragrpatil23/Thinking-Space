// Lays the vault graph out beside the page, in a worker. On the page it stopped everything for 2 s on a
// fast Mac with 7,500 notes, and for ten and more on a slow computer (2026-12-23).
import LayoutWorker from '@/services/lego_blocks/units/vaultGraphLayoutWorkerBlock?worker'
import { LAYOUT_FIRST_PICTURE_TICKS, LAYOUT_TICKS, layoutPlacesBlock, settleInPiecesBlock, type VaultGraphLayoutAsk, type VaultGraphLayoutNode } from '@/services/lego_blocks/units/vaultGraphForcesBlock'
import type { VaultGraphLink } from '@/services/lego_blocks/integrations/vaultGraphBlock'

export type OnPlacesBlock = (places: Float32Array, settled: boolean) => void

const idOf = (end: unknown) => (typeof end === 'object' && end !== null ? (end as { id: string }).id : String(end))

/** Settles the notes; `onPlaces` hears the places several times, the last with `settled`. `hold` lets it wait while nobody can see it. */
export function layoutVaultGraphBlock(nodes: readonly VaultGraphLayoutNode[], links: readonly VaultGraphLink[], onPlaces: OnPlacesBlock): { stop: () => void; hold: (hold: boolean) => void } {
  // Copies: the notes carry more than the layout needs, and drawing changes a link's ends into notes.
  const ask: VaultGraphLayoutAsk = {
    nodes: nodes.map(({ id, project, projectPrefix, degree, x, y, fx, fy }) => ({ id, project, projectPrefix, degree, x, y, fx, fy })),
    links: links.map(link => ({ source: idOf(link.source), target: idOf(link.target) })),
  }
  let stopped = false
  let worker: Worker | null = null
  let held = false
  let holdOnPage = (_hold: boolean) => {}
  /** Without a worker: on the page, a few milliseconds at a time, so that it still answers in between. */
  const onPage = () => {
    worker?.terminate()
    worker = null
    if (stopped) return
    holdOnPage = settleInPiecesBlock(ask, 12, (round) => {
      if (stopped) return false
      if (round === LAYOUT_TICKS || round === LAYOUT_FIRST_PICTURE_TICKS) onPlaces(layoutPlacesBlock(ask.nodes), round === LAYOUT_TICKS)
      return true
    })
    holdOnPage(held)
  }
  try {
    worker = new LayoutWorker()
    worker.onmessage = ({ data }: MessageEvent<{ places: Float32Array; settled: boolean }>) => {
      if (stopped) return
      onPlaces(data.places, data.settled)
      if (data.settled) { worker?.terminate(); worker = null }
    }
    worker.onerror = onPage
    worker.postMessage(ask)
  } catch {
    onPage()
  }
  return {
    stop() { stopped = true; worker?.terminate(); worker = null; holdOnPage(false) },
    hold(hold) { held = hold; worker?.postMessage({ hold }); holdOnPage(hold) },
  }
}
