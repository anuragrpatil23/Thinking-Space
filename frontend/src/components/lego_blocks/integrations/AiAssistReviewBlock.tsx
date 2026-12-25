import { useEffect, useState } from 'react'
import type { RunAiAssistResult } from '@/services/orchestrators/aiAssistOrch'
import { BannerBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import TextDiffTableBlock from '@/components/lego_blocks/integrations/TextDiffTableBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { TextAreaFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'

interface AiAssistReviewBlockProps {
  suggestion: RunAiAssistResult
  /** The text was changed after the AI was asked: the suggestion is for the text before, and would put it back. */
  isOutdated?: boolean
  onApply: (nextContent: string) => void
  onDiscard: () => void
  onStartInlineApply?: (suggestedContent: string) => void
}

export default function AiAssistReviewBlock({ suggestion, isOutdated = false, onApply, onDiscard, onStartInlineApply }: AiAssistReviewBlockProps) {
  const [editMode, setEditMode] = useState(false)
  const [editedContent, setEditedContent] = useState(suggestion.suggestedContent)

  useEffect(() => {
    setEditMode(false)
    setEditedContent(suggestion.suggestedContent)
  }, [suggestion])

  return (
    <div className="space-y-2">
      <div className="text-label leading-4 text-muted-foreground">
        {[suggestion.provider, suggestion.model].filter(Boolean).join(' • ')}
        {suggestion.latency_ms != null && ` • ${suggestion.latency_ms} ms`}
        {suggestion.total_tokens != null && ` • tokens ${suggestion.total_tokens}`}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          onClick={() => setEditMode((prev) => !prev)}
          onPointerEnter={preloadInlineEditorBlock}
          variant="outline"
        >
          {editMode ? 'Done editing' : 'Edit'}
        </Button>
        {editMode && (
          <span className="text-label leading-4 text-muted-foreground">Editing suggestion block (diff updates live)</span>
        )}
        {!editMode && !isOutdated && onStartInlineApply && (
          <Button
            type="button"
            onClick={() => onStartInlineApply(editedContent)}
            variant="outline"
          >
            Inline apply in editor
          </Button>
        )}
      </div>

      {editMode && (
        <TextAreaFieldBlock label="Edited suggestion" value={editedContent} onChange={setEditedContent} rows={8} maxRows={20} />
      )}

      <TextDiffTableBlock
        originalContent={suggestion.originalContent}
        suggestedContent={editedContent}
        maxRows={4000}
        includeUnchanged
      />

      {isOutdated && (
        <BannerBlock tone="warn" title="You changed the text while the AI was working">
          Applying this would undo what you typed. Copy what you need from it, or ask again.
        </BannerBlock>
      )}

      <div className="flex items-center gap-2">
        {!isOutdated && <Button type="button" onClick={() => onApply(editedContent)}>Apply suggestion</Button>}
        <Button type="button" variant="outline" onClick={onDiscard}>Discard</Button>
      </div>
    </div>
  )
}
