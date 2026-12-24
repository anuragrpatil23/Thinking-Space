import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { VaultGraphEmphasis } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { selectGraphNodesForChainsBlock } from '@/services/lego_blocks/integrations/vaultGraphBlock'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import type { VaultGraphData } from '@/services/orchestrators/vaultGraphOrch'

const NO_EMPHASIS: VaultGraphEmphasis = { mode: 'none' }

/** A day/session lens produced by the AI-activity card: the node ids to light,
 *  where it came from, and whether it's exact or a time-window guess. */
interface GraphCardSelection {
  ids: Set<string>
  approximate: boolean
  label: string
  kind: 'day' | 'session'
}

/** What the graph lights and why: a day or a session picked in the AI-activity card, or the notes AI built that no human edit has touched since. */
export function useVaultGraphLensBlock(data: VaultGraphData | null) {
  const [unabsorbedLens, setUnabsorbedLens] = useState(false)
  // Active day/session lens from the AI-activity card, plus a zoom request the
  // canvas consumes (session clicks re-frame the camera on the touched notes).
  const [cardSelection, setCardSelection] = useState<GraphCardSelection | null>(null)
  const [zoomReq, setZoomReq] = useState<{ ids: ReadonlySet<string>; nonce: number } | null>(null)
  // Transient toast when a day/session click maps to no graph notes (e.g. the
  // session worked outside the vault), so a dead click isn't silent.
  const [notice, setNotice] = useState<string | null>(null)
  // Bumped whenever the graph deselects, so the AI-activity card drops its
  // session-row highlight in step with the graph.
  const [deselectNonce, setDeselectNonce] = useState(0)
  const zoomNonce = useRef(0)

  // Precedence: the card lens (day/session) is the most explicit gesture, then
  // the standing unabsorbed toggle. The setters below clear the other so only
  // one is ever live — last gesture wins.
  const emphasis: VaultGraphEmphasis = useMemo(() => {
    // An empty node set must never become a lens — it would dim the whole graph
    // to nothing. A day/session that maps to no notes just shows the graph as-is.
    if (cardSelection && cardSelection.ids.size > 0) return { mode: 'nodes', ids: cardSelection.ids }
    if (unabsorbedLens) return { mode: 'unabsorbed' }
    return NO_EMPHASIS
  }, [cardSelection, unabsorbedLens])

  // Auto-dismiss the "no notes touched" toast a few seconds after it appears.
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 3600)
    return () => clearTimeout(timer)
  }, [notice])

  // Day drill → highlight the notes that day's sessions touched (no camera
  // move). Passing an empty/inactive drill clears a day lens but leaves a
  // session lens alone (a session click doesn't change the drilled day).
  const handleCardSelection = useCallback(
    (chains: ActivityChain[], meta: { label: string; active: boolean }) => {
      // Clear a stale day lens when the drill goes inactive or maps to nothing;
      // leave a session lens alone (a session click doesn't change the day).
      const clearDayLens = () => setCardSelection(prev => (prev?.kind === 'day' ? null : prev))
      if (!data || !meta.active || chains.length === 0) {
        clearDayLens()
        return
      }
      const sel = selectGraphNodesForChainsBlock(chains, data.nodes, getStoredVaultRoot() ?? '')
      if (sel.ids.size === 0) {
        clearDayLens()
        return
      }
      setUnabsorbedLens(false)
      setCardSelection({ ids: sel.ids, approximate: sel.approximate, label: meta.label, kind: 'day' })
    },
    [data],
  )

  // Session click → highlight the exact notes it touched and zoom to them. When
  // it touched no vault notes (worked in a code repo, or a GC'd chat with no
  // time-window match), surface a toast instead of a silent dead click.
  const handleCardSelectChain = useCallback(
    (chain: ActivityChain) => {
      if (!data) return
      const sel = selectGraphNodesForChainsBlock([chain], data.nodes, getStoredVaultRoot() ?? '')
      if (sel.ids.size === 0) {
        const hadProvenance = (chain.touchedPaths?.length ?? 0) > 0
        setNotice(
          hadProvenance
            ? 'This session worked outside your folder and touched none of your notes'
            : 'None of your notes matched this session',
        )
        return
      }
      setNotice(null)
      setUnabsorbedLens(false)
      setCardSelection({
        ids: sel.ids,
        approximate: sel.approximate,
        label: chain.topic,
        kind: 'session',
      })
      zoomNonce.current += 1
      setZoomReq({ ids: sel.ids, nonce: zoomNonce.current })
    },
    [data],
  )

  // Clicking empty canvas clears the active session/day lens (and the stray
  // toast), so a blank-area click deselects the session. Bumping the nonce tells
  // the card to drop its session-row highlight too.
  const handleClearCardSelection = useCallback(() => {
    setCardSelection(null)
    setNotice(null)
    setDeselectNonce(n => n + 1)
  }, [])

  const toggleUnabsorbed = () => {
    setCardSelection(null)
    setUnabsorbedLens(prev => !prev)
  }
  const dropCardLens = useCallback(() => setCardSelection(null), [])

  return { emphasis, cardSelection, unabsorbedLens, zoomReq, notice, deselectNonce, handleCardSelection, handleCardSelectChain, handleClearCardSelection, toggleUnabsorbed, dropCardLens }
}
