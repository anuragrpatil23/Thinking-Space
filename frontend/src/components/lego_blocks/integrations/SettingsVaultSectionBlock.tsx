import { useEffect, useState } from 'react'
import { HardDrive } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { addGlobalSyncRefreshListenerBlock } from '@/services/lego_blocks/units/globalSyncRefreshBlock'
import { getStoredVaultRoot } from '@/services/orchestrators/storageOrch'
import { getLastSyncTimestamp } from '@/services/orchestrators/vaultSyncOrch'

/** When the folder was last read, in ms (the store keeps seconds); 0 for never. */
const readAtBlock = () => getLastSyncTimestamp() * 1000

function agoBlock(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} ${minutes < 120 ? 'hour' : 'hours'} ago`
  return new Date(at).toLocaleDateString()
}

/** Settings ▸ Folder and sync: which folder is open, and whether the app has read it. */
export default function SettingsVaultSectionBlock({ onRequestVaultSwitch }: { onRequestVaultSwitch: () => void }) {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const stored = (getStoredVaultRoot() ?? '').replace(/\/+$/, '')
  // A browser keeps a handle to the folder, not its path; what is stored then is only a marker.
  const root = stored.includes('/') ? stored : ''
  const name = root.split('/').pop() || 'Your folder'
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState(false)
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
    <SettingsGroupBlock>
      <SettingsRowBlock
        inline
        leading={<HardDrive className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
        label={name}
        find="Folder"
        description={root && root !== name ? <span className="break-all">{root}</span> : undefined}
        control={<Button type="button" size="sm" variant="outline" onClick={() => { void change() }}>Change…</Button>}
      />
      <SettingsRowBlock
        inline
        find="Read the folder again"
        label={reading ? 'Reading your folder…' : failed ? 'Some of it could not be read' : readAt ? 'Up to date' : 'Not read yet'}
        description={failed ? 'The … menu at the top says which files.' : readAt ? `Read ${agoBlock(readAt, Date.now())}. Changes come in as files change.` : undefined}
        control={(
          <Button type="button" size="sm" variant="outline" disabled={reading} onClick={() => { setReading(true); requestAppBlock('sync') }}>
            Read again
          </Button>
        )}
      />
    </SettingsGroupBlock>
    </>
  )
}
