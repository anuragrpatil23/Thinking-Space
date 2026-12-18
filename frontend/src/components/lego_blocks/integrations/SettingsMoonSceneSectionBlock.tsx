import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SETTINGS_CONTROL_CLASS_BLOCK, SETTINGS_PANE_WIDTH_BLOCK, SettingsGroupBlock, SettingsRowBlock, SettingsSectionHeaderBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { MoonSceneMessagePreferenceBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { MOON_SCENE_ANIMATION_IDS_BLOCK } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'
import { type SettingsTabId } from '@/components/orchestrators/SettingsOrch'

const MOON_SCENE_SPEAKER_OPTIONS = [
  { id: 'astronaut', label: 'Astronaut' },
  { id: 'clawd', label: 'Clawd' },
] as const

const MOON_SCENE_ANIMATION_LABELS: Record<string, string> = {
  none: 'None (idle)',
  wave: 'Wave',
  dance: 'Dance',
  hop: 'Hop',
  cheer: 'Cheer',
  spin: 'Spin',
  skate: 'Skateboard',
  wizard: 'Wizard',
  run: 'Run around',
  float: 'Float',
  sleep: 'Sleep (zzz)',
  hang: 'Coping hang (upside down)',
  wag: 'Tail-wag walk',
  nod: 'Nod',
  wobble: 'Wobble',
  stretch: 'Stretch',
  backflip: 'Backflip',
}

/** Settings ▸ the moon_scene tab. Moved out of SettingsOrch.tsx unchanged (2026-12-18). */
export default function SettingsMoonSceneSectionBlock({
  busyAction,
  moonSceneIdleAnimationsEnabled,
  moonSceneMessagesDirty,
  moonSceneMessagesDraft,
  onAddMoonSceneMessage,
  onRemoveMoonSceneMessage,
  onResetMoonSceneMessages,
  onSaveMoonSceneMessages,
  onUpdateMoonSceneMessage,
  updateMoonSceneIdleAnimationsEnabled,
}: {
  busyAction: SettingsTabId | null
  moonSceneIdleAnimationsEnabled: boolean
  moonSceneMessagesDirty: boolean
  moonSceneMessagesDraft: MoonSceneMessagePreferenceBlock[]
  onAddMoonSceneMessage: () => void
  onRemoveMoonSceneMessage: (messageId: string) => void
  onResetMoonSceneMessages: () => void
  onSaveMoonSceneMessages: () => Promise<void>
  onUpdateMoonSceneMessage: (messageId: string, patch: Partial<MoonSceneMessagePreferenceBlock>) => void
  updateMoonSceneIdleAnimationsEnabled: (next: boolean) => void
}) {
  return (
    <>
    <>
      <SettingsSectionHeaderBlock
        title="Moon Scene"
        description="Speech bubbles for the home-canvas moon scene. During a message's daily window the sprite shows your text instead of its idle thought bubble; windows where start is after end wrap past midnight."
      />

      <SettingsGroupBlock heading="Sprites">
        <SettingsRowBlock
          as="label"
          label="Idle animation rotation"
          description="Between scheduled messages, sprites occasionally play a random animation from the library (skateboard, wizard, float, …). Saves immediately."
          control={(
            <Switch
              checked={moonSceneIdleAnimationsEnabled}
              onCheckedChange={updateMoonSceneIdleAnimationsEnabled}
              aria-label="Idle animation rotation"
            />
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock
        heading="Scheduled messages"
        footnote="One message per sprite is shown at a time — if windows overlap, the first matching entry wins. Messages with empty text are dropped on save."
      >
        {moonSceneMessagesDraft.length === 0 && (
          <SettingsRowBlock
            label="No scheduled messages yet"
            description="Add one to make the astronaut or Clawd talk."
          />
        )}
        {moonSceneMessagesDraft.map(entry => (
          <SettingsRowBlock key={entry.id} stacked className="gap-2">
            <div className="grid gap-2 md:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto_auto_auto] md:items-center">
              <select
                value={entry.speaker}
                onChange={event => onUpdateMoonSceneMessage(entry.id, {
                  speaker: event.target.value as MoonSceneMessagePreferenceBlock['speaker'],
                })}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Speaker"
              >
                {MOON_SCENE_SPEAKER_OPTIONS.map(option => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
              <input
                type="text"
                value={entry.text}
                maxLength={120}
                onChange={event => onUpdateMoonSceneMessage(entry.id, { text: event.target.value })}
                placeholder="e.g. time to wrap up and rest"
                aria-label="Message"
                className={cn(SETTINGS_CONTROL_CLASS_BLOCK, 'w-full')}
              />
              <input
                type="time"
                step={60}
                value={entry.startTime}
                onChange={event => onUpdateMoonSceneMessage(entry.id, { startTime: event.target.value })}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="From"
              />
              <input
                type="time"
                step={60}
                value={entry.endTime}
                onChange={event => onUpdateMoonSceneMessage(entry.id, { endTime: event.target.value })}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="To"
              />
              <select
                value={entry.animation}
                onChange={event => onUpdateMoonSceneMessage(entry.id, {
                  animation: event.target.value as MoonSceneMessagePreferenceBlock['animation'],
                })}
                className={SETTINGS_CONTROL_CLASS_BLOCK}
                aria-label="Animation"
              >
                {MOON_SCENE_ANIMATION_IDS_BLOCK.map(id => (
                  <option key={id} value={id}>{MOON_SCENE_ANIMATION_LABELS[id] ?? id}</option>
                ))}
              </select>
              <label className="inline-flex h-8 items-center gap-2 text-label text-muted-foreground">
                <Switch
                  checked={entry.enabled}
                  onCheckedChange={checked => onUpdateMoonSceneMessage(entry.id, { enabled: checked })}
                  aria-label={`Enable message "${entry.text || 'new message'}"`}
                />
                On
              </label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-muted-foreground"
                onClick={() => onRemoveMoonSceneMessage(entry.id)}
              >
                Remove
              </Button>
            </div>
          </SettingsRowBlock>
        ))}
      </SettingsGroupBlock>

      <div className={cn(SETTINGS_PANE_WIDTH_BLOCK, 'flex flex-wrap gap-2')}>
        <Button
          type="button"
          onClick={() => { void onSaveMoonSceneMessages() }}
          disabled={busyAction === 'moon_scene' || !moonSceneMessagesDirty}
        >
          {busyAction === 'moon_scene' ? 'Saving...' : 'Save Moon Scene Settings'}
        </Button>
        <Button type="button" variant="outline" onClick={onAddMoonSceneMessage}>
          Add Message
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onResetMoonSceneMessages}
          disabled={busyAction === 'moon_scene' || !moonSceneMessagesDirty}
        >
          Reset
        </Button>
      </div>
    </>
    </>
  )
}
