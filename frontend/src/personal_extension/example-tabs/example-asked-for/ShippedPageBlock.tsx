import { Check } from 'lucide-react'
import {
  APP_ICONS, Button, ChipBadgeBlock, EmptyStateBlock, InitialMarkBlock, ListAndReadingBlock, ReadingListGroupBlock, ReadingListRowBlock, TextAreaFieldBlock, WorkspacePanelBlock,
  askTabAiOrch, copyTabTextOrch, formatTabCountBlock, formatTabDayBlock, formatTabDayFromNowBlock, showTabNoticeBlock, toTabDayBlock, updateTabLogRowOrch, useTabDraftBlock, useTabTaskBlock,
} from '@/components/kit'
import type { Asking } from './askingBlock'
import { SOURCE_NAMES, TAB, voices, type Request, type Voice } from './askedBlock'
import { replyFor } from './tellingBlock'

/** The day something ships: everyone who asked for it, and what to write to each. */
export default function ShippedPageBlock({ asking, request, picked, onPick }: { asking: Asking; request: Request; picked: string | null; onPick: (id: string | null) => void }) {
  const { person, nameOf } = asking
  const { waiting, told } = asking.shipped.find(entry => entry.request.id === request.id) ?? { waiting: [], told: [] }
  const all = [...waiting, ...told]
  const voice = all.find(entry => entry.id === picked) ?? all[0]
  const row = (entry: Voice) => {
    const who = person(entry)
    return (
      <ReadingListRowBlock
        key={entry.id}
        dot={entry.told ? 'done' : who?.left ? 'waiting' : 'new'}
        title={nameOf(entry)}
        detail={who?.left ? `${who.place}, left ${formatTabDayBlock(who.left)}` : who?.place}
        meta={entry.told ? 'Told' : entry.copied ? 'Copied' : formatTabDayBlock(entry.day)}
        isStrong={!entry.told}
        isPicked={entry.id === voice?.id}
        onClick={() => onPick(entry.id)}
      />
    )
  }
  return (
    <ListAndReadingBlock
      title="Just shipped"
      isReading={Boolean(picked && voice)}
      onBack={() => onPick(null)}
      list={(
        <>
          <p className="mt-1 px-2.5 text-lead font-semibold leading-snug">{request.title}</p>
          <p className="mt-0.5 px-2.5 text-body text-muted-foreground">
            {formatTabCountBlock(all.length, 'person', 'people')} had asked for it. {waiting.length === 0 ? 'All of them know.' : `${waiting.length} ${waiting.length === 1 ? 'does' : 'do'} not know yet.`}
          </p>
          {waiting.length > 0 && <ReadingListGroupBlock heading="To tell">{waiting.map(row)}</ReadingListGroupBlock>}
          {told.length > 0 && <ReadingListGroupBlock heading="Told">{told.map(row)}</ReadingListGroupBlock>}
        </>
      )}
    >
      {voice
        ? <LetterBlock key={voice.id} asking={asking} request={request} voice={voice} onNext={() => { const next = waiting.find(entry => entry.id !== voice.id); if (next) onPick(next.id) }} />
        : <EmptyStateBlock fill title="Nobody asked for this" description="It shipped, and there is no one to write to." />}
    </ListAndReadingBlock>
  )
}

