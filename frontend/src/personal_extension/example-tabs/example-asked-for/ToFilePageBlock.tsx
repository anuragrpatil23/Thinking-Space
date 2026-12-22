import { useMemo, useState } from 'react'
import { APP_ICONS, Button, EmptyStateBlock, SelectFieldBlock, TabPageBlock, WorkspacePanelBlock, showTabNoticeBlock } from '@/components/kit'
import type { Asking } from './askingBlock'
import type { Voice } from './askedBlock'
import { senderOf } from './arrivingBlock'
import { nearest } from './tellingBlock'
import { SpeakerBlock } from './voicePartsBlock'

/** What came in by mail or as an issue. The tab guesses which request it is; only the person decides. */
export default function ToFilePageBlock({ asking, onNewRequest }: { asking: Asking; onNewRequest: (voice: Voice) => void }) {
  return (
    <TabPageBlock title="To file" description="What came in and is not counted yet. Say what each one asks for.">
      {asking.waiting.length === 0
        ? <EmptyStateBlock icon={APP_ICONS.done} title="Everything is filed" description="New mail and issues land here. Connect them in Settings, under Your tabs." />
        : asking.waiting.map(voice => <ArrivedBlock key={voice.id} asking={asking} voice={voice} onNewRequest={() => onNewRequest(voice)} />)}
    </TabPageBlock>
  )
}

function ArrivedBlock({ asking, voice, onNewRequest }: { asking: Asking; voice: Voice; onNewRequest: () => void }) {
  const { requests, voices, save, person, nameOf } = asking
  const guess = useMemo(() => nearest(voice.quote, requests, voices), [voice.quote, requests, voices])
  const [choice, setChoice] = useState<string | null>(null)
  const request = choice ?? guess?.id ?? null
  const file = async () => {
    if (!request) return
    await save.voices.update(voice.id, { request, person: voice.person || await keepSender(asking, voice) })
    showTabNoticeBlock({ text: `Counted under ${requests.find(entry => entry.id === request)?.title}`, action: { label: 'Undo', run: () => void save.voices.update(voice.id, { request: '' }) } })
  }
  return (
    <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
      <SpeakerBlock name={nameOf(voice)} place={person(voice)?.place} voice={voice} />
      <p className="whitespace-pre-line pl-[34px] font-serif text-lead leading-relaxed">{voice.quote}</p>
      <div className="flex flex-wrap items-end gap-2 pl-[34px]">
        <SelectFieldBlock className="w-full sm:w-72" label={guess && !choice ? 'Sounds like' : 'Asks for'} value={request} onChange={setChoice} options={requests.map(entry => ({ value: entry.id, label: entry.title }))} />
        <Button type="button" size="sm" disabled={!request} onClick={() => void file()}>Count it</Button>
        <Button type="button" size="sm" variant="outline" onClick={onNewRequest}>Something new</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => void save.voices.update(voice.id, { dismissed: true })}>Not a request</Button>
      </div>
    </WorkspacePanelBlock>
  )
}

/** Someone who is counted is someone to write back to, so they get a note of their own. */
async function keepSender(asking: Asking, voice: Voice): Promise<string> {
  if (!voice.from) return ''
  const { name, address } = senderOf(voice.from)
  const held = asking.people.find(entry => (address.includes('@') ? entry.address.toLowerCase() === address : entry.title.toLowerCase() === name.toLowerCase()))
  return held?.id ?? (await asking.save.people.add({ title: name, address: address.includes('@') ? address : '' }))?.id ?? ''
}
