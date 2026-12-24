import { X } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { cn } from '@/lib/utils'
import type { RuledNotebookContentsItemBlock } from '@/services/lego_blocks/units/ruledNotebookPaginationBlock'

/** The headings of a ruled notebook, over its pages. */
export function NotebookContentsBlock({ items, pageIndex, onGoTo, onClose }: {
  items: RuledNotebookContentsItemBlock[]
  pageIndex: number
  onGoTo: (pageIndex: number) => void
  onClose: () => void
}) {
  return (
    <>
      <button
        type="button"
        aria-label="Close contents"
        className="ltm-ruled-notebook-toc-overlay"
        onClick={onClose}
      />
      <aside className="ltm-ruled-notebook-toc-panel" role="dialog" aria-label="Contents">
        <div className="ltm-ruled-notebook-toc-header">
          <span className="text-label leading-4 font-semibold text-muted-foreground">Contents</span>
          <Button square onClick={onClose} title="Close contents">
            <X />
          </Button>
        </div>
        <ul className="ltm-ruled-notebook-toc-list">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={cn(
                  'ltm-ruled-notebook-toc-item',
                  item.pageIndex === pageIndex && 'ltm-ruled-notebook-toc-item-active',
                )}
                style={{ paddingLeft: `${12 + (item.level - 1) * 14}px` }}
                onClick={() => {
                  onGoTo(item.pageIndex)
                  onClose()
                }}
              >
                <span className="ltm-ruled-notebook-toc-item-label">{item.label}</span>
                <span className="ltm-ruled-notebook-toc-item-title">{item.title}</span>
                <span className="ltm-ruled-notebook-toc-item-page">{item.pageIndex + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </>
  )
}
