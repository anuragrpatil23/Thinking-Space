import { type Dispatch, type SetStateAction } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import AiActivityProjectMappingSettingsBlock from '@/components/lego_blocks/integrations/AiActivityProjectMappingSettingsBlock'
import AiActivitySpawnPatternsSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySpawnPatternsSettingsBlock'
import AiActivitySessionSourcesSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySessionSourcesSettingsBlock'
import AiActivityPlanUsageSettingsBlock from '@/components/lego_blocks/integrations/AiActivityPlanUsageSettingsBlock'
import AiActivitySetModeSettingsBlock from '@/components/lego_blocks/integrations/AiActivitySetModeSettingsBlock'
import AiActivityCalendarModeSettingsBlock from '@/components/lego_blocks/integrations/AiActivityCalendarModeSettingsBlock'
import AiActivityWorkMixSettingsBlock from '@/components/lego_blocks/integrations/AiActivityWorkMixSettingsBlock'
import AiActivityAiTitlesSettingsBlock from '@/components/lego_blocks/integrations/AiActivityAiTitlesSettingsBlock'
import AiActivityRangeSummaryProviderSettingsBlock from '@/components/lego_blocks/integrations/AiActivityRangeSummaryProviderSettingsBlock'
import AiActivityRestDaysSettingsBlock from '@/components/lego_blocks/integrations/AiActivityRestDaysSettingsBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

/** Settings ▸ the ai_activity tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsAiActivitySectionBlock({
  activityDirty,
  activityIgnoredPaths,
  activityNewPathInput,
  busyAction,
  handleActivityAddPath,
  handleActivityRemovePath,
  handleActivitySave,
  setActivityNewPathInput,
}: {
  activityDirty: boolean
  activityIgnoredPaths: string[]
  activityNewPathInput: string
  busyAction: SettingsTabId | null
  handleActivityAddPath: () => void
  handleActivityRemovePath: (path: string) => void
  handleActivitySave: () => Promise<void>
  setActivityNewPathInput: Dispatch<SetStateAction<string>>
}) {
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="AI Activity"
        description="Where AI sessions come from, how they are grouped, and which surfaces they appear on."
      />
      <AiActivitySessionSourcesSettingsBlock />
      <AiActivityProjectMappingSettingsBlock />
      <AiActivitySpawnPatternsSettingsBlock />
      <AiActivityPlanUsageSettingsBlock />
      <AiActivitySetModeSettingsBlock />
      <AiActivityCalendarModeSettingsBlock />
      <AiActivityWorkMixSettingsBlock />
      <AiActivityAiTitlesSettingsBlock />
      <AiActivityRangeSummaryProviderSettingsBlock />
      <AiActivityRestDaysSettingsBlock />

      <SettingsSectionHeaderBlock
        title="File activity"
        description="Vault paths excluded from file activity tracking. This filters files you edit, not AI sessions — those are scoped by their sources above."
      />
      <SettingsGroupBlock
        heading="Ignored paths"
        description="Vault-relative path prefixes. Any file whose path starts with one is filtered out."
      >
        {activityIgnoredPaths.length === 0 && (
          <SettingsRowBlock label="No ignored paths configured" />
        )}
        {activityIgnoredPaths.map(path => (
          <SettingsRowBlock
            key={path}
            label={<code className="font-mono text-label font-normal text-muted-foreground">{path}</code>}
            control={(
              <button
                type="button"
                onClick={() => handleActivityRemovePath(path)}
                className="text-label text-muted-foreground/60 transition-colors hover:text-destructive"
                title="Remove"
              >
                Remove
              </button>
            )}
          />
        ))}
        <SettingsRowBlock stacked>
          <div className="flex gap-2">
            <SettingsTextInputBlock
              value={activityNewPathInput}
              onChange={setActivityNewPathInput}
              onCommit={() => handleActivityAddPath()}
              placeholder="e.g. operations/F9/execution"
              ariaLabel="New ignored path"
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={handleActivityAddPath}
              disabled={!activityNewPathInput.trim()}
            >
              Add
            </Button>
          </div>
        </SettingsRowBlock>
      </SettingsGroupBlock>

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
        <Button
          type="button"
          onClick={handleActivitySave}
          disabled={busyAction === 'activity' || !activityDirty}
        >
          {busyAction === 'activity' ? 'Saving...' : 'Save File Activity Settings'}
        </Button>
      </div>
    </>
    </>
  )
}
