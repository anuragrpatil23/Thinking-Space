import { useState, type ReactNode } from 'react'
import { Archive, Bell, CalendarDays, ChartColumn, ChartSpline, Cloud, Eye, FileSearch, FileText, Keyboard, KeyRound, Leaf, MapPin, MessageSquare, MessagesSquare, Signpost, Sparkles, Sprout } from 'lucide-react'
import {
  BannerBlock, Button, CalendarMonthBlock, CardGridBlock, HeadingBlock, CheckboxBlock, ChipBadgeBlock,
  ConfirmDialogBlock, EmptyStateBlock, ErrorStateBlock, IconButtonBlock, InfoCardBlock, InitialMarkBlock,
  ListGroupBlock, ListRowBlock, LoadingStateBlock, SearchFieldBlock, SwitchFieldBlock, TabPageBlock,
  TabSectionBlock, SummaryPanelBlock, TabWorkspaceBlock, WorkspacePanelBlock, TextAreaFieldBlock, TimelineBlock,
  formatTabDayFromNowBlock, formatTabDayInSentenceBlock, monthOfTabDayBlock, showTabNoticeBlock, toTabDayBlock, useTabPlaceBlock,
  useTabTaskBlock, type WorkspaceNavSectionBlock, APP_ICONS, StateLineBlock,
} from '@/kit/UIKit'
import { searchTabVaultOrch } from '@/kit/DataKit'
import { LightMarkdownTextBlock, useOpenVaultFileBlock } from '@/kit/DocumentKit'
import { SecretFieldBlock, fetchTabWebJsonOrch, requestWithTabSecretOrch, useTabSecretBlock } from '@/kit/ServiceKit'
import { askTabAiOrch } from '@/kit/AIKit'
import CompareViewBlock from './CompareViewBlock'
import FilesViewBlock from './FilesViewBlock'
import KeepViewBlock from './KeepViewBlock'
import OpenViewBlock from './OpenViewBlock'
import ResultsViewBlock from './ResultsViewBlock'
import TalkViewBlock from './TalkViewBlock'
import TypeViewBlock from './TypeViewBlock'

// ─────────────────────────────────────────────────────────────────────────────
// REFERENCE TAB: the gallery. Sample data only; nothing is saved but the one note of the Files view.
//
// Eleven views, by what the pieces are for:
//   Show     lists, the facts about one thing, cards, a calendar, a timeline
//   Open     words, tiles and a path that open something; who speaks; undo; a board's colours
//   Talk     a conversation: who said what, when, and a place to answer
//   Compare  figures: a strip of them, charts, shares, a table that folds, a grid
//   Results  measurements: ScienceChartBlock, one of each kind
//   Type     every field and control, to be clicked, tabbed and typed in
//   Tell     the states and messages a page uses to talk to the person
//   Files    a note in the vault: read, listed, and saved without writing over someone else's change
//   Keep     original files: taken in, compared, filed, thrown away; a journal
//   Ask      the AI, a web page, the vault's search: slow things behind a button
//   Connect  a secret key and a request made with it
// The sidebar, month strip, grouped table, board, chart, forms and side panel are in the other two starters.
// ─────────────────────────────────────────────────────────────────────────────

type View = 'show' | 'open' | 'talk' | 'compare' | 'results' | 'type' | 'tell' | 'files' | 'keep' | 'ask' | 'connect'

function dayFromToday(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return toTabDayBlock(date)
}

const PLANTS = [
  { id: 'monstera', name: 'Monstera', room: 'Living room', water: dayFromToday(1), icon: Leaf, about: 'Likes bright, indirect light. Water when the top of the soil is dry.' },
  { id: 'basil', name: 'Basil', room: 'Kitchen', water: dayFromToday(0), icon: Sprout, about: 'Thirsty. Pinch the tops off so it grows wide instead of tall.' },
  { id: 'fern', name: 'Boston fern', room: 'Bathroom', water: dayFromToday(3), icon: Leaf, about: 'Wants damp air. The bathroom is the right place for it.' },
  { id: 'snake', name: 'Snake plant', room: 'Bedroom', water: dayFromToday(9), icon: Sprout, about: 'Nearly impossible to kill. Water every two weeks at most.' },
]

