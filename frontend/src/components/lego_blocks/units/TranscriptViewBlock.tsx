import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type {
  ParsedTranscriptBlock,
  TranscriptFileTouchBlock,
  TranscriptItemBlock,
  TranscriptSummaryBlock,
  TranscriptToolBlock,
} from '@/services/lego_blocks/units/parseTranscriptEventsBlock'
import { buildTranscriptRows, fmtGap, fmtTime, isInlineTool, plural, toolFoldLabel, transcriptItemText, type TranscriptToolEntry } from '@/services/lego_blocks/units/transcriptRowsBlock'
import { useTranscriptJumpBlock } from '@/components/lego_blocks/hooks/shared/useTranscriptJumpBlock'
import { Dot, UsageLabel } from '@/components/lego_blocks/units/TranscriptMarksBlock'
import { TranscriptItemRowBlock } from '@/components/lego_blocks/units/TranscriptItemRowsBlock'
import { TRANSCRIPT_HIT_RING_BLOCK as hitRing } from '@/components/lego_blocks/units/transcriptLookBlock'
import { cn } from '@/lib/utils'
import { useRouteActivityListenerBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'

/**
 * One session's transcript, drawn the way Claude Code draws it in a terminal:
 * `>` prompt rows, `⏺` replies, and tool runs folded into one line
 * ("Read 6 files, ran 3 commands") that opens into `⏺ Bash(…)` / `⎿` rows.
 *
 * Tool traffic is most of a transcript by volume and almost none of it by
 * meaning, so reads, commands and searches fold — even a lone one, since a
 * single `cat` of a long path is four lines of noise. Edits, creates and
 * subagent runs stay inline: those are what the session *did*. An edit opens
 * into its diff; a subagent opens into its own transcript; a vault file opens
 * in the app. The files it changed head the transcript and jump to the change.
 *
 * Navigation hooks for the drawer (timeline rail, j/k, search) are data
 * attributes, so the drawer can work across several sessions in one pane:
 *   data-tx-prompt · data-tx-edit · data-tx-error · data-tx-hit
 * A drawer-level jump arrives as a `tx-jump` window event naming the view's
 * `idPrefix`, because only the view knows which fold holds the target.
 */

/** Opens a touched file in the app, when it is one the app can open. */
export interface TranscriptFileOpenerBlock {
  /** Vault-relative path for an absolute one, or null when it can't be opened here. */
  resolve: (abs: string | undefined) => string | null
  open: (vaultRel: string) => void
}

function DiffCount({ added, removed }: { added?: number; removed?: number }) {
  if (!added && !removed) return null
  return (
    <span className="shrink-0 tabular-nums">
      {added ? <span className="text-success/90">+{added}</span> : null}
      {added && removed ? ' ' : null}
      {removed ? <span className="text-destructive/70">−{removed}</span> : null}
    </span>
  )
}

function DiffBlock({ lines, more }: { lines: string[]; more?: number }) {
  return (
    <div className="mt-1 overflow-x-auto rounded border border-border/40 bg-background/60 py-1 text-caption leading-[1.55]">
      {lines.map((l, i) => {
        if (l === '@@') return <div key={i} className="px-2 text-muted-foreground/40">⋯</div>
        const sign = l[0]
        return (
          <div
            key={i}
            className={cn(
              'whitespace-pre px-2',
              sign === '+' && 'bg-success-vivid/10 text-success-strong',
              sign === '-' && 'bg-destructive-vivid/10 text-destructive/85',
              sign !== '+' && sign !== '-' && 'text-muted-foreground/70',
            )}
          >
            {l || ' '}
          </div>
        )
      })}
      {more ? <div className="px-2 pt-0.5 text-muted-foreground/50">… {plural(more, 'more line')}</div> : null}
    </div>
  )
}

/** One stable colour per sender, so a thread between several agents reads as
 *  several voices. Hashed from the name: the same agent is the same colour in
 *  every transcript. */
const PEER_HUES = [262, 200, 155, 28, 330, 95, 8, 180]
function peerHue(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0
  return PEER_HUES[Math.abs(h) % PEER_HUES.length]
}

/** "agent <name>" in the sender's colour — the one mark every peer message
 *  carries, in either kind of session. */
function PeerBadge({ from, notice }: { from: string; notice: boolean }) {
  const hue = peerHue(from)
  return (
    <span className="inline-flex min-w-0 items-baseline gap-1.5">
      <span
        className="shrink-0 rounded px-1 text-caption"
        style={{ color: `hsl(${hue} 50% 45%)`, background: `hsl(${hue} 60% 50% / 0.12)` }}
      >
        {notice ? 'Notice' : 'Agent'}
      </span>
      <span className="truncate font-medium" style={{ color: `hsl(${hue} 50% 45%)` }}>{from}</span>
    </span>
  )
}

/** Room the floating card needs beside the panel; below this it opens inline. */
const PEER_CARD_MIN_PX = 260

/**
 * A message from another session.
 *
 * In an agent's own session it is the agent's instruction, so it reads like a
 * prompt — tinted in the sender's colour and labelled with who sent it.
 *
 * In the person's session it is an interruption from somewhere else: one quiet
 * line. Opening it shows the full message in a card that floats to the LEFT of
 * the transcript panel, beside the row, so the conversation itself never moves.
 * Where there is no room to the left (a narrow window), it opens inline.
 */
function PeerRow({
  item, id, hit, asPrompt, open, onToggle, nested,
}: {
  item: Extract<TranscriptItemBlock, { kind: 'peer' }>
  id: string
  hit: boolean
  asPrompt: boolean
  open: boolean
  onToggle: () => void
  nested: boolean
}) {
  const hue = peerHue(item.from)
  const rowRef = useRef<HTMLDivElement | null>(null)
  const cardRef = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState<{ top: number; right: number; width: number; maxHeight: number } | null>(null)

  useLayoutEffect(() => {
    if (asPrompt || !open) { setPos(null); return }
    const place = () => {
      const r = rowRef.current?.getBoundingClientRect()
      if (!r) return
      const room = r.left - 40
      if (room < PEER_CARD_MIN_PX) { setPos(null); return }
      const top = Math.min(Math.max(r.top - 8, 16), window.innerHeight - 160)
      setPos({
        top,
        right: window.innerWidth - r.left + 28,
        width: Math.min(440, room),
        maxHeight: window.innerHeight - top - 16,
      })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [asPrompt, open])

  // Deaf to keys while its place is hidden behind another (the shell keeps places mounted).
  const shownRef = useRouteActivityListenerBlock(() => {})
  useEffect(() => {
    if (asPrompt || !open) return
    const onKey = (e: KeyboardEvent) => { if (!shownRef.current) return; if (e.key === 'Escape') { e.stopPropagation(); onToggle() } }
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (cardRef.current?.contains(t) || rowRef.current?.contains(t)) return
      onToggle()
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('mousedown', onDown, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onDown, true)
    }
  }, [asPrompt, open, onToggle, shownRef])

  const time = item.ts !== null && (
    <span className="shrink-0 tabular-nums text-caption text-muted-foreground/60" title={new Date(item.ts).toLocaleString()}>
      {fmtTime(item.ts)}
    </span>
  )
  const body = <div className="whitespace-pre-wrap" style={{ overflowWrap: 'anywhere' }}>{item.text}</div>

  if (asPrompt) {
    return (
      <div
        id={id}
        data-tx-prompt={nested ? undefined : ''}
        data-tx-hit={hit ? '' : undefined}
        className={cn('-mx-2 min-w-0 scroll-mt-4 space-y-1 rounded px-2 py-1.5 text-foreground/90', hit && hitRing)}
        style={{ background: `hsl(${hue} 60% 50% / 0.07)`, boxShadow: `inset 2px 0 0 hsl(${hue} 55% 50% / 0.6)` }}
      >
        <div className="flex items-baseline justify-between gap-2 text-caption">
          <PeerBadge from={item.from} notice={item.notice} />
          {time}
        </div>
        {body}
      </div>
    )
  }

  const first = item.text.split('\n').find(l => l.trim()) ?? ''
  const forceInline = open && !pos
  const showCard = open && !!pos
  return (
    <div ref={rowRef} id={id} data-tx-hit={hit ? '' : undefined} className={cn('-mx-1 min-w-0 rounded px-1', hit && hitRing)}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="group flex w-full min-w-0 items-baseline gap-2 text-left text-caption"
        title={open ? 'Close' : 'Show the full message'}
      >
        <span className="w-2 shrink-0 select-none" style={{ color: `hsl(${hue} 50% 50%)` }}>⇢</span>
        <PeerBadge from={item.from} notice={item.notice} />
        <span className="min-w-0 flex-1 truncate text-muted-foreground/70 group-hover:text-foreground/80">
          {first}
        </span>
        {time}
      </button>
      {forceInline && (
        <div className="ml-4 mt-1 rounded px-2 py-1.5 text-foreground/85" style={{ background: `hsl(${hue} 60% 50% / 0.07)` }}>
          {body}
        </div>
      )}
      {showCard && createPortal(
        <div
          ref={cardRef}
          role="dialog"
          aria-label={`Message from ${item.from}`}
          className="ltm-popover fixed z-[120] overflow-y-auto rounded-lg p-3 font-mono text-body leading-[1.7] text-foreground/85"
          style={{ top: pos.top, right: pos.right, width: pos.width, maxHeight: pos.maxHeight, boxShadow: `inset 2px 0 0 hsl(${hue} 55% 50% / 0.6)` }}
        >
          <div className="mb-2 flex items-baseline justify-between gap-2 text-caption">
            <PeerBadge from={item.from} notice={item.notice} />
            {time}
          </div>
          {body}
        </div>,
        document.body,
      )}
    </div>
  )
}
const flashBg = 'bg-warning-vivid/20'

function OpenButton({ rel, opener }: { rel: string; opener: TranscriptFileOpenerBlock }) {
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); opener.open(rel) }}
      className="shrink-0 rounded px-1 text-muted-foreground/60 hover:bg-foreground/[0.06] hover:text-foreground"
      title="Open in Thinking Space"
    >
      open ↗
    </button>
  )
}

