// The bar over a web page document: where it is, and what can be done with the page.
import { useCallback, useState } from 'react'
import { ChevronLeft, Globe, Link2, X } from 'lucide-react'
import { DocumentExplorerButtonBlock } from '@/components/lego_blocks/units/DocumentExplorerButtonBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'

export default function UrlHeaderBlock({ url, path, canGoBack, onBack, onReload, onOpenOutside, onClose }: {
  /** Where the page is now. */
  url: string
  path?: string
  canGoBack: boolean
  /** Left out where the page's own history cannot be reached. */
  onBack?: () => void
  onReload: () => void
  onOpenOutside: () => void
  onClose?: () => void
}) {
  // The page's current address, with a brief check as the only confirmation
  const [linkCopied, setLinkCopied] = useState(false)
  const copyLink = useCallback(async () => {
    if (!url) return
    await copyTextToClipboardBlock(url)
    setLinkCopied(true)
    window.setTimeout(() => setLinkCopied(false), 1500)
  }, [url])

  return (
    <div className="ts-doc-header flex shrink-0 items-center gap-2 border-b border-border/50 px-4 py-2">
      {onBack && (
        <IconButtonBlock icon={ChevronLeft} label="Go back" disabled={!canGoBack} onClick={onBack} />
      )}
      <Globe className="h-3.5 w-3.5 shrink-0 text-tone-blue-vivid" />
      <span data-one-line className="min-w-0 flex-1 truncate text-label leading-4 text-muted-foreground">{url}</span>
      <IconButtonBlock icon={APP_ICONS.refresh} label="Reload" onClick={onReload} />
      <IconButtonBlock icon={Link2} label="Copy link" done={linkCopied ? 'Copied' : null} onClick={() => { void copyLink() }} />
      <IconButtonBlock icon={APP_ICONS.openOutside} label="Open in external browser" onClick={onOpenOutside} />
      {onClose && <DocumentExplorerButtonBlock path={path} onClose={onClose} />}
      {onClose && (
        <IconButtonBlock icon={X} label="Close" onClick={onClose} />
      )}
    </div>
  )
}