const VIEWS: Array<{ id: View; label: string; icon: typeof Eye; title: string; description: string }> = [
  { id: 'show', label: 'Show', icon: Eye, title: 'Show', description: 'Lists, facts, cards, a calendar, a timeline.' },
  { id: 'open', label: 'Open', icon: Signpost, title: 'Open', description: 'Words, tiles and a path that open something, who speaks, undo, a board’s colours.' },
  { id: 'talk', label: 'Talk', icon: MessagesSquare, title: 'Talk', description: 'A conversation, and a place to answer.' },
  { id: 'compare', label: 'Compare', icon: ChartColumn, title: 'Compare', description: 'Figures, charts, a table that folds, a grid of numbers.' },
  { id: 'results', label: 'Results', icon: ChartSpline, title: 'Results', description: 'Charts to work with: intervals, differences, a log scale, their numbers.' },
  { id: 'type', label: 'Type', icon: Keyboard, title: 'Type', description: 'Fields, switches and buttons, and how each looks focused, pressed and wrong.' },
  { id: 'tell', label: 'Tell', icon: MessageSquare, title: 'Tell', description: 'The states and messages a page uses to talk to the person.' },
  { id: 'files', label: 'Files', icon: FileText, title: 'Files', description: 'Any note in the vault: read it, list a folder, save without writing over a change.' },
  { id: 'keep', label: 'Keep', icon: Archive, title: 'Keep', description: 'Original files, taken in and filed or thrown away, and a journal.' },
  { id: 'ask', label: 'Ask', icon: Sparkles, title: 'Ask', description: 'The AI, a web page, the vault: slow things behind a button.' },
  { id: 'connect', label: 'Connect', icon: KeyRound, title: 'Connect', description: 'A secret key, and a request made with it.' },
]

export default function KitGalleryTabOrch() {
  const [view, setView] = useTabPlaceBlock<View>('starter-kit-gallery', 'show')
  const current = VIEWS.find(entry => entry.id === view) ?? VIEWS[0]
  const sections: WorkspaceNavSectionBlock[] = [{
    id: 'views',
    label: 'Kit gallery',
    items: VIEWS.map(entry => ({ id: entry.id, label: entry.label, icon: entry.icon, active: entry.id === current.id, onSelect: () => setView(entry.id) })),
  }]
  return (
    <TabWorkspaceBlock tab="starter-kit-gallery" title="Kit gallery" sections={sections}>
      <TabPageBlock title={current.title} description={current.description} meta={current.id === 'files' || current.id === 'keep' ? 'Saves in personal-tabs/starter-kit-gallery' : 'Sample data; nothing here is saved'}>
        {current.id === 'show' && <ShowView />}
        {current.id === 'open' && <OpenViewBlock />}
        {current.id === 'talk' && <TalkViewBlock />}
        {current.id === 'compare' && <CompareViewBlock />}
        {current.id === 'results' && <ResultsViewBlock />}
        {current.id === 'type' && <TypeViewBlock />}
        {current.id === 'tell' && <TellView />}
        {current.id === 'files' && <FilesViewBlock />}
        {current.id === 'keep' && <KeepViewBlock />}
        {current.id === 'ask' && <AskView />}
        {current.id === 'connect' && <ConnectView />}
      </TabPageBlock>
    </TabWorkspaceBlock>
  )
}

// A part of the gallery: what it shows, the names of the pieces, then the pieces themselves.
function Part({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <TabSectionBlock title={title}>
      <p className="-mt-0.5 max-w-[80ch] text-label leading-relaxed text-muted-foreground">{note}</p>
      {children}
    </TabSectionBlock>
  )
}

