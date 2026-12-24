import { useRef, useState } from 'react'
import { BookOpen, Bookmark, Check, ChevronLeft, ChevronRight, FolderInput, Globe, Star, Tag } from 'lucide-react'
import type { RssArticleMarksBlock } from '@/components/lego_blocks/hooks/shared/useRssArticleMarksBlock'
import RssItemAnnotationMarksBlock from '@/components/lego_blocks/units/RssItemAnnotationMarksBlock'
import TagLabelBlock from '@/components/lego_blocks/units/TagLabelBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import type { RssArticleNavStateBlock, RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { hasTagBlock, tagLookupKeyBlock } from '@/services/lego_blocks/units/tagBlock'
import { cn } from '@/lib/utils'

/** The bar over an open article, where the Feed's reading side (RssReadingArticleBlock) is not used. */
export default function RssArticleToolbarBlock({ item, marks, presetTags, tagColors, native, nav, reader, onMove }: {
  item: RssFeedItemBlock
  marks: RssArticleMarksBlock
  presetTags: string[]
  tagColors: Record<string, string>
  /** One Tag menu in place of a chip for each preset tag. */
  native: boolean
  nav?: RssArticleNavStateBlock | null
  /** Null where this story has no reader view */
  reader: { on: boolean; toggle: () => void } | null
  onMove: () => void
}) {
  const { tags, keep, important } = marks
  const hasAnything = keep || important || tags.length > 0
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center gap-1.5 border-b border-border/40 px-3 py-1.5',
        hasAnything ? 'bg-muted/20' : 'bg-muted/10',
      )}
    >
      {/* Keep */}
      <Button
        type="button"
        onClick={marks.toggleKeep}
        title={keep ? 'Kept — click to unkeep' : 'Keep forever'}
        size="sm" square on={Boolean(keep)} aria-label="Keep forever"
      ><Bookmark className={cn(keep && 'fill-current')} /></Button>

      {/* Important */}
      <Button
        type="button"
        onClick={marks.toggleImportant}
        title={important ? 'Important — click to unmark' : 'Mark as important'}
        size="sm" square on={Boolean(important)} aria-label="Important"
      ><Star className={cn(important && 'fill-current')} /></Button>

      {(tags.length > 0 || keep || important || presetTags.length > 0) && (
        <div className="h-4 w-px shrink-0 bg-border/50" />
      )}

      {/* Native: one Tag menu instead of a row of chips; applied tags sit beside it */}
      {native && presetTags.length > 0 && (
        <TagMenu key={item.id} tags={tags} presetTags={presetTags} onToggleTag={marks.toggleTag} />
      )}
      {native && tags.filter(t => presetTags.some(p => p.toLowerCase() === t.toLowerCase())).map(tag => (
        <TagLabelBlock key={`applied-${tag}`} tag={tag} color={tagColors[tagLookupKeyBlock(tag)]} />
      ))}

      {/* Preset tag chips — toggle on/off */}
      {!native && presetTags.map(tag => {
        const selected = hasTagBlock(tags, tag)
        return (
          <ChipBlock key={`preset-${tag}`} size="sm" on={selected} onClick={() => marks.toggleTag(tag)} title={selected ? `Remove ${tag}` : `Add ${tag}`}>
            {tag}
          </ChipBlock>
        )
      })}

      {/* Show any tags not in presets (legacy free-form) as removable chips */}
      {tags.filter(t => !presetTags.some(p => p.toLowerCase() === t.toLowerCase())).map(tag => (
        <TagLabelBlock key={`extra-${tag}`} tag={tag} color={tagColors[tagLookupKeyBlock(tag)]} onRemove={() => marks.toggleTag(tag)} />
      ))}

      <RssItemAnnotationMarksBlock itemId={item.id} />

      {/* Spacer */}
      <div className="flex-1" />

      {/* Next/prev through the feed panel's current queue */}
      {nav && (
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            type="button"
            onClick={nav.goPrev}
            disabled={!nav.hasPrev}
            title="Previous article (← / k / p)"
            size="sm" square
          >
            <ChevronLeft />
          </Button>
          <span className="select-none px-0.5 text-micro tabular-nums text-muted-foreground/70">
            {nav.position}/{nav.total}
          </span>
          <Button
            type="button"
            onClick={nav.goNext}
            disabled={!nav.hasNext}
            title="Next article (→ / j / n)"
            size="sm" square
          >
            <ChevronRight />
          </Button>
          <div className="mx-1 h-4 w-px bg-border/50" />
        </div>
      )}

      {/* Reader view ↔ the site itself */}
      {reader && (
        <Button
          type="button"
          onClick={reader.toggle}
          title={reader.on ? 'Show the page itself (R)' : 'Reader view: the article as clean text (R)'}
          size="sm" square on={reader.on}
          className="mr-1"
        >{reader.on ? <Globe /> : <BookOpen />}</Button>
      )}

      {/* Move to vault */}
      <Button
        type="button"
        onClick={onMove}
        title="Move to vault folder"
        size="sm" square
      >
        <FolderInput />
      </Button>
    </div>
  )
}

/** The preset tags, folded into one button. */
function TagMenu({ tags, presetTags, onToggleTag }: { tags: string[]; presetTags: string[]; onToggleTag: (tag: string) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  return (
    <div className="relative shrink-0">
      <Button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(v => !v)}
        aria-expanded={isOpen}
        variant="outline" size="sm"
      >
        <Tag /> Tag
      </Button>
      {isOpen && (
        <PopoverBlock anchor={buttonRef} onClose={() => setIsOpen(false)} label="Tags" width="13rem" className="rounded-lg p-1">
            {presetTags.map(tag => {
              const selected = hasTagBlock(tags, tag)
              return (
                <button
                  key={`menu-${tag}`}
                  type="button"
                  onClick={() => onToggleTag(tag)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-label hover:bg-muted"
                >
                  <span className="flex h-3.5 w-3.5 items-center justify-center">{selected && <Check className="h-3.5 w-3.5" />}</span>
                  {tag}
                </button>
              )
            })}
        </PopoverBlock>
      )}
    </div>
  )
}
