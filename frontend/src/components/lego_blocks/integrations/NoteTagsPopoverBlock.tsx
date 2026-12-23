import { useEffect, useMemo, useRef, useState } from 'react'
import {
  normalizeTagListBlock,
  splitTagInputBlock,
} from '@/services/lego_blocks/units/tagBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import TagLabelBlock from '@/components/lego_blocks/units/TagLabelBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

// Tagging is typing, so this is a small popover under its trigger rather than
// the full-surface room the mood picker gets. Deliberately not
// `TagManagerBlock`: that one manages per-tag colours for organizer nodes and
// carries a colour picker per chip, which is a different job from "add a word
// to this note before I keep writing".

export interface NoteTagsPopoverBlockProps {
  tags: string[]
  onChange: (next: string[]) => void
  /** Tags seen elsewhere in the vault, for suggestions. Optional — the input
   *  works standalone, suggestions just make it faster. */
  suggestions?: string[]
  onClose: () => void
}

export default function NoteTagsPopoverBlock({
  tags,
  onChange,
  suggestions = [],
  onClose,
}: NoteTagsPopoverBlockProps) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  // Focus on open — the popover exists because you already decided to tag.
  useEffect(() => { inputRef.current?.focus() }, [])

  const matches = useMemo(() => {
    const query = draft.trim().toLowerCase()
    return suggestions
      .filter(tag => !tags.includes(tag))
      .filter(tag => (query ? tag.toLowerCase().includes(query) : true))
      .slice(0, 8)
  }, [draft, suggestions, tags])

  const commit = (raw: string) => {
    // `splitTagInputBlock` handles comma-separated paste in one go.
    const next = normalizeTagListBlock([...tags, ...splitTagInputBlock(raw)])
    if (next.length !== tags.length) onChange(next)
    setDraft('')
  }

  const removeTag = (tag: string) => onChange(tags.filter(entry => entry !== tag))

  return (
    <div className="w-[min(22rem,calc(100vw-2rem))] p-3">
      <div className="flex min-h-6 flex-wrap items-center gap-1.5">
        {tags.length === 0 && (
          <StateLineBlock kind="empty" inline>No tags yet.</StateLineBlock>
        )}
        {tags.map((tag) => (
          <TagLabelBlock key={tag} tag={tag} onRemove={() => removeTag(tag)} className="ltm-tag-pop" />
        ))}
      </div>

      <InputBlock
        ref={inputRef}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit(draft)
            return
          }
          // Backspace on an empty input removes the last chip — the standard
          // token-field gesture, and the reason there is no visible delete
          // affordance until you hover.
          if (event.key === 'Backspace' && draft === '' && tags.length > 0) {
            event.preventDefault()
            removeTag(tags[tags.length - 1])
            return
          }
          if (event.key === 'Escape') { event.preventDefault(); onClose() }
        }}
        placeholder="Add a tag, Enter to commit…"
        aria-label="Add a tag"
        className="mt-2.5 h-8 w-full px-2.5 text-body"
      />

      {matches.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {matches.map((tag) => (
            <ChipBlock key={tag} size="sm" onClick={() => commit(tag)}>{tag}</ChipBlock>
          ))}
        </div>
      )}
    </div>
  )
}
