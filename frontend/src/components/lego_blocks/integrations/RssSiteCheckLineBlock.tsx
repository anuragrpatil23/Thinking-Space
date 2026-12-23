import { Button } from '@/components/lego_blocks/units/ui/button'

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
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border px-7 py-2 text-label text-muted-foreground">
      <span className="min-w-0">
        {short
          ? 'This site asked for a check that does not finish here. The feed has only a teaser.'
          : 'The story, from the feed. The site’s own page asks for a check that only finishes in your browser.'}
      </span>
      <span className="flex shrink-0 gap-4">
        <Button variant="link" size="sm" onClick={openInBrowser}>Open in the browser</Button>
        <Button variant="link" size="sm" onClick={onTryPage}>Try the page</Button>
      </span>
    </div>
  )
}
