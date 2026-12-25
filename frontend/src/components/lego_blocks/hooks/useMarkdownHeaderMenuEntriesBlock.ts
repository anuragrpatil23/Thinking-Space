import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useCallback, useEffect, useMemo, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { useDeletePathBlock } from '@/components/lego_blocks/hooks/shared/useDeletePathBlock'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import {
  canDeleteVaultPathsOrch,
  getAbsolutePathForClipboardOrch,
  getOpenInSystemLabelOrch,
  isObsidianVaultOrch,
  openFileInNewTabOrch,
  openFileInNewWindowOrch,
  openVaultPathInSystemOrch,
  openVaultPathWithDefaultAppOrch,
} from '@/services/orchestrators/fileSystemOrch'
import { buildObsidianOpenUrl } from '@/services/lego_blocks/integrations/obsidianLinkBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

/** False until it is known, and for a file that is not in the folder. */
function useIsInObsidianVault(isOwnFile: boolean): boolean {
  const [isVault, setIsVault] = useState(false)
  useEffect(() => {
    if (!isOwnFile) return
    let gone = false
    void isObsidianVaultOrch().then((is) => { if (!gone) setIsVault(is) })
    return () => { gone = true }
  }, [isOwnFile])
  return isOwnFile && isVault
}

/** The ⋯ menu of an open note's header: where else to open it, its paths, renaming and deleting it. Draw `confirmDialog` once. */
export function useMarkdownHeaderMenuEntriesBlock({ path, isOwnFile, startRename, isIosPhone, setNavigationError }: {
  path: string
  /** It lies in the person's folder: not in a linked one, nor outside. */
  isOwnFile: boolean
  /** Null: it cannot be renamed here. */
  startRename: (() => void) | null
  isIosPhone: boolean
  setNavigationError: Dispatch<SetStateAction<string | null>>
}): { headerMenuEntries: ContextMenuEntryBlock[]; confirmDialog: ReactNode } {
  const { deleteFile, confirmDialog } = useDeletePathBlock()
  const canDelete = isOwnFile && canDeleteVaultPathsOrch()
  const isInObsidianVault = useIsInObsidianVault(isOwnFile)
  const obsidianUrl = buildObsidianOpenUrl(path)
  const openInSystemLabel = getOpenInSystemLabelOrch()
  const canOpenInSystem = openInSystemLabel !== null && !isLinkedDocumentPathBlock(path)
  const openInSystemButtonLabel = openInSystemLabel ?? 'System'
  const handleOpenInSystem = useCallback(() => {
    if (!canOpenInSystem) return
    setNavigationError(null)
    void openVaultPathInSystemOrch(path).catch((err) => {
      setNavigationError(err instanceof Error ? err.message : 'Failed to open file in system file manager')
    })
  }, [canOpenInSystem, path, setNavigationError])
  const headerMenuEntries = useMemo<ContextMenuEntryBlock[]>(() => [
    ...(isInObsidianVault ? [{
      key: 'open-obsidian',
      label: 'Open in Obsidian',
      onClick: () => { window.location.assign(obsidianUrl) },
    }] : []),
    {
      key: 'open-system',
      label: `Open in ${openInSystemButtonLabel}`,
      disabled: !canOpenInSystem,
      onClick: handleOpenInSystem,
    },
    {
      key: 'open-default-app',
      label: 'Open with default app',
      disabled: !canOpenInSystem,
      onClick: () => {
        setNavigationError(null)
        void openVaultPathWithDefaultAppOrch(path).catch((err) => {
          setNavigationError(err instanceof Error ? err.message : 'Failed to open file in default app')
        })
      },
    },
    { key: 'sep-open', kind: 'separator' },
    {
      key: 'open-tab',
      label: 'Open in new tab',
      onClick: () => { openFileInNewTabOrch(path) },
    },
    ...(isIosPhone || isCapacitorNative() ? [] : [{ // the phone and iPad app has one window
      key: 'open-window',
      label: 'Open in new window',
      onClick: () => { openFileInNewWindowOrch(path) },
    }]),
    { key: 'sep-copy', kind: 'separator' },
    {
      key: 'copy-abs',
      label: 'Copy absolute path',
      disabled: getAbsolutePathForClipboardOrch(path) === null,
      onClick: () => {
        const absolute = getAbsolutePathForClipboardOrch(path)
        if (absolute) void navigator.clipboard.writeText(absolute)
      },
    },
    {
      key: 'copy-rel',
      label: 'Copy relative path',
      onClick: () => { void navigator.clipboard.writeText(normalizeVaultRelPathBlock(path)) },
    },
    ...(startRename || canDelete ? [{ key: 'sep-file', kind: 'separator' as const }] : []),
    ...(startRename ? [{ key: 'rename', label: 'Rename', onClick: startRename }] : []),
    ...(canDelete ? [{
      key: 'delete',
      label: 'Delete',
      destructive: true,
      onClick: () => {
        setNavigationError(null)
        void deleteFile(path).catch((err) => {
          setNavigationError(err instanceof Error ? err.message : 'Not deleted')
        })
      },
    }] : []),
  ], [canDelete, deleteFile, isInObsidianVault, startRename, obsidianUrl, openInSystemButtonLabel, canOpenInSystem, handleOpenInSystem, path, isIosPhone, setNavigationError])
  return { headerMenuEntries, confirmDialog }
}
