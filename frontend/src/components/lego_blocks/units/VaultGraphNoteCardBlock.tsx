// What is known of one note of the vault graph, in a corner of it: the hovered or picked one. Off the
// canvas, so that it covers no note's neighbours.

import { useEffect, useRef, useState } from 'react'
import { graphColoursBlock, GRAPH_NODE_BLOCK, rgbBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { graphFolderLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { readFileSummaryOrch } from '@/services/orchestrators/linkPreviewOrch'
import type { VaultGraphNode } from '@/services/orchestrators/vaultGraphOrch'

/** A note's frontmatter summary: read once the pointer has stayed a moment, and kept. */
function useNoteSummary(path: string | null): string | null {
  const [summary, setSummary] = useState<string | null>(null)
  // Capped so a long browse session doesn't hold thousands of strings.
  const cacheRef = useRef(new Map<string, string | null>())
  const pathRef = useRef(path)
  pathRef.current = path

  useEffect(() => {
    const cache = cacheRef.current
    setSummary(path === null ? null : cache.get(path) ?? null)
    if (path === null || cache.has(path)) return
    const timer = setTimeout(() => {
      void readFileSummaryOrch(path).then(read => {
        if (cache.size > 500) cache.clear()
        cache.set(path, read)
        // Only surface if the card still points at the same note.
        if (pathRef.current === path) setSummary(read)
      })
    }, 150)
    return () => clearTimeout(timer)
  }, [path])
  return summary
}

/** How long ago an AI session touched it, from its heat (which halves in 21 days). */
function aiAgeWords(heat: number): string {
  const days = Math.round(Math.log(heat) / Math.log(0.5) * 21)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

/** `node` null: no note, no card; it stays mounted for the summaries it read. */
export default function VaultGraphNoteCardBlock({ node, isPicked, colour, isDark }: {
  node: VaultGraphNode | null
  /** The person clicked it: the card says what else a click can do */
  isPicked: boolean
  /** Its project's colour */
  colour: string | undefined
  isDark: boolean
}) {
  const summary = useNoteSummary(node?.id ?? null)
  if (!node) return null
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 max-w-xs rounded-lg border border-border bg-background px-3 py-2 shadow-sm">
      <p className="text-reading font-medium leading-snug">{node.title}</p>
      <p className="mt-0.5 break-all font-mono text-micro leading-tight text-muted-foreground/70">
        {node.id}
      </p>
      {summary && (
        <p className="mt-1 text-label leading-snug text-muted-foreground">{summary}</p>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-label leading-4 text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: colour ?? GRAPH_NODE_BLOCK }}
          />
          {graphFolderLabelBlock(node.project)}
        </span>
        <span className="tabular-nums">
          {node.degree} {node.degree === 1 ? 'link' : 'links'}
        </span>
        <span className="tabular-nums">
          born{' '}
          {new Date(node.birthMs).toLocaleDateString(appLocaleBlock(), { month: 'short', year: 'numeric' })}
        </span>
        {node.heat > 0.04 && (
          <span className="tabular-nums" style={{ color: rgbBlock(graphColoursBlock(isDark).picked) }}>
            AI · {aiAgeWords(node.heat)}
          </span>
        )}
      </div>
      {isPicked && (
        <p className="mt-1.5 border-t border-border/60 pt-1.5 font-mono text-micro leading-tight text-muted-foreground/70">
          ⌘ click → side panel · ⌥ click → open
        </p>
      )}
    </div>
  )
}
