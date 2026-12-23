// Runs in a worker (vaultGraphLayoutBlock.ts starts it): settles the graph and sends the places, first
// as soon as there is something to look at, then a few times a second, then for good.
import { LAYOUT_FIRST_PICTURE_TICKS, LAYOUT_TICKS, layoutPlacesBlock, settleVaultGraphBlock, type VaultGraphLayoutAsk } from './vaultGraphForcesBlock'

const BETWEEN_PICTURES_MS = 200
const page = self as unknown as { onmessage: (event: MessageEvent<VaultGraphLayoutAsk>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void }

page.onmessage = ({ data }) => {
  let sentAt = -Infinity
  for (const round of settleVaultGraphBlock(data)) {
    const settled = round === LAYOUT_TICKS
    if (!settled && (round < LAYOUT_FIRST_PICTURE_TICKS || performance.now() - sentAt < BETWEEN_PICTURES_MS)) continue
    sentAt = performance.now()
    const places = layoutPlacesBlock(data.nodes)
    page.postMessage({ places, settled }, [places.buffer])
  }
}
