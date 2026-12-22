import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'

/** Settings ▸ the vault tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsVaultSectionBlock({
  onSwitchVault,
}: {
  onSwitchVault: () => Promise<void>
}) {
  return (
    <>
    <>
      <SettingsGroupBlock heading="Folder" scope="device">
        <SettingsRowBlock
          label="Switch Thinking Space"
          description="Use this to move to a different folder or recover from stale folder context. Switching does not delete API keys or credentials."
          control={(
            <Button type="button" size="sm" className="h-8" onClick={onSwitchVault}>
              Open Selector
            </Button>
          )}
        />
      </SettingsGroupBlock>
    </>
    </>
  )
}
