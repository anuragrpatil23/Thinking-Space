import { useState } from 'react'
import { User } from 'lucide-react'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { DialogBlock } from '@/components/lego_blocks/units/ui/DialogBlock'
import { TextAreaFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'
import { SettingsGroupBlock, SettingsRowBlock } from '@/components/lego_blocks/units/SettingsGroupBlock'
import { SettingsAddRowBlock, SettingsOpenRowBlock } from '@/components/lego_blocks/units/SettingsRowPartsBlock'
import { SettingsTextInputBlock } from '@/components/lego_blocks/units/SettingsTextInputBlock'
import { useProfileSettingsBlock } from '@/components/lego_blocks/hooks/shared/useProfileSettingsBlock'
import { deriveUserProfileSymbolBlock } from '@/services/lego_blocks/units/userProfileBlock'

/** Settings ▸ About you: your name and symbol, and the lines AI is given about you. */
export default function SettingsProfileSectionBlock() {
  const you = useProfileSettingsBlock()
  const memories = you.profile.memories
  /** The initial a blank symbol stands for; none while there is no name at all. */
  const nameNow = you.name.trim() || you.shown.name
  const initial = nameNow ? deriveUserProfileSymbolBlock(nameNow) : ''
  /** The line being written: its place in the list, or the end for a new one. */
  const [line, setLine] = useState<{ at: number; text: string } | null>(null)
  const isNew = line !== null && line.at >= memories.length
  const keep = () => {
    if (!line) return
    you.saveMemories(isNew ? [...memories, line.text] : memories.map((text, at) => at === line.at ? line.text : text))
    setLine(null)
  }
  return (
    <>
      <SettingsGroupBlock>
        <SettingsRowBlock
          as="label"
          label="Name"
          control={<SettingsTextInputBlock value={you.name} onChange={you.setName} placeholder={you.shown.name ?? 'Your first name'} onBlur={you.saveName} blurOnCommit ariaLabel="Name" className="w-[200px]" />}
        />
        <SettingsRowBlock
          as="label"
          label="Symbol"
          description="A letter or an emoji. Blank uses your initial."
          control={(
            <>
              <SettingsTextInputBlock value={you.symbol} onChange={you.setSymbol} placeholder={initial} onBlur={you.saveSymbol} blurOnCommit ariaLabel="Symbol" className="w-[72px]" />
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tone-violet-solid text-body font-semibold text-white" aria-hidden>
                {you.symbol.trim() || initial || <User className="h-4 w-4" />}
              </span>
            </>
          )}
        />
      </SettingsGroupBlock>

      <SettingsGroupBlock heading="What AI knows about you" footnote="AI is given these lines when they help it answer you.">
        {memories.map((text, at) => <SettingsOpenRowBlock key={`${at}:${text}`} label={text} onOpen={() => setLine({ at, text })} />)}
        <SettingsAddRowBlock label="Add something" onAdd={() => setLine({ at: memories.length, text: '' })} />
      </SettingsGroupBlock>

      {line && (
        <DialogBlock
          title={isNew ? 'Add something AI should know' : 'What AI knows'}
          onClose={() => setLine(null)}
          onSubmit={keep}
          footer={(
            <>
              {!isNew && <Button type="button" size="sm" variant="ghost" className="mr-auto text-destructive hover:text-destructive" onClick={() => { you.saveMemories(memories.filter((_, at) => at !== line.at)); setLine(null) }}>Remove</Button>}
              <Button type="button" size="sm" variant="outline" onClick={() => setLine(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={!line.text.trim()}>{isNew ? 'Add' : 'Save'}</Button>
            </>
          )}
        >
          <TextAreaFieldBlock label="In a line or two" value={line.text} autoFocus onChange={text => setLine({ ...line, text: text.replace(/\n+/g, ' ') })} />
        </DialogBlock>
      )}
    </>
  )
}
