import { MessageSquarePlus, Rocket } from 'lucide-react'
import {
  APP_ICONS, Button, DateFieldBlock, EmptyStateBlock, SelectFieldBlock, SummaryPanelBlock, TabPageBlock,
  TextAreaFieldBlock, TextFieldBlock, WorkspacePanelBlock, formatTabDayBlock, toTabDayBlock, useTabLayoutBlock,
} from '@/components/kit/UIKit'
import { updateTabRecordOrch, useTabDraftBlock } from '@/components/kit/DataKit'
import { MarkableTextBlock, findTextPassageBlock, useOpenVaultFileBlock } from '@/components/kit/DocumentKit'
import type { Asking } from './askingBlock'
import { STATES, STATE_NAMES, requests, type Request, type Voice } from './askedBlock'
import { askersOf, asksFor, describing } from './tellingBlock'
import { MonthDotsBlock, SpeakerBlock } from './voicePartsBlock'

export default function RequestPageBlock({ asking, request, onAdd, onShipped }: { asking: Asking; request: Request; onAdd: () => void; onShipped: () => void }) {
  const openFile = useOpenVaultFileBlock()
  const { isPhone } = useTabLayoutBlock()
  const { voices, save } = asking
  const asks = asksFor(request.id, voices)
  const some = describing(asks)
  const today = toTabDayBlock()
  const [name, setName] = useTabDraftBlock(request.underneath, underneath => updateTabRecordOrch(requests, request.id, { underneath: underneath.trim() }))
  const [body, setBody] = useTabDraftBlock(request.body, next => updateTabRecordOrch(requests, request.id, { body: next }))
  const setState = async (state: Request['state']) => {
    await save.requests.update(request.id, state === 'shipped' ? { state, shipped: request.shipped ?? today } : { state })
    if (state === 'shipped') onShipped()
  }
  const first = asks[asks.length - 1]
  const beside = (
    <>
      <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
        {some.length > 0 && name.trim() && <p className="text-lead font-semibold leading-snug">They ask for this. {some.length} of {asks.length} describe {name.trim()}.</p>}
        <TextFieldBlock label="What is underneath" value={name} onChange={setName} placeholder="no-shows" hint={name.trim() ? 'Select the words that say so in what people wrote.' : 'Often people ask for one thing and describe another. Name it, then select the words that say so.'} />
        <TextAreaFieldBlock label="What you make of it" value={body} onChange={setBody} rows={4} />
      </WorkspacePanelBlock>
      <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
        <SelectFieldBlock label="Where it stands" value={request.state} onChange={state => void setState(state)} options={STATES.map(value => ({ value, label: STATE_NAMES[value] }))} />
        {request.state === 'shipped' && <DateFieldBlock label="Shipped on" value={request.shipped} max={today} onChange={shipped => void save.requests.update(request.id, { shipped })} />}
      </WorkspacePanelBlock>
      <SummaryPanelBlock
        label={request.state === 'shipped' ? 'Who asked' : 'When it ships'}
        value={askersOf(request.id, voices).length}
        note={request.state === 'shipped' ? 'people' : 'people to tell'}
        rows={[
          { label: 'First asked', value: first?.day ? formatTabDayBlock(first.day) : 'Not yet' },
          { label: 'Asked on a call', value: asks.filter(voice => voice.source === 'call').length },
          { label: 'Last 12 months', value: <MonthDotsBlock asks={asks} today={today} /> },
        ]}
      />
    </>
  )
  return (
    <TabPageBlock
      title={request.title}
      description={request.link || undefined}
      actions={[
        ...(request.state === 'shipped' ? [] : [{ key: 'ship', label: 'It shipped', icon: Rocket, primary: true, onClick: () => void setState('shipped') }]),
        { key: 'add', label: 'Add what you heard', icon: MessageSquarePlus, onClick: onAdd },
        { key: 'open', label: 'Open the note', icon: APP_ICONS.note, onClick: () => openFile(request.path) },
      ]}
      aside={isPhone ? undefined : beside}
    >
      {asks.length === 0
        ? <EmptyStateBlock title="Nobody has asked for this yet" description="Add it the next time somebody does, in their words." action={{ label: 'Add what you heard', onClick: onAdd }} compact />
        : (
          <WorkspacePanelBlock className="divide-y divide-border">
            {asks.map(voice => <VoiceBlock key={voice.id} asking={asking} voice={voice} underneath={name.trim()} />)}
          </WorkspacePanelBlock>
        )}
      {/* On a phone what people said comes first. */}
      {isPhone && beside}
    </TabPageBlock>
  )
}

function VoiceBlock({ asking, voice, underneath }: { asking: Asking; voice: Voice; underneath: string }) {
  const { save, person, nameOf } = asking
  const at = voice.part ? findTextPassageBlock(voice.quote, voice.part) : null
  return (
    <div className="group flex flex-col gap-2 p-4">
      <SpeakerBlock name={nameOf(voice)} place={person(voice)?.place} voice={voice} />
      <MarkableTextBlock
        className="whitespace-pre-line pl-[34px] font-serif text-lead leading-relaxed"
        text={voice.quote}
        marks={at ? [{ id: voice.id, ...at, tone: 'orange', label: underneath || 'Underneath' }] : []}
        choices={underneath ? [{ key: 'part', label: underneath, tone: 'orange' }] : []}
        onMark={passage => void save.voices.update(voice.id, { part: passage.text })}
        onOpenMark={() => void save.voices.update(voice.id, { part: '' })}
      />
      <div className="hidden justify-end sm:group-focus-within:flex sm:group-hover:flex">
        <Button type="button" variant="outline" onClick={() => void save.voices.update(voice.id, { request: '' })}>Not about this</Button>
      </div>
    </div>
  )
}
