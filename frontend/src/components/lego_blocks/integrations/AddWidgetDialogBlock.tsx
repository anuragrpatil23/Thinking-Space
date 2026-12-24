import type { ReactNode } from 'react'
import { AppWindow } from 'lucide-react'
import WidgetCardBlock from '@/components/lego_blocks/units/WidgetCardBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { usePersonalTabNameBlock } from '@/components/lego_blocks/hooks/usePersonalTabNameBlock'
import { WorkspaceSectionLabelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { APP_WIDGETS_BLOCK, TAB_WIDGETS_BLOCK, type WidgetBlock } from '@/components/lego_blocks/units/widgetsBlock'

const PICTURE = { w: 184, h: 120 }

/** One widget to add: a small live picture of it, its name and a line. */
function WidgetChoiceBlock({ name, says, onPick, children }: { name: string; says: string; onPick: () => void; children: ReactNode }) {
  return (
    // The picture is not in the button: it has buttons of its own, out of reach here. The button's press covers it.
    <div className="group relative flex flex-col">
      <div ref={element => element?.setAttribute('inert', '')} aria-hidden className="w-full overflow-hidden rounded-panel bg-muted transition-shadow group-hover:shadow-card-over" style={{ height: PICTURE.h }}>{children}</div>
      <button type="button" onClick={onPick} className="mt-2 text-left text-body font-semibold outline-none after:absolute after:inset-0 after:rounded-panel focus-visible:after:ring-2 focus-visible:after:ring-ring">{name}</button>
      <p className="text-label text-muted-foreground">{says}</p>
    </div>
  )
}

/** The widget itself, at a size of its own, drawn smaller. */
function LivePictureBlock({ widget }: { widget: WidgetBlock }) {
  const scale = PICTURE.w / widget.size.w
  return (
    <div style={{ width: widget.size.w, height: PICTURE.h / scale, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
      <WidgetCardBlock widgetId={widget.id} name={widget.name} width={widget.size.w} height={PICTURE.h / scale} isSeen isDark={false} />
    </div>
  )
}

/** One a tab brings, with the tab's name as the person has it. */
function TabWidgetChoiceBlock({ widget, tab, onPick }: { widget: WidgetBlock; tab: { id: string; label: string }; onPick: () => void }) {
  const tabName = usePersonalTabNameBlock(tab.id, tab.label)
  return (
    <WidgetChoiceBlock name={widget.name} says={`${tabName} · ${widget.says}`} onPick={onPick}>
      <LivePictureBlock widget={widget} />
    </WidgetChoiceBlock>
  )
}

const GRID = 'grid grid-cols-2 gap-4 pb-1 sm:grid-cols-3'

/** "Add widget…" on the canvas: everything that can be put on it. */
export default function AddWidgetDialogBlock({ onPick, onPickWebsite, onClose }: {
  onPick: (widget: WidgetBlock) => void
  /** Part of a website is picked on the site itself, in a window of its own. */
  onPickWebsite: () => void
  onClose: () => void
}) {
  return (
    <DialogBlock title="Add widget" width={640} onClose={onClose} footer={<Button type="button" variant="outline" onClick={onClose}>Cancel</Button>}>
      <div className={GRID}>
        {APP_WIDGETS_BLOCK.map(widget => (
          <WidgetChoiceBlock key={widget.id} name={widget.name} says={widget.says} onPick={() => onPick(widget)}>
            <LivePictureBlock widget={widget} />
          </WidgetChoiceBlock>
        ))}
        <WidgetChoiceBlock name="Part of a website" says="A piece of a page, live" onPick={onPickWebsite}>
          <span className="flex h-full items-center justify-center"><AppWindow className="h-8 w-8 text-muted-foreground" aria-hidden /></span>
        </WidgetChoiceBlock>
      </div>
      {TAB_WIDGETS_BLOCK.length > 0 && (
        <section className="space-y-2">
          <WorkspaceSectionLabelBlock>From your tabs</WorkspaceSectionLabelBlock>
          <div className={GRID}>
            {TAB_WIDGETS_BLOCK.map(widget => widget.tab && <TabWidgetChoiceBlock key={widget.id} widget={widget} tab={widget.tab} onPick={() => onPick(widget)} />)}
          </div>
        </section>
      )}
    </DialogBlock>
  )
}
