import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { SearchFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { findByNameBlock } from '@/services/lego_blocks/units/findByNameBlock'
import { cn } from '@/lib/utils'

export interface PickOptionBlock {
  value: string
  label: string
  /** A quiet second line: where it sits, what tells it from another of the same name. Typing finds it too. */
  detail?: string
  /** A small mark or icon before the label. */
  leading?: ReactNode
}

/**
 * Choose one out of many by typing part of its name: where to move a thing,
 * which project. A handful of fixed choices in a form is a SelectFieldBlock.
 */
export function PickDialogBlock({
  title,
  description,
  options,
  onPick,
  onClose,
  placeholder = 'Find by name',
  emptyText = 'Nothing has that name.',
}: {
  title: string
  description?: ReactNode
  options: PickOptionBlock[]
  onPick: (value: string) => void
  onClose: () => void
  placeholder?: string
  emptyText?: string
}) {
  const [typed, setTyped] = useState('')
  const [at, setAt] = useState(0)
  const list = useRef<HTMLDivElement | null>(null)
  const listId = useId()
  const found = findByNameBlock(options, typed, option => `${option.label} ${option.detail ?? ''}`)
  // The list can get shorter under the marked row, by typing or by its data changing.
  const marked = Math.min(at, found.length - 1)

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [marked])

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step !== 0 && found.length > 0) {
      event.preventDefault()
      setAt((marked + step + found.length) % found.length)
    }
  }

  return (
    <DialogBlock
      title={title}
      description={description}
      width={520}
      onClose={onClose}
      onSubmit={() => { if (found[marked]) onPick(found[marked].value) }}
      footer={<Button type="button" variant="outline" onClick={onClose}>Cancel</Button>}
    >
      <div className="flex min-h-0 flex-col gap-2" onKeyDown={onKeyDown}>
        <SearchFieldBlock value={typed} onChange={(next) => { setTyped(next); setAt(0) }} placeholder={placeholder} className="max-w-none" autoFocus list={{ id: listId, markedId: found[marked] && `${listId}-${marked}` }} />
        <div ref={list} id={listId} role="listbox" aria-label={title} className="-mx-1 h-72 overflow-y-auto overscroll-contain px-1">
          {found.map((option, index) => (
            <button
              key={option.value}
              id={`${listId}-${index}`}
              type="button"
              role="option"
              aria-selected={index === marked}
              tabIndex={-1}
              onMouseMove={() => { if (index !== marked) setAt(index) }}
              onClick={() => onPick(option.value)}
              className={cn('flex w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left', index === marked && 'bg-accent')}
            >
              {option.leading}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body text-foreground">{option.label}</span>
                {option.detail && <span className="block truncate text-caption text-muted-foreground">{option.detail}</span>}
              </span>
            </button>
          ))}
          {found.length === 0 && <p className="px-2.5 py-2 text-body text-muted-foreground">{emptyText}</p>}
        </div>
      </div>
    </DialogBlock>
  )
}
