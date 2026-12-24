import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'
import { UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK } from '@/components/lego_blocks/integrations/universalSearchPresetBlock'
import type { useWikilinkPickerBlock } from '@/components/lego_blocks/hooks/shared/useWikilinkPickerBlock'
import { deriveWikilinkLabelBlock, type WikilinkSuggestionBlock } from '@/services/lego_blocks/integrations/obsidianWikilinkBlock'

/** The notes to link to, over the top of the editor, while a `[[` is open. */
export default function EditorWikilinkPickerBlock({
  open, query, suggestions, loading, onQueryChange, onSelect, onOpenChange, onEscape,
}: ReturnType<typeof useWikilinkPickerBlock>['picker']) {
  if (!open) return null
  return (
    <div className="pointer-events-none absolute inset-x-3 top-2 z-40">
      <div className="pointer-events-auto ml-auto w-full max-w-xl rounded-lg border border-border/60 bg-background p-2 shadow-2xl">
        <UniversalSearchBlock<WikilinkSuggestionBlock>
          {...UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK}
          items={suggestions}
          query={query}
          onQueryChange={onQueryChange}
          onSelect={onSelect}
          getItemKey={(item) => `${item.path}::${item.target}`}
          getItemLabel={(item) => deriveWikilinkLabelBlock(item.target, null)}
          getItemDescription={(item) => item.path}
          getItemSearchCandidates={(item) => [item.target, item.path, deriveWikilinkLabelBlock(item.target, null)]}
          selectedItemKey={null}
          open={open}
          onOpenChange={onOpenChange}
          onEscapeKeyDown={onEscape}
          placeholder="Link a note…"
          emptyMessage={
            loading
              ? 'Searching notes…'
              : (UNIVERSAL_SEARCH_DROPDOWN_PRESET_BLOCK.emptyMessage ?? 'No matches found.')
          }
        />
      </div>
    </div>
  )
}
