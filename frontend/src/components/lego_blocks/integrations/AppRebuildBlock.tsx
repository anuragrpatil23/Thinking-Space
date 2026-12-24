import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { WorkspacePanelBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'

interface ProgressEntry {
  step: string
  message: string
  type: 'info' | 'error' | 'success'
}

type RebuildState = 'idle' | 'running' | 'done' | 'error'

export default function AppRebuildBlock() {
  const [rebuildState, setRebuildState] = useState<RebuildState>('idle')
  const [logs, setLogs] = useState<ProgressEntry[]>([])
  const [builtAppPath, setBuiltAppPath] = useState<string | null>(null)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [applying, setApplying] = useState(false)
  const logEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll log as entries arrive
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  // Subscribe to rebuild events from main process
  useEffect(() => {
    if (!isElectron()) return
    const api = window.electronAPI!

    const unsubProgress = api.onSourceRebuildProgress?.((entry) => {
      setLogs(prev => [...prev, entry as ProgressEntry])
    })
    const unsubDone = api.onSourceRebuildDone?.((result) => {
      if (result.ok && result.newAppPath) {
        setBuiltAppPath(result.newAppPath)
        setRebuildState('done')
        setLogs(prev => [...prev, { step: 'done', message: 'Build complete.', type: 'success' }])
      } else {
        setRebuildState('error')
        setLogs(prev => [...prev, {
          step: 'error',
          message: result.error ?? 'Build failed.',
          type: 'error',
        }])
      }
    })
    return () => {
      unsubProgress?.()
      unsubDone?.()
    }
  }, [])

  if (!isElectron()) return null

  const handleStartRebuild = async () => {
    setRebuildState('running')
    setLogs([])
    setBuiltAppPath(null)
    setApplyError(null)

    const result = await window.electronAPI!.sourceRebuildStart!()
    if (!result.ok) {
      setRebuildState('error')
      setLogs([{ step: 'error', message: result.error ?? 'Failed to start rebuild.', type: 'error' }])
    }
  }

  const handleApply = async () => {
    if (!builtAppPath) return
    setApplying(true)
    setApplyError(null)

    const result = await window.electronAPI!.sourceRebuildApply!(builtAppPath)
    if (!result.ok) {
      setApplyError(result.error ?? 'Failed to apply rebuild.')
      setApplying(false)
    }
    // On success the app quits — nothing more to do
  }

  const handleReset = () => {
    setRebuildState('idle')
    setLogs([])
    setBuiltAppPath(null)
    setApplyError(null)
  }

  const isRunning = rebuildState === 'running'
  const isDone = rebuildState === 'done'
  const isError = rebuildState === 'error'

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-reading leading-5 font-medium">Rebuild App</p>
        <p className="text-label leading-4 text-muted-foreground">
          Runs the full build pipeline from the configured source path, then swaps the running
          app bundle and relaunches. macOS only.
        </p>
        <p className="text-label leading-4 text-muted-foreground">
          This uses the normal frontend build, then also syncs Capacitor, rebuilds Electron, and packages a new app.
        </p>
        <p className="text-label leading-4 text-muted-foreground">
          Node.js 22 or newer is required for this full app build.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant={isDone ? 'outline' : undefined}
          onClick={handleStartRebuild}
          busy={isRunning}
          disabled={applying}
        >
          Rebuild
        </Button>

        {(isDone || isError) && (
          <Button variant="outline" onClick={handleReset}>
            Clear
          </Button>
        )}
      </div>

      {logs.length > 0 && (
        <div className="max-h-64 overflow-y-auto rounded-control bg-ink p-3 font-mono text-label">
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

      {isDone && builtAppPath && (
        <WorkspacePanelBlock className="space-y-2 p-3">
          <StateLineBlock inline kind="done">The new version is built.</StateLineBlock>
          <p className="text-label leading-4 text-muted-foreground font-mono truncate">{builtAppPath}</p>
          <div className="flex items-center gap-2">
            <Button
              onClick={handleApply}
              busy={applying}
            >
              Apply & Relaunch
            </Button>
            <p className="text-label leading-4 text-muted-foreground">
              Replaces the current app bundle and restarts.
            </p>
          </div>
          {applyError && (
            <StateLineBlock inline kind="failed">{applyError}</StateLineBlock>
          )}
        </WorkspacePanelBlock>
      )}

      {isError && (
        <div className="space-y-1">
          <StateLineBlock inline kind="failed">The build failed. The log above says why.</StateLineBlock>
          <p className="text-label leading-4 text-muted-foreground">
            If the log mentions Capacitor or a Node.js version problem, update Node.js and try again.
          </p>
        </div>
      )}
    </div>
  )
}
