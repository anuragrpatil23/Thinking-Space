import AppSyncStatusDetailsBlock from '@/components/lego_blocks/units/AppSyncStatusDetailsBlock'
import { type AppSyncStatusBlock } from '@/components/lego_blocks/units/appSyncStatusBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'

/** What "Sync status…" in the top bar's menu opens. */
export default function AppSyncStatusDialogBlock({ onClose, ...details }: AppSyncStatusBlock & { onClose: () => void; onRebuild: () => void }) {
  return (
    <DialogBlock title="Sync status" onClose={onClose} width={480} footer={<Button type="button" size="sm" onClick={onClose}>Done</Button>}>
      <AppSyncStatusDetailsBlock {...details} />
    </DialogBlock>
  )
}
