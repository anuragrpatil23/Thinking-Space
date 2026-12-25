import { useEffect, useMemo, useRef, useState } from 'react'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { X } from 'lucide-react'
import VaultGraphCanvasBlock from '@/components/lego_blocks/units/VaultGraphCanvasBlock'
import type { VaultGraphEmphasis } from '@/components/lego_blocks/units/vaultGraphViewBlock'
import { loadVaultGraph, type VaultGraphData, type VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'
import { selectGraphNodesForPathBlock } from '@/services/lego_blocks/integrations/vaultGraphBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { openFileInNewTabOrch } from '@/services/orchestrators/fileSystemOrch'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

export interface PathGraphTarget {
  /** Vault-relative path of the note or folder. */
  path: string
  kind: 'file' | 'folder'
}

interface PathGraphSlideOverBlockProps {
  /** The note/folder to light in the graph. `null` closes the panel. */
  target: PathGraphTarget | null
  onClose: () => void
}

function leafName(path: string): string {
  const idx = path.lastIndexOf('/')
  return idx < 0 ? path : path.slice(idx + 1)
}

const EMPTY_HIDDEN: ReadonlySet<string> = new Set<string>()

/**
 * A "peek" into the vault graph from the explorer: opens the same unified graph
 * the /vault-graph page shows, lensed + zoomed to a note (plus its linked
 * neighbors) or to every note under a folder. Reuses the shared loadVaultGraph
 * snapshot (5-min TTL + dedupe) and is mounted lazily so the graph canvas never
 * loads until the user actually peeks.
 */
export default function PathGraphSlideOverBlock({ target, onClose }: PathGraphSlideOverBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const [data, setData] = useState<VaultGraphData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const zoomNonce = useRef(0)

  useEffect(() => {
    if (!target) return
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
  }, [target])

  useEffect(() => {
    if (target) return
    setData(null)
    setError(null)
  }, [target])

  const selection = useMemo(() => {
    if (!target || !data) return null
    return selectGraphNodesForPathBlock(target.path, target.kind, data.nodes, data.links)
  }, [target, data])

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

  const sheet = useResizableSheetBlock('path-graph', 920)

  if (!target) return null

  const litCount = selection?.ids.size ?? 0
  const title = target.kind === 'folder'
    ? `${leafName(target.path) || 'Your folder'} · in graph`
    : `${leafName(target.path)} · in graph`
  // Nothing is said about its links before the graph is there.
  const subtitle = !selection ? target.path : target.kind === 'folder'
    ? (litCount > 0 ? `${litCount} note${litCount === 1 ? '' : 's'} in this folder` : 'no notes in this folder are in the graph')
    : (litCount > 0
        ? `this note + ${litCount - 1} linked note${litCount - 1 === 1 ? '' : 's'}`
        : 'this note is not in the graph yet')

  return (
    <OverlaySurfaceBlock layer={100} onClose={onClose}>
    <div ref={hostRef} className="fixed inset-0">
      <style>{`
        @keyframes ltm-path-graph-slideover-in {
          from { transform: translateX(100%); }
          to   { transform: translateX(0); }
        }
      `}</style>
      <div className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
        className="absolute right-0 top-0 flex h-full flex-col overflow-hidden border-l border-border/40 bg-background shadow-2xl outline-none"
        data-ltm-sheet="" style={{
          width: `min(94vw, ${sheet.width}px)`,
          animation: 'ltm-path-graph-slideover-in 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          paddingTop: 'var(--ltm-safe-top,0px)',
          paddingBottom: 'var(--ltm-safe-bottom,0px)',
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/40 px-5 py-3">
          <div className="min-w-0">
            <div className="truncate text-reading leading-5 font-semibold text-foreground">{title}</div>
            <div className="truncate text-caption text-muted-foreground">{subtitle}</div>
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
