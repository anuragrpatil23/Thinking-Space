import { useState, type CSSProperties, type ReactNode } from 'react'
import { AtSign, Leaf, Mic, Sparkles } from 'lucide-react'
import {
  APP_ICONS, Button, CheckboxBlock, ColorPickerBlock, ComposerActionBlock, ComposerBlock, ComposerPillBlock, DateFieldBlock,
  FormActionsBlock, FormBlock, FieldRowBlock, InputBlock, NativeSelectBlock, NumberFieldBlock, PasswordInputBlock,
  SearchFieldBlock, SelectFieldBlock, SwitchFieldBlock, TabSectionBlock, TagsFieldBlock, TextAreaFieldBlock,
  TextFieldBlock, WorkspaceSegmentedBlock, showTabNoticeBlock,
} from '@/kit/UIKit'

// The gallery's Type view: every field and control, at rest, and to be clicked,
// tabbed and typed in. What a field looks like focused, pressed, invalid and
// disabled is decided once, in units/ui/ControlsBlock.tsx; here it can be seen.

function Part({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <TabSectionBlock title={title}>
      <p className="-mt-0.5 max-w-[80ch] text-label leading-relaxed text-muted-foreground">{note}</p>
      {children}
    </TabSectionBlock>
  )
}

interface Plant { name: string; notes: string; litres: number | null; day: string | null; room: string | null; tags: string[] }
const MONSTERA: Plant = { name: 'Monstera', notes: '', litres: 0.5, day: null, room: null, tags: ['indoor'] }

/** A form's fields are one state: what is being filled in. A field changes its own part of it, and Cancel puts it back whole. */
function FormPart() {
  const [plant, setPlant] = useState(MONSTERA)
  const set = (change: Partial<Plant>) => setPlant(current => ({ ...current, ...change }))
  return (
    <Part title="A form" note="FormBlock, TextFieldBlock, TextAreaFieldBlock, NumberFieldBlock, DateFieldBlock, SelectFieldBlock, TagsFieldBlock, FormActionsBlock. A field is lit in the accent while you type in it; Enter saves.">
      <FormBlock onSubmit={() => showTabNoticeBlock({ text: 'Would save the plant' })} className="max-w-xl">
        <TextFieldBlock label="Name" value={plant.name} onChange={name => set({ name })} />
        <FieldRowBlock>
          <NumberFieldBlock label="Water" unit="litres" value={plant.litres} onChange={litres => set({ litres })} min={0} step={0.1} />
          <DateFieldBlock label="Next watering" value={plant.day} onChange={day => set({ day })} />
        </FieldRowBlock>
        <SelectFieldBlock label="Room" placeholder="Pick a room" value={plant.room} onChange={room => set({ room })} options={['Living room', 'Kitchen', 'Bathroom', 'Bedroom']} />
        <TagsFieldBlock label="Tags" value={plant.tags} onChange={tags => set({ tags })} suggestions={['indoor', 'outdoor', 'herb', 'shade']} />
        <TextAreaFieldBlock label="Notes" value={plant.notes} onChange={notes => set({ notes })} placeholder="Anything to remember" />
        <TextFieldBlock label="Not right" value="" onChange={() => {}} placeholder="Required" error="A plant needs a name." />
        <FormActionsBlock onCancel={() => setPlant(MONSTERA)} />
      </FormBlock>
    </Part>
  )
}

function WritingPart() {
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  return (
    <Part title="Writing more than a line" note="ComposerBlock, ComposerPillBlock, ComposerActionBlock. The text and what acts on it are one object: the whole box lights up while you write, and everything in its row is the same height. Cmd-Enter sends.">
      <div className="flex max-w-xl flex-col gap-2">
        <ComposerBlock
          value={note}
          onChange={setNote}
          onSend={() => { setSending(true); setTimeout(() => { setSending(false); setNote(''); showTabNoticeBlock({ text: 'Would save the note' }) }, 900) }}
          busy={sending}
          placeholder="Write a note about this plant"
          leading={<><ComposerPillBlock icon={Leaf} label="Monstera" menu /><ComposerPillBlock icon={Sparkles} label="Ask AI" /><ComposerPillBlock icon={APP_ICONS.add} title="Add" /></>}
          trailing={<><ComposerActionBlock icon={AtSign} label="Mention" onClick={() => {}} /><ComposerActionBlock icon={Mic} label="Dictate" onClick={() => {}} /></>}
        />
        <div className="flex flex-wrap gap-1.5">
          <ComposerPillBlock icon={Sparkles} label="Summarise the care notes" />
          <ComposerPillBlock icon={Leaf} label="When to repot" />
        </div>
      </div>
    </Part>
  )
}

