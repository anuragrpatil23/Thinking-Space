import { useEffect, useState } from 'react'
import { Check, RotateCw, Undo2 } from 'lucide-react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'

const ICON_CLASS = 'h-7 min-h-0 w-7 min-w-0 shrink-0'

/** An address as a person reads it: no `https://`, no `www.`, no slash at the end. */
function shortAddress(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
}

/** A web page's address and its buttons, for a bar that is already there (UrlDocumentBlock's
 *  `controlsHost`). Without `onReload` it is for a story shown as text: the way to its page. */
export function UrlPageControlsBlock({ url, onBack, onReload }: {
  url: string
  /** Given while there is a page to go back to */
  onBack?: () => void
  onReload?: () => void
}) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])
  const openOutside = () => {
    if (window.electronAPI?.openExternal) void window.electronAPI.openExternal(url)
    else window.open(url, '_blank', 'noopener,noreferrer')
  }
  return (
    <>
      {/* With no room for a readable piece of it, the address wraps under the first, empty, item and out of sight */}
      <span className="flex h-7 min-w-0 flex-1 flex-wrap overflow-hidden pl-3 pr-1.5">
        <span aria-hidden className="h-7 w-px" />
        <span title={url} className="min-w-28 flex-1 basis-0 select-text truncate text-right text-label leading-7 text-muted-foreground">{shortAddress(url)}</span>
      </span>
      {/* Not a chevron: those beside it go to the previous and next story */}
      {onBack && <IconButtonBlock className={ICON_CLASS} icon={Undo2} label="Back in the page" onClick={onBack} />}
      {onReload && <IconButtonBlock className={ICON_CLASS} icon={RotateCw} label="Reload the page" onClick={onReload} />}
      <IconButtonBlock className={ICON_CLASS} icon={copied ? Check : APP_ICONS.link} label={copied ? 'Copied' : 'Copy link'} onClick={() => { void copyTextToClipboardBlock(url).then(() => setCopied(true)) }} />
      <IconButtonBlock className={ICON_CLASS} icon={APP_ICONS.openOutside} label="Open in the browser" onClick={openOutside} />
      <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />
    </>
  )
}
