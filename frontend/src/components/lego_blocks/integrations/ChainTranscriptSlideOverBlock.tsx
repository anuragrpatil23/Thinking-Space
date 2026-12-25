import { formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useCallback, useDeferredValue, useMemo, useRef, useState } from 'react'
import { OverlaySurfaceBlock } from '@/components/lego_blocks/units/ui/OverlaySurfaceBlock'
import { X } from 'lucide-react'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { countReadableSessionsBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'
import { useChainTranscriptBlock } from '@/components/lego_blocks/hooks/shared/useChainTranscriptBlock'
import { useTranscriptKeysBlock } from '@/components/lego_blocks/hooks/shared/useTranscriptKeysBlock'
import { TRANSCRIPT_SEARCH_HIGHLIGHT_BLOCK, useTranscriptSearchBlock } from '@/components/lego_blocks/hooks/shared/useTranscriptSearchBlock'
import TranscriptSearchBarBlock from '@/components/lego_blocks/units/TranscriptSearchBarBlock'
import TranscriptSessionBlock from '@/components/lego_blocks/units/TranscriptSessionBlock'
import TranscriptSessionListBlock from '@/components/lego_blocks/units/TranscriptSessionListBlock'
import type { TranscriptFileOpenerBlock } from '@/components/lego_blocks/units/TranscriptViewBlock'
import ChainFilesSummaryBlock from '@/components/lego_blocks/units/ChainFilesSummaryBlock'
import { useMarkdownViewer } from '@/components/lego_blocks/hooks/useMarkdownViewer'
import { isTalkBlock } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import TranscriptRailBlock from '@/components/lego_blocks/units/TranscriptRailBlock'
import { useResizableSheetBlock } from '@/components/lego_blocks/hooks/useResizableSheetBlock'
import SheetResizeHandleBlock from '@/components/lego_blocks/units/SheetResizeHandleBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ErrorStateBlock, LoadingStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'

/**
 * A chain's transcript, session by session.
 *
 * The sessions are the navigation, not a detail: a chain merges work that ran
 * hours apart, and the merged view is what let a session go missing unnoticed —
 * the Aug 2 chain rendered its CSS work in full and reported the deleted
 * session that wrote 220 assignment proposals as one line of italics halfway
 * down a scroll. So the list is always visible when there is more than one
 * session, every session states whether it is readable, and an unreadable one
 * is a card you cannot scroll past rather than a sentence you can.
 */

interface ChainTranscriptSlideOverBlockProps {
  /** The chain whose transcript should render. `null` closes the panel. */
  chain: ActivityChain | null
  onClose: () => void
}

/** Render a chain's date + time span for the header, e.g. "Jun 11 · 4:48pm–9:14am +1d". */
function fmtChainWhen(startIso: string, endIso: string): string {
  const start = new Date(startIso)
  const date = start.toLocaleDateString(appLocaleBlock(), { month: 'short', day: 'numeric' })
  const a = formatTabTimeBlock(startIso)
  const b = endIso ? formatTabTimeBlock(endIso) : a
  if (!endIso || a === b) return `${date} · ${a}`
  const end = new Date(endIso)
  const startDay = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())
  const endDay = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate())
  const dayDelta = Math.round((endDay - startDay) / 86_400_000)
  const span = dayDelta > 0 ? `${a}–${b} +${dayDelta}d` : `${a}–${b}`
  return `${date} · ${span}`
}

