import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { InputBlock, NativeSelectBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { defaultProviderModelBlock, listProviderModelsBlock, type AiProvider, type AiProviderStatus } from '@/services/lego_blocks/integrations/aiProviderBlock'
import { AI_PROVIDER_NAMES_BLOCK, aiChoiceNameBlock } from '@/services/lego_blocks/units/aiModelNameBlock'

export interface AiChoiceBlock {
  provider: AiProvider
  model: string
}

const SAME = 'same'
const OTHER = 'other'
const keyOf = (choice: AiChoiceBlock) => `${choice.provider}|${choice.model}`

/** One menu for which AI and which of its models. A model that is not listed can be typed under "Another model…". */
export default function AiModelMenuBlock({ providers, value, onPick, sameLabel, label }: {
  providers: AiProviderStatus[]
  /** null: follows the choice above (only with `sameLabel`). */
  value: AiChoiceBlock | null
  onPick: (choice: AiChoiceBlock | null) => void
  /** The first line of the menu, for a choice that can follow another one: "Same". */
  sameLabel?: string
  /** For a screen reader: "AI model". */
  label: string
}) {
  const [typed, setTyped] = useState<AiChoiceBlock | null>(null)
  const usable = providers.filter(p => p.available)
  const choices = usable.flatMap(p => listProviderModelsBlock(p.provider).map(model => ({ provider: p.provider, model })))
  if (value && !choices.some(choice => keyOf(choice) === keyOf(value))) choices.unshift(value)
  const model = typed?.model.trim() ?? ''

  return (
    <>
      <NativeSelectBlock
        value={value ? keyOf(value) : SAME}
        onChange={(event) => {
          const picked = event.target.value
          if (picked === SAME) onPick(null)
          else if (picked === OTHER) setTyped({ provider: value?.provider ?? usable[0].provider, model: '' })
          else onPick(choices.find(choice => keyOf(choice) === picked) ?? null)
        }}
        aria-label={label}
        className="max-w-[15rem]"
      >
        {(sameLabel || !value) && <option value={SAME}>{sameLabel ?? 'Choose'}</option>}
        {choices.map(choice => <option key={keyOf(choice)} value={keyOf(choice)}>{aiChoiceNameBlock(choice.provider, choice.model)}</option>)}
        {usable.length > 0 && <option value={OTHER}>Another model…</option>}
      </NativeSelectBlock>

      {typed && (
        <DialogBlock
          title="Another model"
          description="Type the model’s name as its maker writes it."
          onClose={() => setTyped(null)}
          onSubmit={() => {
            if (!model) return
            onPick({ provider: typed.provider, model })
            setTyped(null)
          }}
          footer={(
            <>
              <Button type="button" size="sm" variant="outline" onClick={() => setTyped(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!model}>Use it</Button>
            </>
          )}
        >
          <label className="block space-y-1.5">
            <span className="text-label font-medium text-foreground">AI</span>
            <NativeSelectBlock value={typed.provider} onChange={(event) => setTyped({ ...typed, provider: event.target.value as AiProvider })} className="w-full">
              {usable.map(p => <option key={p.provider} value={p.provider}>{AI_PROVIDER_NAMES_BLOCK[p.provider]}</option>)}
            </NativeSelectBlock>
          </label>
          <label className="block space-y-1.5">
            <span className="text-label font-medium text-foreground">Model</span>
            <InputBlock
              value={typed.model}
              onChange={(event) => setTyped({ ...typed, model: event.target.value })}
              placeholder={defaultProviderModelBlock(typed.provider)}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              className="w-full"
            />
          </label>
        </DialogBlock>
      )}
    </>
  )
}
