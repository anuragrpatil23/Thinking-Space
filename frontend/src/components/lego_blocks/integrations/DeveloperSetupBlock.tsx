import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import SourceEnvCheckBlock from './SourceEnvCheckBlock'
import AppRebuildBlock from './AppRebuildBlock'
import { WorkspacePanelBlock, panelClassBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import { BannerBlock, LoadingStateBlock, StateLineBlock } from '@/components/lego_blocks/units/ui/StateBlock'
import ChipBadgeBlock from '@/components/lego_blocks/units/ChipBadgeBlock'
import { cn } from '@/lib/utils'
import { Check } from 'lucide-react'

interface SourceConfig {
  mode: 'live-source' | 'locked'
  sourcePath: string | null
  vitePort: number
  viteRunning: boolean
}

interface EnvStatus {
  nodeVersion: string | null
  nodeMeetsMinimum: boolean
  npmVersion: string | null
  depsInstalled: boolean
  isGitRepo: boolean
  gitBranch: string | null
}

function StepRow({
  number,
  done,
  label,
  children,
}: {
  number: number
  done: boolean
  label: string
  children?: React.ReactNode
}) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center pt-0.5">
        <div
          className={[
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-label leading-4 font-semibold',
            done
              ? 'bg-success-vivid text-white'
              : 'bg-muted text-muted-foreground',
          ].join(' ')}
        >
          {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : number}
        </div>
        {children && <div className="mt-1 w-px flex-1 bg-border/50" />}
      </div>
      <div className="min-w-0 flex-1 pb-5">
        <p className={['text-reading font-medium leading-6', done ? 'text-muted-foreground' : 'text-foreground'].join(' ')}>
          {label}
        </p>
        {children && <div className="mt-2">{children}</div>}
      </div>
    </div>
  )
}

