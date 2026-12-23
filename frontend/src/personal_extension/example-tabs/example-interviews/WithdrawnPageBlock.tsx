import {
  APP_ICONS, Button, EmptyStateBlock, ListGroupBlock, ListRowBlock, TabPageBlock, formatTabCountBlock,
  showTabNoticeBlock, HeadingBlock,
} from '@/components/kit/UIKit'
import { useOpenVaultFileBlock } from '@/components/kit/DocumentKit'
import { quotedIn, sentencesOf } from './evidenceBlock'
import type { Interview } from './interviewsBlock'
import { ConsentChipBlock, ThemeNameBlock } from './quoteRowsBlock'
import type { Study } from './studyBlock'

// Someone who takes back their consent has the right to disappear from the work. This is every
// place they are in it, and one button that takes them out of all of them at once.

export default function WithdrawnPageBlock({ study }: { study: Study }) {
  const gone = study.everyone.filter(person => person.consent !== 'given')
  return (
    <TabPageBlock title="Withdrawn" description="Anyone who asks to be left out, and everywhere they are in your work.">
      {gone.length === 0 && <EmptyStateBlock title="Nobody has withdrawn" description="When someone does, open their interview and choose “They withdrew”. You will see every place their words are used." />}
      {gone.map(person => <PersonPart key={person.id} study={study} person={person} />)}
    </TabPageBlock>
  )
}

function PersonPart({ study, person }: { study: Study; person: Interview }) {
  const openFile = useOpenVaultFileBlock()
  const { passages, themes, chapters, save } = study
  const mine = passages.filter(passage => passage.interview === person.id && passage.state === 'agreed')
  const written = chapters.flatMap(chapter => sentencesOf(chapter.body).filter(sentence => quotedIn(sentence.text, [person]).length > 0).map(sentence => ({ chapter, sentence: sentence.text })))
  const out = person.consent === 'out'
  const set = async (consent: Interview['consent'], text: string) => {
    const before = person.consent
    await save.people.update(person.id, { consent })
    showTabNoticeBlock({ text, action: { label: 'Undo', run: () => void save.people.update(person.id, { consent: before }) } })
  }
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <HeadingBlock level="section">{person.title}</HeadingBlock>
        <ConsentChipBlock person={person} />
        <span className="flex-1" />
        <Button type="button" variant="outline" onClick={() => void set('given', `${person.title} is back in the study`)}>They changed their mind</Button>
        {!out && <Button type="button" onClick={() => void set('out', `${person.title} is out of every page and every count`)}>Take {person.title} out</Button>}
      </div>
      {out && (
        <p className="max-w-[72ch] text-muted-foreground">
          {person.title} is in no theme, no grid and no count. Their transcript and the {formatTabCountBlock(mine.length, 'passage')} marked in it are still files on your computer, in case this was a mistake. When you are sure, open the transcript and delete it, and their lines in passages.csv.
        </p>
      )}
      <ListGroupBlock>
        {!out && mine.map((passage) => {
          const theme = themes.find(entry => entry.id === passage.theme)
          return <ListRowBlock key={passage.id} title={<span className="whitespace-normal font-serif text-lead font-normal">{passage.quote}</span>} subtitle={theme && <ThemeNameBlock theme={theme} />} />
        })}
        {written.map(({ chapter, sentence }) => (
          <ListRowBlock key={sentence} title={<span className="whitespace-normal font-serif text-lead font-normal">{sentence}</span>} subtitle={`Written in ${chapter.title}. Take this sentence out yourself.`} onClick={() => openFile(chapter.path)} />
        ))}
        <ListRowBlock leading={<APP_ICONS.note className="h-4 w-4 text-muted-foreground" />} title="The transcript" subtitle={person.path} onClick={() => openFile(person.path)} />
      </ListGroupBlock>
    </section>
  )
}