function ShowView() {
  const [watered, setWatered] = useState<string[]>([])
  const [picked, setPicked] = useState<string | null>(null)
  const [month, setMonth] = useState(monthOfTabDayBlock())
  const plant = PLANTS.find(entry => entry.id === picked) ?? null
  return (
    <>
      <Part title="A list" note="ListGroupBlock, ListRowBlock, CheckboxBlock. A list of things with one name and one detail each. A checkbox leads a row that can be ticked off.">
        <ListGroupBlock heading="To water" footnote="A footnote says what the list does not show.">
          {PLANTS.map(entry => (
            <ListRowBlock
              key={entry.id}
              leading={(
                <CheckboxBlock
                  ariaLabel={`Watered ${entry.name}`}
                  checked={watered.includes(entry.id)}
                  onChange={on => setWatered(current => (on ? [...current, entry.id] : current.filter(id => id !== entry.id)))}
                />
              )}
              title={entry.name}
              subtitle={entry.room}
              meta={formatTabDayFromNowBlock(entry.water)}
              done={watered.includes(entry.id)}
            />
          ))}
        </ListGroupBlock>
      </Part>

      <Part title="The facts about one thing" note="SummaryPanelBlock, InitialMarkBlock. A label, optionally one large figure, then rows. An empty value (Fertiliser) is left out. Pick a plant.">
        <div className="grid gap-3 md:grid-cols-[260px_minmax(0,1fr)]">
          <ListGroupBlock>
            {PLANTS.map(entry => (
              <ListRowBlock key={entry.id} leading={<InitialMarkBlock name={entry.name} size={22} />} title={entry.name} subtitle={entry.room} selected={entry.id === picked} onClick={() => setPicked(entry.id)} />
            ))}
          </ListGroupBlock>
          {plant ? (
            <SummaryPanelBlock
              label={plant.name}
              value={formatTabDayFromNowBlock(plant.water)}
              note="Next watering"
              rows={[
                { label: 'Room', value: plant.room },
                { label: 'Fertiliser', value: '' },
                { label: 'Care', value: plant.about, divided: true },
              ]}
            />
          ) : <EmptyStateBlock compact icon={Leaf} title="Pick a plant" />}
        </div>
      </Part>

      <Part title="Cards" note="CardGridBlock, InfoCardBlock, ChipBadgeBlock. For things browsed by sight rather than compared by numbers.">
        <CardGridBlock>
          {PLANTS.map(entry => (
            <InfoCardBlock
              key={entry.id}
              title={entry.name}
              description={entry.about}
              badge={<ChipBadgeBlock tone={entry.water <= dayFromToday(0) ? 'warn' : 'good'}>{entry.water <= dayFromToday(0) ? 'Thirsty' : 'Fine'}</ChipBadgeBlock>}
              footer={<span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{entry.room}</span>}
              onClick={() => showTabNoticeBlock({ text: `Opened ${entry.name}` })}
            />
          ))}
        </CardGridBlock>
      </Part>

      <Part title="A card of your own" note="WorkspacePanelBlock. A frame, one that is pressed, the one that is open, a box inside a card.">
        <CardGridBlock>
          <WorkspacePanelBlock className="p-4">A frame</WorkspacePanelBlock>
          <WorkspacePanelBlock className="p-4" onClick={() => showTabNoticeBlock({ text: 'Pressed' })}>Press me</WorkspacePanelBlock>
          <WorkspacePanelBlock className="p-4" picked onClick={() => showTabNoticeBlock({ text: 'Pressed' })}>The open one</WorkspacePanelBlock>
          <WorkspacePanelBlock className="p-4">
            <HeadingBlock level="group">A group</HeadingBlock>
            <WorkspacePanelBlock quiet className="px-3 py-2">A box inside it</WorkspacePanelBlock>
          </WorkspacePanelBlock>
        </CardGridBlock>
      </Part>

      <Part title="A month" note="CalendarMonthBlock. For things whose date is the point.">
        <CalendarMonthBlock
          month={month}
          onMonthChange={setMonth}
          items={PLANTS}
          itemKey={entry => entry.id}
          dayOf={entry => entry.water}
          itemLabel={entry => entry.name}
          onItemClick={entry => showTabNoticeBlock({ text: `${entry.name}: water ${formatTabDayInSentenceBlock(entry.water)}` })}
          onDayClick={day => showTabNoticeBlock({ text: `Would add something on ${day}` })}
        />
      </Part>

      <Part title="A timeline" note="TimelineBlock. What happened, day by day, read as a story.">
        <TimelineBlock
          items={[
            { key: '1', day: dayFromToday(0), title: 'Watered the basil', meta: '8:10', icon: Sprout },
            { key: '2', day: dayFromToday(0), title: 'Moved the fern', description: 'From the hall to the bathroom, for the damp air.' },
            { key: '3', day: dayFromToday(-1), title: 'Repotted the monstera', description: 'One size up. It had roots coming out of the bottom.', icon: Leaf },
            { key: '4', day: dayFromToday(-6), title: 'Bought a snake plant', meta: '$18' },
          ]}
        />
      </Part>
    </>
  )
}

