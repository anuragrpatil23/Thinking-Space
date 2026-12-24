import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import {
  getAbsolutePathForClipboardOrch,
  getOpenInSystemLabelOrch,
  openFileInNewTabOrch,
  openFileInNewWindowOrch,
  openVaultPathInSystemOrch,
  openVaultPathWithDefaultAppOrch,
} from '@/services/orchestrators/fileSystemOrch'
import { buildObsidianOpenUrl } from '@/services/lego_blocks/integrations/obsidianLinkBlock'
import { isLinkedDocumentPathBlock } from '@/services/lego_blocks/units/linkedDocumentPathBlock'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

/** The ⋯ menu of an open note's header: where else to open it, and its paths. Moved out of MarkdownDocumentBlock. */
export function useMarkdownHeaderMenuEntriesBlock({ path, isIosPhone, setNavigationError }: {
  path: string
  isIosPhone: boolean
  setNavigationError: Dispatch<SetStateAction<string | null>>
}): ContextMenuEntryBlock[] {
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
  return useMemo<ContextMenuEntryBlock[]>(() => [
    {
      key: 'open-obsidian',
      label: 'Open in Obsidian',
      onClick: () => { window.location.assign(obsidianUrl) },
    },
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
  ], [obsidianUrl, openInSystemButtonLabel, canOpenInSystem, handleOpenInSystem, path, isIosPhone, setNavigationError])
}
