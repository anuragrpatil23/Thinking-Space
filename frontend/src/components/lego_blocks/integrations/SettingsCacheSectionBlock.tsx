import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

/** Settings ▸ the cache tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsCacheSectionBlock({
  busyAction,
  busyGpuCache,
  busyUuidBackfill,
  onBackfillUuids,
  onClearCache,
  onClearGpuCache,
}: {
  busyAction: SettingsTabId | null
  busyGpuCache: boolean
  busyUuidBackfill: boolean
  onBackfillUuids: () => Promise<void>
  onClearCache: () => Promise<void>
  onClearGpuCache: () => Promise<void>
}) {
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="Index & Cache"
        description="Rebuildable local state: the search index that makes notes findable, and the caches the app can always regenerate."
      />

      <SettingsGroupBlock
        heading="Faster indexing"
        footnote="Only notes that already have YAML frontmatter but lack a uuid are touched — one uuid: line is inserted. Plain notes and harvested AI transcripts are left alone, and nothing else is reformatted. Safe to run repeatedly."
      >
        <SettingsRowBlock
          label="Add Thinking Space UUIDs"
          description="Stamps a uuid on notes without one so they index reliably and show up in reading/memorization activity and related retrieval."
          control={(
            <Button type="button" size="sm" className="h-8" onClick={onBackfillUuids} disabled={busyUuidBackfill}>
              {busyUuidBackfill ? 'Stamping…' : 'Run'}
            </Button>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Reset">
        <SettingsRowBlock
          label="Clear cache"
          description="Clears IndexedDB and the local settings cache, then reloads. Your Thinking Space selection is kept, but locally stored API/OAuth credentials (AI, Google Drive) are removed — you may need to sign in again."
          control={(
            <Button type="button" size="sm" className="h-8" onClick={onClearCache} disabled={busyAction === 'cache'}>
              {busyAction === 'cache' ? 'Clearing…' : 'Clear'}
            </Button>
          )}
        />
        <SettingsRowBlock
          label="Clear GPU cache"
          description="Deletes the GPU shader cache and restarts the app. Fixes render glitches, blank surfaces, or stale shader artifacts after a driver update."
          control={(
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              onClick={onClearGpuCache}
              disabled={busyGpuCache}
            >
              {busyGpuCache ? 'Clearing…' : 'Clear & Restart'}
            </Button>
          )}
        />
      </SettingsGroupBlock>
    </>
    </>
  )
}
