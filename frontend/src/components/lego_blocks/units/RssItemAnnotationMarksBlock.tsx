import { useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { useRssItemAnnotationsBlock } from '@/components/lego_blocks/hooks/shared/useRssItemAnnotationsBlock'

// Small text chips for the marks optional modules put on an article (see
// rssItemAnnotationBlock). Renders nothing when there are none.
export default function RssItemAnnotationMarksBlock({
  itemId,
  className,
}: {
  itemId: string
  className?: string
}) {
  const annotate = useRssItemAnnotationsBlock()
  const navigate = useNavigate()
  const marks = annotate(itemId)
  if (marks.length === 0) return null
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1', className)}>
      {marks.map((mark) => (
        <button
          key={mark.label}
          type="button"
          title={mark.title}
          onClick={(event) => {
            event.stopPropagation()
            event.preventDefault()
            mark.onOpen({ navigate })
          }}
          className="rounded border border-border bg-background px-1.5 py-px text-micro font-medium leading-tight text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
        >
          {mark.label}
        </button>
      ))}
    </span>
  )
}
