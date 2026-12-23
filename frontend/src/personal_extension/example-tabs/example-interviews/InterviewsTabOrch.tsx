import { useEffect, useState } from 'react'
import { Grid3x3, Highlighter, Inbox, Mic, Plus, ScrollText, UserMinus } from 'lucide-react'
import {
  DataStateBlock, EmptyStateBlock, TabPageBlock, TabWorkspaceBlock, useTabPlaceBlock, type TabActionBlock,
  type WorkspaceNavSectionBlock,
} from '@/components/kit/UIKit'
import { readTabLocalAiOrch, type TabLocalAiBlock } from '@/components/kit/AIKit'
import { AddInterviewPanelBlock, AddThemeDialogBlock } from './AddPanelsBlock'
import ChapterPageBlock from './ChapterPageBlock'
import { standingOf } from './evidenceBlock'
import GridPageBlock from './GridPageBlock'
import InterviewPageBlock from './InterviewPageBlock'
import { TAB, TONES, type Passage } from './interviewsBlock'
import { ThemeDotBlock } from './quoteRowsBlock'
import { useStudyBlock } from './studyBlock'
import ThemePageBlock from './ThemePageBlock'
import WaitingPageBlock from './WaitingPageBlock'
import WithdrawnPageBlock from './WithdrawnPageBlock'

// ─────────────────────────────────────────────────────────────────────────────
// EXAMPLE: Interviews, for anyone who learns by asking people.
//
// Mark passages of a transcript into themes. Then the grid says who said what, a theme says how
// many people stand behind it and who says the opposite, and a chapter shows both beside each of
// its sentences. The transcripts were given in confidence: the only AI that may read them is one
// on this Mac (suggestPassagesOrch.ts).
// ─────────────────────────────────────────────────────────────────────────────

type Place =
  | { view: 'grid' | 'waiting' | 'withdrawn' }
  | { view: 'theme' | 'chapter'; id: string }
  | { view: 'interview'; id: string; passage?: string }

