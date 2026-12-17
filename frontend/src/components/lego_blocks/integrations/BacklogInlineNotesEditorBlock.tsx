import { useEffect, useRef } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import InlineEditorBlock, { preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import TagChipListBlock from '@/components/lego_blocks/units/TagChipListBlock'
import type { NodeRecord } from '@/services/lego_blocks/integrations/dbBlock'
import { normalizeTagListBlock } from '@/services/lego_blocks/units/tagBlock'
import type { YAMLCommentEntry } from '@/services/lego_blocks/units/yamlNoteBlock'

interface BacklogInlineNotesEditorBlockProps {
  node: NodeRecord
  depthPadding: number
  isOpen: boolean
  readOnly: boolean
  allowInReadOnly?: boolean
  canEditNotes: boolean
  descriptionDraft: string
  commentsDraft: YAMLCommentEntry[]
  commentDraft: string
  saving: boolean
  dirty: boolean
  lookupTagColor: (node: NodeRecord, tag: string) => string | undefined
  onDescriptionDraftChange: (nextDescription: string) => void
  onCommentDraftChange: (nextComment: string) => void
  onAddComment: () => void
  onRemoveComment: (index: number) => void
}

export function BacklogInlineNotesEditorBlock({
  node,
  depthPadding,
  isOpen,
  readOnly,
  allowInReadOnly = false,
  canEditNotes,
  descriptionDraft,
  commentsDraft,
  commentDraft,
  saving,
  dirty,
  lookupTagColor,
  onDescriptionDraftChange,
  onCommentDraftChange,
  onAddComment,
  onRemoveComment,
}: BacklogInlineNotesEditorBlockProps) {
  const descriptionRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  if ((readOnly && !allowInReadOnly) || !canEditNotes || !isOpen) return null
  const inlineTags = normalizeTagListBlock(node.tags ?? [])

  return (
    <div
      className="border-t border-border/60 bg-muted/25 px-3 py-2.5"
      style={{ paddingLeft: `${depthPadding}px` }}
      onClick={(event) => { event.preventDefault(); event.stopPropagation() }}
    >
      <div className="space-y-2">
        <div className="space-y-1">
          <label className="text-caption font-medium text-muted-foreground">Tags</label>
          <TagChipListBlock
            tags={inlineTags}
            variant="solid"
            getTagColor={(tag) => lookupTagColor(node, tag)}
            emptyMessage="No tags yet."
            emptyClassName="text-caption"
            keyPrefix={`${node.uuid}-inline-tag`}
          />
        </div>

        <div className="space-y-1">
          <label className="text-caption font-medium text-muted-foreground">Description</label>
          <div
            onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); descriptionRef.current?.focus() } }}
            className="min-h-[72px] w-full cursor-text rounded-md border border-input bg-background px-2 py-1.5 text-xs focus-within:outline-none focus-within:ring-2 focus-within:ring-ring"
          >
            <InlineEditorBlock
              ref={descriptionRef}
              value={descriptionDraft}
              onChange={onDescriptionDraftChange}
              multiline
              submitOn="mod-enter"
              placeholder="Add description..."
              ariaLabel="Description"
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-caption font-medium text-muted-foreground">Comments</div>
          {commentsDraft.length > 0 ? (
            <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
              {commentsDraft.map((comment, index) => (
                <div key={`${comment.text}-${comment.added_at ?? index}`} className="flex items-start justify-between gap-2 rounded-md border border-border/60 bg-background/70 px-2 py-1 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-foreground">{comment.text}</div>
                    <div className="text-micro text-muted-foreground">
                      {comment.added_by ?? 'unknown'} · {comment.added_at ? new Date(comment.added_at).toLocaleString() : 'time unknown'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveComment(index)}
                    className="rounded px-1 py-0.5 text-micro text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    remove
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-caption text-muted-foreground">No comments yet.</div>
          )}

          <div className="flex items-center gap-2">
            <InlineEditorBlock
              value={commentDraft}
              onChange={onCommentDraftChange}
              onCommit={() => onAddComment()}
              placeholder="Add a comment..."
              ariaLabel="Add a comment"
              className="flex h-7 min-w-0 flex-1 items-center overflow-hidden rounded-md border border-input bg-background px-2 text-xs focus-within:ring-2 focus-within:ring-ring"
            />
            <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onAddComment}>
              Add
            </Button>
          </div>

          <div className="text-caption text-muted-foreground">
            {saving ? 'Auto-saving...' : (dirty ? 'Unsaved changes' : 'Auto-save on')}
          </div>
        </div>
      </div>
    </div>
  )
}
