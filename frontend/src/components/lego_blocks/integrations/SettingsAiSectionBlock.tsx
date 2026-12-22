import { useState } from 'react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsFoldRowBlock, SettingsPageLinkBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { useAiAccessBlock } from '@/components/lego_blocks/hooks/shared/useAiAccessBlock'
import { useLocalModelBlock } from '@/components/lego_blocks/hooks/shared/useLocalModelBlock'
import AiModelMenuBlock, { type AiChoiceBlock } from '@/components/lego_blocks/integrations/AiModelMenuBlock'
import AiOnItsOwnSettingsBlock, { AiThinkingRowBlock } from '@/components/lego_blocks/integrations/AiOnItsOwnSettingsBlock'
import LocalModelSettingsBlock from '@/components/lego_blocks/integrations/LocalModelSettingsBlock'
import { currentLocalModelBlock } from '@/services/lego_blocks/integrations/intelligence/localModelBlock'
import { showTabErrorNoticeBlock } from '@/services/lego_blocks/units/tabNoticeBlock'
import { canForgetChosenLocalModelOrch, forgetChosenLocalModelOrch } from '@/services/orchestrators/aiCredentialsOrch'
import {
  readAiSettingsBlock,
  resolveAiModelForProviderBlock,
  resolveAiModelForScopeProviderBlock,
  resolveAiProviderForScopeBlock,
  resolveAiThinkingOverrideForScopeProviderBlock,
  setSelectedAiModelBlock,
  setSelectedAiModelForScopeBlock,
  setSelectedAiProviderBlock,
  setSelectedAiProviderForScopeBlock,
  setSelectedAiThinkingBlock,
  type AiSettingsScope,
} from '@/services/lego_blocks/integrations/aiSettingsBlock'
import { requestAppBlock } from '@/services/lego_blocks/units/appRequestsBlock'
import { resolveAiSelectionFromProvidersOrch } from '@/services/orchestrators/aiSettingsOrch'

const AREAS: Array<{ scope: AiSettingsScope; label: string; description: string }> = [
  { scope: 'markdown_editor', label: 'Editing', description: 'Rewrites and fixes in a document.' },
  { scope: 'new_thought', label: 'New notes', description: 'Help while you draft.' },
  { scope: 'steward_metadata', label: 'Suggested properties', description: 'Tags and links offered for a note.' },
]

/** Settings ▸ AI: which AI answers when you ask, and what one does on its own. Sign-ins are on Accounts. */
export default function SettingsAiSectionBlock() {
  const { native, providers, snapshot } = useAiAccessBlock()
  // The choices live in the device's store; a change here re-reads them.
  const [, setChanges] = useState(0)
  const changed = () => setChanges(count => count + 1)

  const main = providers?.some(p => p.available) ? resolveAiSelectionFromProvidersOrch(providers) : null
  const { local, checking, refresh } = useLocalModelBlock(main?.provider === 'opensource-ai' ? main.model : null)
  // Work done on its own uses the model saved with the server, not the one chosen above.
  const background = currentLocalModelBlock()
  const thinking = readAiSettingsBlock().selectedThinkingByProvider['opensource-ai']

  const pickMain = (choice: AiChoiceBlock | null) => {
    if (!choice) return
    setSelectedAiProviderBlock(choice.provider)
    setSelectedAiModelBlock(choice.provider, choice.model)
    changed()
  }
  /** What an area uses instead of the main choice, or null when it follows it. */
  const ownChoice = (scope: AiSettingsScope): AiChoiceBlock | null => {
    if (!providers || !main) return null
    const own = resolveAiProviderForScopeBlock(scope)
    const provider = own && providers.some(p => p.provider === own && p.available) ? own : main.provider
    const model = resolveAiModelForScopeProviderBlock(scope, provider)
    return provider === own || model !== resolveAiModelForProviderBlock(provider) ? { provider, model } : null
  }
  const pickArea = (scope: AiSettingsScope, choice: AiChoiceBlock | null) => {
    if (choice) {
      setSelectedAiProviderForScopeBlock(scope, choice.provider)
      setSelectedAiModelForScopeBlock(scope, choice.provider, choice.model)
    } else {
      setSelectedAiProviderForScopeBlock(scope, null)
      if (main) setSelectedAiModelForScopeBlock(scope, main.provider, '')
    }
    changed()
  }
  const different = AREAS.filter(area => ownChoice(area.scope)).map(area => area.label)

  return (
    <>
      <SettingsGroupBlock heading="When you ask">
        {!main ? (
          <SettingsRowBlock
            label="AI model"
            description={!providers ? 'Checking…' : native ? 'No AI is set up yet. Add one in Accounts.' : 'AI works in the Mac and phone apps, not in a browser.'}
          />
        ) : (
          <>
            <SettingsRowBlock
              label="AI model"
              description={main.provider === 'opensource-ai' && local.up === false ? 'The local model is not answering.' : undefined}
              inline
              control={<AiModelMenuBlock label="AI model" providers={main.providers} value={{ provider: main.provider, model: main.model }} onPick={pickMain} />}
            />
            <SettingsFoldRowBlock label="A different one for some things" description={different.length ? different.join(', ') : 'All use the one above'}>
              {AREAS.map(({ scope, label, description }) => {
                const own = ownChoice(scope)
                // Thinking of its own only where the area has a local model of its own, or was given one before.
                const thinks = own?.provider === 'opensource-ai'
                  || (main.provider === 'opensource-ai' && !own && resolveAiThinkingOverrideForScopeProviderBlock(scope, 'opensource-ai') !== null)
                return (
                  <div key={scope}>
                    <SettingsRowBlock
                      label={label}
                      description={description}
                      inline
                      control={<AiModelMenuBlock label={label} providers={main.providers} value={own} sameLabel="Same" onPick={choice => pickArea(scope, choice)} />}
                    />
                    {thinks && <AiThinkingRowBlock scope={scope} label={`${label}: think first`} />}
                  </div>
                )
              })}
            </SettingsFoldRowBlock>
          </>
        )}
      </SettingsGroupBlock>

      {native && <AiOnItsOwnSettingsBlock snapshot={snapshot} localModel={background} />}

      {native && local.saved && (
        <LocalModelSettingsBlock
          local={local}
          checking={checking}
          onCheck={() => { void refresh() }}
          onUseLoaded={canForgetChosenLocalModelOrch() ? () => {
            void forgetChosenLocalModelOrch()
              .then(changed)
              .catch((error: unknown) => showTabErrorNoticeBlock('Could not change the model', error))
          } : undefined}
          thinking={thinking}
          onThinking={(value) => {
            setSelectedAiThinkingBlock('opensource-ai', value)
            changed()
          }}
        />
      )}

      <SettingsGroupBlock>
        <SettingsRowBlock
          label="See what AI is doing"
          description="What it was sent, and what it answered."
          inline
          control={<Button type="button" size="sm" variant="outline" onClick={() => requestAppBlock('ai-runs')}>Open AI engine and runs</Button>}
        />
      </SettingsGroupBlock>

      <SettingsPageLinkBlock to="accounts">Keys and sign-ins are in Accounts.</SettingsPageLinkBlock>
    </>
  )
}
