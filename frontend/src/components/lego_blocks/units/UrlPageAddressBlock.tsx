import { Undo2 } from 'lucide-react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

/** An address as a person reads it: no `https://`, no `www.`, no slash at the end. */
function shortAddress(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}

/** An open web page's address, for a bar that is already there, and the way back once a click in the page led on. */
export function UrlPageAddressBlock({ url, onBack }: { url: string; onBack?: () => void }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-0.5">
      {/* With no room for a readable piece of it, the address wraps under the first, empty, item and out of sight */}
      <span className="flex h-7 min-w-0 flex-1 flex-wrap overflow-hidden pl-3 pr-1.5">
        <span aria-hidden className="h-7 w-px" />
        <span title={url} data-one-line className="min-w-28 flex-1 basis-0 select-text truncate text-right text-label leading-7 text-muted-foreground">{shortAddress(url)}</span>
      </span>
      {/* Not a chevron: those beside it go to the previous and next story */}
      {onBack && <IconButtonBlock className="h-7 min-h-0 w-7 min-w-0 shrink-0" icon={Undo2} label="Back in the page" onClick={onBack} />}
      <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />
    </span>
  )
}
