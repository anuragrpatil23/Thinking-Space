import { useEffect, useMemo, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { HOW_WE_FEEL, type EmotionItem, type EmotionColor } from '@/data/howWeFeel'
import { cn } from '@/lib/utils'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'

// Emotion picker, as a popover under its title-bar button.
//
// This started as a full-surface quadrant + bubble-field copy of How We Feel.
// It did not survive contact: 80 identically-coloured circles is a wall, not a
// choice, and blowing the whole window away to tag a feeling is a bigger
// interruption than the act deserves (2026-07-31). What actually helps is
// reading the words, so this is a list — colour narrows it, text carries it.

/** The mood meter's axes. The data file only carries a colour, so the reading
 *  of each colour lives here — it is presentation, not data. */
const QUADRANTS_BLOCK: {
  color: EmotionColor
  energy: string
  pleasantness: string
  dot: string
  /** Selected-row wash. The same hue as the dot, at a strength that reads as a
   *  highlight behind text rather than as a coloured block. */
  row: string
}[] = [
  {
    color: 'Red',
    energy: 'High energy',
    pleasantness: 'Unpleasant',
    dot: 'bg-destructive-vivid',
    row: 'bg-destructive-vivid/15',
  },
  {
    color: 'Yellow',
    energy: 'High energy',
    pleasantness: 'Pleasant',
    dot: 'bg-warning-vivid',
    row: 'bg-warning-vivid/15',
  },
  {
    color: 'Blue',
    energy: 'Low energy',
    pleasantness: 'Unpleasant',
    dot: 'bg-tone-blue-vivid',
    row: 'bg-tone-blue-vivid/15',
  },
  {
    color: 'Green',
    energy: 'Low energy',
    pleasantness: 'Pleasant',
    dot: 'bg-success-vivid',
    row: 'bg-success-vivid/15',
  },
]

const QUADRANT_BY_COLOR_BLOCK = new Map(QUADRANTS_BLOCK.map(entry => [entry.color, entry]))

/** Solid colour for a feeling, for callers showing mood without opening the
 *  picker — the title-bar dot. `undefined` when nothing is picked or the label
 *  is unknown, so the caller renders its own empty state. */
export function moodDotClassForLabelBlock(label: string | undefined): string | undefined {
  if (!label) return undefined
  const item = HOW_WE_FEEL.find(entry => entry.label === label)
  return item ? QUADRANT_BY_COLOR_BLOCK.get(item.colorGroup)?.dot : undefined
}

export interface MoodPickerBlockProps {
  selected: string[]
  onChange: (next: string[]) => void
  onClose: () => void
  /** Focus the search field on open. True on desktop, where typing is how you
   *  narrow 80 feelings. False on touch: focusing summons the on-screen
   *  keyboard, which covered the very list the picker exists to show
   *  (2026-08-01) — and on a phone you scroll or tap a quadrant instead. */
  autoFocusSearch?: boolean
  /** Height cap. The default assumes the picker hangs somewhere near the top of
   *  the viewport; callers anchoring it lower pass a tighter cap. */
  maxHeightClassName?: string
}

export default function MoodPickerBlock({
  selected,
  onChange,
  onClose,
  autoFocusSearch = true,
  maxHeightClassName = 'max-h-[min(38rem,78vh)]',
}: MoodPickerBlockProps) {
  const [quadrant, setQuadrant] = useState<EmotionColor | null>(null)
  const [query, setQuery] = useState('')
  const [justPicked, setJustPicked] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!autoFocusSearch) return
    inputRef.current?.focus()
  }, [autoFocusSearch])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return HOW_WE_FEEL.filter((item) => {
      if (quadrant && item.colorGroup !== quadrant) return false
      if (!needle) return true
      return item.label.toLowerCase().includes(needle)
        || item.definition.toLowerCase().includes(needle)
    })
  }, [quadrant, query])

  const toggle = (item: EmotionItem) => {
    if (selected.includes(item.label)) {
      onChange(selected.filter(label => label !== item.label))
      setJustPicked(null)
      return
    }
    onChange([...selected, item.label])
    setJustPicked(item.label)
  }

  return (
    // Roomy on purpose: definitions are the point of the list, and at 26rem the
    // longer ones were truncating on nearly every row.
    <div className={cn('flex w-[min(34rem,calc(100vw-2rem))] flex-col', maxHeightClassName)}>
      {/* --- selections --- */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-border/50 p-3">
          {selected.map((label) => {
            const dot = moodDotClassForLabelBlock(label)
            return (
              <ChipBlock
                key={label}
                size="sm"
                className="ltm-tag-pop"
                onClick={() => onChange(selected.filter(entry => entry !== label))}
                onRemove={() => onChange(selected.filter(entry => entry !== label))}
                removeLabel={`Remove ${label}`}
                title={`Remove ${label}`}
              >
                <span className="inline-flex items-center gap-1.5"><span className={cn('h-1.5 w-1.5 rounded-full', dot)} />{label}</span>
              </ChipBlock>
            )
          })}
        </div>
      )}

      {/* --- search --- */}
      <div className="p-3 pb-2">
        {/* The icon is positioned against the input, not the padded wrapper —
            the wrapper's uneven top/bottom padding would throw `top-1/2` off. */}
        <div className="relative">
        <APP_ICONS.search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
        <InputBlock
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.preventDefault()
            // Escape clears the search before it closes — losing the popover to
            // a stray key would discard what you just typed.
            if (query) setQuery('')
            else onClose()
          }}
          placeholder="How do you feel?"
          aria-label="Search feelings"
          className="h-8 w-full pl-8 pr-2.5 text-label leading-4"
        />
        </div>
      </div>

      {/* --- quadrant ---
          The mood meter itself, in miniature: a real 2×2 with energy on the
          vertical axis and pleasantness on the horizontal, each cell a dot and
          its name. The row of bare circles this replaced needed a hover to say
          what any of them meant (2026-07-31), and the row before that spent a
          quarter of the panel on four boxes. Dot plus label, in the same
          dot-then-word rhythm as the list below. Clicking the active cell clears
          back to all feelings. */}
      {/* Centred as a block (`w-fit` + `mx-auto`), not per cell: centring each
          cell's contents inside a stretched column would stagger the dots row to
          row, and the four dots lining up is what makes it read as a quadrant. */}
      <div className="mx-auto grid w-fit grid-cols-2 gap-x-5 gap-y-0.5 px-3 pb-4 pt-1">
        {QUADRANTS_BLOCK.map((entry) => {
          const active = quadrant === entry.color
          return (
            <button
              key={entry.color}
              type="button"
              onClick={() => setQuadrant(active ? null : entry.color)}
              aria-pressed={active}
              className={cn(
                'ltm-motion-fast group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors [@media(pointer:coarse)]:min-h-11',
                // Same wash the rows below use when selected, so "filtered to
                // red" and "this feeling is red" look like the same statement.
                active ? entry.row : 'hover:bg-muted/50',
              )}
            >
              {/* Bigger than the list's dots on purpose — these four are the
                  legend for every dot below, so they read as the key. */}
              <span
                className={cn(
                  'ltm-motion-fast h-4 w-4 shrink-0 rounded-full transition-transform group-hover:scale-110',
                  entry.dot,
                  !active && 'opacity-70',
                )}
              />
              <span
                className={cn(
                  'truncate text-caption transition-colors',
                  active ? 'font-medium text-foreground' : 'text-muted-foreground',
                )}
              >
                {entry.energy} · {entry.pleasantness}
              </span>
            </button>
          )
        })}
      </div>

      {/* --- the list --- */}
      <div className="min-h-0 flex-1 overflow-auto px-1.5 pb-1.5">
        {visible.length === 0 ? (
          <div className="px-2 py-8 text-center text-label leading-4 text-muted-foreground">
            Nothing matches “{query.trim()}”.
          </div>
        ) : visible.map((item) => {
          const entry = QUADRANT_BY_COLOR_BLOCK.get(item.colorGroup)
          const isSelected = selected.includes(item.label)
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => toggle(item)}
              aria-pressed={isSelected}
              className={cn(
                // Table, not a flex row: the words vary from "Sad" to
                // "Apprehensive", so a flex row started every definition at a
                // different x and the second column zig-zagged down the page.
                // Fixed first column means both are scannable straight down.
                // Nothing scales the row itself. `ltm-bubble-pop` used to live
                // here and it settles at 1.08 `forwards` — so the row you picked
                // stayed permanently enlarged, spilling past both edges of the
                // popover (2026-07-31). The dot pops instead; a full-width row
                // has no room to grow into.
                'ltm-motion-fast group grid w-full grid-cols-[1rem_7.5rem_1fr_1rem] items-baseline gap-x-2 rounded-lg px-2 py-1.5 text-left outline-none transition-colors [@media(pointer:coarse)]:py-3.5',
                // Themed focus ring. The browser default is the system accent
                // colour, and on a row wider than its clipping container only
                // its top and bottom edges survive — two mystery lines.
                'focus-visible:ring-1 focus-visible:ring-foreground/25',
                // Selected rows wear their own quadrant's colour rather than a
                // neutral grey: with several feelings picked across quadrants,
                // the wash tells you *which kind* of feeling each one was
                // without reading it back.
                isSelected ? entry?.row ?? 'bg-muted' : 'hover:bg-muted/60',
              )}
            >
              <span
                className={cn(
                  'h-2 w-2 translate-y-[1px] rounded-full transition-transform group-hover:scale-125',
                  entry?.dot,
                  justPicked === item.label && 'ltm-bubble-pop',
                )}
              />
              <span className="truncate text-label leading-4 font-medium text-foreground">{item.label}</span>
              {/* The definition is the reason this is a list rather than a grid
                  of identical circles — dimmed so it reads as support, never
                  competing with the word itself. */}
              <span className="truncate text-caption text-muted-foreground">
                {item.definition}
              </span>
              {isSelected ? <Check className="h-3 w-3 translate-y-[2px] text-foreground" /> : <span />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
