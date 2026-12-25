import { useEffect, useRef, useState } from 'react'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import type { TableBlockPlaceBlock } from '@/components/lego_blocks/units/ui/DataTableSelectionBlock'
import { cn } from '@/lib/utils'

/** No narrower than this: a day or a name can be read while it is typed. */
const NARROWEST = 120

/**
 * The field over the cell being changed: one border, the field's own (the
 * selection's is put away meanwhile). It lies over the table and not in the
 * cell, so no row is drawn again. Enter and leaving it keep, Escape does not.
 */
export function DataTableEditorBlock({ place, name, words, isTyped, isRight, onEnd, onNext }: {
  place: TableBlockPlaceBlock
  /** The column's name. */
  name: string
  words: string
  /** Opened by typing: the caret goes after what was typed. */
  isTyped: boolean
  isRight: boolean
  /** The words to keep; `null` for none. */
  onEnd: (words: string | null) => void
  /** Tab: on to the next cell, or back. */
  onNext: (step: 1 | -1) => void
}) {
  const field = useRef<HTMLInputElement>(null)
  const isDone = useRef(false)
  const latestEnd = useRef(onEnd)
  latestEnd.current = onEnd
  useEffect(() => {
    const input = field.current!
    input.focus({ preventScroll: true })
    if (!isTyped) input.select()
    // Taken away with words in it (the page left by a shortcut, its row gone from sight): a browser
    // tells of no blur then, and they are kept as if it had been left.
    return () => {
      // Still standing: React's strict mode only tries the clean-up. Opened by typing, `words` is new itself.
      if (isDone.current || input.isConnected || (input.value === words && !isTyped)) return
      isDone.current = true
      latestEnd.current(input.value)
    }
  // Once, when it opens.
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const end = (keep: boolean) => {
    if (isDone.current) return
    isDone.current = true
    onEnd(keep ? field.current!.value : null)
  }
  const { left, width } = place.pinned ?? place
  const wide = Math.max(width, NARROWEST)
  const input = (
    <input
      ref={field}
      aria-label={name}
      defaultValue={words}
      autoComplete="off"
      spellCheck={false}
      onBlur={() => end(true)}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter') { event.preventDefault(); end(true) }
        else if (event.key === 'Escape') { event.preventDefault(); end(false) }
        else if (event.key === 'Tab') { event.preventDefault(); end(true); onNext(event.shiftKey ? -1 : 1) }
      }}
      className={cn('ltm-table-editor absolute left-0 top-0 z-[2] bg-card px-3 text-body text-foreground', isRight && 'text-right tabular-nums')}
      // At the right edge of its cell when it is wider: figures stand there.
      style={{ transform: `translate(${isRight ? Math.max(0, left + width - wide) : left}px, ${place.top}px)`, width: wide, height: place.height }}
    />
  )
  return place.pinned ? <div className="sticky left-0 z-[5] h-0 w-0">{input}</div> : input
}

/** The values a cell can take, in a menu at the cell. */
export function DataTableChoicesBlock({ at, choices, now, label, canBeEmpty, onEnd }: {
  at: { x: number; y: number }
  choices: readonly string[]
  now: string
  label: (choice: string) => string
  canBeEmpty: boolean
  onEnd: (choice: string | null) => void
}) {
  // One place for as long as it is open, whatever is drawn meanwhile.
  const [position] = useState(at)
  return (
    <ContextMenuBlock
      position={position}
      onClose={() => onEnd(null)}
      entries={[
        ...choices.map(choice => ({ key: `choice:${choice}`, label: label(choice), checked: choice === now, onClick: () => onEnd(choice) })),
        ...(canBeEmpty ? [{ key: 'line', kind: 'separator' as const }, { key: 'empty', label: 'Leave empty', checked: now === '', onClick: () => onEnd('') }] : []),
      ]}
    />
  )
}
