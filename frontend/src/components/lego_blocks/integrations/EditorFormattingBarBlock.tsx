import { RotateCcw, RotateCw, Workflow } from 'lucide-react'

import type { EditorPanelSwitchBlock } from '@/components/lego_blocks/integrations/EditorHeaderControlsBlock'
import MarkdownTableOfContentsBlock from '@/components/lego_blocks/integrations/MarkdownTableOfContentsBlock'
import {
  TOOLBAR_COMMAND_IDS_BLOCK,
  getEditorCommandBlock,
  type EditorPatchFactoryBlock,
} from '@/components/lego_blocks/units/editorCommandsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { cn } from '@/lib/utils'

/** The formatting bar over the note's text. */
export default function EditorFormattingBarBlock({
  text, currentLine, compactMobile, className, applyPatch, onSelectHeading, onUndo, onRedo, ai, mindmap,
}: {
  text: string
  currentLine: number
  compactMobile: boolean
  className?: string
  applyPatch: (patch: EditorPatchFactoryBlock) => void
  onSelectHeading: (line: number) => void
  onUndo: () => void
  onRedo: () => void
  /** Null: this editor has no such panel. */
  ai: EditorPanelSwitchBlock | null
  mindmap: EditorPanelSwitchBlock | null
}) {
  return (
    <div className={cn("sticky top-0 z-30 flex flex-wrap items-center gap-0.5 border-b border-border/20 bg-background p-2", /* a phone: one sideways row of 44pt controls, as iOS's format bar */ compactMobile && 'flex-nowrap gap-0 overflow-x-auto overscroll-x-contain px-1 py-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&_button]:inline-flex [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:items-center [&_button]:justify-center', className)}>
      {TOOLBAR_COMMAND_IDS_BLOCK.map((id) => {
        const command = getEditorCommandBlock(id)
        if (!command) return null
        return <IconButtonBlock key={command.id} icon={command.icon} label={command.label} onClick={() => applyPatch(command.patch)} />
      })}
      <MarkdownTableOfContentsBlock
        content={text}
        currentLine={currentLine}
        compact={compactMobile}
        onSelectHeading={(heading) => onSelectHeading(heading.line)}
      />
      <IconButtonBlock icon={RotateCcw} label="Undo" onClick={onUndo} />
      <IconButtonBlock icon={RotateCw} label="Redo" onClick={onRedo} />
      {(ai || mindmap) && (
        <span className="mx-1 h-4 w-px bg-border/60" aria-hidden="true" />
      )}
      {ai && <IconButtonBlock icon={APP_ICONS.ai} label={ai.isOpen ? 'Hide AI tools' : 'Show AI tools'} on={ai.isOpen} onClick={ai.toggle} />}
      {mindmap && <IconButtonBlock icon={Workflow} label={mindmap.isOpen ? 'Hide mindmap tools' : 'Show mindmap tools'} on={mindmap.isOpen} onClick={mindmap.toggle} />}
    </div>
  )
}