interface ToolRowProps {
  tool: TranscriptToolBlock
  id: string
  flash: boolean
  hit: boolean
  query: string
  opener?: TranscriptFileOpenerBlock
  loadSubagent?: (agentId: string) => Promise<ParsedTranscriptBlock>
}

function ToolRow({ tool, id, flash, hit, query, opener, loadSubagent }: ToolRowProps) {
  const [showDiff, setShowDiff] = useState(false)
  const [agent, setAgent] = useState<
    { state: 'closed' } | { state: 'loading' } | { state: 'open'; parsed: ParsedTranscriptBlock } | { state: 'error'; message: string }
  >({ state: 'closed' })
  const multiline = tool.verb === 'run' && tool.target.includes('\n')
  const inline = isInlineTool(tool)
  const rel = opener?.resolve(tool.abs) ?? null
  const canDrill = tool.verb === 'agent' && !!tool.agentId && !!loadSubagent

  const toggleAgent = () => {
    if (!canDrill) return
    if (agent.state === 'open' || agent.state === 'error') { setAgent({ state: 'closed' }); return }
    setAgent({ state: 'loading' })
    loadSubagent!(tool.agentId!)
      .then(parsed => setAgent({ state: 'open', parsed }))
      .catch(err => setAgent({ state: 'error', message: err instanceof Error ? err.message : String(err) }))
  }

  return (
    <div
      id={id}
      data-tx-edit={tool.verb === 'edit' || tool.verb === 'create' ? '' : undefined}
      data-tx-error={tool.isError ? '' : undefined}
      data-tx-hit={hit ? '' : undefined}
      className={cn(
        '-mx-1 rounded px-1 transition-colors duration-700',
        flash && flashBg,
        hit && hitRing,
      )}
    >
      <div className="flex min-w-0 items-baseline">
        <Dot tone={tool.isError ? 'error' : tool.verb === 'agent' ? 'agent' : 'ok'} />
        <div className="min-w-0 flex-1">
          <span className={cn('font-medium', inline ? 'text-foreground/90' : 'text-foreground/75')}>
            {tool.name}
          </span>
          {tool.target && (
            <span className={cn('text-muted-foreground', multiline ? 'whitespace-pre-wrap' : 'break-all')}>
              ({tool.target})
            </span>
          )}
        </div>
        {rel && <OpenButton rel={rel} opener={opener!} />}
      </div>
      {tool.result && (
        <div className="flex min-w-0 pl-4 text-muted-foreground/80">
          <span className="w-6 shrink-0 select-none">⎿</span>
          {tool.diff?.length ? (
            <button
              type="button"
              onClick={() => setShowDiff(s => !s)}
              className="min-w-0 truncate text-left hover:text-foreground"
              title={showDiff ? 'Hide the diff' : 'Show the diff'}
            >
              <DiffCount added={tool.added} removed={tool.removed} />
              <span className="text-muted-foreground/50"> {showDiff ? '▾' : '▸'} diff</span>
            </button>
          ) : canDrill ? (
            <button
              type="button"
              onClick={toggleAgent}
              className="min-w-0 truncate text-left hover:text-foreground"
            >
              {tool.result}
              <span className="text-muted-foreground/50">
                {' '}{agent.state === 'open' ? '▾' : '▸'} {agent.state === 'loading' ? 'loading…' : 'steps'}
              </span>
            </button>
          ) : (
            <span className={cn('min-w-0 truncate', tool.isError && 'text-destructive/80')}>
              {tool.file && (tool.added || tool.removed)
                ? <DiffCount added={tool.added} removed={tool.removed} />
                : tool.result}
            </span>
          )}
        </div>
      )}
      {showDiff && tool.diff && <div className="pl-4"><DiffBlock lines={tool.diff} more={tool.diffMore} /></div>}
      {agent.state === 'error' && (
        <div className="pl-10 text-caption text-destructive/75">Couldn’t read this agent’s transcript — {agent.message}</div>
      )}
      {agent.state === 'open' && (
        <div className="mb-1 ml-2 mt-1.5 border-l border-tone-violet-vivid/30 pl-3">
          {agent.parsed.items.length ? (
            <TranscriptViewBlock
              items={agent.parsed.items}
              summary={agent.parsed.summary}
              idPrefix={`${id}-a`}
              query={query}
              opener={opener}
              nested
            />
          ) : (
            <div className="text-muted-foreground/60">No steps recorded.</div>
          )}
        </div>
      )}
    </div>
  )
}

