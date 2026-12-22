import { Check, ExternalLink, Link2, RotateCw, Undo2 } from 'lucide-react'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'

const ICON_CLASS = 'h-7 min-h-0 w-7 min-w-0 shrink-0'

/** A web page's own buttons, for a bar that is already there (UrlDocumentBlock's `controlsHost`). */
export function UrlPageControlsBlock({ url, canGoBack, linkCopied, onBack, onReload, onCopyLink, onOpenExternal }: {
  url: string
  canGoBack: boolean
  linkCopied: boolean
  onBack: () => void
  onReload: () => void
  onCopyLink: () => void
  onOpenExternal: () => void
}) {
  return (
    <>
      {/* Not a chevron: those beside it go to the previous and next story */}
      {canGoBack && <IconButtonBlock className={ICON_CLASS} icon={Undo2} label="Back in the page" onClick={onBack} />}
      <IconButtonBlock className={ICON_CLASS} icon={RotateCw} label="Reload the page" onClick={onReload} />
      <IconButtonBlock className={ICON_CLASS} icon={linkCopied ? Check : Link2} label={linkCopied ? 'Copied' : `Copy link: ${url}`} onClick={onCopyLink} />
      <IconButtonBlock className={ICON_CLASS} icon={ExternalLink} label="Open in the browser" onClick={onOpenExternal} />
      <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />
    </>
  )
}
