import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { requestReadingJumpBlock } from '@/services/lego_blocks/units/readingJumpBlock'
import { tabVaultFileRouteOrch } from '@/services/orchestrators/tabServicesOrch'

/**
 * Returns a function that opens a vault file in the app's own viewer and
 * editor. Every record has a `path`, so "Open as a note" is one line:
 *
 *   const openFile = useOpenVaultFileBlock()
 *   openFile(record.path)
 *
 * `openFile(path, { at: 'words' })` opens a note where those words first stand, as they read on the page.
 */
export function useOpenVaultFileBlock(): (path: string, options?: { at?: string }) => void {
  const navigate = useNavigate()
  return useCallback((path: string, { at }: { at?: string } = {}) => {
    if (at) requestReadingJumpBlock({ path, quote: at })
    navigate(tabVaultFileRouteOrch(path))
  }, [navigate])
}