export default function InterviewsTabOrch() {
  const study = useStudyBlock()
  const [place, setPlace] = useTabPlaceBlock<Place>(TAB, { view: 'grid' })
  const [adding, setAdding] = useState<'interview' | 'theme' | null>(null)
  const [localAi, setLocalAi] = useState<TabLocalAiBlock | null>(null)
  const { everyone, people, themes, passages, waiting, chapters, save } = study

  useEffect(() => {
    let live = true
    void readTabLocalAiOrch().then((state) => { if (live) setLocalAi(state) })
    return () => { live = false }
  }, [])

  const id = 'id' in place ? place.id : null
  const theme = place.view === 'theme' ? themes.find(entry => entry.id === id) : undefined
  const person = place.view === 'interview' ? everyone.find(entry => entry.id === id) : undefined
  const chapter = place.view === 'chapter' ? chapters.find(entry => entry.id === id) : undefined
  const withdrew = everyone.filter(entry => entry.consent === 'withdrawn').length
  const openPassage = (passage: Passage) => setPlace({ view: 'interview', id: passage.interview, passage: passage.id })
  const add: TabActionBlock = { key: 'interview', label: 'Add interview', icon: Plus, primary: true, onClick: () => setAdding('interview') }
  const addTheme: TabActionBlock = { key: 'theme', label: 'Add theme', icon: Highlighter, onClick: () => setAdding('theme') }

  const groups = [...new Set(everyone.map(entry => entry.group).filter(Boolean))].sort()

  const sections: WorkspaceNavSectionBlock[] = [
    {
      id: 'views',
      label: 'Study',
      items: [
        { id: 'grid', label: 'Who said what', icon: Grid3x3, active: place.view === 'grid', onSelect: () => setPlace({ view: 'grid' }) },
        { id: 'waiting', label: 'To look at', icon: Inbox, trailing: waiting.length || undefined, active: place.view === 'waiting', onSelect: () => setPlace({ view: 'waiting' }) },
        ...chapters.map(entry => ({ id: entry.id, label: entry.title, icon: ScrollText, active: chapter?.id === entry.id, onSelect: () => setPlace({ view: 'chapter' as const, id: entry.id }) })),
        { id: 'withdrawn', label: 'Withdrawn', icon: UserMinus, trailing: withdrew || undefined, active: place.view === 'withdrawn', onSelect: () => setPlace({ view: 'withdrawn' }) },
      ],
    },
    {
      id: 'themes',
      label: 'Themes',
      trailing: 'people',
      items: themes.map(entry => ({
        id: entry.id, label: entry.title, leading: <ThemeDotBlock tone={entry.tone} />, trailing: String(standingOf(entry.id, passages, people).says.length),
        active: theme?.id === entry.id, onSelect: () => setPlace({ view: 'theme', id: entry.id }),
      })),
    },
    {
      id: 'people',
      label: 'People',
      trailing: String(people.length),
      groups: [...groups, ''].map(group => ({ group, members: people.filter(entry => entry.group === group) })).filter(({ members }) => members.length > 0).map(({ group, members }) => ({
        id: group || 'none',
        label: group || 'No group yet',
        count: String(members.length),
        startsOpen: true,
        items: members.map(entry => ({ id: entry.id, label: entry.title, icon: Mic, detail: entry.who, active: person?.id === entry.id, onSelect: () => setPlace({ view: 'interview' as const, id: entry.id }) })),
      })),
    },
  ]

  const lastNumber = Math.max(0, ...everyone.map(entry => Number(/\d+/.exec(entry.title)?.[0] ?? 0)))

  const page = () => {
    if (person) return <InterviewPageBlock key={person.id} study={study} person={person} goTo={place.view === 'interview' ? place.passage : undefined} onWithdraw={() => { void save.people.update(person.id, { consent: 'withdrawn' }); setPlace({ view: 'withdrawn' }) }} />
    if (theme) return <ThemePageBlock key={theme.id} study={study} theme={theme} onOpen={openPassage} onRemove={() => { void save.themes.remove(theme.id); setPlace({ view: 'grid' }) }} />
    if (chapter) return <ChapterPageBlock key={chapter.id} study={study} chapter={chapter} onOpenTheme={next => setPlace({ view: 'theme', id: next })} />
    if (place.view === 'waiting') return <WaitingPageBlock study={study} onOpen={openPassage} />
    if (place.view === 'withdrawn') return <WithdrawnPageBlock study={study} />
    if (everyone.length === 0) {
      return (
        <TabPageBlock title="Who said what" description="Every interview against every theme.">
          <EmptyStateBlock icon={Mic} title="No interviews yet" description="Add one by pasting its transcript. It stays on your devices, and only an AI on your own Mac may read it." action={{ label: 'Add interview', icon: Plus, onClick: () => setAdding('interview') }} />
        </TabPageBlock>
      )
    }
    return (
      <GridPageBlock
        study={study}
        localAi={localAi === null ? '…' : localAi.ready ? 'On this Mac' : 'None'}
        actions={[add, addTheme]}
        onOpenTheme={next => setPlace({ view: 'theme', id: next })}
        onOpenPerson={(next, passage) => setPlace({ view: 'interview', id: next, passage })}
        onOpenChapter={() => chapters[0] && setPlace({ view: 'chapter', id: chapters[0].id })}
        onOpenWithdrawn={() => setPlace({ view: 'withdrawn' })}
        onOpenWaiting={() => setPlace({ view: 'waiting' })}
      />
    )
  }

  return (
    <TabWorkspaceBlock
      tab={TAB}
      title="Interviews"
      sections={everyone.length > 0 ? sections : []}
      sidebarFooter={localAi && (
        <p className="flex items-center gap-2 px-3 py-2 text-caption text-muted-foreground" title={localAi.ready ? `${localAi.model}. No other AI is ever asked.` : localAi.why}>
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${localAi.ready ? 'bg-success-vivid' : 'bg-muted-foreground/40'}`} />
          {localAi.ready ? 'AI on this Mac only' : 'No AI reads these'}
        </p>
      )}
    >
      {study.status !== 'ready' || study.unreadable.length > 0
        ? <DataStateBlock status={study.status} error={study.error} onRetry={() => void study.reload()} unreadable={study.unreadable} isEmpty={false} empty={null}>{page()}</DataStateBlock>
        : page()}
      {adding === 'interview' && (
        <AddInterviewPanelBlock
          nextName={`P${String(lastNumber + 1).padStart(2, '0')}`}
          groups={groups}
          onClose={() => setAdding(null)}
          onAdd={async (values) => {
            const added = await save.people.add(values)
            if (!added) return
            setAdding(null)
            setPlace({ view: 'interview', id: added.id })
          }}
        />
      )}
      {adding === 'theme' && (
        <AddThemeDialogBlock
          onClose={() => setAdding(null)}
          onAdd={async (title, about) => {
            // The next colour nobody has yet, so two themes are told apart at a glance.
            const tone = TONES.find(entry => !themes.some(taken => taken.tone === entry)) ?? TONES[themes.length % TONES.length]
            const added = await save.themes.add({ title, about, tone })
            if (added) setAdding(null)
          }}
        />
      )}
    </TabWorkspaceBlock>
  )
}
