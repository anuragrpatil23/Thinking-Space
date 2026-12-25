import { formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useEffect, useMemo, useRef, useState } from 'react'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { X } from 'lucide-react'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import VaultGraphCanvasBlock from '@/components/lego_blocks/units/VaultGraphCanvasBlock'
import type { VaultGraphEmphasis } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { loadVaultGraph, type VaultGraphData, type VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'
import { selectGraphNodesForChainsBlock } from '@/services/lego_blocks/integrations/vaultGraphBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

interface SessionGraphSlideOverBlockProps {
  /** The session (chain) to light in the graph. `null` closes the panel. */
  chain: ActivityChain | null
  onClose: () => void
}

function fmtWhen(startIso: string, endIso: string): string {
  const start = new Date(startIso)
  const date = start.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
  const a = formatTabTimeBlock(startIso)
  const b = endIso ? formatTabTimeBlock(endIso) : a
  return a === b ? `${date} · ${a}` : `${date} · ${a}–${b}`
}

/**
 * A "peek" into the vault graph from the AI-activity card: opens the same
 * unified graph the /vault-graph page shows, but lensed + zoomed to just the
 * files this session touched. Reuses the shared loadVaultGraph snapshot (5-min
 * TTL + in-flight dedupe) so a warm graph opens instantly. Rendered lazily so
 * the graph canvas never loads until the user actually peeks.
 */
export default function SessionGraphSlideOverBlock({ chain, onClose }: SessionGraphSlideOverBlockProps) {
  // Its place hidden behind another (the shell keeps it mounted): hidden too, kept as it is.
  const { hostRef, isDark } = useDarkModeClassBlock()
  const [data, setData] = useState<VaultGraphData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const zoomNonce = useRef(0)

  useEffect(() => {
    if (!chain) return
    let cancelled = false
    setLoading(true)
    setError(null)
    loadVaultGraph()
      .then(next => { if (!cancelled) { setData(next); setLoading(false) } })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
          setLoading(false)
        }
      })
    return () => { cancelled = true }
  }, [chain])

  useEffect(() => {
    if (chain) return
    // Reset when closed so re-opening a different session recomputes cleanly.
    setData(null)
    setError(null)
  }, [chain])

  const selection = useMemo(() => {
    if (!chain || !data) return null
    return selectGraphNodesForChainsBlock([chain], data.nodes, getStoredVaultRoot() ?? '')
  }, [chain, data])

  const emphasis: VaultGraphEmphasis = useMemo(() => {
    if (selection && selection.ids.size > 0) return { mode: 'nodes', ids: selection.ids }
    return { mode: 'none' }
  }, [selection])

  const zoomTo = useMemo(() => {
    if (!selection || selection.ids.size === 0) return null
    zoomNonce.current += 1
    return { ids: selection.ids, nonce: zoomNonce.current }
  }, [selection])

  const projectColors = useMemo(() => {
    const map = new Map<string, string>()
    for (const project of data?.projects ?? []) {
      map.set(project, getProjectColor(project, isDark).stroke)
    }
    return map
  }, [data, isDark])

  const litCount = selection?.ids.size ?? 0

  const sheet = useResizableSheetBlock('session-graph', 920)

  if (!chain) return null

  // Nothing is said about its files before the graph is there. Found by the time alone, it says so.
  const filesLabel = !selection ? null : litCount > 0
    ? `${litCount} file${litCount === 1 ? '' : 's'} touched${selection.approximate ? ' around then' : ''}`
    : (selection.approximate ? 'none of your files matched' : 'worked outside your folder')

  return (
    <OverlaySurfaceBlock layer={100} onClose={onClose}>
    <div ref={hostRef} className="fixed inset-0">
      <style>{`
        @keyframes ltm-session-graph-slideover-in {
          from { transform: translateX(100%); }
          to   { transform: translateX(0); }
        }
      `}</style>
      <div className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-label={`${projectLabelBlock(chain.project)} in graph`} tabIndex={-1}
        className="absolute right-0 top-0 flex h-full flex-col overflow-hidden border-l border-border/40 bg-background shadow-2xl outline-none"
        data-ltm-sheet="" style={{
          width: `min(94vw, ${sheet.width}px)`,
          animation: 'ltm-session-graph-slideover-in 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          paddingTop: 'var(--ltm-safe-top,0px)',
          paddingBottom: 'var(--ltm-safe-bottom,0px)',
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/40 px-5 py-3">
          <div className="min-w-0">
            <div className="truncate text-reading leading-5 font-semibold text-foreground">
              {projectLabelBlock(chain.project)} · in graph
            </div>
            <div className="truncate text-caption text-muted-foreground">
              {chain.topic || '(no topic)'}
            </div>
            <div className="truncate text-caption text-muted-foreground">
              {fmtWhen(chain.startedIso, chain.endedIso)}{filesLabel && ` · ${filesLabel}`}
            </div>
          </div>
          <IconButtonBlock icon={X} label="Close" className="-mr-1.5" onClick={onClose} />
        </div>

        <div className="relative min-h-0 flex-1">
          {loading && (
            <div className="absolute inset-0 flex"><LoadingStateBlock shape="pane" label="Building the graph" /></div>
          )}
          {error && !loading && (
            <div className="absolute inset-0 flex"><ErrorStateBlock fill title="The graph could not be drawn" description={error} /></div>
          )}
          {data && !error && (
            <VaultGraphCanvasBlock
              data={data}
              scrubMs={data.maxBirthMs}
              hiddenProjects={EMPTY_HIDDEN}
              projectColors={projectColors}
              isDark={isDark}
              playing={false}
              emphasis={emphasis}
              zoomTo={zoomTo}
              onNodeClick={(node: VaultGraphNode) => { openFileInNewTabOrch(node.id) }}
            />
          )}
        </div>
      </div>
      <SheetResizeHandleBlock {...sheet.handle} />
    </div>
    </OverlaySurfaceBlock>
  )
}

const EMPTY_HIDDEN: ReadonlySet<string> = new Set<string>()
