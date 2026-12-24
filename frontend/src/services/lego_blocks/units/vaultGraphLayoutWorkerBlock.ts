// Runs in a worker (vaultGraphLayoutBlock.ts starts it): settles the graph and sends the places, first
// as soon as there is something to look at, then a few times a second, then for good. Told to hold, it
// waits: nobody looks at a graph behind another place.
import { LAYOUT_FIRST_PICTURE_TICKS, LAYOUT_TICKS, layoutPlacesBlock, settleInPiecesBlock, type VaultGraphLayoutAsk } from './vaultGraphForcesBlock'

const BETWEEN_PICTURES_MS = 200
const PIECE_MS = 50
const page = self as unknown as { onmessage: (event: MessageEvent<VaultGraphLayoutAsk | { hold: boolean }>) => void; postMessage: (message: unknown, transfer: Transferable[]) => void }

let hold = (_hold: boolean) => {}
page.onmessage = ({ data }) => {
  if ('hold' in data) { hold(data.hold); return }
  let sentAt = -Infinity
  hold = settleInPiecesBlock(data, PIECE_MS, (round) => {
    const settled = round === LAYOUT_TICKS
    if (!settled && (round < LAYOUT_FIRST_PICTURE_TICKS || performance.now() - sentAt < BETWEEN_PICTURES_MS)) return true
    sentAt = performance.now()
    const places = layoutPlacesBlock(data.nodes)
    page.postMessage({ places, settled }, [places.buffer])
    return true
  })
}
