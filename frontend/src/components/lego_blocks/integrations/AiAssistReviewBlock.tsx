import { useEffect, useState } from 'react'
import type { RunAiAssistResult } from '@/services/orchestrators/aiAssistOrch'
import TextDiffTableBlock from '@/components/lego_blocks/integrations/TextDiffTableBlock'
import { preloadInlineEditorBlock } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { TextAreaFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'

interface AiAssistReviewBlockProps {
  suggestion: RunAiAssistResult
  onApply: (nextContent: string) => void
  onDiscard: () => void
  onStartInlineApply?: (suggestedContent: string) => void
}

export default function AiAssistReviewBlock({ suggestion, onApply, onDiscard, onStartInlineApply }: AiAssistReviewBlockProps) {
  const [editMode, setEditMode] = useState(false)
  const [editedContent, setEditedContent] = useState(suggestion.suggestedContent)

  useEffect(() => {
    setEditMode(false)
    setEditedContent(suggestion.suggestedContent)
  }, [suggestion])

  return (
    <div className="space-y-2">
      <div className="text-xs text-muted-foreground">
        {[suggestion.provider, suggestion.model].filter(Boolean).join(' • ')}
        {suggestion.latency_ms != null && ` • ${suggestion.latency_ms} ms`}
        {suggestion.total_tokens != null && ` • tokens ${suggestion.total_tokens}`}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setEditMode((prev) => !prev)}
          onPointerEnter={preloadInlineEditorBlock}
          className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs text-foreground hover:bg-muted"
        >
          {editMode ? 'Done editing' : 'Edit'}
        </button>
        {editMode && (
          <span className="text-xs text-muted-foreground">Editing suggestion block (diff updates live)</span>
        )}
        {!editMode && onStartInlineApply && (
          <button
            type="button"
            onClick={() => onStartInlineApply(editedContent)}
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-xs text-foreground hover:bg-muted"
          >
            Inline apply in editor
          </button>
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

      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={() => onApply(editedContent)}>Apply suggestion</Button>
        <Button type="button" size="sm" variant="outline" onClick={onDiscard}>Discard</Button>
      </div>
    </div>
  )
}
