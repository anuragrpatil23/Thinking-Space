import { useEffect, useState } from 'react'
import { HardDrive } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import AutoCommitSettingsBlock from '@/components/lego_blocks/integrations/AutoCommitSettingsBlock'
import FoldersLeftOutSettingsBlock from '@/components/lego_blocks/integrations/FoldersLeftOutSettingsBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import UnreadFilesBlock from '@/components/lego_blocks/units/UnreadFilesBlock'
import { isCapacitorNative } from '@/services/lego_blocks/integrations/fsBlock'
import { useAppReportsBlock } from '@/services/lego_blocks/units/appReportsBlock'
import { formatTabCountBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { useAppBannerIsUpBlock } from '@/services/lego_blocks/units/appBannerBlock'
import { folderIsInBlock } from '@/services/lego_blocks/units/saveLocationBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import { vaultPlaceBlock } from '@/services/lego_blocks/units/vaultPlaceBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { timeAgoBlock } from '@/services/lego_blocks/units/timeAgoBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { withAppSlashesBlock } from '@/services/lego_blocks/units/windowsPathBlock'
import { isGitSyncToolsSupportedOrch } from '@/services/orchestrators/gitSyncToolsOrch'
import { getLastSyncTimestamp } from '@/services/orchestrators/vaultSyncOrch'

/** When the folder was last read, in ms (the store keeps seconds); 0 for never. */
const readAtBlock = () => getLastSyncTimestamp() * 1000

/** Settings ▸ Folder and sync: which folder is open, and whether the app has read it. */
export default function SettingsVaultSectionBlock({ onRequestVaultSwitch }: { onRequestVaultSwitch: () => void }) {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const onPhone = isCapacitorNative()
  const at = onPhone ? vaultPlaceBlock() : getStoredVaultRoot() ?? ''
  const stored = withAppSlashesBlock(at, at).replace(/\/+$/, '')
  // A browser keeps a handle to the folder, not its path; what is stored then is only a marker.
  const root = stored.includes('/') ? stored : ''
  const name = root.split('/').pop() || 'Your folder'
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState(false)
  const { unreadFiles } = useAppReportsBlock()
  // The Mac's top bar has a menu that says which; the iPhone and iPad have none, so it stands here.
  const unread = onPhone ? unreadFiles : []
  const notNow = useAppBannerIsUpBlock() && onPhone
  const [readAt, setReadAt] = useState(readAtBlock)
  useEffect(() => addGlobalSyncRefreshListenerBlock((detail) => {
    if (!detail.vaultSyncAttempted) return
    setReading(false)
    setFailed(!detail.vaultSyncSucceeded)
    setReadAt(readAtBlock())
  }), [])

  const change = async () => {
    const confirmed = await confirm({
      title: 'Choose another folder?',
      description: 'The app reloads after you pick one. Your sign-ins stay.',
      confirmLabel: 'Choose folder',
    })
    if (confirmed) onRequestVaultSwitch()
  }
  return (
    <>
    {confirmDialog}
    <SettingsGroupBlock scope="device">
      <SettingsRowBlock
        inline
        leading={<HardDrive className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
        label={name}
        find="Folder"
        description={!root || root === name ? undefined : onPhone ? folderIsInBlock(root, thisDeviceLabelBlock()) : <span className="break-all">{root}</span>}
        control={<Button type="button" variant="outline" onClick={() => { void change() }}>Change…</Button>}
      />
      <SettingsRowBlock
        inline
        find="Read the folder again"
        label={reading ? 'Reading your folder…' : notNow ? 'Cannot be read now' : unread.length > 0 ? `${formatTabCountBlock(unread.length, 'file')} could not be read` : failed ? 'Some of it could not be read' : readAt ? 'Up to date' : 'Not read yet'}
        description={notNow ? (readAt ? `Last read ${timeAgoBlock(readAt, Date.now())}.` : undefined) : unread.length > 0 ? <UnreadFilesBlock files={unread} /> : failed ? (onPhone ? undefined : 'The … menu at the top says which files.') : readAt ? `Read ${timeAgoBlock(readAt, Date.now())}. Changes come in as files change.` : undefined}
        control={(
          <Button type="button" variant="outline" disabled={reading} onClick={() => { setReading(true); requestAppBlock('sync') }}>
            Read again
          </Button>
        )}
      />
      {isGitSyncToolsSupportedOrch() && root && <AutoCommitSettingsBlock vaultRoot={at} />}
    </SettingsGroupBlock>
    <FoldersLeftOutSettingsBlock />
    </>
  )
}
