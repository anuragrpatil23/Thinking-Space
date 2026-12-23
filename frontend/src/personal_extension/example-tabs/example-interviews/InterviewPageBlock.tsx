import { useEffect, useMemo, useRef, useState } from 'react'
import { ScanSearch } from 'lucide-react'
import {
  APP_ICONS, BannerBlock, Button, StateLineBlock, SwitchFieldBlock, TONE_CLASS_BLOCK, TabPageBlock,
  WorkspacePanelBlock, WorkspaceSegmentedBlock, formatTabCountBlock, formatTabDayBlock, showTabNoticeBlock,
  useTabTaskBlock,
} from '@/components/kit/UIKit'
import { MarkableTextBlock, findTextPassageBlock, useOpenVaultFileBlock, type TextMarkBlock } from '@/components/kit/DocumentKit'
import type { Interview, Passage } from './interviewsBlock'
import { ConsentChipBlock, ThemeNameBlock } from './quoteRowsBlock'
import type { Study } from './studyBlock'
import { suggestPassagesOrch } from './suggestPassagesOrch'
import { readTranscript, type Turn } from './transcriptBlock'

// One interview, read closely. Selecting words marks them; the margin names what each turn holds;
// beside it, what the AI on this Mac thinks was missed, one yes or no at a time.

interface Placed { passage: Passage; start: number; end: number }

