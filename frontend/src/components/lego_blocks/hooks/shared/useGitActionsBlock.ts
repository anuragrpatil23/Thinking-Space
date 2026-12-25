import { useCallback, useEffect, useRef, useState } from 'react'
import { gitCommitAllOrch, gitPushOrch, readGitSyncStatusOrch } from '@/services/orchestrators/gitSyncToolsOrch'
import { onAutoCommitChangeBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { type GitActionSummary } from '@/components/lego_blocks/units/appShellPartsBlock'

/**
 * The shell's git commit and push, moved out of App.tsx unchanged (2026-12-18): which one is
 * running, when each last finished (read from the vault's git status) and what it said, and the
 * commit-message dialog.
 */
export function useGitActionsBlock({ needsVaultSetup, gitSyncToolsSupported }: { needsVaultSetup: boolean; gitSyncToolsSupported: boolean }) {
  const [gitActionRunning, setGitActionRunning] = useState<'commit' | 'push' | null>(null)

  const [lastGitCommitAt, setLastGitCommitAt] = useState<number | null>(null)
  const [lastGitPushAt, setLastGitPushAt] = useState<number | null>(null)
  const [lastGitActionSummary, setLastGitActionSummary] = useState<GitActionSummary | null>(null)
  const [gitCommitDialogOpen, setGitCommitDialogOpen] = useState(false)
  const [gitCommitMessageDraft, setGitCommitMessageDraft] = useState('')

  const gitCommitMessageInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (needsVaultSetup) {
      setLastGitCommitAt(null)
      setLastGitPushAt(null)
      return
    }

    const read = () => {
      const status = readGitSyncStatusOrch(getStoredVaultRoot())
      setLastGitCommitAt(status.lastCommitAt)
      setLastGitPushAt(status.lastPushAt)
    }
    read()
    return onAutoCommitChangeBlock(read)
  }, [needsVaultSetup])

  const openGitCommitDialog = useCallback(() => {
    if (needsVaultSetup || gitActionRunning || !gitSyncToolsSupported) return
    setGitCommitMessageDraft(`chore: sync checkpoint ${new Date().toLocaleString()}`)
    setGitCommitDialogOpen(true)
  }, [gitActionRunning, gitSyncToolsSupported, needsVaultSetup])

  useEffect(() => {
    if (!gitCommitDialogOpen) return
    const timeout = window.setTimeout(() => {
      gitCommitMessageInputRef.current?.focus()
      gitCommitMessageInputRef.current?.select()
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [gitCommitDialogOpen])

  const runGitAction = useCallback(async (
    mode: 'commit' | 'push',
    commitMessageInput?: string | null,
  ) => {
    if (needsVaultSetup || gitActionRunning || !gitSyncToolsSupported) return

    let commitMessage: string | null = null
    if (mode === 'commit') {
      const trimmed = (commitMessageInput ?? '').trim()
      if (!trimmed) {
        setLastGitActionSummary({
          mode,
          finishedAt: Date.now(),
          error: 'Commit message cannot be empty.',
        })
        return
      }
      commitMessage = trimmed
    }

    setGitActionRunning(mode)
    setLastGitActionSummary(null)
    try {
      if (mode === 'commit') {
        if (!commitMessage) {
          throw new Error('Commit message cannot be empty.')
        }
        const result = await gitCommitAllOrch(commitMessage)
        if (result.committed) {
          setLastGitCommitAt(result.finishedAt)
        }
        setLastGitActionSummary({
          mode,
          finishedAt: result.finishedAt,
          message: result.message,
        })
        setGitCommitDialogOpen(false)
        return
      }

      const result = await gitPushOrch()
      setLastGitPushAt(result.finishedAt)
      setLastGitActionSummary({
        mode,
        finishedAt: result.finishedAt,
        message: result.message,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : `Git ${mode} failed.`
      setLastGitActionSummary({
        mode,
        finishedAt: Date.now(),
        error: message,
      })
      console.error(`Git ${mode} failed`, error)
    } finally {
      setGitActionRunning(null)
    }
  }, [gitActionRunning, gitSyncToolsSupported, needsVaultSetup])

  return { gitActionRunning, lastGitCommitAt, lastGitPushAt, lastGitActionSummary, gitCommitDialogOpen, setGitCommitDialogOpen, gitCommitMessageDraft, setGitCommitMessageDraft, gitCommitMessageInputRef, openGitCommitDialog, runGitAction }
}
