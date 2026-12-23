import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useMemo, type Dispatch, type SetStateAction } from 'react'
import { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import {
  getAbsolutePathForClipboardOrch,
  openFileInNewTabOrch,
  openFileInNewWindowOrch,
  openVaultPathWithDefaultAppOrch,
} from '@/services/orchestrators/fileSystemOrch'
import { normalizeVaultRelPathBlock } from '@/services/lego_blocks/units/vaultRelPathBlock'

/** The ⋯ menu of an open note's header: where else to open it, and its paths. Moved out of MarkdownDocumentBlock. */
export function useMarkdownHeaderMenuEntriesBlock({ path, obsidianUrl, openInSystemButtonLabel, canOpenInSystem, handleOpenInSystem, isIosPhone, setNavigationError }: {
  path: string
  obsidianUrl: string
  openInSystemButtonLabel: string
  canOpenInSystem: boolean
  handleOpenInSystem: () => void
  isIosPhone: boolean
  setNavigationError: Dispatch<SetStateAction<string | null>>
}): ContextMenuEntryBlock[] {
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
      label: 'Open With Default App',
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
      label: 'Open in New Tab',
      onClick: () => { openFileInNewTabOrch(path) },
    },
    ...(isIosPhone || isCapacitorNative() ? [] : [{ // the phone and iPad app has one window
      key: 'open-window',
      label: 'Open in New Window',
      onClick: () => { openFileInNewWindowOrch(path) },
    }]),
    { key: 'sep-copy', kind: 'separator' },
    {
      key: 'copy-abs',
      label: 'Copy Absolute Path',
      disabled: getAbsolutePathForClipboardOrch(path) === null,
      onClick: () => {
        const absolute = getAbsolutePathForClipboardOrch(path)
        if (absolute) void navigator.clipboard.writeText(absolute)
      },
    },
    {
      key: 'copy-rel',
      label: 'Copy Relative Path',
      onClick: () => { void navigator.clipboard.writeText(normalizeVaultRelPathBlock(path)) },
    },
  ], [obsidianUrl, openInSystemButtonLabel, canOpenInSystem, handleOpenInSystem, path, isIosPhone, setNavigationError])
}
