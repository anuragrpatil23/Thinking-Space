import { useState } from 'react'
import { clearAppCacheOrch, clearSearchIndexOrch, hardRefreshOrch } from '@/services/orchestrators/appCacheOrch'
import { backfillVaultUuidsOrch } from '@/services/orchestrators/vaultIndexBackfillOrch'
import { type ConfirmQuestionBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { showTabErrorNoticeBlock, showTabNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'

export type RepairIdBlock = 'index' | 'graphics' | 'ids' | 'reset'

/** Settings ▸ Advanced, the repairs: each asks first, says what went wrong, and shows which one is running. */
export function useCacheSettingsBlock({ confirm, device }: {
  confirm: (question: ConfirmQuestionBlock) => Promise<boolean>
  /** "this Mac", for the reset's question. */
  device: string
}) {
  const [busy, setBusy] = useState<RepairIdBlock | null>(null)
  const run = async (id: RepairIdBlock, question: ConfirmQuestionBlock, failed: string, work: () => Promise<void>) => {
    if (busy || !(await confirm(question))) return
    setBusy(id)
    try {
      await work()
    } catch (error) {
      showTabErrorNoticeBlock(failed, error)
    } finally {
      setBusy(null)
    }
  }

  const rebuildIndex = () => run('index', {
    title: 'Rebuild the search index?',
    description: 'The app reloads and reads your folder again. Your files, choices and sign-ins stay as they are.',
    confirmLabel: 'Rebuild and reload',
  }, 'Could not rebuild the index', async () => {
    await clearSearchIndexOrch()
    hardRefreshOrch()
  })

  const fixGraphics = () => run('graphics', {
    title: 'Fix drawing glitches?',
    description: 'The app clears its graphics cache and restarts.',
    confirmLabel: 'Fix and restart',
  }, 'Could not clear the graphics cache', async () => {
    const api = window.electronAPI
    if (!api?.clearGpuCache) throw new Error('only the desktop app can do this.')
    await api.clearGpuCache()
  })

  const addIds = () => run('ids', {
    title: 'Add an ID to every note that has none?',
    description: 'Notes that have properties but no ID get one line added to their file. Nothing else in them changes, and notes without properties are left alone.',
    confirmLabel: 'Add IDs',
  }, 'Could not add the IDs', async () => {
    const result = await backfillVaultUuidsOrch()
    const failed = result.failed > 0 ? ` ${result.failed} could not be changed.` : ''
    showTabNoticeBlock({ text: `Added an ID to ${result.stamped} of ${result.scanned} notes.${failed}`, tone: result.failed > 0 ? 'bad' : 'plain', durationMs: 8000 })
  })

  const reset = () => run('reset', {
    title: `Reset ${device}?`,
    description: `Every choice and sign-in kept on ${device} is removed, for the AI, Google Drive, GitHub and the look of the app, and the app reloads. Your files, and what your other devices keep, are not touched.`,
    confirmLabel: 'Reset and reload',
    destructive: true,
  }, 'Could not reset', async () => {
    await clearAppCacheOrch({ preserveVaultRoot: true })
    hardRefreshOrch()
  })

  return { busy, rebuildIndex, fixGraphics, addIds, reset }
}
