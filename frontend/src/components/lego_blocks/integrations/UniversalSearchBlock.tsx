import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useUniversalSearchBlock } from '@/components/lego_blocks/hooks/shared/useUniversalSearchBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { cn } from '@/lib/utils'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'

type ItemState = {
  highlighted: boolean
  selected: boolean
}

type ItemClassName<T> = string | ((item: T, state: ItemState) => string)

export interface UniversalSearchBlockProps<T> {
  items: T[]
  query: string
  onQueryChange: (value: string) => void
  onSelect: (item: T) => void
  getItemKey: (item: T) => string
  getItemLabel: (item: T) => string
  getItemDescription?: (item: T) => string | undefined
  getItemSearchCandidates?: (item: T) => string[]
  /** Optional additive rank boost (e.g. recency) — see rankFuzzyItemsBlock. */
  getItemRankBoost?: (item: T) => number
  /** `items` are already ranked for `query`; show them in order. */
  preRanked?: boolean
  placeholder?: string
  limit?: number
  selectedItemKey?: string | null
  emptyMessage?: string
  showDropdown?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  dismissOnOutsideClick?: boolean
  closeOnSelect?: boolean
  showEmptyStateWhenOpen?: boolean
  allowCustomValue?: boolean
  onSelectCustomValue?: (value: string) => void
  onEscapeKeyDown?: () => void
  inputRef?: Ref<HTMLInputElement>
  disabled?: boolean
  className?: string
  /** Beside the field, on its line: a full-screen search's Cancel. */
  fieldEnd?: ReactNode
  inputWrapperClassName?: string
  inputClassName?: string
  dropdownClassName?: string
  listClassName?: string
  emptyClassName?: string
  itemClassName?: ItemClassName<T>
  renderItem?: (item: T, state: ItemState) => ReactNode
}

function resolveItemClassName<T>(item: T, state: ItemState, className: ItemClassName<T> | undefined): string {
  if (!className) return ''
  if (typeof className === 'function') return className(item, state)
  return className
}

/** The field, with its magnifier. */
function SearchField({ end, inputRef, query, placeholder, disabled, inputWrapperClassName, inputClassName, combobox, onType, onFocus, onKeyDown }: Pick<UniversalSearchBlockProps<never>, 'inputRef' | 'query' | 'placeholder' | 'disabled' | 'inputWrapperClassName' | 'inputClassName'> & {
  /** Beside it, on its line. */
  end?: ReactNode
  /** What a screen reader is told of the list under it. */
  combobox: InputHTMLAttributes<HTMLInputElement> | false
  onType: (value: string) => void
  onFocus: () => void
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
}) {
  const field = (
    <div className={cn('relative', inputWrapperClassName)}>
      <APP_ICONS.search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <InputBlock
        ref={inputRef}
        type="text"
        aria-label={placeholder}
        {...combobox}
        disabled={disabled}
        value={query}
        onChange={(event) => onType(event.target.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        controlSize="lg"
        className={cn(
          'h-10 w-full pl-10 pr-4',
          disabled && 'cursor-not-allowed opacity-60',
          inputClassName,
        )}
      />
    </div>
  )
  return end ? <div className="flex shrink-0 items-center gap-1">{field}{end}</div> : field
}

type RowPropsBlock<T> = Pick<UniversalSearchBlockProps<T>, 'getItemLabel' | 'getItemDescription' | 'itemClassName' | 'renderItem'>

/** One thing that was found. */
function ResultRow<T>({ id, item, state, props: { getItemLabel, getItemDescription, itemClassName, renderItem }, onPoint, onChoose }: {
  id: string
  item: T
  state: ItemState
  props: RowPropsBlock<T>
  onPoint: () => void
  onChoose: () => void
}) {
  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-selected={state.highlighted}
      tabIndex={-1}
      onMouseEnter={onPoint}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onChoose}
      className={cn(
        'w-full px-3 py-2 text-left text-reading leading-5 transition-colors',
        state.highlighted || state.selected ? 'bg-accent' : 'hover:bg-accent',
        resolveItemClassName(item, state, itemClassName),
      )}
    >
      {renderItem ? renderItem(item, state) : (
        <div className="min-w-0">
          <div className="truncate">{getItemLabel(item)}</div>
          {getItemDescription && getItemDescription(item) && (
            <div className="mt-0.5 truncate text-caption text-muted-foreground">
              {getItemDescription(item)}
            </div>
          )}
        </div>
      )}
    </button>
  )
}