export default function DeveloperSetupBlock() {
  const [config, setConfig] = useState<SourceConfig | null>(null)
  const [envStatus, setEnvStatus] = useState<EnvStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const [restartNeeded, setRestartNeeded] = useState(false)
  const [pathError, setPathError] = useState<string | null>(null)
  const [rebuildOpen, setRebuildOpen] = useState(false)

  // Load config once
  useEffect(() => {
    if (!isElectron()) return
    void window.electronAPI!.sourceConfigGet!().then((c) => setConfig(c as SourceConfig))
  }, [])

  // Load env status (called after install too)
  const refreshEnv = useCallback(async () => {
    if (!isElectron()) return
    const result = await window.electronAPI!.sourceEnvCheck!()
    setEnvStatus(result)
  }, [])

  useEffect(() => { void refreshEnv() }, [refreshEnv])

  const toggleEditMode = async (on: boolean) => {
    if (!config) return
    setSaving(true)
    try {
      await window.electronAPI!.sourceConfigSet!({ mode: on ? 'live-source' : 'locked' })
      setConfig(prev => prev ? { ...prev, mode: on ? 'live-source' : 'locked' } : prev)
      setRestartNeeded(true)
    } finally {
      setSaving(false)
    }
  }

  const handlePickPath = async () => {
    const picked = await window.electronAPI!.sourceSelectFolder!()
    if (!picked) return
    setPathError(null)
    setSaving(true)
    try {
      await window.electronAPI!.sourceConfigSet!({ sourcePath: picked })
      setConfig(prev => prev ? { ...prev, sourcePath: picked } : prev)
      setRestartNeeded(true)
      void refreshEnv()
    } catch (e) {
      setPathError(e instanceof Error ? e.message : 'Failed to save path')
    } finally {
      setSaving(false)
    }
  }

  if (!isElectron()) {
    return (
      <p className="text-reading leading-5 text-muted-foreground">
        Developer features are only available in the desktop app.
      </p>
    )
  }

  if (!config) {
    return <LoadingStateBlock rows={4} label="Checking this copy of the app" />
  }

  const toolsReady = !!(envStatus?.nodeMeetsMinimum && envStatus?.npmVersion && envStatus?.depsInstalled)
  const editModeOn = config.mode === 'live-source'
  const liveChangesWorking = editModeOn && config.viteRunning
  const fullyReady = toolsReady && liveChangesWorking

  return (
    <div className="space-y-6">
      {/* Hero */}
      <WorkspacePanelBlock className="space-y-2 px-3.5 py-3 text-label leading-relaxed text-muted-foreground">
        <p>
          This app ships with its own source code. You can use Claude Code in the terminal to
          change anything — the layout, features, shortcuts — and see the result live after Edit Mode is fully set up.
        </p>
        <p>
          When you&apos;re happy with your changes, <strong className="text-foreground">Build a permanent version</strong> below.
          That compiles everything into a production app (same as a fresh install) and replaces
          the one running right now. Edit Mode is then no longer needed — your changes are baked in.
        </p>
      </WorkspacePanelBlock>

      {/* Setup steps */}
      <div className="space-y-0">
        {/* Step 1: Tools */}
        <StepRow number={1} done={toolsReady} label="Install development tools">
          <SourceEnvCheckBlock onStatusChange={setEnvStatus} />
        </StepRow>

        {/* Step 2: Edit Mode */}
        <StepRow number={2} done={editModeOn} label="Turn on edit mode">
          <div className="space-y-3">
            <label className={cn(panelClassBlock(), 'flex items-center justify-between gap-4 px-3 py-2.5')}>
              <div className="space-y-0.5">
                <div className="text-reading leading-5 font-medium">Edit Mode</div>
                <div className="text-label leading-4 text-muted-foreground">
                  The app loads from your source files instead of the built-in copy.
                  Turn this on, then restart the app once.
                </div>
              </div>
              <Switch
                checked={editModeOn}
                onCheckedChange={(checked) => void toggleEditMode(checked)}
                disabled={saving}
                aria-label="Edit mode"
              />
            </label>

            {editModeOn && liveChangesWorking ? (
              <BannerBlock tone="good" title="No restart needed">Edit Mode is on. Screen changes should show up live.</BannerBlock>
            ) : editModeOn ? (
              <BannerBlock tone="warn" title="Restart needed">Edit Mode is on, but this window is still using the old app. Close and open the app again before testing your change.</BannerBlock>
            ) : restartNeeded ? (
              <BannerBlock tone="warn" title="Restart needed">Close and open the app again to finish applying this change.</BannerBlock>
            ) : null}
          </div>
        </StepRow>

        {/* Step 3: Use it */}
        <div className="flex gap-4">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-label leading-4 font-semibold text-muted-foreground mt-0.5">
            3
          </div>
          <div className="min-w-0 flex-1">
            <p className={['text-reading font-medium leading-6', !fullyReady ? 'text-muted-foreground' : 'text-foreground'].join(' ')}>
              Open your terminal and ask Claude to make changes
            </p>
            {fullyReady && (
              <WorkspacePanelBlock className="mt-2 space-y-2.5 px-3 py-3">
                <StateLineBlock inline kind="done">Ready, Edit Mode is on.</StateLineBlock>
                <p className="text-label leading-4 text-muted-foreground">
                      In your own terminal, from the source folder shown below, run:
                    </p>
                    <code className="block rounded-control bg-muted/60 px-2 py-1.5 font-mono text-label text-foreground">
                      claude
                    </code>
                    <p className="text-label leading-4 text-muted-foreground">
                      Tell Claude what you want to change. If the change is on an app screen, you should
                      usually see it live in this window.
                    </p>
                <WorkspacePanelBlock quiet className="space-y-1.5 px-3 py-2 text-label text-muted-foreground">
                  <p className="font-medium text-foreground">If you do not see your change</p>
                  <p>1. Make sure you restarted the app after turning on Edit Mode.</p>
                  <p>2. Make sure Claude edited the same folder shown in <strong>Source files location</strong> below.</p>
                  <p>3. Changes to the app screens usually show up live. Some deeper desktop changes still need a restart.</p>
                </WorkspacePanelBlock>
                <p className="text-label leading-4 text-muted-foreground">
                  Once you&apos;re happy, use <strong className="text-foreground">Build a permanent version</strong> below
                  to bake your changes into a production app.
                </p>
              </WorkspacePanelBlock>
            )}
          </div>
        </div>
      </div>

      {/* Source path (advanced) */}
      <details className={cn(panelClassBlock(), 'overflow-hidden')}>
        <summary className="select-none px-3.5 py-3 text-body font-medium text-foreground hover:bg-muted/40">
          Source files location
        </summary>
        <div className="space-y-2 border-t border-border/60 px-3.5 py-3">
          <p className="text-label leading-4 text-muted-foreground">
            Point this at your own copy of the Thinking Space code (a GitHub fork you or your AI
            assistant cloned). Your changes stay version-controlled and survive app updates.
          </p>
          <p className="text-label leading-4 text-muted-foreground">
            Claude must edit this exact folder for live changes to appear.
          </p>
          <div className="flex gap-2">
            <div className="flex h-8 min-w-0 flex-1 items-center truncate rounded-control bg-muted/60 px-3 font-mono text-label text-foreground">
              {config.sourcePath ?? (
                <span className="text-muted-foreground">Not set</span>
              )}
            </div>
            <Button variant="outline" onClick={() => void handlePickPath()} disabled={saving}>
              Change
            </Button>
          </div>
          {config.sourcePath && envStatus && (
            <div className="flex items-center gap-2 text-label leading-4">
              {envStatus.isGitRepo ? (
                <>
                  <span className="text-success">git repo</span>
                  {envStatus.gitBranch && (
                    <ChipBadgeBlock tone="neutral">{envStatus.gitBranch}</ChipBadgeBlock>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">no git repo found at this path</span>
              )}
            </div>
          )}
          {pathError && <p className="text-label leading-4 text-destructive">{pathError}</p>}
        </div>
      </details>

      {/* Rebuild */}
      <details
        className={cn(panelClassBlock(), 'overflow-hidden')}
        open={rebuildOpen}
        onToggle={(e) => setRebuildOpen((e.currentTarget as HTMLDetailsElement).open)}
      >
        <summary className="select-none px-3.5 py-3 text-body font-medium text-foreground hover:bg-muted/40">
          Build a permanent version
        </summary>
        <div className="space-y-3 border-t border-border/60 px-3.5 py-3">
          <p className="text-label leading-4 text-muted-foreground">
            Compiles your source files into a full production app — the same as a clean install,
            with your changes baked in. Takes about 2 minutes. When done, click{' '}
            <strong className="text-foreground">Apply & Relaunch</strong> and the new version
            replaces this one automatically.
          </p>
          <p className="text-label leading-4 text-muted-foreground">
            After this, Edit Mode is no longer needed. Turn it off and the app runs entirely from
            the built bundle.
          </p>
          <AppRebuildBlock />
        </div>
      </details>
    </div>
  )
}
