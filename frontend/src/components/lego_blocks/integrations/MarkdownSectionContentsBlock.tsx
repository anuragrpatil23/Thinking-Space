import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { ChevronDown, ListTree } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SELECTED_ON_PANEL_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import {
  parseMarkdownTableOfContentsBlock,
  type MarkdownTableOfContentsItemBlock,
} from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import {
  buildMarkdownSectionRowsBlock,
  resolveMarkdownSectionLocationBlock,
} from '@/services/lego_blocks/units/markdownSectionOutlineBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

interface MarkdownSectionContentsBlockProps {
  content: string
  /** The note's scroll container; headings are read from it as it scrolls. */
  container: HTMLElement | null
  /** The pinned strip this button sits in, which the section rows hang off. */
  stripRef: RefObject<HTMLElement | null>
  /** The strip is a small pill over the note, not a bar across it. The rows are
   *  then a sheet as wide as their titles, up to the strip's own width. */
  floating?: boolean
  onSelectHeading: (heading: MarkdownTableOfContentsItemBlock) => void
}

type StackScope = 'all' | 'section'

/** The line that decides which heading is being read, from the top of the
 *  note's window. A third of the way down, where a click on a heading puts it
 *  (`scrollViewToHeading`): higher up, the heading just clicked was never the
 *  one marked. The end of a note cannot scroll that far, so over the last
 *  stretch the line moves down to meet it. */
export function markdownReadingLineBlock({ scrollTop, scrollHeight, clientHeight }: {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}): number {
  const left = Math.max(0, scrollHeight - clientHeight - scrollTop)
  // Nothing to scroll, so nothing is further on than the rest.
  if (scrollHeight <= clientHeight) return clientHeight / 3
  return Math.max(clientHeight / 3, clientHeight - left)
}

/** The whole title as a tooltip, only where the row has cut it. */
function showCutTitle(event: PointerEvent<HTMLButtonElement>) {
  const text = event.currentTarget.lastElementChild
  if (text) event.currentTarget.title = text.scrollWidth > text.clientWidth ? text.textContent ?? '' : ''
}

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writePreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Preference just won't persist.
  }
}

function readStackScopePreference(): StackScope {
  return readPreference(STORAGE_KEYS.markdownSectionStackScope) === 'section' ? 'section' : 'all'
}

// Only the narrow, one-section stack reopens by itself on the next note. The
// whole outline is tall, and dropping it over the top of every note opened
// would hide the note; that one is opened by hand each time.
function readStackOpenPreference(): boolean {
  return readPreference(STORAGE_KEYS.markdownSectionStackOpen) === '1' && readStackScopePreference() === 'section'
}

/**
 * The reading view's Contents button: the label and the heading count. When
 * clicked, it pins the note's outline under the strip as thin rows, the
 * heading being read highlighted. The same rows narrow to just the current
 * section ("This section only") — the whole section, so what is still ahead
 * stays visible — and that choice is remembered. There is no separate menu.
 *
 * Owns the "which heading is being read" state itself: that changes as the
 * note scrolls, and holding it in the document block would re-render — and
 * re-parse — the whole note at every heading.
 */
