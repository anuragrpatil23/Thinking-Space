import { ChipBadgeBlock, ListGroupBlock, ListRowBlock, TONE_CLASS_BLOCK, type ToneBlock } from '@/components/kit'
import type { Interview, Passage, Theme } from './interviewsBlock'
import { readTranscript, turnAt } from './transcriptBlock'

/** One colour, one theme, in every place a theme is named. */
export function ThemeDotBlock({ tone }: { tone: ToneBlock }) {
  return <span aria-hidden className={`block h-2.5 w-2.5 shrink-0 rounded-[3px] ${TONE_CLASS_BLOCK[tone].dot}`} />
}

export function ThemeNameBlock({ theme }: { theme: Theme }) {
  return <span className="inline-flex items-center gap-1.5 text-label font-medium"><ThemeDotBlock tone={theme.tone} />{theme.title}</span>
}

/** One mark a person, in the study's order: filled for says it, outlined for says the reverse, empty for neither. */
export function VoicesBlock({ people, says, opposite, tone }: { people: Interview[]; says: string[]; opposite: string[]; tone: ToneBlock }) {
  return (
    <div className="flex gap-[3px]" role="img" aria-label={`${says.length} of ${people.length} say it, ${opposite.length} the opposite`}>
      {people.map(person => (
        <span
          key={person.id}
          title={`${person.title}${says.includes(person.id) ? ' says it' : opposite.includes(person.id) ? ' says the opposite' : ''}`}
          className={`h-3 min-w-0 flex-1 rounded-[2px] ${says.includes(person.id) ? TONE_CLASS_BLOCK[tone].dot : opposite.includes(person.id) ? `border-2 ${TONE_CLASS_BLOCK[tone].line}` : 'bg-muted'}`}
        />
      ))}
    </div>
  )
}

/** Passages to read one after another, each a step from where it was said. */
export function QuoteListBlock({ heading, footnote, passages, people, onOpen }: {
  heading: string
  footnote?: string
  passages: Passage[]
  people: Interview[]
  onOpen: (passage: Passage) => void
}) {
  return (
    <ListGroupBlock heading={heading} footnote={footnote}>
      {passages.map((passage) => {
        const person = people.find(entry => entry.id === passage.interview)
        const turn = person ? turnAt(readTranscript(person.body), passage.near ?? 0) : null
        return (
          <ListRowBlock
            key={passage.id}
            leading={<span className="w-9 text-label font-semibold">{person?.title ?? '?'}</span>}
            title={<span className="whitespace-normal font-serif text-lead font-normal leading-relaxed">{passage.quote}</span>}
            meta={turn?.at}
            onClick={() => onOpen(passage)}
          />
        )
      })}
    </ListGroupBlock>
  )
}

export function ConsentChipBlock({ person }: { person: Interview }) {
  if (person.consent === 'given') return null
  return <ChipBadgeBlock color={person.consent === 'out' ? 'zinc' : 'red'} className="normal-case">{person.consent === 'out' ? 'Taken out' : 'Withdrew'}</ChipBadgeBlock>
}
