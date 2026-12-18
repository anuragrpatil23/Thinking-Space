import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { InlineEditorBlock, preloadInlineEditorBlock, type InlineEditorBlockHandle, type InlineEditorBlockProps } from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import { SETTINGS_CONTROL_CLASS_BLOCK } from '@/components/lego_blocks/units/SettingsGroupBlock'


/** One line of plain text in a settings row. Types like New Note; `bare` drops
 *  the box for a title typed in place; `blurOnCommit` makes Enter leave the
 *  field, so a save-on-blur row saves once. */
export function SettingsTextInputBlock({
  className,
  bare = false,
  blurOnCommit = false,
  onCommit,
  ...props
}: Omit<InlineEditorBlockProps, 'surface' | 'className' | 'markdown'> & {
  className?: string
  bare?: boolean
  blurOnCommit?: boolean
}) {
  const editorRef = useRef<InlineEditorBlockHandle | null>(null)
  useEffect(() => { preloadInlineEditorBlock() }, [])
  return (
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); editorRef.current?.focus() } }}
      className={cn(bare ? 'flex items-center' : cn(SETTINGS_CONTROL_CLASS_BLOCK, 'flex items-center focus-within:border-ring'), className)}
    >
      <InlineEditorBlock
        {...props}
        ref={editorRef}
        markdown={false}
        className="min-w-0 flex-1 overflow-hidden"
        onCommit={blurOnCommit
          ? () => { const active = document.activeElement; if (active instanceof HTMLElement) active.blur() }
          : onCommit}
      />
    </div>
  )
}
