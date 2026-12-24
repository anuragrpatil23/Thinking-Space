import { useEffect, useRef } from 'react'

import { subscribeExternalVaultChangesBlock } from '@/services/lego_blocks/integrations/vaultExternalChangeBlock'

/** Writers often save in a couple of steps; read once they settle. */
const SETTLES_MS = 300

/** Something else (an agent, Obsidian, iCloud, another window) wrote the file at `path`. */
export function useFileChangedElsewhereBlock(path: string, onChanged: () => void): void {
  const latest = useRef(onChanged)
  latest.current = onChanged
  useEffect(() => {
    let timer: number | undefined
    const samePath = (candidate: string) => candidate.replace(/\\/g, '/').replace(/^\.?\//, '')
    const target = samePath(path)
    const unsubscribe = subscribeExternalVaultChangesBlock(change => {
      if (change.kind !== 'change' && change.kind !== 'add') return
      if (change.relPath === null || samePath(change.relPath) !== target) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => latest.current(), SETTLES_MS)
    })
    return () => {
      unsubscribe()
      window.clearTimeout(timer)
    }
  }, [path])
}