function OnAndOffPart() {
  const [remind, setRemind] = useState(true)
  const [done, setDone] = useState(false)
  const [size, setSize] = useState<'s' | 'm' | 'l'>('m')
  return (
    <Part title="On and off" note="SwitchFieldBlock, CheckboxBlock, WorkspaceSegmentedBlock. What is on is the accent; a solid black block is the main button's look, and only its.">
      <div className="flex max-w-xl flex-col gap-4">
        <SwitchFieldBlock label="Remind me" description="A notice on the morning a plant needs water." checked={remind} onChange={setRemind} />
        <CheckboxBlock label="Watered today" checked={done} onChange={setDone} />
        <WorkspaceSegmentedBlock className="self-start" ariaLabel="Pot size" value={size} onChange={setSize} options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }]} />
      </div>
    </Part>
  )
}

function BareControlsPart() {
  const [find, setFind] = useState('')
  const [pot, setPot] = useState('clay')
  const [key, setKey] = useState('')
  const [light, setLight] = useState(60)
  const [colour, setColour] = useState<string | null>(null)
  return (
    <Part title="Bare controls" note="InputBlock, NativeSelectBlock, PasswordInputBlock, SearchFieldBlock. For a box that is not a whole field: a toolbar's filter, a cell, a page number. Three heights: sm, md, lg. A slider, a radio and a colour well are drawn by the app, not the browser.">
      <div className="flex max-w-xl flex-col gap-3">
        <SearchFieldBlock value={find} onChange={setFind} placeholder="Find a plant" />
        <div className="flex items-center gap-2">
          <InputBlock controlSize="sm" placeholder="Small" aria-label="Small" className="w-28" />
          <InputBlock placeholder="Medium" aria-label="Medium" className="w-28" />
          <InputBlock controlSize="lg" placeholder="Large" aria-label="Large" className="w-28" />
          <InputBlock disabled placeholder="Disabled" aria-label="Disabled" className="w-28" />
        </div>
        <div className="flex items-center gap-2">
          <NativeSelectBlock aria-label="Pot" value={pot} onChange={event => setPot(event.target.value)} className="w-40">
            <option value="clay">Clay pot</option>
            <option value="plastic">Plastic pot</option>
            <option value="glass">Glass jar</option>
          </NativeSelectBlock>
          <PasswordInputBlock aria-label="A key" placeholder="sk-…" revealLabel="Show key" value={key} onChange={event => setKey(event.target.value)} onPasteText={setKey} className="w-64" />
        </div>
        <div className="flex items-center gap-4 text-body">
          <label className="inline-flex items-center gap-2">
            <InputBlock type="range" min={0} max={100} value={light} onChange={event => setLight(Number(event.target.value))} style={{ '--range-fill': `${light}%` } as CSSProperties} className="w-40" aria-label="Light" />
            <span className="tabular-nums text-muted-foreground">{light}%</span>
          </label>
          <label className="inline-flex items-center gap-2"><InputBlock type="radio" name="gallery-sun" defaultChecked />Shade</label>
          <label className="inline-flex items-center gap-2"><InputBlock type="radio" name="gallery-sun" />Sun</label>
          <span className="inline-flex items-center gap-2"><ColorPickerBlock value={colour} onChange={setColour} onReset={() => setColour(null)} />Its colour</span>
        </div>
        <div className="flex items-center gap-2">
          <Button>Save</Button>
          <Button variant="outline">Cancel</Button>
          <Button variant="outline">Later</Button>
          <Button disabled>Disabled</Button>
        </div>
      </div>
    </Part>
  )
}

export default function TypeViewBlock() {
  return <><FormPart /><WritingPart /><OnAndOffPart /><BareControlsPart /></>
}