/** A row in a files list — shared with the chain-wide card. */
export function TranscriptFileRowBlock({
  f,
  onJump,
  opener,
  badge,
}: {
  f: TranscriptFileTouchBlock
  onJump: () => void
  opener?: TranscriptFileOpenerBlock
  /** Leading tag, e.g. the session number in a chain card. */
  badge?: string
}) {
  const rel = opener?.resolve(f.abs) ?? null
  return (
    <div className="group -mx-1 flex min-w-0 items-baseline gap-2 rounded px-1 hover:bg-foreground/[0.05]">
      <button
        type="button"
        onClick={onJump}
        className="flex min-w-0 flex-1 items-baseline gap-2 text-left"
        title={`Jump to the first ${f.change === 'read' ? 'read' : 'change'}`}
      >
        <span
          className={cn(
            'w-3 shrink-0 select-none',
            f.change === 'created' && 'text-success/90',
            f.change === 'edited' && 'text-warning/90',
            f.change === 'read' && 'text-muted-foreground/50',
          )}
        >
          {f.change === 'created' ? 'A' : f.change === 'edited' ? 'M' : '·'}
        </span>
        {badge && <span className="shrink-0 text-muted-foreground/50">{badge}</span>}
        {/* rtl keeps the filename visible when the path truncates */}
        <span className="min-w-0 flex-1 truncate text-foreground/80" style={{ direction: 'rtl', textAlign: 'left' }}>
          <bdi>{f.path}</bdi>
        </span>
        {f.change !== 'read' && f.ops > 1 && (
          <span className="shrink-0 text-muted-foreground/60">×{f.ops}</span>
        )}
        <DiffCount added={f.added} removed={f.removed} />
      </button>
      {rel && <OpenButton rel={rel} opener={opener!} />}
    </div>
  )
}

