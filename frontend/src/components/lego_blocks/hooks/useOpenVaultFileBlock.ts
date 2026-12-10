import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { tabVaultFileRouteOrch } from '@/services/orchestrators/tabServicesOrch'

/**
 * Returns a function that opens a vault file in the app's own viewer and
 * editor. Every record has a `path`, so "Open as a note" is one line:
 *
 *   const openFile = useOpenVaultFileBlock()
 *   openFile(record.path)
 */
export function useOpenVaultFileBlock(): (path: string) => void {
  const navigate = useNavigate()
  return useCallback((path: string) => { navigate(tabVaultFileRouteOrch(path)) }, [navigate])
}
