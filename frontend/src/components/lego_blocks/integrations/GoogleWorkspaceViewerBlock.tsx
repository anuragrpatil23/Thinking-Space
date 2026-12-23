import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { useElectronWebviewLoadErrorBlock } from '@/components/lego_blocks/hooks/shared/useElectronWebviewLoadErrorBlock'
import { useRouteActivityBlock } from '@/components/lego_blocks/hooks/shared/useRouteActivityBlock'
import { useWindowActivityBlock } from '@/components/lego_blocks/hooks/shared/useWindowActivityBlock'
import { DocumentFailedBlock } from '@/components/lego_blocks/units/DocumentStateBlock'
import { EmptyStateBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { cn } from '@/lib/utils'
import { openExternalUrlOrch } from '@/services/orchestrators/fileSystemOrch'

const GOOGLE_WEBVIEW_PARTITION_BLOCK = 'persist:thinking-space-google'
const GOOGLE_WEBVIEW_UNLOAD_DELAY_MS = 3 * 60 * 60 * 1000

interface GoogleWorkspaceViewerBlockProps {
  url: string
  title: string
  className?: string
}

function isTrustedGoogleWorkspaceUrlBlock(value: string): boolean {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    return host === 'google.com'
      || host.endsWith('.google.com')
      || host.endsWith('.googleusercontent.com')
  } catch {
    return false
  }
}

function GoogleWorkspaceViewerBlock({
  url,
  title,
  className,
}: GoogleWorkspaceViewerBlockProps) {
  const isElectronRuntime = Boolean(window.electronAPI?.isElectron)
  const routeActive = useRouteActivityBlock()
  const windowActive = useWindowActivityBlock()
  const trustedUrl = useMemo(() => isTrustedGoogleWorkspaceUrlBlock(url), [url])
  const webviewRef = useRef<HTMLElement | null>(null)
  const shouldPauseWebview = isElectronRuntime && (!routeActive || !windowActive)
  const [webviewMounted, setWebviewMounted] = useState(() => !shouldPauseWebview)
  const [webviewInstanceKey, setWebviewInstanceKey] = useState(0)
  const loadError = useElectronWebviewLoadErrorBlock({
    enabled: isElectronRuntime && trustedUrl && webviewMounted,
    webviewRef,
    resolvedUrl: url,
    logSource: 'google-workspace-webview',
  })
  const handleReloadWebview = useCallback(() => {
    setWebviewMounted(true)
    setWebviewInstanceKey(value => value + 1)
  }, [])
  const handleOpenExternal = useCallback(() => {
    void openExternalUrlOrch(url).catch(() => undefined)
  }, [url])

  useEffect(() => {
    if (!isElectronRuntime) return
    if (!shouldPauseWebview) {
      setWebviewMounted(true)
      return
    }

    const timeoutId = window.setTimeout(() => {
      setWebviewMounted(false)
    }, GOOGLE_WEBVIEW_UNLOAD_DELAY_MS)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [isElectronRuntime, shouldPauseWebview])

  if (!trustedUrl) {
    return (
      <DocumentFailedBlock message="This address is not a Google Doc or Sheet. Only those can be shown here." />
    )
  }

  if (isElectronRuntime) {
    if (loadError) {
      return (
        <div className={cn('flex h-full min-h-0 items-center justify-center bg-background p-6', className)}>
          <EmptyStateBlock
            fill
            icon={APP_ICONS.warning}
            title="Google could not show this page here"
            description={loadError}
            action={{ label: 'Open in browser', onClick: handleOpenExternal, icon: APP_ICONS.openOutside }}
          />
        </div>
      )
    }

    return (
      <div className="relative h-full min-h-0">
        {webviewMounted ? (
          <webview
            key={webviewInstanceKey}
            ref={webviewRef}
            title={title}
            src={url}
            partition={GOOGLE_WEBVIEW_PARTITION_BLOCK}
            allowpopups
            className={cn('h-full min-h-0 w-full bg-background', className)}
          />
        ) : (
          <div className={cn('flex h-full min-h-0 w-full items-center justify-center bg-background p-6', className)}>
            <EmptyStateBlock
              fill
              icon={APP_ICONS.openOutside}
              title="This page went to sleep"
              description="It had not been looked at for a few hours. Load it again to go on."
              action={{ label: 'Load it again', onClick: handleReloadWebview, icon: APP_ICONS.refresh }}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <iframe
      title={title}
      src={url}
      className={cn('h-full min-h-0 w-full bg-background', className)}
      allow="clipboard-read; clipboard-write"
    />
  )
}

export default memo(GoogleWorkspaceViewerBlock)
