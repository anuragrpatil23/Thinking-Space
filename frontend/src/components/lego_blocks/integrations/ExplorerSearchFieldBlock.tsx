import type { RefObject } from 'react'
import UniversalSearchBlock from '@/components/lego_blocks/integrations/UniversalSearchBlock'
import { UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK } from '@/components/lego_blocks/units/universalSearchPresetBlock'

/** The words the file list is searched by. `onFold`: left empty or on Escape, the field goes back into its ⌕. */
export default function ExplorerSearchFieldBlock({ calm, inputRef, query, onQueryChange, onFold }: {
  /** In the calm header of the desktop and iPad */
  calm: boolean
  inputRef: RefObject<HTMLInputElement>
  query: string
  onQueryChange: (query: string) => void
  onFold: (() => void) | undefined
}) {
  return (
    <div data-ltm-page-search
      className="flex w-full items-center"
      /* A search opened from the ⌕ folds back once it is left empty. */
      onBlur={onFold ? () => { if (!query) onFold() } : undefined}
      onKeyDown={onFold ? (event) => {
        if (event.key === 'Escape') {
          onFold()
        }
      } : undefined}
    >
      <UniversalSearchBlock
        inputRef={calm ? inputRef : undefined}
        {...UNIVERSAL_SEARCH_INLINE_FILTER_PRESET_BLOCK}
        {...(calm ? {
          /* A soft filled pill rather than an outlined form field: it
             reads as part of the panel until you use it. */
          inputClassName: 'h-9 rounded-lg border border-transparent bg-muted/60 pl-9 pr-3 text-body text-foreground outline-none ring-0 transition-colors placeholder:text-muted-foreground/70 hover:bg-muted focus:border-border focus:bg-background focus:ring-0 focus:ring-offset-0',
        } : {})}
        items={[]}
        query={query}
        onQueryChange={onQueryChange}
        onSelect={() => {}}
        getItemKey={(value) => value}
        getItemLabel={(value) => value}
        placeholder={calm ? 'Search files' : 'Filter files…'}
        className="w-full"
      />
    </div>
  )
}
