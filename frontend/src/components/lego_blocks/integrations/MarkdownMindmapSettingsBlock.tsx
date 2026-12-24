// How a note's mindmap is drawn: which way it grows, its lines, its letters, and what goes in it.
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import type { MindmapBuildOptions } from '@/services/orchestrators/mindmapBuilderOrch'

type ChoiceKey = 'growthMode' | 'arrowType' | 'fontScale' | 'fontFamily'
type SwitchKey = 'includeFullText' | 'fillSweep' | 'centerText' | 'multicolorBranches' | 'boxNodes' | 'roundedCorners'

const CHOICES: { [K in ChoiceKey]: { label: string; options: [MindmapBuildOptions[K], string][] } } = {
  growthMode: {
    label: 'Growth mode',
    options: [['radial', 'Radial'], ['right-facing', 'Right-facing'], ['left-facing', 'Left-facing'], ['right-left', 'Right-left'], ['up-facing', 'Up-facing'], ['down-facing', 'Down-facing']],
  },
  arrowType: { label: 'Connector type', options: [['curved', 'Curved'], ['straight', 'Straight'], ['elbow', 'Elbow']] },
  fontScale: { label: 'Font scale', options: [['normal', 'Normal'], ['fibonacci', 'Fibonacci']] },
  fontFamily: { label: 'Font family', options: [['helvetica', 'Helvetica'], ['excalidraw', 'Excalidraw Script'], ['cascadia', 'Cascadia'], ['virgil', 'Virgil']] },
}

const SWITCHES: [SwitchKey, string][] = [
  ['includeFullText', 'Include full section text'],
  ['fillSweep', 'Fill sweep'],
  ['centerText', 'Center text'],
  ['multicolorBranches', 'Multicolor branches'],
  ['boxNodes', 'Box nodes'],
  ['roundedCorners', 'Rounded corners'],
]

export default function MarkdownMindmapSettingsBlock({ options, setOptions }: {
  options: MindmapBuildOptions
  setOptions: Dispatch<SetStateAction<MindmapBuildOptions>>
}) {
  const number = (key: 'maxDepth' | 'maxWrapWidth', min: number, max: number, whenEmpty: number) => (
    <InputBlock
      type="number"
      min={min}
      max={max}
      value={options[key]}
      onChange={(event) => setOptions(prev => ({ ...prev, [key]: Math.max(min, Math.min(max, Number(event.target.value) || whenEmpty)) }))}
      className="h-8 w-full px-2"
    />
  )
  return (
    <div className="space-y-3 rounded-md border border-border/60 bg-background/70 p-3">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(Object.keys(CHOICES) as ChoiceKey[]).map(key => (
          <Field key={key} label={CHOICES[key].label}>
            <NativeSelectBlock
              className="h-8 w-full px-2"
              value={options[key]}
              onChange={(event) => setOptions(prev => ({ ...prev, [key]: event.target.value }))}
            >
              {CHOICES[key].options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelectBlock>
          </Field>
        ))}
        <Field label="Max heading depth">{number('maxDepth', 1, 6, 1)}</Field>
        <Field label="Wrap width (px)">{number('maxWrapWidth', 100, 10000, 10000)}</Field>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {SWITCHES.map(([key, label]) => (
          <label key={key} className="flex items-center justify-between rounded-md border border-border/60 bg-background px-2.5 py-2 text-label leading-4 text-foreground">
            {label}
            <InputBlock
              type="checkbox"
              checked={options[key]}
              onChange={() => setOptions(prev => ({ ...prev, [key]: !prev[key] }))}
              className="h-3.5 w-3.5"
            />
          </label>
        ))}
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-1 text-label leading-4">
      <span className="font-medium text-foreground">{label}</span>
      {children}
    </label>
  )
}
