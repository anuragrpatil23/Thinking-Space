import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import { SpinnerBlock } from '@/components/lego_blocks/units/ui/SpinnerBlock'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'

interface EnvStatus {
  nodeVersion: string | null
  nodeMeetsMinimum: boolean
  npmVersion: string | null
  depsInstalled: boolean
  isGitRepo: boolean
  gitBranch: string | null
}

interface LogEntry {
  message: string
  type: 'info' | 'error' | 'success'
}

type InstallState = 'idle' | 'running' | 'done' | 'error'

const MIN_APP_BUILD_NODE_MAJOR = 22
const NODE_DOWNLOAD_URL = 'https://nodejs.org/en/download'

function parseNodeMajor(version: string | null): number {
  if (!version) return 0
  const match = version.match(/v?(\d+)/)
  return match ? parseInt(match[1], 10) : 0
}

function StatusRow({
  ok,
  label,
  detail,
  action,
}: {
  ok: boolean | null
  label: string
  detail?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 py-2">
      <span className="mt-0.5 shrink-0" role="img" aria-label={ok === null ? 'Not checked yet' : ok ? 'Ready' : 'Missing'}>
        {ok === null ? <SpinnerBlock className="h-4 w-4 text-muted-foreground" /> : ok ? <APP_ICONS.done className="h-4 w-4 text-success-strong" /> : <APP_ICONS.error className="h-4 w-4 text-destructive" />}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-reading leading-5 text-foreground">{label}</span>
          {detail && (
            <span className="text-label leading-4 text-muted-foreground">{detail}</span>
          )}
        </div>
        {action && <div>{action}</div>}
      </div>
    </div>
  )
}

interface SourceEnvCheckBlockProps {
  onStatusChange?: (status: EnvStatus) => void
}