export default function InterviewPageBlock({ study, person, goTo, onWithdraw }: {
  study: Study
  person: Interview
  /** A passage to open at. */
  goTo?: string
  onWithdraw: () => void
}) {
  const { themes, passages, save } = study
  const openFile = useOpenVaultFileBlock()
  const turns = useMemo(() => readTranscript(person.body), [person.body])
  const mine = useMemo(() => passages.filter(passage => passage.interview === person.id && passage.state !== 'declined'), [passages, person.id])
  const placed = useMemo(() => mine.map(passage => ({ passage, place: findTextPassageBlock(person.body, passage.quote, passage.near ?? undefined) })), [mine, person.body])
  const lost = placed.filter(entry => !entry.place).map(entry => entry.passage)
  const found: Placed[] = placed.flatMap(entry => (entry.place ? [{ passage: entry.passage, ...entry.place }] : []))
  const [stance, setStance] = useState<Passage['stance']>('says')
  const [lit, setLit] = useState<string | null>(goTo ?? null)
  const look = useTabTaskBlock((only?: number[]) => suggestPassagesOrch({ body: person.body, turns, themes, passages, interview: person.id, only }))
  /** What the last look could not read. It holds for the transcript it was about. */
  const [left, setLeft] = useState<{ body: string; unread: number[]; of: number } | null>(null)
  const unread = left?.body === person.body ? left.unread : []
  const box = useRef<HTMLDivElement | null>(null)

  // Opened at a passage: bring its turn into view once the transcript is drawn.
  const target = goTo ? found.find(entry => entry.passage.id === goTo)?.start ?? null : null
  useEffect(() => {
    if (target === null) return
    const turn = turns.findIndex(entry => target >= entry.start && target < entry.start + entry.text.length)
    box.current?.querySelector(`[data-turn="${turn}"]`)?.scrollIntoView({ block: 'center' })
    setLit(goTo ?? null)
  }, [goTo, target, turns])

  const themeOf = (id: string) => themes.find(theme => theme.id === id)
  const marksIn = (turn: Turn): TextMarkBlock[] => found.filter(entry => entry.start < turn.start + turn.text.length && entry.end > turn.start).map((entry) => {
    const theme = themeOf(entry.passage.theme)
    const proposed = entry.passage.state === 'proposed'
    return {
      id: entry.passage.id, start: entry.start - turn.start, end: entry.end - turn.start, tone: theme?.tone ?? 'slate', look: proposed ? 'proposed' : 'marked',
      label: `${theme?.title ?? 'A theme that was removed'}${entry.passage.stance === 'opposite' ? ' (the opposite)' : ''}${proposed ? ', proposed' : ''}`,
    }
  })
  const mark = (turn: Turn, passage: { start: number; text: string }, theme: string) => void save.passages.append({ interview: person.id, theme, quote: passage.text, near: turn.start + passage.start, stance, state: 'agreed' })

  const ask = async (only?: number[]) => {
    const looked = await look.run(only)
    if (!looked) return
    const { proposals } = looked
    setLeft({ body: person.body, unread: looked.unread, of: looked.of })
    for (const proposal of proposals) await save.passages.append({ ...proposal, interview: person.id, state: 'proposed' })
    showTabNoticeBlock({ text: proposals.length ? `${formatTabCountBlock(proposals.length, 'passage')} to look at` : looked.unread.length ? 'Nothing new found in what could be read' : 'Nothing new found in this one' })
  }

  const waiting = mine.filter(passage => passage.state === 'proposed')
  const picked = lit ? mine.find(passage => passage.id === lit && passage.state === 'agreed') : undefined

  return (
    <TabPageBlock
      title={person.title}
      description={[person.who, person.group, person.minutes ? `${person.minutes} minutes` : '', person.recorded ? formatTabDayBlock(person.recorded) : ''].filter(Boolean).join(', ')}
      meta={<ConsentChipBlock person={person} />}
      actions={[
        { key: 'look', label: look.busy ? 'Reading…' : 'Find what I missed', icon: ScanSearch, primary: true, disabled: look.busy || themes.length === 0 || person.consent !== 'given', onClick: () => void ask() },
        { key: 'open', label: 'Open the transcript', icon: APP_ICONS.note, onClick: () => openFile(person.path) },
        { key: 'withdraw', label: 'They withdrew', destructive: true, disabled: person.consent !== 'given', onClick: onWithdraw },
      ]}
      aside={(
        <>
          {picked && (
            <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
              {themeOf(picked.theme) && <ThemeNameBlock theme={themeOf(picked.theme)!} />}
              <p className="font-serif text-lead leading-relaxed">{picked.quote}</p>
              <div className="flex flex-wrap items-center gap-2">
                <WorkspaceSegmentedBlock ariaLabel="What this passage says" value={picked.stance} onChange={next => void save.passages.update(picked.id, { stance: next })} options={[{ value: 'says', label: 'Says it' }, { value: 'opposite', label: 'The opposite' }]} />
                <Button type="button" variant="outline" onClick={() => { setLit(null); void save.passages.remove(picked.id) }}>Unmark</Button>
              </div>
            </WorkspacePanelBlock>
          )}
          {waiting.map((passage) => {
            const theme = themeOf(passage.theme)
            return (
              <WorkspacePanelBlock key={passage.id} className="flex flex-col gap-2.5 p-4">
                {theme && <ThemeNameBlock theme={theme} />}
                <p className="font-serif text-lead leading-relaxed">{passage.quote}</p>
                {passage.why && <p className="text-label text-muted-foreground">{passage.why}</p>}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="flex-1" onClick={() => void save.passages.update(passage.id, { state: 'declined' })}>Not this</Button>
                  <Button type="button" variant="outline" className="flex-1" onClick={() => void save.passages.update(passage.id, { state: 'agreed' })}>Add to theme</Button>
                </div>
              </WorkspacePanelBlock>
            )
          })}
          <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
            <SwitchFieldBlock label="Read twice" checked={person.read_twice} onChange={next => void save.people.update(person.id, { read_twice: next })} />
            <div className="flex items-center justify-between gap-2">
              <span className="text-body font-medium">What I mark</span>
              <WorkspaceSegmentedBlock ariaLabel="What the words I mark say" value={stance} onChange={setStance} options={[{ value: 'says', label: 'Says it' }, { value: 'opposite', label: 'The opposite' }]} />
            </div>
          </WorkspacePanelBlock>
        </>
      )}
    >
      {look.error && <BannerBlock tone="warn" title="Nothing was read">{look.error}</BannerBlock>}
      {unread.length > 0 && (look.busy
        ? <StateLineBlock kind="waiting">Reading the interview…</StateLineBlock>
        : <StateLineBlock kind="failed" action={{ label: 'Try again', onClick: () => void ask(unread) }}>{unread.length} of {formatTabCountBlock(left!.of, 'part')} could not be read.</StateLineBlock>)}
      {lost.length > 0 && (
        <BannerBlock tone="warn" title={`${formatTabCountBlock(lost.length, 'marked passage')} no longer in the transcript`}>
          The words were changed after they were marked: {lost.map(passage => `“${passage.quote.slice(0, 60)}”`).join(', ')}. They still count until you unmark them.
        </BannerBlock>
      )}
      <WorkspacePanelBlock className="px-5 py-4 max-sm:px-4">
        <div ref={box} className="flex flex-col gap-4">
          {turns.length === 0 && <p className="text-muted-foreground">This note has no transcript yet. Open it and paste one in.</p>}
          {turns.map((turn, at) => {
            const marks = marksIn(turn)
            const named = [...new Map(found.filter(entry => entry.passage.state === 'agreed' && entry.start >= turn.start && entry.start < turn.start + turn.text.length).map(entry => [entry.passage.theme, themeOf(entry.passage.theme)])).values()]
            return (
              <div key={turn.start} data-turn={at} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 lg:grid-cols-[2.75rem_minmax(0,68ch)_9rem] lg:gap-x-5">
                <span className="pt-0.5 text-caption tabular-nums text-muted-foreground">{turn.at}</span>
                {turn.asks
                  ? <p className="text-reading text-muted-foreground">{turn.text}</p>
                  : (
                    <MarkableTextBlock
                      text={turn.text}
                      marks={marks}
                      activeMark={lit}
                      choices={person.consent === 'given' ? themes.map(theme => ({ key: theme.id, label: theme.title, tone: theme.tone })) : []}
                      onMark={(passage, theme) => mark(turn, passage, theme)}
                      onOpenMark={setLit}
                      className="font-serif text-lead leading-[1.65]"
                    />
                  )}
                <div className="col-start-2 mt-1 flex flex-wrap gap-x-3 gap-y-1 lg:col-start-3 lg:mt-0 lg:flex-col">
                  {named.map(theme => theme && <span key={theme.id} className={`border-l-[3px] pl-2 text-caption leading-tight ${TONE_CLASS_BLOCK[theme.tone].line} ${TONE_CLASS_BLOCK[theme.tone].text}`}>{theme.title}</span>)}
                </div>
              </div>
            )
          })}
        </div>
      </WorkspacePanelBlock>
    </TabPageBlock>
  )
}
