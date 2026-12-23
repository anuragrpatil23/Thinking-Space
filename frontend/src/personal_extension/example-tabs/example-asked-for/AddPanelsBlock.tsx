import { useState } from 'react'
import {
  DateFieldBlock, FieldRowBlock, FormActionsBlock, SelectFieldBlock, SidePanelBlock, TextAreaFieldBlock,
  TextFieldBlock, toTabDayBlock,
} from '@/components/kit/UIKit'
import type { Asking } from './askingBlock'
import { SOURCES, SOURCE_NAMES, type Voice } from './askedBlock'
import { nearest } from './tellingBlock'

const NEW = 'new'

/** One thing somebody said, typed or pasted. The request may be a new one. */
export default function AddHeardPanelBlock({ asking, startsWith, about, onClose, onAdded }: {
  asking: Asking
  /** Something that came in and is about something new: only its request is still to be named. */
  startsWith?: Voice
  /** The request the person was looking at. */
  about?: string
  onClose: () => void
  onAdded: (request: string) => void
}) {
  const { requests, voices, people, save } = asking
  const [who, setWho] = useState(startsWith ? asking.nameOf(startsWith) : '')
  const [place, setPlace] = useState('')
  const [quote, setQuote] = useState(startsWith?.quote ?? '')
  const [day, setDay] = useState<string | null>(startsWith?.day ?? toTabDayBlock())
  const [source, setSource] = useState<Voice['source']>(startsWith?.source ?? 'call')
  const [picked, setPicked] = useState<string | null>(startsWith ? NEW : about ?? null)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const known = people.find(entry => entry.title.toLowerCase() === who.trim().toLowerCase())
  const request = picked ?? nearest(quote, requests, voices)?.id ?? (requests.length === 0 ? NEW : null)
  const ready = Boolean(who.trim() && quote.trim() && request && (request !== NEW || title.trim()))

  const submit = async () => {
    if (!ready || busy) return
    setBusy(true)
    try {
      const target = request === NEW ? (await save.requests.add({ title: title.trim(), state: 'open' }))?.id : request
      const person = startsWith?.person || known?.id || (await save.people.add({ title: who.trim(), place: place.trim() }))?.id
      if (!target || !person) return
      const line = { request: target, person, quote: quote.trim(), day, source }
      if (startsWith) await save.voices.update(startsWith.id, line)
      else await save.voices.append(line)
      onAdded(target)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SidePanelBlock panelKey="example-asked-for-add" eyebrow={startsWith ? 'Something new' : 'Heard'} title="Add what you heard" onClose={onClose} onSubmit={() => void submit()} footer={<FormActionsBlock submitLabel="Add" onCancel={onClose} busy={busy} disabled={!ready} />}>
      <TextAreaFieldBlock label="In their words" value={quote} onChange={setQuote} rows={4} autoFocus={!startsWith} placeholder="Can people queue for a class? I keep a list on paper by the till." />
      <FieldRowBlock>
        <TextFieldBlock label="Who" value={who} onChange={setWho} />
        {known ? <TextFieldBlock label="Where" value={known.place} onChange={() => undefined} disabled /> : <TextFieldBlock label="Where" value={place} onChange={setPlace} placeholder="Their company" />}
      </FieldRowBlock>
      <FieldRowBlock>
        <SelectFieldBlock label="How you heard" value={source} onChange={setSource} options={SOURCES.map(value => ({ value, label: SOURCE_NAMES[value] }))} />
        <DateFieldBlock label="When" value={day} onChange={setDay} max={toTabDayBlock()} />
      </FieldRowBlock>
      <SelectFieldBlock label="What they ask for" value={request} onChange={setPicked} options={[...requests.map(entry => ({ value: entry.id, label: entry.title })), { value: NEW, label: 'Something new' }]} hint={!picked && request && request !== NEW ? 'A guess from the words. Change it if it is wrong.' : undefined} />
      {request === NEW && <TextFieldBlock label="Name it" value={title} onChange={setTitle} placeholder="A waitlist for full classes" />}
    </SidePanelBlock>
  )
}
