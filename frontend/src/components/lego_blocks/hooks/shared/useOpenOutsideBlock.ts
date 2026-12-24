import { useCallback, useState } from 'react'
import {
  getOpenInSystemLabelOrch,
  openExternalUrlOrch,
  openVaultPathInSystemOrch,
  openVaultPathWithDefaultAppOrch,
} from '@/services/orchestrators/fileSystemOrch'

/* Opening a document somewhere else: in Finder, in its own app, at its address
   on the web. */
export function useOpenOutsideBlock(path: string): {
  /** What this computer calls its files ("Finder"); null where there is none, as on the web. */
  systemLabel: string | null
  /** Why the last try failed. */
  problem: string | null
  showInSystem: () => void
  openInApp: (failed: string) => void
  openAddress: (url: string, failed: string) => void
} {
  const systemLabel = getOpenInSystemLabelOrch()
  const [problem, setProblem] = useState<string | null>(null)
  const attempt = useCallback((opening: Promise<unknown>, failed: string) => {
    setProblem(null)
    opening.catch((err: unknown) => setProblem(err instanceof Error ? err.message : failed))
  }, [])

  return {
    systemLabel,
    problem,
    showInSystem: useCallback(() => {
      if (systemLabel !== null) attempt(openVaultPathInSystemOrch(path), 'Failed to open file in system file manager')
    }, [attempt, path, systemLabel]),
    openInApp: useCallback((failed) => attempt(openVaultPathWithDefaultAppOrch(path), failed), [attempt, path]),
    openAddress: useCallback((url, failed) => attempt(openExternalUrlOrch(url), failed), [attempt]),
  }
}

export type OpenOutsideBlock = ReturnType<typeof useOpenOutsideBlock>
