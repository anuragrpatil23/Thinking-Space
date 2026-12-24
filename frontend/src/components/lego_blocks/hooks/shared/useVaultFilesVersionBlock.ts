import { useEffect, useState } from 'react'
import { getVaultIndexPaths, getVaultIndexRecordsByPaths, onCacheTablesWrittenBlock } from '@/services/lego_blocks/integrations/dbBlock'
import { listMarkBlock } from '@/services/lego_blocks/units/contentHashBlock'

// A sync writes its tables one after the other; one look after the last of them is enough.
const SETTLE_MS = 250

/** What the index says of the vault's files, as a short mark to compare: every path, and for `edits` files when they changed. */
async function listed(edits: (path: string) => boolean): Promise<string> {
  const paths = await getVaultIndexPaths()
  const edited = await getVaultIndexRecordsByPaths(paths.filter(edits))
  return `${listMarkBlock(paths)} ${listMarkBlock(edited.map(file => `${file.path}:${file.mtime}:${file.size}`))}`
}

/**
 * A number that goes up when a file comes to the vault or leaves it, for a page that found its
 * files through the index (`listMarkdownPaths`): read them again when it changes. The index a page
 * opens on is the last visit's; the sync that brings it up to date ends later, in this window or
 * another, and without this the page goes on showing the old list.
 *
 * `edits` names the files whose own changes count too (a map, a contents page). Define it
 * outside the component. Nothing runs between writes to the index.
 */
export function useVaultFilesVersionBlock(edits: (path: string) => boolean): number {
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let live = true
    let known: string | null = null
    let timer: number | undefined
    const look = async () => {
      const now = await listed(edits).catch(() => null)
      if (!live || now === null) return
      if (known !== now) setVersion(current => current + 1)
      known = now
    }
    // Listens before the first look, so a write between the two is not missed.
    const stop = onCacheTablesWrittenBlock(['files', 'assets'], () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void look(), SETTLE_MS)
    })
    void listed(edits).then(first => { known ??= first }, () => undefined)
    return () => { live = false; window.clearTimeout(timer); stop() }
  }, [edits])
  return version
}
