import { useEffect, useState } from 'react'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { addFeedNoteOrch } from '@/services/orchestrators/feedNotesOrch'
import { FeedNoteKindBadgeBlock, FeedNoteLineBlock } from '@/components/lego_blocks/units/FeedNoteLineBlock'
import type { FeedNoteKindBlock } from '@/services/lego_blocks/units/feedNoteBlock'
import { useFeedNotesBlock } from '@/components/lego_blocks/hooks/shared/useFeedNotesBlock'
import { InlineEditorBlock, preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'

type TypedKindBlock = Exclude<FeedNoteKindBlock, 'tagged'>

const PLACEHOLDER_BLOCK: Record<TypedKindBlock, string> = {
  question: 'A question to come back to…',
  comment: 'A comment on this…',
}

/**
 * Questions and comments while reading, without leaving the article: Q or C
 * opens one line under the AI's points, Enter saves it and reading goes on.
 * Leaving the line with text in it saves it too; only Escape throws it away.
 * The article's notes are listed here as well.
 */
export function FeedNoteCaptureBlock({ item, feedTitle }: { item: RssFeedItemBlock; feedTitle: string }) {
  const all = useFeedNotesBlock()
  const notes = all.filter(n => n.itemId === item.id && n.kind !== 'tagged')
  const [kind, setKind] = useState<TypedKindBlock | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Another article: close the line (anything typed was saved on blur)
  useEffect(() => { setKind(null); setText(''); setError(null) }, [item.id])

  useEffect(() => { preloadInlineEditorBlock() }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.isContentEditable || (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return
      const key = event.key.toLowerCase()
      if (key !== 'q' && key !== 'c') return
      event.preventDefault()
      setKind(key === 'q' ? 'question' : 'comment')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown) }
  }, [])

  const save = (close: boolean, typed: string = text) => {
    const value = typed.trim()
    if (value && kind) {
      addFeedNoteOrch({ kind, text: value, item, feedTitle }).then(() => setError(null), (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
    }
    setText('')
    if (close) setKind(null)
  }

  if (!kind && notes.length === 0) return null

  return (
    <div className="shrink-0 border-b border-border/50 px-4 py-2 text-body">
      {notes.map(note => (
        <FeedNoteLineBlock key={note.id} note={note} className="py-0.5 text-foreground/80" />
      ))}
      {kind && (
        <div className="flex items-center gap-2 py-1">
          <FeedNoteKindBadgeBlock kind={kind} />
          {/* Tab switches question/comment; the editor itself leaves Tab alone */}
          <div
            className="flex min-w-0 flex-1"
            onKeyDown={(event) => {
              if (event.key === 'Tab') { event.preventDefault(); setKind(kind === 'question' ? 'comment' : 'question') }
            }}
          >
            <InlineEditorBlock
              autoFocus
              value={text}
              onChange={setText}
              onCommit={(value) => save(false, value)}
              onCancel={() => { setText(''); setKind(null) }}
              onBlur={(value) => save(true, value)}
              placeholder={PLACEHOLDER_BLOCK[kind]}
              markdown={false}
              ariaLabel={PLACEHOLDER_BLOCK[kind]}
              className="min-w-0 flex-1 overflow-hidden"
            />
          </div>
          <span className="shrink-0 text-caption text-muted-foreground/70">Enter saves · Tab switches · Esc</span>
        </div>
      )}
      {error && <p className="text-caption text-destructive">{error}</p>}
    </div>
  )
}