export default function SourceEnvCheckBlock({ onStatusChange }: SourceEnvCheckBlockProps = {}) {
  const [status, setStatus] = useState<EnvStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [installState, setInstallState] = useState<InstallState>('idle')
  const [logs, setLogs] = useState<LogEntry[]>([])
  const logEndRef = useRef<HTMLDivElement>(null)
  const onStatusChangeRef = useRef(onStatusChange)
  useEffect(() => { onStatusChangeRef.current = onStatusChange }, [onStatusChange])

  const check = useCallback(async () => {
    if (!isElectron()) return
    setChecking(true)
    try {
      const result = await window.electronAPI!.sourceEnvCheck!()
      setStatus(result)
      onStatusChangeRef.current?.(result)
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    void check()
  }, [check])

  // Subscribe to install events
  useEffect(() => {
    if (!isElectron()) return
    const api = window.electronAPI!
    const unsubProgress = api.onSourceInstallProgress?.((entry) => {
      setLogs(prev => [...prev, { message: entry.message, type: entry.type as 'info' | 'error' | 'success' }])
    })
    const unsubDone = api.onSourceInstallDone?.((result) => {
      if (result.ok) {
        setInstallState('done')
        setLogs(prev => [...prev, { message: 'Dependencies installed successfully.', type: 'success' }])
        // Re-check env after install
        void check()
      } else {
        setInstallState('error')
        setLogs(prev => [...prev, { message: result.error ?? 'Install failed.', type: 'error' }])
      }
    })
    return () => {
      unsubProgress?.()
      unsubDone?.()
    }
  }, [check])

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  const handleInstall = async () => {
    setInstallState('running')
    setLogs([])
    const result = await window.electronAPI!.sourceInstallDeps!()
    if (!result.ok) {
      setInstallState('error')
      setLogs([{ message: result.error ?? 'Failed to start install.', type: 'error' }])
    }
  }

  const handleOpenNodeDownload = async () => {
    await window.electronAPI!.openExternal!(NODE_DOWNLOAD_URL)
  }

  if (!isElectron()) return null

  const isLoading = checking && !status
  const nodeSupportsAppBuild = status?.nodeVersion ? parseNodeMajor(status.nodeVersion) >= MIN_APP_BUILD_NODE_MAJOR : false

  return (
    <WorkspacePanelBlock className="space-y-1 px-3 py-2">
      <div className="flex items-center justify-between pb-1">
        <p className="text-label leading-4 font-medium text-muted-foreground">Environment</p>
        <Button variant="outline" size="sm" onClick={() => void check()} busy={checking}>Check again</Button>
      </div>

      {isLoading && (
        <StateLineBlock inline kind="waiting" className="py-2">Looking for the tools…</StateLineBlock>
      )}

      {status && (
        <div className="divide-y divide-border/30">
          {/* Node.js */}
          <StatusRow
            ok={status.nodeVersion !== null && status.nodeMeetsMinimum}
            label="Node.js"
            detail={
              status.nodeVersion
                ? status.nodeMeetsMinimum
                  ? status.nodeVersion
                  : `${status.nodeVersion} — Node.js 18 or newer is required`
                : 'Not found — Node.js 18+ is required to run the dev server'
            }
            action={
              (!status.nodeVersion || !status.nodeMeetsMinimum) ? (
                <Button
                  variant="outline" size="sm"
                  onClick={() => void handleOpenNodeDownload()}
                >
                  Download Node.js →
                </Button>
              ) : undefined
            }
          />

          <StatusRow
            ok={status.nodeVersion !== null && nodeSupportsAppBuild}
            label="Permanent app build"
            detail={
              status.nodeVersion
                ? nodeSupportsAppBuild
                  ? `${status.nodeVersion} — ready to build the full app`
                  : `${status.nodeVersion} — Node.js ${MIN_APP_BUILD_NODE_MAJOR}+ is required to build the full app`
                : `Not found — Node.js ${MIN_APP_BUILD_NODE_MAJOR}+ is required to build the full app`
            }
            action={
              (!status.nodeVersion || !nodeSupportsAppBuild) ? (
                <Button
                  variant="outline" size="sm"
                  onClick={() => void handleOpenNodeDownload()}
                >
                  Update Node.js →
                </Button>
              ) : undefined
            }
          />

          {/* npm */}
          <StatusRow
            ok={status.npmVersion !== null}
            label="npm"
            detail={status.npmVersion ?? 'Not found — comes with Node.js'}
          />

          {/* Dependencies */}
          <StatusRow
            ok={status.depsInstalled}
            label="Dependencies"
            detail={
              status.depsInstalled
                ? 'node_modules installed'
                : 'Not installed — required before the dev server can start'
            }
            action={
              !status.depsInstalled && status.nodeVersion && status.nodeMeetsMinimum ? (
                <div className="space-y-2">
                  <Button
                    size="sm"
                    onClick={() => void handleInstall()}
                    busy={installState === 'running'}
                  >
                    Install Dependencies
                  </Button>
                  {logs.length > 0 && (
                    <div className="max-h-40 overflow-y-auto rounded-control bg-ink p-2 font-mono text-caption">
                      {logs.map((entry, i) => (
                        <div
                          key={i}
                          className={
                            entry.type === 'success'
                              ? 'text-success-vivid'
                              : entry.type === 'error'
                              ? 'text-destructive-vivid'
                              : 'text-ink-foreground/80'
                          }
                        >
                          {entry.message}
                        </div>
                      ))}
                      <div ref={logEndRef} />
                    </div>
                  )}
                </div>
              ) : undefined
            }
          />

          {/* All-good summary */}
          {status.nodeMeetsMinimum && status.npmVersion && status.depsInstalled && (
            <div className="pt-2 text-label leading-4 space-y-1">
              <p className="text-success">
                Live editing is ready.
              </p>
              {!nodeSupportsAppBuild && (
                <p className="text-muted-foreground">
                  Building a permanent app still needs Node.js 22 or newer.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </WorkspacePanelBlock>
  )
}
