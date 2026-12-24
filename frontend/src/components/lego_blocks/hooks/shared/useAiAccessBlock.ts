import { useCallback, useEffect, useState } from 'react'
import { listProvidersBlock, type AiProviderStatus } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { diagnose, type DiagnosticsSnapshot } from '@/services/orchestrators/intelligenceOrch'
import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'

/**
 * Which AIs this device can use, asked when a page opens and again on `refresh`:
 * `providers` is who has a sign-in, `snapshot` is who answered just now.
 */
export function useAiAccessBlock() {
  const native = isElectron() || isCapacitorNative()
  const [providers, setProviders] = useState<AiProviderStatus[] | null>(null)
  const [snapshot, setSnapshot] = useState<DiagnosticsSnapshot | null>(null)
  const [checking, setChecking] = useState(false)

  const refresh = useCallback(async () => {
    setChecking(true)
    try {
      await Promise.all([
        listProvidersBlock().then(setProviders).catch(() => setProviders([])),
        native ? diagnose().then(setSnapshot).catch(() => setSnapshot(null)) : null,
      ])
    } finally {
      setChecking(false)
    }
  }, [native])

  useEffect(() => { void refresh() }, [refresh])
  return { native, providers, snapshot, checking, refresh }
}