function FilesSummary({
  summary,
  onJump,
  onNextError,
  errorCursor,
  opener,
}: {
  summary: TranscriptSummaryBlock
  onJump: (itemIndex: number) => void
  onNextError: () => void
  /** 1-based position of the last error jumped to, or 0. */
  errorCursor: number
  opener?: TranscriptFileOpenerBlock
}) {
  const [showReads, setShowReads] = useState(false)
  const changed = summary.files.filter(f => f.change !== 'read')
  const reads = summary.files.filter(f => f.change === 'read')
  const created = changed.filter(f => f.change === 'created').length
  const added = changed.reduce((n, f) => n + f.added, 0)
  const removed = changed.reduce((n, f) => n + f.removed, 0)

  const stats = [
    plural(summary.prompts, 'prompt'),
    plural(summary.toolCalls, 'tool call'),
    summary.commands ? plural(summary.commands, 'command') : null,
  ].filter(Boolean)

  const row = (f: TranscriptFileTouchBlock) => (
    <TranscriptFileRowBlock key={f.path} f={f} onJump={() => onJump(f.firstItem)} opener={opener} />
  )

  return (
    <div className="mb-4 rounded-md border border-border/40 bg-muted/20 px-3 py-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2 text-muted-foreground">
        <span className="select-none text-warning/80">✻</span>
        <span>{stats.join(' · ')}</span>
        {summary.errors > 0 && (
          <button
            type="button"
            onClick={onNextError}
            className="text-destructive/75 underline-offset-2 hover:text-destructive hover:underline"
            title="Step through the failed calls"
          >
            · {errorCursor ? `error ${errorCursor}/${summary.errors}` : plural(summary.errors, 'error')} ↓
          </button>
        )}
        <UsageLabel usage={summary.usage} className="ml-auto" />
      </div>
      {changed.length > 0 && (
        <div className="mt-2">
          {/* With one file the row already says all of this. */}
          {changed.length > 1 && (
            <div className="mb-1 flex items-baseline gap-2 text-caption text-muted-foreground/80">
              <span>
                {created ? `${created} created` : ''}
                {created && changed.length - created ? ' · ' : ''}
                {changed.length - created ? `${changed.length - created} edited` : ''}
              </span>
              <DiffCount added={added} removed={removed} />
            </div>
          )}
          {changed.map(row)}
        </div>
      )}
      {reads.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setShowReads(s => !s)}
            className="text-muted-foreground/80 hover:text-foreground"
          >
            {showReads ? '▾' : '▸'} read {plural(reads.length, 'file')}
          </button>
          {showReads && <div className="mt-1">{reads.map(row)}</div>}
        </div>
      )}
      {changed.length === 0 && reads.length === 0 && (
        <div className="mt-1 text-muted-foreground/60">No files touched.</div>
      )}
    </div>
  )
}

