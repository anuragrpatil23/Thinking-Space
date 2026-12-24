import { useContext } from 'react'
import * as APP_ICONS from '@/components/lego_blocks/units/ui/appIconsBlock'
import { IconButtonBlock } from '@/components/lego_blocks/units/ui/TabActionsBlock'
import { DocumentInSheetContext } from '@/components/lego_blocks/units/documentInSheetContextBlock'
import { useOpenVaultFileBlock } from '@/components/lego_blocks/hooks/useOpenVaultFileBlock'
import { isExternalDocumentPathBlock } from '@/services/lego_blocks/units/externalDocumentPathBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { OPEN_IN_FILES_BLOCK } from '@/services/lego_blocks/units/appNameBlock'

interface DocumentExplorerButtonBlockProps {
  path: string | undefined
  onClose: () => void
  /** Saves what was typed. False: it is not in the file yet, so the sheet stays (DURABILITY.md). */
  saveFirst?: () => Promise<boolean>
  className?: string
}

/** Beside a document's Close, only in the sheet and only for a file of the vault: go on with it in the Explorer. */
export function DocumentExplorerButtonBlock({ path, ...rest }: DocumentExplorerButtonBlockProps) {
  const inSheet = useContext(DocumentInSheetContext)
  if (!inSheet || !path || isLinkedDocumentPathBlock(path) || isExternalDocumentPathBlock(path)) return null
  return <GoToExplorerBlock path={path} {...rest} />
}

function GoToExplorerBlock({ path, onClose, saveFirst, className }: DocumentExplorerButtonBlockProps & { path: string }) {
  const openInExplorer = useOpenVaultFileBlock()
  const go = async () => {
    if (saveFirst && !(await saveFirst())) return
    onClose()
    openInExplorer(path)
  }
  return <IconButtonBlock icon={APP_ICONS.explorer} label={OPEN_IN_FILES_BLOCK} size="sm" className={className} onClick={() => { void go() }} />
}