function TellView() {
  const [confirming, setConfirming] = useState(false)
  const [quiet, setQuiet] = useState(true)
  return (
    <>
      <Part title="Nothing yet" note="EmptyStateBlock. Nothing here yet: say what would be, and offer the one way to add it.">
        <EmptyStateBlock icon={Leaf} title="No plants yet" description="Add the first one and it will show up here with its watering days." action={{ label: 'Add a plant', onClick: () => showTabNoticeBlock({ text: 'Would open the add panel' }) }} />
      </Part>
      <Part title="All done" note="EmptyStateBlock with done. Empty because everything was dealt with, not because nothing came yet.">
        <EmptyStateBlock done title="Everything is watered" description="The next one is the fern, on Friday." />
      </Part>
      <Part title="Loading" note="LoadingStateBlock. Stands in for what is loading, so the page does not jump. The picture appears only when it takes a while.">
        <LoadingStateBlock rows={5} label="Reading your plants" />
      </Part>
      <Part title="In one line" note="StateLineBlock. The same four moments where a whole state would shout: a folder, a menu, the end of a list.">
        <StateLineBlock kind="waiting">Reading the folder…</StateLineBlock>
        <StateLineBlock kind="empty">No tags yet.</StateLineBlock>
        <StateLineBlock kind="failed" action={{ label: 'Try again', onClick: () => showTabNoticeBlock({ text: 'Would load again' }) }}>The folder could not be read.</StateLineBlock>
        <StateLineBlock kind="done">All 12 files are here.</StateLineBlock>
      </Part>
      <Part title="Something broke" note="ErrorStateBlock. What failed, why in plain words, and a way to try again.">
        <ErrorStateBlock description="The folder could not be read. Check that your vault is still connected." onRetry={() => showTabNoticeBlock({ text: 'Would load again' })} />
      </Part>
      <Part title="Messages that stay" note="BannerBlock. A message that stays until its cause is gone. Four tones.">
        <BannerBlock tone="info" title="Watering days are estimates">They are worked out from how often each plant was watered before.</BannerBlock>
        <BannerBlock tone="good" title="Everything is watered" />
        <BannerBlock tone="warn" title="Two plants have no room set" action={{ label: 'Fix', onClick: () => showTabNoticeBlock({ text: 'Would open the first one' }) }}>They will not show in the by-room view.</BannerBlock>
        <BannerBlock tone="bad" title="The weather could not be loaded">The site did not answer. The rest of the page is unaffected.</BannerBlock>
      </Part>
      <Part title="Messages that pass" note="showTabNoticeBlock. A message that passes. The data hooks already show them for a failed save and for Remove, with Undo.">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => showTabNoticeBlock({ text: 'Copied' })}>Plain</Button>
          <Button type="button" variant="outline" onClick={() => showTabNoticeBlock({ text: 'Saved', tone: 'good' })}>Good</Button>
          <Button type="button" variant="outline" onClick={() => showTabNoticeBlock({ text: 'Could not save: the vault is not connected', tone: 'bad' })}>Bad</Button>
          <Button type="button" variant="outline" onClick={() => showTabNoticeBlock({ text: 'Removed “Basil”', action: { label: 'Undo', run: () => { showTabNoticeBlock({ text: 'Put back', tone: 'good' }) } } })}>With Undo</Button>
        </div>
      </Part>
      <Part title="A question, icon buttons, a switch" note="ConfirmDialogBlock, IconButtonBlock, SwitchFieldBlock. A question only for what cannot be put back. Removing one item uses Undo instead.">
        <WorkspacePanelBlock className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <SwitchFieldBlock label="Quiet mode" description="No reminders before 9 in the morning." checked={quiet} onChange={setQuiet} />
          </div>
          <IconButtonBlock icon={Bell} label="Remind me now" onClick={() => showTabNoticeBlock({ text: 'Reminder set' })} />
          <IconButtonBlock icon={APP_ICONS.delete} label="Clear the whole history" onClick={() => setConfirming(true)} />
        </WorkspacePanelBlock>
        {confirming && (
          <ConfirmDialogBlock
            title="Clear all 42 history entries?"
            description="This removes every past watering. It cannot be undone."
            confirmLabel="Clear history"
            destructive
            onConfirm={() => { setConfirming(false); showTabNoticeBlock({ text: 'History cleared (not really: this is the gallery)' }) }}
            onCancel={() => setConfirming(false)}
          />
        )}
      </Part>
    </>
  )
}

