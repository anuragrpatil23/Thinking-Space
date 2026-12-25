import { useEffect, useState } from 'react'
import { SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { changeAutoCommitBlock, onAutoCommitChangeBlock, readAutoCommitBlock } from '@/services/lego_blocks/integrations/autoCommitStateBlock'
import { getVaultFS } from '@/services/lego_blocks/integrations/fsBlock'
import { autoCommitHoursBlock } from '@/services/lego_blocks/units/autoCommitRulesBlock'

/** The switch for a folder that commits and pushes itself. Only where the folder is a git repository of its own. */
export default function AutoCommitSettingsBlock({ vaultRoot }: { vaultRoot: string }) {
  const [isOn, setIsOn] = useState(() => readAutoCommitBlock(vaultRoot).isOn)
  const [isRepository, setIsRepository] = useState(false)
  useEffect(() => onAutoCommitChangeBlock(() => setIsOn(readAutoCommitBlock(vaultRoot).isOn)), [vaultRoot])
  useEffect(() => {
    let isGone = false
    void getVaultFS().exists('.git/HEAD').then((is) => { if (!isGone) setIsRepository(is) }, () => undefined)
    return () => { isGone = true }
  }, [vaultRoot])
  if (!isRepository && !isOn) return null
  return (
    <SettingsRowBlock
      as="label"
      label="Auto-commit and push"
      description={`Commits every change in this folder and pushes it, at ${autoCommitHoursBlock()}, as soon as it is quiet.`}
      control={(
        <Switch
          checked={isOn}
          // Turned on, it begins with the next of the two times, not at once
          onCheckedChange={next => changeAutoCommitBlock(vaultRoot, { isOn: next, seenToAt: Date.now(), waitingSince: null, pushAgainAt: null, problem: null, held: [] })}
          aria-label="Auto-commit and push"
        />
      )}
    />
  )
}
