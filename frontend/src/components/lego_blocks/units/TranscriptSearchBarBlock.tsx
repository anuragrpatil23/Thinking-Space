import type { RefObject } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'

/** Search + key hints. Keys work anywhere in the drawer; the hints are the only
 *  place they are discoverable. */
export default function TranscriptSearchBarBlock({ inputRef, query, onQuery, onStep, hits }: {
  inputRef: RefObject<HTMLInputElement>
  query: string
  onQuery: (query: string) => void
  onStep: (dir: 1 | -1) => void
  /** Null while nothing is searched for. */
  hits: { count: number; cursor: number } | null
}) {
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-border/40 px-5 py-1.5 font-mono text-caption text-muted-foreground">
      <APP_ICONS.search className="h-3.5 w-3.5 shrink-0 opacity-60" />
      <InputBlock bare
        ref={inputRef}
        value={query}
        onChange={e => onQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); onStep(e.shiftKey ? -1 : 1) }
        }}
        placeholder="search transcript"
        className="min-w-0 flex-1 bg-transparent text-foreground/90"
      />
      {hits && (
        <span className="shrink-0 tabular-nums">
          {hits.count ? `${hits.cursor || '–'}/${hits.count}` : 'no matches'}
        </span>
      )}
      <span className="hidden shrink-0 text-muted-foreground/50 sm:inline">
        / search · n/N next · j/k prompts
      </span>
    </div>
  )
}