/** The list under the field, or the words for when nothing is found. */
function ResultList<T>({ listId, listRef, items, highlightIndex, props, onPoint, onChoose }: {
  listId: string
  listRef: Ref<HTMLDivElement>
  items: T[]
  highlightIndex: number
  props: RowPropsBlock<T> & Pick<UniversalSearchBlockProps<T>, 'getItemKey' | 'selectedItemKey' | 'placeholder' | 'emptyMessage' | 'dropdownClassName' | 'listClassName' | 'emptyClassName'>
  onPoint: (index: number) => void
  onChoose: (item: T) => void
}) {
  const { placeholder, emptyMessage, dropdownClassName, listClassName, emptyClassName } = props
  return (
    <div className={cn('ltm-popover absolute z-50 mt-1 w-full overflow-hidden rounded-lg', dropdownClassName)}>
      {items.length > 0 ? (
        <div ref={listRef} id={listId} role="listbox" aria-label={placeholder} className={cn('max-h-64 overflow-auto', listClassName)}>
          {items.map((item, index) => {
            const key = props.getItemKey(item)
            const state: ItemState = {
              highlighted: index === highlightIndex,
              selected: !!props.selectedItemKey && props.selectedItemKey === key,
            }
            return <ResultRow key={key} id={`${listId}-${index}`} item={item} state={state} props={props} onPoint={() => onPoint(index)} onChoose={() => onChoose(item)} />
          })}
        </div>
      ) : (
        <div className={cn('px-3 py-3 text-reading leading-5 text-muted-foreground', emptyClassName)}>
          {emptyMessage}
        </div>
      )}
    </div>
  )
}

export default function UniversalSearchBlock<T>({
  items,
  query,
  onQueryChange,
  onSelect,
  getItemKey,
  getItemLabel,
  getItemDescription,
  getItemSearchCandidates,
  getItemRankBoost,
  preRanked = false,
  placeholder = 'Search…',
  limit = 50,
  selectedItemKey = null,
  emptyMessage = 'No matches found.',
  showDropdown = true,
  open,
  onOpenChange,
  dismissOnOutsideClick = true,
  closeOnSelect = true,
  showEmptyStateWhenOpen = true,
  allowCustomValue = false,
  onSelectCustomValue,
  onEscapeKeyDown,
  inputRef,
  disabled = false,
  className,
  fieldEnd,
  inputWrapperClassName,
  inputClassName,
  dropdownClassName,
  listClassName,
  emptyClassName,
  itemClassName,
  renderItem,
}: UniversalSearchBlockProps<T>) {
  const listId = useId()
  const listRef = useRef<HTMLDivElement | null>(null)
  const isMovingByKeyRef = useRef(false)
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = typeof open === 'boolean' ? open : internalOpen

  const setOpen = (next: boolean) => {
    if (typeof open !== 'boolean') setInternalOpen(next)
    onOpenChange?.(next)
  }

  const search = useUniversalSearchBlock<T>({
    items,
    query,
    limit,
    rank: !preRanked,
    onSelect: (item) => {
      if (disabled) return
      onSelect(item)
      if (closeOnSelect) setOpen(false)
    },
    allowCustomValue,
    onSelectCustomValue: (value) => {
      onSelectCustomValue?.(value)
      setOpen(false)
    },
    getCandidates: item => getItemSearchCandidates?.(item) ?? [
      getItemLabel(item),
      getItemDescription?.(item) ?? '',
    ],
    getKey: getItemKey,
    getBoost: getItemRankBoost,
  })
  const { filteredItems, highlightIndex, setHighlightIndex, selectItem } = search

  const isListShown = showDropdown && !disabled && isOpen && filteredItems.length > 0

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  // Only for the arrow keys: a row under the mouse stays where it is.
  useEffect(() => {
    if (!isMovingByKeyRef.current) return
    isMovingByKeyRef.current = false
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [highlightIndex])

  useEffect(() => {
    if (!isOpen) setHighlightIndex(-1)
  }, [isOpen, setHighlightIndex])

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      onEscapeKeyDown?.()
      return
    }
    if (!isOpen) return
    isMovingByKeyRef.current = search.handleKeyboardNav(event)
  }

  return (
    <div className={cn('relative', className)}>
      <SearchField
        end={fieldEnd}
        inputRef={inputRef}
        query={query}
        placeholder={placeholder}
        disabled={disabled}
        inputWrapperClassName={inputWrapperClassName}
        inputClassName={inputClassName}
        combobox={showDropdown && {
          role: 'combobox',
          'aria-autocomplete': 'list',
          'aria-expanded': isListShown,
          'aria-controls': isListShown ? listId : undefined,
          'aria-activedescendant': isListShown && highlightIndex >= 0 ? `${listId}-${highlightIndex}` : undefined,
        }}
        onType={(value) => {
          if (disabled) return
          onQueryChange(value)
          if (!isOpen) setOpen(true)
        }}
        onFocus={() => { if (!disabled) setOpen(true) }}
        onKeyDown={onKeyDown}
      />

      {showDropdown && !disabled && isOpen && (filteredItems.length > 0 || showEmptyStateWhenOpen) && (
        <ResultList
          listId={listId}
          listRef={listRef}
          items={filteredItems}
          highlightIndex={highlightIndex}
          props={{ getItemKey, getItemLabel, getItemDescription, selectedItemKey, placeholder, emptyMessage, dropdownClassName, listClassName, emptyClassName, itemClassName, renderItem }}
          onPoint={setHighlightIndex}
          onChoose={selectItem}
        />
      )}

      {showDropdown && isOpen && query.trim() && (
        <span role="status" className="sr-only">{filteredItems.length > 0 ? formatTabCountBlock(filteredItems.length, 'result') : emptyMessage}</span>
      )}

      {showDropdown && dismissOnOutsideClick && isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setOpen(false)}
        />
      )}
    </div>
  )
}
