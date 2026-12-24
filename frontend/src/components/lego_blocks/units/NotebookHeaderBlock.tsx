import { BookOpenText, Eraser, List, X } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'

export type NotebookToolBlock = 'off' | 'pen' | 'eraser'

/** A ruled notebook's name, its tools, and how far through it is. */
export function NotebookHeaderBlock({ title, pageIndex, pageCount, tool, onTool, contents, onClose }: {
  title: string
  pageIndex: number
  pageCount: number
  tool: NotebookToolBlock
  onTool: (tool: NotebookToolBlock) => void
  contents: { empty: boolean; open: boolean; onToggle: () => void }
  onClose?: () => void
}) {
  const count = Math.max(pageCount, 1)
  return (
    <header className="relative flex shrink-0 items-center justify-between gap-3 border-b border-border/50 px-4 py-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-label font-medium text-muted-foreground">
          <BookOpenText className="h-4 w-4" />
          <span>Notebook view</span>
        </div>
        <h2 className="truncate pt-1 text-title font-semibold text-foreground">{title}</h2>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden text-label leading-4 text-muted-foreground sm:inline">
          {pageIndex + 1} / {count}
        </span>
        <Button
          square
          onClick={() => onTool(tool === 'pen' ? 'off' : 'pen')}
          title={tool === 'pen' ? 'Disable pencil' : 'Annotate with pencil'}
          on={tool === 'pen'}
        >
          <APP_ICONS.edit />
        </Button>
        <Button
          square
          onClick={() => onTool(tool === 'eraser' ? 'off' : 'eraser')}
          title={tool === 'eraser' ? 'Disable eraser' : 'Erase ink'}
          on={tool === 'eraser'}
        >
          <Eraser />
        </Button>
        <Button
          square
          onClick={contents.onToggle}
          title="Contents"
          disabled={contents.empty}
          aria-expanded={contents.open}
        >
          <List />
        </Button>
        {onClose ? (
          <Button square onClick={onClose} title="Close notebook view">
            <X />
          </Button>
        ) : null}
      </div>
      <div
        className="ltm-ruled-notebook-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={pageIndex + 1}
      >
        <div
          className="ltm-ruled-notebook-progress-fill"
          style={{
            width: `${Math.min(100, ((pageIndex + 1) / count) * 100)}%`,
          }}
        />
      </div>
    </header>
  )
}
