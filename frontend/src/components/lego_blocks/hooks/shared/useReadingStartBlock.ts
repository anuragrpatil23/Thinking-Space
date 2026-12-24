import { useCallback } from 'react'
import { useIndexReadingBlock } from '@/components/lego_blocks/hooks/shared/useIndexReadingBlock'
import { listMarkdownPaths } from '@/services/orchestrators/fileSystemOrch'
import { readLastReadDocumentsOrch, type LastReadDocumentOrch } from '@/services/orchestrators/pdfReadingPositionSyncOrch'
import { hasTextbookShelfBlock, lastReadWhereBlock } from '@/services/lego_blocks/units/readingStartBlock'
import type { WorkspaceNavSectionBlock } from '@/components/lego_blocks/units/ui/WorkspaceSidebarBlock'

const LAST_READ_SHOWN = 4
const NONE: LastReadDocumentOrch[] = []

const nameOf = (path: string) => (path.split('/').pop() ?? path).replace(/\.[^.]+$/, '')

/**
 * What stands at the top of Reading on the iPhone and iPad: the PDFs and books read last, and
 * whether there is a textbook to list (null until that is known). Elsewhere nothing is read.
 */
export function useReadingStartBlock({ onIos, onOpen }: { onIos: boolean; onOpen: (path: string) => void }): {
  continueReading: WorkspaceNavSectionBlock[]
  hasTextbooks: boolean | null
} {
  const lastRead = useIndexReadingBlock(useCallback(async () => onIos ? readLastReadDocumentsOrch(LAST_READ_SHOWN) : NONE, [onIos]), NONE)
  // If it cannot be told, the row stays: a shelf left out by mistake would look lost.
  const hasTextbooks = useIndexReadingBlock(useCallback(async () => !onIos || hasTextbookShelfBlock(await listMarkdownPaths()), [onIos]), true)
  return {
    hasTextbooks: onIos ? hasTextbooks : true,
    continueReading: lastRead?.length ? [{
      id: 'continue',
      label: 'Continue reading',
      items: lastRead.map(entry => ({
        id: entry.path,
        label: nameOf(entry.path),
        detail: lastReadWhereBlock(entry),
        title: entry.path,
        active: false,
        onSelect: () => onOpen(entry.path),
      })),
    }] : [],
  }
}
