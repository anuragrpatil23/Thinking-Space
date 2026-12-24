import { useState } from 'react'
import type { RssFeedItemBlock } from '@/services/lego_blocks/units/rssFeedBlock'
import { moveRssArticleToVaultOrch } from '@/services/orchestrators/rssFeedOrch'

/** Moving an open article to a folder of the vault: the dialog's state, and the move. */
export function useRssMoveToVaultBlock(itemId: string, onMoved: (newPath: string) => void) {
  const [isOpen, setIsOpen] = useState(false)
  const [folder, setFolder] = useState('')
  const [isMoving, setIsMoving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The view stays from article to article: the dialog closes with the one it was opened for
  const [shownItemId, setShownItemId] = useState(itemId)
  if (shownItemId !== itemId) {
    setShownItemId(itemId)
    setIsOpen(false)
    setError(null)
  }

  return {
    isOpen,
    folder,
    isMoving,
    error,
    open: () => { setIsOpen(true); setError(null) },
    close: () => setIsOpen(false),
    choose: (next: string) => {
      setFolder(next)
      setError(null)
    },
    move: async (item: RssFeedItemBlock) => {
      if (!folder) return
      setIsMoving(true)
      setError(null)
      try {
        const newPath = await moveRssArticleToVaultOrch(item, folder)
        setIsOpen(false)
        onMoved(newPath)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Move failed')
      } finally {
        setIsMoving(false)
      }
    },
  }
}

export type RssMoveToVaultBlock = ReturnType<typeof useRssMoveToVaultBlock>