/** Reads, commands and searches in a row as one line, until it is opened or holds what the search found. */
function ToolFold({ tools, id, open, hit, onOpen, toolRow }: {
  tools: TranscriptToolEntry[]
  id: string
  open: boolean
  hit: boolean
  onOpen: (open: boolean) => void
  toolRow: (entry: TranscriptToolEntry) => ReactNode
}) {
  const foldError = tools.some(t => t.tool.isError)
  if (open || hit) {
    return (
      <div className="space-y-1">
        {!hit && (
          <button
            type="button"
            onClick={() => onOpen(false)}
            className="text-caption text-muted-foreground/60 hover:text-foreground"
          >
            ▾ collapse
          </button>
        )}
        {tools.map(toolRow)}
      </div>
    )
  }
  const errors = tools.filter(t => t.tool.isError).length
  return (
    <button
      id={id}
      data-tx-error={foldError ? '' : undefined}
      type="button"
      onClick={() => onOpen(true)}
      className="group flex w-full min-w-0 text-left"
    >
      <Dot tone={errors ? 'error' : 'muted'} />
      <span className="min-w-0 flex-1 text-muted-foreground/80 group-hover:text-foreground">
        {toolFoldLabel(tools.map(t => t.tool))}
        {errors ? <span className="text-destructive/70"> · {plural(errors, 'error')}</span> : null}
        <span className="text-muted-foreground/40"> (expand)</span>
      </span>
    </button>
  )
}