export default function ChainTranscriptSlideOverBlock({ chain, onClose }: ChainTranscriptSlideOverBlockProps) {
  const [query, setQuery] = useState('')
  /** Typing re-renders every markdown turn; let keystrokes win. */
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const paneRef = useRef<HTMLDivElement | null>(null)
  const { openFile } = useMarkdownViewer()

  /** Vault notes open in the app's note sheet. The sheet sits under this
   *  drawer, so opening one hands the screen over to it. */
  const opener = useMemo<TranscriptFileOpenerBlock>(() => {
    const root = getStoredVaultRoot()?.replace(/\/+$/, '') ?? null
    return {
      resolve: abs => {
        if (!root || !abs || !abs.startsWith(root + '/')) return null
        if (!/\.(md|excalidraw)$/i.test(abs)) return null
        return abs.slice(root.length + 1)
      },
      open: rel => {
        onClose()
        openFile(rel)
      },
    }
  }, [onClose, openFile])
  const searchRef = useRef<HTMLInputElement | null>(null)
  const clearQuery = useCallback(() => setQuery(''), [])
  const { parts, error, loading, selected, setSelected } = useChainTranscriptBlock(chain, clearQuery)
  const { hitCount, hitCursor, stepHit, stepPrompt } = useTranscriptSearchBlock({ paneRef, query: deferredQuery, parts, selected })
  useTranscriptKeysBlock({ enabled: chain !== null, searchRef, stepHit, stepPrompt })

  const readable = parts ? countReadableSessionsBlock(parts) : 0
  const missing = parts ? parts.length - readable : 0
  const shown = useMemo(
    () => (!parts ? [] : selected === 'all' ? parts : parts.filter(p => p.index === selected)),
    [parts, selected],
  )

  const chainSummaryParts = useMemo(
    () => (parts ?? []).flatMap(p => (p.summary ? [{ index: p.index, summary: p.summary }] : [])),
    [parts],
  )

  const sheet = useResizableSheetBlock('chain-transcript', 760)

  if (!chain) return null

  // Portal to <body>: this block mounts inside the home-canvas anchor panel,
  // whose transformed ancestors turn `position: fixed` into local positioning
  // (and overflow:hidden would clip the panel).
  return (
    <OverlaySurfaceBlock
      layer={100}
      onClose={() => {
        // First Escape leaves the search; the next one closes the drawer.
        if (document.activeElement !== searchRef.current) { onClose(); return }
        setQuery('')
        searchRef.current?.blur()
      }}
    >
    <div className="fixed inset-0">
      <style>{`
        ::highlight(${TRANSCRIPT_SEARCH_HIGHLIGHT_BLOCK}) { background-color: rgb(251 191 36 / 0.4); color: inherit; }
        @keyframes ltm-transcript-slideover-in {
          from { transform: translateX(100%); }
          to   { transform: translateX(0); }
        }
      `}</style>
      {/* Transparent click-catcher: closes on outside click but leaves the
          page visible so the day table can be read alongside the transcript. */}
      <div className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog" aria-modal="true" aria-label="Transcript" tabIndex={-1}
        className="absolute right-0 top-0 flex h-full flex-col overflow-hidden border-l border-border/40 bg-background shadow-2xl outline-none"
        data-ltm-sheet="" style={{
          width: `min(92vw, ${sheet.width}px)`,
          animation: 'ltm-transcript-slideover-in 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          paddingTop: 'var(--ltm-safe-top,0px)',
          paddingBottom: 'var(--ltm-safe-bottom,0px)',
        }}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/40 px-5 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 truncate text-reading leading-5 font-semibold text-foreground">
              <span className="truncate">
                {chain.project} · {formatTabCountBlock(chain.sessions.filter(isTalkBlock).length, 'session')}
              </span>
              {/* The count that would have made a deleted session obvious on
                  the day it happened, rather than ten days later. */}
              {missing > 0 && (
                <ChipBadgeBlock tone="bad" size="sm">{missing} unreadable</ChipBadgeBlock>
              )}
            </div>
            <div className="truncate text-caption text-muted-foreground">
              {chain.topic || '(no topic)'}
            </div>
            <div className="truncate text-caption text-muted-foreground">
              {fmtChainWhen(chain.startedIso, chain.endedIso)}
            </div>
          </div>
          <IconButtonBlock icon={X} label="Close" className="-mr-1.5" onClick={onClose} />
        </div>

        {/* Hidden for single-session chains, where it would be chrome around one thing. */}
        {parts && parts.length > 1 && <TranscriptSessionListBlock parts={parts} selected={selected} onSelect={setSelected} />}
        {parts && !loading && (
          <TranscriptSearchBarBlock
            inputRef={searchRef} query={query} onQuery={setQuery} onStep={stepHit}
            hits={deferredQuery ? { count: hitCount, cursor: hitCursor } : null}
          />
        )}

        <div className="relative min-h-0 flex-1">
          <div ref={paneRef} className="h-full overflow-y-auto py-5 pl-6 pr-7">
            <div>
              {loading && (
                <LoadingStateBlock shape="text" label="Reading the transcript" />
              )}
              {error && !loading && (
                <ErrorStateBlock compact title="The transcript could not be read" description={error} />
              )}
              {/* Only in the all-sessions view: a single session has its own card. */}
              {parts && !loading && selected === 'all' && chainSummaryParts.length > 1 && (
                <ChainFilesSummaryBlock parts={chainSummaryParts} opener={opener} />
              )}
              {parts && !loading && shown.map(part => (
                <TranscriptSessionBlock key={part.session.path} part={part} query={deferredQuery} opener={opener} />
              ))}
            </div>
          </div>
          <TranscriptRailBlock scrollRef={paneRef} version={`${parts?.length}-${selected}-${deferredQuery}`} />
        </div>
      </div>
      <SheetResizeHandleBlock {...sheet.handle} />
    </div>
    </OverlaySurfaceBlock>
  )
}
