import { AlignLeft, Workflow } from 'lucide-react'

import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/** A panel of the editor, and its switch. */
export interface EditorPanelSwitchBlock { isOpen: boolean; toggle: () => void }

/** AI, Mindmap and Formatting, for the editor's own top row or a host's title bar. */
export default function EditorHeaderControlsBlock({ ai, mindmap, formatting, layout, inHostBar }: {
  /** Null: not offered here. */
  ai: EditorPanelSwitchBlock | null
  mindmap: EditorPanelSwitchBlock | null
  formatting: EditorPanelSwitchBlock
  /** `menu`: rows with their names, for a phone's … menu. Its bar has no room for them beside the file name. */
  layout: 'bar' | 'menu'
  inHostBar: boolean
}) {
  const isMenu = layout === 'menu'
  const controls = [
    { key: 'ai', name: 'AI', icon: APP_ICONS.ai, tools: 'AI tools', panel: ai },
    { key: 'mindmap', name: 'Mindmap', icon: Workflow, tools: 'mindmap tools', panel: mindmap },
    // Text lines, not a pencil: a pencil reads as "edit", which is already the mode you're in.
    { key: 'formatting', name: 'Formatting', icon: AlignLeft, tools: 'formatting', panel: formatting },
  ].flatMap(({ panel, ...control }) => (panel ? [{ ...control, isOpen: panel.isOpen, onClick: panel.toggle }] : []))
  return (
    <div
      className={cn(
        isMenu
          ? 'flex w-full flex-col gap-0.5'
          : 'flex items-center justify-end gap-1',
        !inHostBar && !isMenu && 'px-2 pt-1.5',
      )}
    >
      {controls.map(({ key, name, icon: Icon, isOpen, tools, onClick }) => {
        const label = `${isOpen ? 'Hide' : 'Show'} ${tools}`
        if (!isMenu) return <IconButtonBlock key={key} icon={Icon} label={label} on={isOpen} onClick={onClick} />
        return (
          <button
            key={key}
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            className={cn('inline-flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-reading leading-5 font-medium text-muted-foreground hover:bg-muted hover:text-foreground', isOpen && 'bg-muted text-foreground')}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {name}
          </button>
        )
      })}
    </div>
  )
}
