// The sources menu in the Feed's bar, and what a theme's digest is when it is opened from a list. The lists by day
// are RssReadingListBlock (desktop) and RssPhoneListBlock (iPhone).

import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { useRef, useState } from 'react'
import type { RssThemeDigestBlock } from '@/services/lego_blocks/units/rssStoryBlock'
import { ChipBlock } from '@/components/lego_blocks/units/ui/ChipBlock'
import { PopoverBlock } from '@/components/lego_blocks/units/ui/PopoverBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'

/** A theme's digest as opened from the list: its key, the label the list shows, the digest. */
export interface RssThemeDigestEntryBlock {
  key: string
  theme: string
  digest: RssThemeDigestBlock
}

// Which sources the day inbox shows: a pill beside Unread that opens a small
// menu of sources to tick; the choice holds on every day.
export function RssSourceFilterBlock({ options, chosen, onChange }: {
  options: Array<{ feedId: string; title: string }>
  chosen: string[]
  onChange: (feedIds: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const chip = useRef<HTMLButtonElement>(null)
  const chosenSet = new Set(chosen)
  const active = options.filter(option => chosenSet.has(option.feedId))
  const sorted = [...options].sort((a, b) => a.title.localeCompare(b.title))
  const toggle = (feedId: string) => onChange(chosenSet.has(feedId) ? chosen.filter(id => id !== feedId) : [...chosen, feedId])
  const label = active.length === 0 ? 'All sources' : active.length === 1 ? active[0].title : `${active.length} sources`
  return (
    <div className="relative min-w-0">
      <ChipBlock
        ref={chip}
        menu
        // On only while some are picked: with none it is a menu, and says so by its words.
        on={active.length > 0 || undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(prev => !prev)}
        title={active.length > 0 ? active.map(option => option.title).join(', ') : 'Show only some sources'}
      >
        {label}
      </ChipBlock>
      {open && (
        <PopoverBlock anchor={chip} align="center" width={256} label="Show sources" onClose={() => setOpen(false)} scroll={false} className="flex flex-col rounded-panel text-label">
          <div className="flex items-center justify-between border-b-[0.5px] border-border/60 px-3 py-2">
            <span className="font-semibold text-foreground/80">Show sources</span>
            <Button variant="link" size="sm" onClick={() => onChange([])} disabled={active.length === 0}>All</Button>
          </div>
          <div className="max-h-72 min-h-0 overflow-y-auto py-1">
            {sorted.map(option => (
              <label key={option.feedId} className="flex items-center gap-2.5 px-3 py-1.5 hover:bg-muted">
                <InputBlock type="checkbox" checked={chosenSet.has(option.feedId)} onChange={() => toggle(option.feedId)} />
                <span className="truncate text-foreground/80">{option.title}</span>
              </label>
            ))}
          </div>
        </PopoverBlock>
      )}
    </div>
  )
}