export default function MarkdownSectionContentsBlock({
  content,
  container,
  stripRef,
  floating = false,
  onSelectHeading,
}: MarkdownSectionContentsBlockProps) {
  const rows = useMemo(() => buildMarkdownSectionRowsBlock(parseMarkdownTableOfContentsBlock(content)), [content])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [stackOpen, setStackOpen] = useState(readStackOpenPreference)
  const [scope, setScope] = useState<StackScope>(readStackScopePreference)
  // Opened above the first section while narrowed: there is no section to
  // show yet, so the whole note stands in until the stack is closed.
  const [widened, setWidened] = useState(false)
  // The heading just clicked is the one being read until the person scrolls,
  // also where the note ends before it could reach the line.
  const chosenRef = useRef<string | null>(null)

  useEffect(() => {
    if (!container) return
    let frame = 0
    const compute = () => {
      frame = 0
      const box = container.getBoundingClientRect()
      const line = Math.max(box.top + markdownReadingLineBlock(container), stripRef.current?.getBoundingClientRect().bottom ?? 0) + 12
      let next: string | null = null
      for (const heading of Array.from(container.querySelectorAll<HTMLElement>('[data-markdown-heading-id]'))) {
        if (heading.getBoundingClientRect().top > line) break
        next = heading.dataset.markdownHeadingId ?? null
      }
      setActiveId(chosenRef.current ?? next)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(compute)
    }
    const letGo = () => { chosenRef.current = null }
    const byHand = ['wheel', 'touchmove', 'pointerdown'] as const
    for (const name of byHand) container.addEventListener(name, letGo, { passive: true })
    window.addEventListener('keydown', letGo)
    container.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    schedule()
    return () => {
      for (const name of byHand) container.removeEventListener(name, letGo)
      window.removeEventListener('keydown', letGo)
      container.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame) cancelAnimationFrame(frame)
    }
    // Opening looks again: the note's headings get their ids after this first runs.
  }, [container, rows, stackOpen, stripRef])

  const location = useMemo(() => resolveMarkdownSectionLocationBlock(rows, activeId), [rows, activeId])
  const hasSection = location.section.length > 0
  const showAll = scope === 'all' || widened
  const stackRows = showAll ? rows : location.section
  const showStack = stackOpen && stackRows.length > 0

  const rememberStackOpen = useCallback((next: boolean) => {
    setStackOpen(next)
    writePreference(STORAGE_KEYS.markdownSectionStackOpen, next ? '1' : '0')
  }, [])

  const toggleStack = useCallback(() => {
    if (showStack) {
      rememberStackOpen(false)
      setWidened(false)
      return
    }
    rememberStackOpen(true)
    // Narrowed, but with no section to show: the button would otherwise
    // appear to do nothing.
    if (!hasSection) setWidened(true)
  }, [hasSection, rememberStackOpen, showStack])

  const toggleScope = useCallback(() => {
    const next: StackScope = showAll ? 'section' : 'all'
    setScope(next)
    setWidened(false)
    writePreference(STORAGE_KEYS.markdownSectionStackScope, next)
  }, [showAll])

  const pathText = location.path.map((row) => `${row.label} ${row.title}`.trim()).join(' › ')
  const sectionRows = stackRows.filter((row) => !row.isTitle)
  const baseLevel = sectionRows.length > 0 ? Math.min(...sectionRows.map((row) => row.level)) : 1

  // A note with no headings has no contents: "Contents 0" was a button that
  // did nothing.
  if (rows.length === 0) return null

  return (
    <div className="flex min-w-0 items-center">
      <button
        type="button"
        onClick={toggleStack}
        aria-expanded={showStack}
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground',
          showStack && 'bg-muted text-foreground',
        )}
        title={`${hasSection ? `${pathText} — ` : ''}${showStack ? 'hide' : 'pin'} contents`}
      >
        <ListTree className="h-3.5 w-3.5 shrink-0" />
        <span className="shrink-0">Contents</span>
        <span className="shrink-0 rounded bg-background/80 px-1 py-0.5 text-micro leading-none text-muted-foreground">
          {rows.length}
        </span>
        {/* The section being read is not named here (decided 2026-10-22: busy, and the
            pinned outline already highlights it); it stays in the tooltip. */}
        {rows.length > 0 && (
          <ChevronDown className={cn('h-3 w-3 shrink-0 transition-transform', showStack && 'rotate-180')} />
        )}
      </button>

      {showStack && (
        // Scrolls only if it would outgrow the window, so no row is ever out
        // of reach; there is no cap on rows otherwise.
        <div
          className={cn(
            'absolute z-30 max-h-[75vh] overflow-y-auto bg-card',
            floating
              ? '-left-px top-[calc(100%+6px)] w-max min-w-full max-w-[min(420px,calc(100cqw-16px))] rounded-lg border border-border p-1.5 shadow-float'
              // The rows start where the bar's own buttons do.
              : 'left-0 right-0 top-full border-b border-border/50 px-[15px] pb-1 pt-0.5 shadow-sm',
          )}
        >
          {stackRows.map((row) => {
            const active = row.id === activeId
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  chosenRef.current = row.id
                  setActiveId(row.id)
                  onSelectHeading(row.item)
                }}
                onPointerEnter={showCutTitle}
                aria-current={active ? 'location' : undefined}
                className={cn(
                  'flex h-[22px] w-full items-center gap-1.5 rounded-md pr-2 text-left text-label leading-4',
                  active ? SELECTED_ON_PANEL_CLASS_BLOCK : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                  row.isTitle && 'font-semibold text-foreground',
                )}
                style={{ paddingLeft: 8 + (row.isTitle ? 0 : Math.max(0, Math.min(row.level - baseLevel, 4)) * 12) }}
              >
                {row.label && (
                  <span className={cn('min-w-[1.1em] shrink-0 text-right font-mono text-micro', active ? 'text-primary' : 'text-muted-foreground/70')}>
                    {row.label}
                  </span>
                )}
                <span className="min-w-0 truncate">{row.title}</span>
              </button>
            )
          })}
          {hasSection && rows.length > location.section.length && (
            <button
              type="button"
              onClick={toggleScope}
              className="mt-0.5 flex h-[22px] w-full items-center gap-1.5 rounded-md border-t border-border/40 px-2 text-left text-label leading-4 text-muted-foreground hover:bg-muted/50 hover:text-foreground"
            >
              <ListTree className="h-3 w-3 shrink-0" />
              {showAll ? 'This section only' : 'All sections'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
