import { Button, EmptyStateBlock, TabPageBlock, WorkspacePanelBlock } from '@/components/kit'
import { ThemeNameBlock } from './quoteRowsBlock'
import type { Passage } from './interviewsBlock'
import type { Study } from './studyBlock'

// One proposed passage at a time, large, with two buttons: made for the phone and a few minutes.

export default function WaitingPageBlock({ study, onOpen }: { study: Study; onOpen: (passage: Passage) => void }) {
  const { waiting, themes, people, passages, save } = study
  const passage = waiting[0]
  if (!passage) {
    return (
      <TabPageBlock title="To look at">
        <EmptyStateBlock done title="Nothing is waiting" description="Open an interview on your Mac and press “Find what I missed”. What it finds comes here, and to your phone." />
      </TabPageBlock>
    )
  }
  const theme = themes.find(entry => entry.id === passage.theme)
  const person = people.find(entry => entry.id === passage.interview)
  const already = passages.filter(entry => entry.theme === passage.theme && entry.state === 'agreed' && entry.interview !== passage.interview).slice(-3)
  return (
    <TabPageBlock title="To look at" description="Found by the AI on your Mac. Yes or no, one at a time." meta={`${waiting.length} left`}>
      <WorkspacePanelBlock className="mx-auto flex w-full max-w-[620px] flex-col gap-4 p-5">
        <p className="text-label text-muted-foreground">{[person?.title, person?.who].filter(Boolean).join(', ')}</p>
        <p className="font-serif text-heading leading-snug">{passage.quote}</p>
        <div className="flex flex-col gap-1.5">
          <p className="text-label text-muted-foreground">{passage.stance === 'opposite' ? 'Is this the opposite of' : 'Does this belong in'}</p>
          {theme && <ThemeNameBlock theme={theme} />}
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => void save.passages.update(passage.id, { state: 'declined' })}>Not this</Button>
          <Button type="button" className="h-11 flex-1" onClick={() => void save.passages.update(passage.id, { state: 'agreed' })}>Add to theme</Button>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={() => onOpen(passage)}>See where it was said</Button>
      </WorkspacePanelBlock>
      {already.length > 0 && (
        <WorkspacePanelBlock className="mx-auto flex w-full max-w-[620px] flex-col gap-3 p-5">
          <p className="font-semibold">Already in this theme</p>
          {already.map(entry => <p key={entry.id} className="font-serif text-lead leading-relaxed">{entry.quote} <span className="font-sans text-label text-muted-foreground">{people.find(one => one.id === entry.interview)?.title}</span></p>)}
        </WorkspacePanelBlock>
      )}
    </TabPageBlock>
  )
}
