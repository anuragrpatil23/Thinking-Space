import { useMemo, useRef, useState } from 'react'
import { ListTree } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  parseMarkdownTableOfContentsBlock,
  type MarkdownTableOfContentsItemBlock,
} from '@/services/lego_blocks/units/markdownTableOfContentsBlock'
import { assignSectionOutlineLabelsBlock } from '@/services/lego_blocks/units/outlineCounterBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import DocumentOutlinePanelBlock, {
  type DocumentOutlineRowBlock,
} from '@/components/lego_blocks/units/DocumentOutlinePanelBlock'

interface MarkdownTableOfContentsBlockProps {
  content: string
  currentLine: number
  compact?: boolean
  onSelectHeading: (heading: MarkdownTableOfContentsItemBlock) => void
}

export default function MarkdownTableOfContentsBlock({
  content,
  currentLine,
  compact = false,
  onSelectHeading,
}: MarkdownTableOfContentsBlockProps) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const items = useMemo(() => parseMarkdownTableOfContentsBlock(content), [content])
  const activeItem = useMemo(() => {
    let lastMatch: MarkdownTableOfContentsItemBlock | null = null
    for (const item of items) {
      if (item.line > currentLine) break
      lastMatch = item
    }
    return lastMatch
  }, [currentLine, items])

  const panelRows = useMemo<DocumentOutlineRowBlock[]>(() => {
    const { titleIndex, labels } = assignSectionOutlineLabelsBlock(items.map((item) => item.level))
    return items.map((item, idx) => ({
      key: item.id,
      label: labels[idx],
      text: item.title,
      level: item.level,
      isTitle: idx === titleIndex,
      active: item.id === activeItem?.id,
      onSelect: () => {
        onSelectHeading(item)
        setOpen(false)
      },
    }))
  }, [activeItem?.id, items, onSelectHeading])

  const headingCountLabel = items.length === 1 ? '1 heading' : `${items.length} headings`

  return (
    <div className="relative">
      <IconButtonBlock
        ref={buttonRef}
        icon={ListTree}
        label={items.length > 0 ? 'Table of contents' : 'No headings yet'}
        aria-expanded={open}
        className={cn(open && 'bg-muted text-foreground', items.length === 0 && 'opacity-55')}
        onClick={() => setOpen(prev => !prev)}
      />

      {open && (
        <PopoverBlock anchor={buttonRef} onClose={() => setOpen(false)} label="Table of contents" gap={8} width="22rem" scroll={false} className="rounded-xl">
          <div className="shrink-0 border-b border-border/50 px-3 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-foreground">Table of Contents</div>
                <div className="truncate text-caption text-muted-foreground">
                  {items.length > 0
                    ? `${headingCountLabel}${activeItem ? ` • current: ${activeItem.title}` : ''}`
                    : 'Add markdown headings to build an outline.'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Close
              </button>
            </div>
          </div>

          {items.length > 0 ? (
            <DocumentOutlinePanelBlock
              rows={panelRows}
              size="large"
              className={cn(compact ? 'max-h-[55vh]' : 'max-h-[24rem]')}
            />
          ) : (
            <div className="px-3 py-4 text-sm text-muted-foreground">
              No headings yet. Add `#`, `##`, or deeper heading levels and they will appear here.
            </div>
          )}
        </PopoverBlock>
      )}
    </div>
  )
}
