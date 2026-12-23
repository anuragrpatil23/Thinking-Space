import { useState } from 'react'
import {
  APP_ICONS, EmptyStateBlock, SummaryPanelBlock, TabPageBlock, TextFieldBlock, WorkspacePanelBlock,
  copyTabTextOrch, formatTabCountBlock, showTabNoticeBlock,
} from '@/components/kit/UIKit'
import { claimFor, sentencesOf, standingOf } from './evidenceBlock'
import type { Passage, Theme } from './interviewsBlock'
import { QuoteListBlock, VoicesBlock } from './quoteRowsBlock'
import type { Study } from './studyBlock'

export default function ThemePageBlock({ study, theme, onOpen, onRemove }: { study: Study; theme: Theme; onOpen: (passage: Passage) => void; onRemove: () => void }) {
  const { people, passages, chapters, claims } = study
  const standing = standingOf(theme.id, passages, people)
  const [about, setAbout] = useState(theme.about)
  const says = standing.passages.filter(passage => standing.says.includes(passage.interview))
  const reverse = standing.passages.filter(passage => standing.opposite.includes(passage.interview))
  const used = chapters.flatMap(chapter => sentencesOf(chapter.body).filter(sentence => claimFor(sentence.text, chapter.id, claims)?.theme === theme.id)).length
  // How each group of people stands: 9 of 12 on one ward and 1 of 12 on the other is the finding.
  const groups = [...new Set(people.map(person => person.group).filter(Boolean))].sort()

  const copy = async () => {
    const text = standing.passages.map(passage => `“${passage.quote}” (${people.find(person => person.id === passage.interview)?.title ?? '?'}${standing.opposite.includes(passage.interview) ? ', the opposite' : ''})`).join('\n\n')
    await copyTabTextOrch(text)
    showTabNoticeBlock({ text: `Copied ${formatTabCountBlock(standing.passages.length, 'passage')}` })
  }

  return (
    <TabPageBlock
      title={theme.title}
      meta={formatTabCountBlock(standing.passages.length, 'passage')}
      actions={[
        { key: 'copy', label: 'Copy as quotes', icon: APP_ICONS.copy, disabled: standing.passages.length === 0, onClick: () => void copy() },
        { key: 'remove', label: 'Remove theme', destructive: true, onClick: onRemove },
      ]}
      aside={(
        <SummaryPanelBlock
          label="People, not passages"
          value={`${standing.says.length} of ${standing.of}`}
          note="say it"
          rows={[
            { label: 'Say the opposite', value: standing.opposite.length || 'Nobody' },
            ...groups.map((group, at) => ({
              label: group,
              value: `${people.filter(person => person.group === group && standing.says.includes(person.id)).length} of ${people.filter(person => person.group === group).length}`,
              divided: at === 0,
            })),
            { label: 'In what you wrote', value: used ? formatTabCountBlock(used, 'sentence') : 'Not used yet', divided: true },
          ]}
        />
      )}
    >
      <WorkspacePanelBlock className="flex flex-col gap-4 p-4">
        <VoicesBlock people={people} says={standing.says} opposite={standing.opposite} tone={theme.tone} />
        <TextFieldBlock label="What belongs in it" value={about} onChange={setAbout} onEnter={() => void study.save.themes.update(theme.id, { about })} hint={about === theme.about ? 'The AI on your Mac reads this line when it looks for passages.' : 'Press Return to save.'} />
      </WorkspacePanelBlock>
      {says.length === 0 && reverse.length === 0
        ? <EmptyStateBlock title="Nothing in this theme yet" description="Open an interview, select some words, and choose this theme." compact />
        : <QuoteListBlock heading={says.length ? 'They say it' : 'Nobody says it yet'} passages={says} people={people} onOpen={onOpen} />}
      {reverse.length > 0 && <QuoteListBlock heading="They say the opposite" footnote="A finding is stronger when it says who it is not true for." passages={reverse} people={people} onOpen={onOpen} />}
    </TabPageBlock>
  )
}