function LetterBlock({ asking, request, voice, onNext }: { asking: Asking; request: Request; voice: Voice; onNext: () => void }) {
  const who = asking.person(voice)
  const name = asking.nameOf(voice)
  const [text, setText] = useTabDraftBlock(replyFor(voice, name, request), reply => updateTabLogRowOrch(voices, voice.id, { reply }))
  const today = toTabDayBlock()
  const write = useTabTaskBlock(() => askTabAiOrch(
    [`Who: ${name}${who?.place ? `, ${who.place}` : ''}${who?.left ? `. They stopped being a customer on ${who.left}` : ''}.`, `They asked on ${voice.day}: "${voice.quote}"`, `What shipped on ${request.shipped}: ${request.title}.`, request.body.trim() && `My own notes on it:\n${request.body.trim()}`].filter(Boolean).join('\n\n'),
    { tab: TAB, instructions: 'Write a short, warm, plain reply from me, the maker, to this person, telling them that what they asked for is there. Use their own reason for asking. At most five sentences. Say nothing about the feature that my notes do not say. If they left, do not try to win them back. Give the message only, with no subject line.' },
  ))

  const copy = async () => {
    await copyTabTextOrch(text)
    // Kept as it was sent, so a year from now it still says what they were told.
    await asking.save.voices.update(voice.id, { reply: text, copied: voice.copied ?? today })
    showTabNoticeBlock({ text: `Copied. Paste it to ${name}, then mark it told.` })
  }
  const tell = async () => {
    await asking.save.voices.update(voice.id, { reply: text, told: today })
    showTabNoticeBlock({ text: `${name} knows`, action: { label: 'Undo', run: () => void asking.save.voices.update(voice.id, { told: null }) } })
    onNext()
  }

  const steps = [
    { when: formatTabDayBlock(voice.day), what: voice.source === 'call' ? 'said it on a call' : voice.source === 'issue' ? 'opened an issue' : 'wrote to you', done: true },
    { when: formatTabDayBlock(request.shipped), what: 'it shipped', done: true },
    { when: voice.told ? formatTabDayBlock(voice.told) : 'Not yet', what: voice.told ? `${name} knows` : `${name} has not heard`, done: Boolean(voice.told) },
  ]
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-28 pt-6 sm:px-11 sm:pb-10">
      <div className="mx-auto flex max-w-[640px] flex-col gap-6">
        <header className="flex items-center gap-3">
          <InitialMarkBlock name={name} size={40} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lead font-semibold leading-tight">{name}</h2>
            <p className="text-body text-muted-foreground">{[who?.place, who?.left && `left on ${formatTabDayBlock(who.left)}`].filter(Boolean).join(', ')}</p>
          </div>
          <ChipBadgeBlock color="zinc" className="normal-case">{SOURCE_NAMES[voice.source]}</ChipBadgeBlock>
        </header>
        <blockquote className="whitespace-pre-line border-l-[3px] border-info-vivid pl-4 font-serif text-page font-normal leading-snug">{voice.quote}</blockquote>
        <ol className="grid grid-cols-3 gap-2">
          {steps.map(step => (
            <li key={step.what}>
              <span aria-hidden className={`mb-2 block h-0.5 ${step.done ? 'bg-info-vivid' : 'bg-muted'}`} />
              <span className="block text-body font-medium">{step.when}</span>
              <span className="block text-label text-muted-foreground">{step.what}</span>
            </li>
          ))}
        </ol>
        <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
          <TextAreaFieldBlock label="Your reply" value={text} onChange={setText} rows={7} maxRows={18} hint={write.error ? undefined : 'From their words and yours. Change anything; it is kept as you type.'} error={write.error} />
          {voice.told
            ? (
              <div className="flex items-center gap-2 text-body text-success">
                <Check className="h-4 w-4" aria-hidden />Told {formatTabDayFromNowBlock(voice.told).toLowerCase()}
                <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => void asking.save.voices.update(voice.id, { told: null })}>Not told after all</Button>
              </div>
            )
            : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant={voice.copied ? 'outline' : 'default'} onClick={() => void copy()}><APP_ICONS.copy className="mr-1.5 h-4 w-4" />{voice.copied ? 'Copy again' : 'Copy reply'}</Button>
                <Button type="button" size="sm" variant={voice.copied ? 'default' : 'outline'} onClick={() => void tell()}><Check className="mr-1.5 h-4 w-4" />I told them</Button>
                <Button type="button" size="sm" variant="ghost" disabled={write.busy} onClick={() => void write.run().then((reply) => { if (reply) setText(reply) })}><APP_ICONS.ai className="mr-1.5 h-4 w-4" />{write.busy ? 'Writing…' : 'Write it with AI'}</Button>
              </div>
            )}
        </WorkspacePanelBlock>
      </div>
    </div>
  )
}
