import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type MutableRefObject, type ReactNode, type RefObject } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { MENU_ROW_CLASS_BLOCK, MenuTickBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { findByNameBlock } from '@/services/lego_blocks/units/findByNameBlock'
import { cn } from '@/lib/utils'

// The list a drop-down opens (NativeSelectBlock). The <select> itself stays on the page and stays
// the truth: its options are read from it, and a pick is set on it and sent as the `change` a
// person's own pick sends. So a form, a ref, `defaultValue`, `required` and a label work as they do
// on any <select>; only the system's see-through menu is never opened.

/** From here on a list is quicker typed into than read. */
const FIND_FROM = 12
const PAGE = 10

/** An iPhone, an iPad and any screen under a finger keep the system's own picker, which is made for one. */
export function systemPicksBlock(): boolean {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  return apple || Boolean(window.matchMedia?.('(pointer: coarse)').matches)
}

interface RowBlock {
  /** Its place among the select's own options. */
  index: number
  label: string
  group: string
  disabled: boolean
}

function rowsOf(select: HTMLSelectElement): RowBlock[] {
  return [...select.options].flatMap((option, index) => {
    if (option.hidden) return []
    const group = option.parentElement instanceof HTMLOptGroupElement ? option.parentElement : null
    return [{ index, label: option.label || option.text, group: group?.label ?? '', disabled: option.disabled || Boolean(group?.disabled) }]
  })
}

const nameOf = (select: HTMLSelectElement) =>
  select.getAttribute('aria-label') || [...(select.labels ?? [])].map(label => label.firstChild?.textContent?.trim()).find(Boolean) || select.title || 'Choices'

function pick(select: HTMLSelectElement, index: number) {
  if (index === select.selectedIndex) return
  select.selectedIndex = index
  select.dispatchEvent(new Event('input', { bubbles: true }))
  select.dispatchEvent(new Event('change', { bubbles: true }))
}

export interface SelectMenuBlockProps {
  /** The select it hangs on. */
  select: RefObject<HTMLSelectElement | null>
  /** The select's own children: when they change, the list is read again. */
  options: ReactNode
  /** Gives the select what is pressed while the focus is still on it (a list with no find line). */
  keys: MutableRefObject<((event: KeyboardEvent) => void) | null>
  /** The list's id and its marked row's, for the select's `aria-controls` and `aria-activedescendant`. */
  onMark: (list: string, row: string | undefined) => void
  onClose: () => void
}

export function SelectMenuBlock({ select, options, keys, onMark, onClose }: SelectMenuBlockProps) {
  const id = useId()
  const list = useRef<HTMLDivElement | null>(null)
  const [rows, setRows] = useState(() => (select.current ? rowsOf(select.current) : []))
  const [chosen] = useState(() => select.current?.selectedIndex ?? -1)
  const [name] = useState(() => (select.current ? nameOf(select.current) : ''))
  const [width] = useState(() => select.current?.getBoundingClientRect().width ?? 0)
  // As wide as it opened, while typing leaves fewer and shorter rows
  const [opened, setOpened] = useState(0)
  useLayoutEffect(() => setOpened(list.current?.offsetWidth ?? 0), [])
  // Words the field draws with a capital have one in the list too
  const [capitals] = useState(() => (select.current && getComputedStyle(select.current).textTransform === 'capitalize' ? 'capitalize' : ''))
  const [typed, setTyped] = useState('')
  const [mark, setMark] = useState(chosen)
  // Decided as it opens: a find line does not come or go under the person's hands
  const [finds] = useState(rows.length >= FIND_FROM)
  const pressedHere = useRef(false)
  const moved = useRef(false)
  const jump = useRef({ words: '', at: 0 })

  const shown = useRouteActivityBlock()
  useEffect(() => { if (!shown) onClose() }, [shown, onClose])
  useLayoutEffect(() => { if (select.current) setRows(rowsOf(select.current)) }, [select, options])

  const found = findByNameBlock(rows, typed, row => `${row.label} ${row.group}`)
  const open = found.filter(row => !row.disabled)
  const marked = open.find(row => row.index === mark) ?? (typed ? open[0] : undefined)
  const rowId = (row: RowBlock) => `${id}-${row.index}`
  const markedId = marked && rowId(marked)
  useLayoutEffect(() => { onMark(id, markedId) }, [onMark, id, markedId])

  /* It opens with the chosen one in the middle, also once it has found its room (which cuts it
     shorter a moment later), and after that the marked one is only kept in sight. */
  const showChosen = useCallback(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (box && row && !moved.current) box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2
  }, [])
  useLayoutEffect(() => {
    showChosen()
    if (!list.current || typeof ResizeObserver === 'undefined') return undefined
    const watch = new ResizeObserver(showChosen)
    watch.observe(list.current)
    return () => watch.disconnect()
  }, [showChosen])
  const goTo = (row: RowBlock | undefined) => {
    if (!row) return
    moved.current = true
    setMark(row.index)
    document.getElementById(rowId(row))?.scrollIntoView?.({ block: 'nearest' })
  }

  const take = (row: RowBlock | undefined) => {
    if (!row || row.disabled) return
    const element = select.current
    onClose()
    if (element) pick(element, row.index)
  }

  const onKey = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Tab') {
      // On to what follows the drop-down, as from a closed one
      event.stopPropagation()
      select.current?.focus({ preventScroll: true })
      onClose()
      return
    }
    if (event.metaKey || event.ctrlKey || (event.altKey && !event.key.startsWith('Arrow'))) return
    const at = marked ? open.indexOf(marked) : -1
    const step = (by: number) => goTo(open[Math.max(0, Math.min(open.length - 1, at + by))])
    const now = performance.now()
    const jumping = jump.current.words !== '' && now - jump.current.at < 800
    switch (event.key) {
      case 'ArrowDown': step(1); break
      case 'ArrowUp': step(-1); break
      case 'PageDown': step(PAGE); break
      case 'PageUp': step(-PAGE); break
      case 'Home': goTo(open[0]); break
      case 'End': goTo(open[open.length - 1]); break
      case 'Enter': take(marked); break
      case 'Escape': onClose(); break
      default:
        if (event.key.length !== 1) return
        if (event.key === ' ' && !(finds ? typed : jumping)) { take(marked); break }
        if (finds) { event.stopPropagation(); return }
        jump.current = { words: (jumping ? jump.current.words : '') + event.key.toLowerCase(), at: now }
        goTo(open.find(row => row.label.trim().toLowerCase().startsWith(jump.current.words)))
    }
    event.preventDefault()
    event.stopPropagation()
  }
  useLayoutEffect(() => {
    keys.current = onKey
    return () => { keys.current = null }
  })

  // What is pressed in the list is not pressed on the row or card the drop-down stands in
  const own = (event: MouseEvent) => event.stopPropagation()
  return (
    <PopoverBlock anchor={select} onClose={onClose} label={name} focusIn="never" scroll={false} maxWidth={Math.max(480, width)} className="rounded-control">
      <div className="flex min-h-0 flex-col" style={{ minWidth: Math.max(140, width, opened) }} onClick={own} onMouseDown={own} onMouseUp={own} onDoubleClick={own} onContextMenu={own}>
        {finds && (
          <div className="flex shrink-0 items-center gap-2 border-b border-border/70 px-3 py-2">
            <APP_ICONS.search aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={id}
              aria-activedescendant={markedId}
              aria-label={`Find in ${name}`}
              autoComplete="off"
              spellCheck={false}
              placeholder="Find"
              value={typed}
              onChange={(event) => { event.stopPropagation(); moved.current = true; setTyped(event.target.value); if (list.current) list.current.scrollTop = 0 }}
              onKeyDown={onKey}
              className="w-0 min-w-0 flex-1 bg-transparent text-label leading-4 text-foreground caret-ring outline-none placeholder:text-muted-foreground/70"
            />
          </div>
        )}
        <div
          ref={list}
          id={id}
          role="listbox"
          aria-label={name}
          className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-[5px]"
          // The focus stays where the typing goes
          onMouseDown={(event) => { event.preventDefault(); pressedHere.current = true }}
        >
          {found.map((row, at) => (
            <div key={row.index} role="presentation">
              {row.group && row.group !== found[at - 1]?.group && <p className="truncate px-2.5 pb-1 pt-1.5 text-caption font-medium text-muted-foreground">{row.group}</p>}
              <button
                id={rowId(row)}
                type="button"
                role="option"
                tabIndex={-1}
                disabled={row.disabled}
                aria-selected={row.index === chosen}
                data-marked={row === marked || undefined}
                title={row.label}
                className={cn(MENU_ROW_CLASS_BLOCK, capitals, row.disabled ? 'cursor-not-allowed opacity-40' : 'text-foreground')}
                // A list that scrolls under a still pointer moves the pointer over a row, but nobody did
                onMouseMove={(event) => { if (row !== marked && (event.movementX !== 0 || event.movementY !== 0)) { moved.current = true; setMark(row.index) } }}
                onClick={() => take(row)}
                // Pressed on the field and let go on a row, as on the Mac
                onMouseUp={() => { if (!pressedHere.current) take(row) }}
              >
                <MenuTickBlock on={row.index === chosen} />
                <span className="min-w-0 truncate">{row.label || '\u00a0'}</span>
              </button>
            </div>
          ))}
          {found.length === 0 && <p className="px-2.5 py-1 text-label leading-4 text-muted-foreground">{typed ? 'Nothing has that name.' : 'Nothing to choose.'}</p>}
        </div>
      </div>
    </PopoverBlock>
  )
}
