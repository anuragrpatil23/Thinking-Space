import { Plus } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { memo, useEffect, useRef, type Ref } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import InlineEditorBlock, { preloadInlineEditorBlock, type InlineEditorBlockHandle } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import type { NodeType } from '@/services/lego_blocks/units/yamlNoteBlock'
import { nodeTypeLabel } from '@/components/lego_blocks/units/BacklogListDomainBlock'

interface BacklogInlineCreateBlockProps {
  allowedTypes: NodeType[]
  selectedType: NodeType
  titleDraft: string
  descriptionDraft: string
  commentDraft: string
  busy: boolean
  placeholder: string
  titleInputRef?: Ref<HTMLInputElement>
  onTypeChange: (nextType: NodeType) => void
  onTitleChange: (nextTitle: string) => void
  onDescriptionChange: (nextDescription: string) => void
  onCommentChange: (nextComment: string) => void
  onSubmit: () => void
}

export const BacklogInlineCreateBlock = memo(function BacklogInlineCreateBlock({
  allowedTypes,
  selectedType,
  titleDraft,
  descriptionDraft,
  commentDraft,
  busy,
  placeholder,
  titleInputRef,
  onTypeChange,
  onTitleChange,
  onDescriptionChange,
  onCommentChange,
  onSubmit,
}: BacklogInlineCreateBlockProps) {
  const selectedTypeLabel = nodeTypeLabel(selectedType)
  const descriptionRef = useRef<InlineEditorBlockHandle | null>(null)
  const commentRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])

  return (
    <div className="ltm-backlog-inline-create space-y-2 border-t border-border/70 bg-background px-3 py-2">
      <div className="ltm-backlog-inline-create-top-row flex items-center gap-2">
        <select
          value={selectedType}
          onChange={event => onTypeChange(event.target.value as NodeType)}
          className="ltm-backlog-inline-create-field h-7 shrink-0 rounded-md border border-input bg-background px-2 text-caption text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {allowedTypes.map(type => (
            <option key={`inline-create-${type}`} value={type}>
              {nodeTypeLabel(type)}
            </option>
          ))}
        </select>
        <input
          ref={titleInputRef}
          value={titleDraft}
          onChange={event => onTitleChange(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            onSubmit()
          }}
          placeholder={`${placeholder} (${selectedTypeLabel})`}
          className="ltm-backlog-inline-create-field ltm-backlog-inline-create-title h-7 flex-1 rounded-md border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="ltm-backlog-inline-create-submit h-7 px-2 text-xs"
          disabled={busy}
          onClick={onSubmit}
        >
          {busy ? <APP_ICONS.loading className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
        </Button>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        <div
          onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); descriptionRef.current?.focus() } }}
          className="ltm-backlog-inline-create-field min-h-[64px] w-full cursor-text rounded-md border border-input bg-background px-2 py-1.5 text-xs leading-snug focus-within:outline-none focus-within:ring-2 focus-within:ring-ring"
        >
          <InlineEditorBlock
            ref={descriptionRef}
            value={descriptionDraft}
            onChange={onDescriptionChange}
            multiline
            submitOn="mod-enter"
            placeholder="Description (optional)"
            ariaLabel="Description (optional)"
          />
        </div>
        <div
          onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); commentRef.current?.focus() } }}
          className="ltm-backlog-inline-create-field min-h-[64px] w-full cursor-text rounded-md border border-input bg-background px-2 py-1.5 text-xs leading-snug focus-within:outline-none focus-within:ring-2 focus-within:ring-ring"
        >
          <InlineEditorBlock
            ref={commentRef}
            value={commentDraft}
            onChange={onCommentChange}
            multiline
            submitOn="mod-enter"
            placeholder="Comment (optional)"
            ariaLabel="Comment (optional)"
          />
        </div>
      </div>
    </div>
  )
})
