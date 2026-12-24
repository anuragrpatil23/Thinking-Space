// Renaming a file or folder where its row stands in the explorer.
import InlineEditorBlock from '@/components/lego_blocks/units/ui/InlineEditorBlock'
import type { ExplorerRowsFromBlock } from '@/components/lego_blocks/units/explorerRowPartsBlock'

/** The name being typed, in the row's own place. */
export default function ExplorerRowRenameBlock({ from, value, label, className }: { from: Pick<ExplorerRowsFromBlock, 'setInlineRename' | 'renameJustOpenedRef' | 'commitInlineRename' | 'cancelInlineRename'>; value: string; label: string; className: string }) {
  const { setInlineRename, renameJustOpenedRef, commitInlineRename, cancelInlineRename } = from
  return (
    <InlineEditorBlock
      autoFocus
      selectOnFocus
      markdown={false}
      value={value}
      onChange={next => setInlineRename(prev => prev ? { ...prev, value: next } : prev)}
      onCommit={() => { if (!renameJustOpenedRef.current) void commitInlineRename() }}
      onCancel={cancelInlineRename}
      onBlur={() => { void commitInlineRename() }}
      className={`${className} flex h-5 min-w-0 flex-1 items-center overflow-hidden rounded px-1.5 text-body`}
      ariaLabel={label}
    />
  )
}
