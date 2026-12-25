import { useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import TranscriptStatusPillBlock from '@/components/lego_blocks/units/TranscriptStatusPillBlock'
import TranscriptViewBlock, { type TranscriptFileOpenerBlock } from '@/components/lego_blocks/units/TranscriptViewBlock'
import { formatSessionWhenBlock, TRANSCRIPT_STATUS_BLOCK } from '@/components/lego_blocks/units/transcriptSessionStatusBlock'
import { BannerBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { getSubagentTranscriptBlock, type ChainSessionTranscriptBlock } from '@/services/lego_blocks/integrations/getChainTranscriptBlock'

interface HtmlNode { type: string; value?: string; properties?: Record<string, unknown>; children?: HtmlNode[] }

function textOf(node: HtmlNode): string {
  return node.value ?? (node.children ?? []).map(textOf).join('')
}

/** Marks each paragraph, list or heading of a plain-text talk that holds the
 *  searched words, as the rows of a structured one are marked. */
function markHits({ query }: { query: string }) {
  return (tree: HtmlNode) => {
    if (!query) return
    for (const node of tree.children ?? []) {
      if (node.type === 'element' && textOf(node).toLowerCase().includes(query)) {
        node.properties = { ...node.properties, 'data-tx-hit': '' }
      }
    }
  }
}

/** One session's body: its transcript, or an account of why there isn't one.
 *  The unreadable case is deliberately a full card with the path on it — that
 *  is the difference between "this is missing" and a line you scroll past. */
function SessionBody({
  part, query, opener,
}: { part: ChainSessionTranscriptBlock; query: string; opener: TranscriptFileOpenerBlock }) {
  const loadSubagent = useCallback(
    (agentId: string) => getSubagentTranscriptBlock(part.session, agentId),
    [part.session],
  )
  if (part.status === 'ok' && part.items && part.summary) {
    return (
      <TranscriptViewBlock
        items={part.items}
        summary={part.summary}
        idPrefix={`tx-${part.index}`}
        query={query}
        opener={opener}
        loadSubagent={part.session.path.startsWith('native/claude/') ? loadSubagent : undefined}
        agentSession={part.session.actor === 'agent'}
      />
    )
  }
  if (part.status === 'ok') {
    return (
      <article className="prose prose-sm dark:prose-invert max-w-none" style={{ overflowWrap: 'anywhere' }}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[markHits, { query }]]}>{part.markdown}</ReactMarkdown>
      </article>
    )
  }
  const meta = TRANSCRIPT_STATUS_BLOCK[part.status]
  return (
    <BannerBlock
      tone={meta.tone === 'bad' ? 'bad' : meta.tone === 'warning' ? 'warn' : 'info'}
      title={part.status === 'reconstructed' ? 'No transcript for this session' : 'Transcript unavailable'}
    >
      <p>{part.note}</p>
      <code className="mt-1.5 block break-all text-caption">{part.session.path}</code>
    </BannerBlock>
  )
}

/** One session of a chain: what it was, and what was said. */
export default function TranscriptSessionBlock({ part, query, opener }: {
  part: ChainSessionTranscriptBlock
  query: string
  opener: TranscriptFileOpenerBlock
}) {
  return (
    <section className="mb-8 last:mb-0">
      <header className="mb-3 border-b border-border/40 pb-2">
        <div className="flex items-center gap-2">
          <span className="text-caption tabular-nums text-muted-foreground">
            Session {part.index}
          </span>
          <TranscriptStatusPillBlock status={part.status} />
        </div>
        <div className="mt-0.5 text-reading leading-5 font-medium text-foreground">
          {part.session.topic || '(no topic)'}
        </div>
        <div className="mt-0.5 text-caption text-muted-foreground">
          {formatSessionWhenBlock(part.session)}
          {' · '}
          {formatTabCountBlock(part.session.userMsgCount, 'message')}
          {part.session.model ? ` · ${part.session.model}` : ''}
        </div>
      </header>
      <SessionBody part={part} query={query} opener={opener} />
    </section>
  )
}
