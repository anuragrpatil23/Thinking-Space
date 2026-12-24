import { X } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { ResizablePaneBlock } from '@/components/lego_blocks/units/ui/ResizablePaneBlock'
import { InspectorSectionBlock } from '@/components/lego_blocks/units/ui/InspectorPanelBlock'
import MarkdownTextBlock from '@/components/lego_blocks/units/ui/MarkdownTextBlock'
import { drawingDetailLinkBlock, type DrawingDetailsBlock } from '@/services/lego_blocks/units/drawingDetailsBlock'

// A drawing's details in the app's own side panel, beside the drawing (which
// is fitted to the room left). What the page gave is data (drawingDetailsBlock):
// it is laid out here, set in the app's type, and its only live links are the
// drawing's own steps and things. The page cannot style any of it.
//
// On top, what is in focus: the thing tapped last, else the step on now. Below,
// the page's sections (an overview, its words) in the order it gave them.

export function DrawingDetailsPaneBlock({ details, moments, now, thing, onStep, onThing, onPoint, onClose }: {
  details: DrawingDetailsBlock
  /** The steps' names, from the handshake. */
  moments: readonly string[]
  /** The step on now, from 1; 0 between steps. */
  now: number
  /** The thing in focus, or '' for the step. */
  thing: string
  onStep: (step: number) => void
  onThing: (id: string) => void
  /** Point at a thing in the drawing (a word pointing at it was hovered). */
  onPoint: (id: string) => void
  onClose: () => void
}) {
  const linkFor = (href: string | undefined) => {
    const link = drawingDetailLinkBlock(href, { steps: moments.length, things: details.things })
    if (!link) return null
    return link.kind === 'step' ? { onClick: () => onStep(link.step) } : { onClick: () => onThing(link.id), onHover: () => onPoint(link.id) }
  }
  const shown = details.things.find((t) => t.id === thing)
  const stepText = now ? details.steps[now - 1] ?? '' : ''
  const meta = shown ? 'In the drawing' : now ? `Step ${now} of ${moments.length}` : 'The drawing'
  const title = shown ? shown.title : now ? (moments[now - 1] ?? '').replace(/^\d+\.\s*/, '') : ''
  return (
    <ResizablePaneBlock paneId="drawing-details" label="Details of the drawing" defaultWidth={380}>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="text-label leading-4 text-muted-foreground">{meta}</p>
          <IconButtonBlock icon={X} label="Close the details" size="sm" onClick={onClose} />
        </div>
        {title && <h2 className="mt-1 text-lead font-semibold leading-snug first-letter:uppercase">{title}</h2>}
        {(shown ? shown.text : stepText) && (
          <div className="mt-2 text-body leading-relaxed"><MarkdownTextBlock text={shown ? shown.text : stepText} linkFor={linkFor} /></div>
        )}
        {shown && now > 0 && (
          <Button type="button" onClick={() => onThing('')} variant="outline" size="sm" className="mt-3">Back to step {now}</Button>
        )}
        {details.sections.map((s, i) => (
          <InspectorSectionBlock key={`${i}-${s.title}`} label={s.title}>
            <div className="text-body leading-relaxed"><MarkdownTextBlock text={s.text} linkFor={linkFor} /></div>
          </InspectorSectionBlock>
        ))}
      </div>
    </ResizablePaneBlock>
  )
}
