import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import DeveloperSetupBlock from '@/components/lego_blocks/integrations/DeveloperSetupBlock'
import ThisMacSettingsBlock from '@/components/lego_blocks/integrations/ThisMacSettingsBlock'
import SettingsSchedulerSectionBlock from '@/components/lego_blocks/integrations/SettingsSchedulerSectionBlock'
import { useConfirmDialogBlock } from '@/components/lego_blocks/hooks/useConfirmDialogBlock'
import { useCacheSettingsBlock } from '@/components/lego_blocks/hooks/shared/useCacheSettingsBlock'
import { PERSONAL_TAB_PROBLEMS_BLOCK } from '@/components/lego_blocks/units/personalTabsBlock'
import { useAppReportsBlock } from '@/services/lego_blocks/units/appReportsBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { isConsoleWarningsVisible, setConsoleWarningsVisible } from '@/services/lego_blocks/units/consoleNoiseFilterBlock'
import { getCapabilityFeatureFlags, setCapabilityFeatureFlag } from '@/services/lego_blocks/integrations/capabilityFeatureFlagsBlock'
import { thisDeviceLabelBlock } from '@/services/lego_blocks/units/thisDeviceLabelBlock'
import type { SchedulerSettingsBlock } from '@/services/orchestrators/schedulerSettingsOrch'
import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'

/** Settings ▸ Advanced: repairs, then what is only for changing the app, then the reset. Nothing here is needed day to day. */
export default function SettingsAdvancedSectionBlock({ schedulerSettings, onSchedulerSettingsChange }: {
  schedulerSettings: SchedulerSettingsBlock
  onSchedulerSettingsChange: (nextSettings: SchedulerSettingsBlock) => Promise<void> | void
}) {
  const { confirm, confirmDialog } = useConfirmDialogBlock()
  const device = thisDeviceLabelBlock().replace(/^This /, 'this ')
  const repairs = useCacheSettingsBlock({ confirm, device })
  const { consoleNew } = useAppReportsBlock()
  const [healing, setHealing] = useState(() => getCapabilityFeatureFlags().yaml_fields_auto_heal_enabled)
  const [consoleShown, setConsoleShown] = useState(isConsoleWarningsVisible)
  const [setupOpen, setSetupOpen] = useState(false)
  const action = (id: typeof repairs.busy, label: string, busyLabel: string, run: () => Promise<void>, red = false) => (
    <Button type="button" variant="outline" destructive={red} disabled={repairs.busy !== null} onClick={() => { void run() }}>
      {repairs.busy === id ? busyLabel : label}
    </Button>
  )
  return (
    <>
      {confirmDialog}
      <SettingsGroupBlock heading="Repair">
        <SettingsRowBlock inline label="Rebuild the search index" description="For missing or old results. Your files and choices stay." control={action('index', 'Rebuild…', 'Rebuilding…', repairs.rebuildIndex)} />
        {isElectron() && <SettingsRowBlock inline label="Fix drawing glitches" description="For blank or torn areas. Restarts the app." control={action('graphics', 'Fix…', 'Fixing…', repairs.fixGraphics)} />}
        <SettingsRowBlock inline label="Add missing note IDs" description="Notes with an ID show up in activity and related notes." control={action('ids', 'Add…', 'Adding…', repairs.addIds)} />
      </SettingsGroupBlock>

      <ThisMacSettingsBlock />

      <SettingsSchedulerSectionBlock schedulerSettings={schedulerSettings} onSchedulerSettingsChange={onSchedulerSettingsChange} />

      <SettingsGroupBlock heading="Reading notes" scope="device">
        <SettingsRowBlock
          as="label"
          label="Repair note properties"
          description="Fixes known mistakes in a note’s properties as it is read, and writes the note’s file."
          control={<Switch checked={healing} onCheckedChange={(checked) => { setCapabilityFeatureFlag('yaml_fields_auto_heal_enabled', checked); setHealing(checked) }} aria-label="Repair note properties" />}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="For developers"
        scope="device"
      >
        <SettingsRowBlock inline label="Debug console" description={consoleNew > 0 && isCapacitorNative() ? `${consoleNew > 99 ? '99+' : consoleNew} new` : 'What the app reported while running.'} control={<Button type="button" variant="outline" onClick={() => requestAppBlock('debug-console')}>Open</Button>} />
        <SettingsRowBlock
          as="label"
          label="Show console warnings"
          description="Quiet messages in the developer tools. Errors always show."
          control={<Switch checked={consoleShown} onCheckedChange={(checked) => { setConsoleWarningsVisible(checked); setConsoleShown(checked) }} aria-label="Show console warnings" />}
        />
        {/* A tab whose tab.tsx cannot be used is left out of the rail; this is where that is said. */}
        {PERSONAL_TAB_PROBLEMS_BLOCK.map(problem => (
          <SettingsRowBlock key={problem.path} label={`“${problem.path.split('/').slice(-2, -1)[0]}” could not be shown`} description={problem.reason} />
        ))}
        {isElectron() && <SettingsOpenRowBlock label="Change the app itself" description="Edit mode, the source folder, and building your own version" onOpen={() => setSetupOpen(true)} />}
      </SettingsGroupBlock>

      <SettingsGroupBlock>
        <SettingsRowBlock inline find="Reset this device" label={`Reset ${device}`} description="Removes the choices and sign-ins kept here. Your files are not touched." control={action('reset', 'Reset…', 'Resetting…', repairs.reset, true)} />
      </SettingsGroupBlock>

      {setupOpen && (
        <DialogBlock title="Change the app itself" width={680} onClose={() => setSetupOpen(false)} footer={<Button type="button" onClick={() => setSetupOpen(false)}>Done</Button>}>
          <DeveloperSetupBlock />
        </DialogBlock>
      )}
    </>
  )
}
