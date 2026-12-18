import { useState, type Dispatch, type SetStateAction } from 'react'
import { clearAppCacheOrch, hardRefreshOrch } from '@/services/orchestrators/appCacheOrch'
import { backfillVaultUuidsOrch } from '@/services/orchestrators/vaultIndexBackfillOrch'
import { type ConfirmQuestionBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

/** Settings ▸ Cache: clearing the index and GPU caches, and filling in missing note ids. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export function useCacheSettingsBlock({
  confirm,
  setBusyAction,
  setError,
  setMessage,
}: {
  confirm: (question: ConfirmQuestionBlock) => Promise<boolean>
  setBusyAction: Dispatch<SetStateAction<SettingsTabId | null>>
  setError: Dispatch<SetStateAction<string | null>>
  setMessage: Dispatch<SetStateAction<string | null>>
}) {
  const [busyGpuCache, setBusyGpuCache] = useState(false)
  const [busyUuidBackfill, setBusyUuidBackfill] = useState(false)
  const onClearCache = async () => {
    const confirmed = await confirm({
      title: 'Clear the local cache?',
      description: 'The app reloads and builds its index again. Your notes are not touched.',
      confirmLabel: 'Clear and reload',
    })
    if (!confirmed) return
    setBusyAction('cache')
    setError(null)
    setMessage(null)
    try {
      await clearAppCacheOrch({ preserveVaultRoot: true })
      hardRefreshOrch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear cache')
    } finally {
      setBusyAction(null)
    }
  }

  const onClearGpuCache = async () => {
    const confirmed = await confirm({
      title: 'Clear the GPU cache?',
      description: 'The app restarts. Useful for fixing render glitches and stale shader artifacts.',
      confirmLabel: 'Clear and restart',
    })
    if (!confirmed) return
    setBusyGpuCache(true)
    setError(null)
    setMessage(null)
    try {
      const api = window.electronAPI
      if (!api?.clearGpuCache) {
        throw new Error('GPU cache clearing is only available in the desktop app.')
      }
      await api.clearGpuCache()
      // App is relaunching — no further state updates needed.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear GPU cache')
      setBusyGpuCache(false)
    }
  }

  const onBackfillUuids = async () => {
    const confirmed = await confirm({
      title: 'Stamp a uuid into every note that has none?',
      description: 'Every note with frontmatter but no Thinking Space uuid gets one. This edits files in place (one line added) and re-indexes. Nothing is reformatted.',
      confirmLabel: 'Stamp uuids',
    })
    if (!confirmed) return
    setBusyUuidBackfill(true)
    setError(null)
    setMessage(null)
    try {
      const r = await backfillVaultUuidsOrch()
      const parts = [`Stamped ${r.stamped} of ${r.candidates} notes`,
        `${r.alreadyHadUuid} already had a uuid`,
        `${r.scanned} scanned`]
      if (r.failed > 0) parts.push(`${r.failed} failed`)
      setMessage(`${parts.join(', ')}.${r.stamped > 0 ? ' Index rebuilt.' : ''}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to backfill uuids')
    } finally {
      setBusyUuidBackfill(false)
    }
  }

  return { busyGpuCache, busyUuidBackfill, onClearCache, onClearGpuCache, onBackfillUuids }
}