interface TranscriptViewBlockProps {
  items: TranscriptItemBlock[]
  summary: TranscriptSummaryBlock
  /** Prefix for element ids, so several sessions can share one scroll pane. */
  idPrefix: string
  /** Lower-cased search query; matching rows are marked and folds open. */
  query?: string
  opener?: TranscriptFileOpenerBlock
  loadSubagent?: (agentId: string) => Promise<ParsedTranscriptBlock>
  /** A subagent's steps inside its parent: no summary card, no prompt marks
   *  (j/k and the rail are for the conversation, not the agent's brief). */
  nested?: boolean
  /** The session is an agent's: messages from other sessions are its
   *  instructions and read as prompts. Otherwise they fold to one line. */
  agentSession?: boolean
}

export default function TranscriptViewBlock({
  items, summary, idPrefix, query = '', opener, loadSubagent, nested = false, agentSession = false,
}: TranscriptViewBlockProps) {
  const [openPeer, setOpenPeer] = useState<number | null>(null)
  const rows = useMemo(() => buildTranscriptRows(items), [items])
  const { open, setFoldOpen, flash, errorCursor, itemId, jump, nextError } = useTranscriptJumpBlock(items, rows, idPrefix)

  const hits = useMemo(() => {
    const set = new Set<number>()
    if (!query) return set
    items.forEach((item, i) => { if (transcriptItemText(item).toLowerCase().includes(query)) set.add(i) })
    return set
  }, [items, query])

  return (
    <div className="font-mono text-body leading-[1.7] text-foreground/85">
      {!nested && (
        <FilesSummary
          summary={summary}
          onJump={jump}
          onNextError={nextError}
          errorCursor={errorCursor}
          opener={opener}
        />
      )}
      <div className={nested ? 'space-y-2' : 'space-y-3'}>
        {rows.map(row => {
          if (row.kind === 'gap') {
            return (
              <div key={row.key} className="flex items-center gap-2 py-1 text-caption text-muted-foreground/60">
                <span className="h-px flex-1 bg-border/40" />
                <span>{fmtGap(row.ms)}</span>
                <span className="h-px flex-1 bg-border/40" />
              </div>
            )
          }
          const toolRow = ({ index, tool }: TranscriptToolEntry) => (
            <ToolRow
              key={tool.id + index}
              tool={tool}
              id={itemId(index)}
              flash={flash === index}
              hit={hits.has(index)}
              query={query}
              opener={opener}
              loadSubagent={loadSubagent}
            />
          )
          if (row.kind === 'tool') return toolRow(row.entry)
          if (row.kind === 'fold') {
            return (
              <ToolFold
                key={`f-${row.start}`}
                tools={row.tools}
                id={itemId(row.start)}
                open={open.has(row.start)}
                hit={row.tools.some(t => hits.has(t.index))}
                onOpen={shown => setFoldOpen(row.start, shown)}
                toolRow={toolRow}
              />
            )
          }

          const { item, index } = row
          const hit = hits.has(index)
          if (item.kind === 'peer') {
            return (
              <PeerRow
                key={index}
                item={item}
                id={itemId(index)}
                hit={hit}
                asPrompt={agentSession}
                open={openPeer === index}
                onToggle={() => setOpenPeer(o => (o === index ? null : index))}
                nested={nested}
              />
            )
          }
          return <TranscriptItemRowBlock key={index} item={item} id={itemId(index)} hit={hit} query={query} nested={nested} />
        })}
      </div>
    </div>
  )
}
