import { cn } from '@/lib/utils'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'

/** One quiet line above a story shown as text because its site asked for a
 *  "verify you are human" check. Both ways to the page itself stay open. */
export default function RssSiteCheckLineBlock({ link, short, onTryPage }: {
  link: string
  /** The text below is only the feed's teaser */
  short: boolean
  onTryPage: () => void
}) {
  const openInBrowser = () => {
    if (window.electronAPI?.openExternal) void window.electronAPI.openExternal(link)
    else window.open(link, '_blank', 'noopener,noreferrer')
  }
  const button = cn('shrink-0 rounded-sm font-medium text-foreground underline-offset-2 hover:underline', FOCUS_RING_CLASS_BLOCK)
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border px-7 py-2 text-label text-muted-foreground">
      <span className="min-w-0">
        {short
          ? 'This site asked for a check that does not finish here. The feed has only a teaser.'
          : 'The story, from the feed. The site’s own page asks for a check that only finishes in your browser.'}
      </span>
      <span className="flex shrink-0 gap-4">
        <button type="button" className={button} onClick={openInBrowser}>Open in the browser</button>
        <button type="button" className={button} onClick={onTryPage}>Try the page</button>
      </span>
    </div>
  )
}
