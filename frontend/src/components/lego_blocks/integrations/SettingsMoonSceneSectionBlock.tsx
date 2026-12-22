import { useEffect, useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { FieldBlock, SelectFieldBlock, TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { Switch } from '@/components/lego_blocks/units/ui/switch'
import { useMoonSceneSettingsBlock } from '@/components/lego_blocks/hooks/shared/useMoonSceneSettingsBlock'
import { readVaultUiPreferencesOrch, type MoonSceneMessagePreferenceBlock } from '@/services/orchestrators/vaultUiPreferencesOrch'
import { MOON_SCENE_ANIMATION_IDS_BLOCK } from '@/services/lego_blocks/units/vaultUiPreferencesBlock'

const MOON_SCENE_SPEAKER_OPTIONS = [
  { id: 'astronaut', label: 'Astronaut' },
  { id: 'clawd', label: 'Clawd' },
] as const

const MOON_SCENE_ANIMATION_LABELS: Record<string, string> = {
  none: 'None',
  wave: 'Wave',
  dance: 'Dance',
  hop: 'Hop',
  cheer: 'Cheer',
  spin: 'Spin',
  skate: 'Skateboard',
  wizard: 'Wizard',
  run: 'Run around',
  float: 'Float',
  sleep: 'Sleep',
  hang: 'Hang upside down',
  wag: 'Tail-wag walk',
  nod: 'Nod',
  wobble: 'Wobble',
  stretch: 'Stretch',
  backflip: 'Backflip',
}

type SpeakerBlock = MoonSceneMessagePreferenceBlock['speaker']
type AnimationBlock = MoonSceneMessagePreferenceBlock['animation']
const MESSAGE_MAX_LENGTH = 120
const speakerLabel = (speaker: SpeakerBlock) => MOON_SCENE_SPEAKER_OPTIONS.find(option => option.id === speaker)?.label ?? speaker

/** Settings ▸ Home, the moon: its little animations, and the messages the astronaut or Clawd says at set times. */
export default function SettingsMoonSceneSectionBlock() {
  const moon = useMoonSceneSettingsBlock()
  const { setMoonSceneMessagesSaved, setMoonSceneMessagesDraft, setMoonSceneIdleAnimationsEnabled } = moon
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    void readVaultUiPreferencesOrch().then(prefs => {
      if (!live) return
      setMoonSceneMessagesSaved(prefs.moonSceneMessages)
      setMoonSceneMessagesDraft(prefs.moonSceneMessages)
      setMoonSceneIdleAnimationsEnabled(prefs.moonSceneIdleAnimationsEnabled)
    }).catch(() => { /* keep the defaults */ })
    return () => { live = false }
  }, [setMoonSceneIdleAnimationsEnabled, setMoonSceneMessagesDraft, setMoonSceneMessagesSaved])

  const open = moon.moonSceneMessagesDraft.find(entry => entry.id === openId)
  const close = () => {
    // One that was never given words is not a message.
    if (open && !open.text.trim()) moon.onRemoveMoonSceneMessage(open.id)
    setOpenId(null)
  }
  return (
    <>
      <SettingsGroupBlock heading="The moon">
        <SettingsRowBlock
          as="label"
          label="Play little animations"
          description="Now and then the astronaut skates, floats or turns wizard."
          control={<Switch checked={moon.moonSceneIdleAnimationsEnabled} onCheckedChange={moon.updateMoonSceneIdleAnimationsEnabled} aria-label="Play little animations" />}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="Messages" footnote="Said on the moon at these times each day.">
        {moon.moonSceneMessagesDraft.filter(entry => entry.text.trim()).map(entry => (
          <SettingsOpenRowBlock
            key={entry.id}
            label={`“${entry.text.trim()}”`}
            description={`${speakerLabel(entry.speaker)}, ${entry.startTime} to ${entry.endTime}`}
            onOpen={() => setOpenId(entry.id)}
            control={<Switch checked={entry.enabled} onCheckedChange={checked => moon.onUpdateMoonSceneMessage(entry.id, { enabled: checked })} aria-label={`Say “${entry.text.trim()}”`} />}
          />
        ))}
        <SettingsAddRowBlock label="Add a message" onAdd={() => setOpenId(moon.onAddMoonSceneMessage())} />
      </SettingsGroupBlock>

      {open && (
        <DialogBlock
          title="Message"
          onClose={close}
          onSubmit={close}
          footer={(
            <>
              <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => { moon.onRemoveMoonSceneMessage(open.id); setOpenId(null) }}>Remove</Button>
              <Button type="submit" size="sm">Done</Button>
            </>
          )}
        >
          <TextFieldBlock label="Words" value={open.text} autoFocus placeholder="Time to wrap up and rest" onChange={text => moon.onUpdateMoonSceneMessage(open.id, { text: text.slice(0, MESSAGE_MAX_LENGTH) })} />
          <div className="grid grid-cols-2 gap-3">
            <FieldBlock label="From" htmlFor="ltm-moon-from">
              <InputBlock id="ltm-moon-from" type="time" step={60} controlSize="lg" className="w-full" value={open.startTime} onChange={event => moon.onUpdateMoonSceneMessage(open.id, { startTime: event.target.value })} />
            </FieldBlock>
            <FieldBlock label="To" htmlFor="ltm-moon-to">
              <InputBlock id="ltm-moon-to" type="time" step={60} controlSize="lg" className="w-full" value={open.endTime} onChange={event => moon.onUpdateMoonSceneMessage(open.id, { endTime: event.target.value })} />
            </FieldBlock>
            <SelectFieldBlock<SpeakerBlock> label="Who says it" value={open.speaker} onChange={speaker => moon.onUpdateMoonSceneMessage(open.id, { speaker })} options={MOON_SCENE_SPEAKER_OPTIONS.map(option => ({ value: option.id, label: option.label }))} />
            <SelectFieldBlock<AnimationBlock> label="While doing" value={open.animation} onChange={animation => moon.onUpdateMoonSceneMessage(open.id, { animation })} options={MOON_SCENE_ANIMATION_IDS_BLOCK.map(id => ({ value: id, label: MOON_SCENE_ANIMATION_LABELS[id] ?? id }))} />
          </div>
        </DialogBlock>
      )}
    </>
  )
}
