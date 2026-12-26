import { useRef } from 'react'
import type { ReaderFullPageBlock } from '@/components/lego_blocks/units/ReaderToolbarPartsBlock'
import type { ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { shownFileNameBlock } from '@/services/lego_blocks/units/shownFileNameBlock'
import { OPEN_IN_FILES_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

/** A book's or PDF's name and menu, and on the iPhone the bar that holds them when it is opened to be read. */
export function useReaderPageMenuBlock({ path, filename, entries, onIos, isPhone, canClose, onClose, inSheet, countsAsReading }: {
  path: string
  filename: string
  entries: ContextMenuEntryBlock[]
  onIos: boolean
  isPhone: boolean
  canClose: boolean
  onClose?: () => void
  inSheet: boolean
  countsAsReading: boolean
}) {
  const explorerRef = useRef<HTMLSpanElement | null>(null)
  const shownName = onIos ? shownFileNameBlock(filename) : filename
  const menuEntries: ContextMenuEntryBlock[] = isPhone && canClose && onClose
    ? [
        ...entries,
        { key: 'phone-close-sep', kind: 'separator' },
        ...(inSheet && !isLinkedDocumentPathBlock(path) && !isExternalDocumentPathBlock(path) ? [{ key: 'phone-explorer', label: OPEN_IN_FILES_BLOCK, onClick: () => explorerRef.current?.querySelector('button')?.click() }] : []),
        { key: 'phone-close', label: 'Close', onClick: onClose },
      ]
    : entries
  /* A book or PDF opened to be read has the iPhone's whole screen, and what the header holds is in the reader's own bar.
     The iPad has the room, so there it is as on the Mac: beside the list, with the controls always in view. */
  const fullPage: ReaderFullPageBlock | undefined = isPhone && countsAsReading && !inSheet
    ? { name: shownName, menu: menuEntries, onClose }
    : undefined
  return { explorerRef, shownName, menuEntries, fullPage }
}