function AskView() {
  const openFile = useOpenVaultFileBlock()
  const [question, setQuestion] = useState('In two sentences: how often should basil be watered indoors?')
  const [query, setQuery] = useState('')
  // useTabTaskBlock turns anything slow into { run, busy, result, error }.
  const answer = useTabTaskBlock((text: string) => askTabAiOrch(text, { tab: 'starter-kit-gallery' }))
  const weather = useTabTaskBlock(() =>
    fetchTabWebJsonOrch<{ current?: { temperature_2m?: number } }>('https://api.open-meteo.com/v1/forecast?latitude=30.27&longitude=-97.74&current=temperature_2m'))
  const search = useTabTaskBlock((words: string) => searchTabVaultOrch(words, 8))

  return (
    <>
      <Part title="Ask the AI" note="askTabAiOrch, useTabTaskBlock. Ask the AI the person set up in Settings. The button shows it working; a failure is said in a banner.">
        <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
          <TextAreaFieldBlock label="Question" value={question} onChange={setQuestion} rows={2} />
          <div><Button type="button" disabled={!answer.busy && !question.trim()} onClick={() => void answer.run(question)} busy={answer.busy} busyLabel="Thinking…"><Sparkles />Ask</Button></div>
          {answer.error && <BannerBlock tone="bad" title="The AI could not answer">{answer.error}</BannerBlock>}
          {answer.result && <LightMarkdownTextBlock text={answer.result} className="text-body leading-relaxed text-foreground" />}
        </WorkspacePanelBlock>
      </Part>

      <Part title="Read the web" note="fetchTabWebJsonOrch. Read a public web address. In the desktop app the main process makes the request, so sites that refuse browser pages still answer.">
        {/* Wraps rather than squeezing the button: on a phone its label is wider than half the row. */}
        <WorkspacePanelBlock className="flex flex-wrap items-center gap-3 p-4">
          <Button type="button" variant="outline" className="shrink-0" onClick={() => void weather.run()} busy={weather.busy} busyLabel="Asking…"><Cloud />Temperature in Austin</Button>
          <span className="text-body text-muted-foreground">
            {weather.error ?? (weather.result ? `${weather.result.current?.temperature_2m ?? '—'} °C right now` : 'From open-meteo.com, which needs no key.')}
          </span>
        </WorkspacePanelBlock>
      </Part>

      <Part title="Search the vault" note="searchTabVaultOrch, useOpenVaultFileBlock. Find notes in the vault and open one. This is how a tab links to what the person has already written.">
        <SearchFieldBlock value={query} onChange={(next) => { setQuery(next); void search.run(next) }} placeholder="Search your notes" />
        {query.trim() && search.result && (
          search.result.length === 0
            ? <EmptyStateBlock compact icon={FileSearch} title={`No notes match “${query}”`} />
            : (
              <ListGroupBlock>
                {search.result.map(hit => <ListRowBlock key={hit.path} title={hit.name} subtitle={hit.path} onClick={() => openFile(hit.path)} />)}
              </ListGroupBlock>
            )
        )}
      </Part>
    </>
  )
}

function ConnectView() {
  // One secret, for one site. The page can save it and use it; it can never read it.
  const key = useTabSecretBlock('starter-kit-gallery', 'demo-key', 'httpbin.org')
  const call = useTabTaskBlock(() =>
    requestWithTabSecretOrch('starter-kit-gallery', 'demo-key', {
      url: 'https://httpbin.org/bearer',
      headers: { Authorization: 'Bearer {{secret}}' },
    }))
  return (
    <Part title="A secret key" note="useTabSecretBlock, SecretFieldBlock, requestWithTabSecretOrch. A key for a service. It is kept encrypted by the desktop app, tied to one site, and put into the request by the app, never by the page.">
      <WorkspacePanelBlock className="flex flex-col gap-4 p-4">
        <SecretFieldBlock secret={key} label="Demo key (any text; it is only ever sent to httpbin.org)" />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" className="shrink-0" disabled={!call.busy && !key.saved} onClick={() => void call.run()} busy={call.busy} busyLabel="Calling…"><CalendarDays />Make a request with it</Button>
          <span className="text-body text-muted-foreground">
            {call.error ?? (call.result ? (call.result.ok ? 'The site accepted the key.' : `The site answered ${call.result.status}.`) : 'Write {{secret}} where the key goes; the app fills it in.')}
          </span>
        </div>
      </WorkspacePanelBlock>
    </Part>
  )
}
