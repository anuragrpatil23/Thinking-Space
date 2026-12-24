import { useCallback, useEffect, useState } from 'react'
import { isElectron } from '@/services/lego_blocks/integrations/fsBlock'

interface SourceConfig {
  mode: 'live-source' | 'locked'
  sourcePath: string | null
  vitePort: number
  viteRunning: boolean
}

export interface EnvStatus {
  nodeVersion: string | null
  nodeMeetsMinimum: boolean
  npmVersion: string | null
  depsInstalled: boolean
  isGitRepo: boolean
  gitBranch: string | null
}

/** Where this copy of the app reads its source from, and whether the tools to change it are there. */
export function useDeveloperSetupBlock() {
  const [config, setConfig] = useState<SourceConfig | null>(null)
  const [envStatus, setEnvStatus] = useState<EnvStatus | null>(null)
  const [saving, setSaving] = useState(false)
  const [restartNeeded, setRestartNeeded] = useState(false)
  const [pathError, setPathError] = useState<string | null>(null)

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

  return { config, envStatus, setEnvStatus, saving, restartNeeded, pathError, toggleEditMode, handlePickPath }
}

export type DeveloperSetupBlock = ReturnType<typeof useDeveloperSetupBlock>
