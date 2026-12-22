import { ListGroupBlock, ListRowBlock, NumberGridBlock, StatCellBlock, StatStripBlock, TabPageBlock, TabSectionBlock, WorkspacePanelBlock, formatTabCountBlock, TONE_CLASS_BLOCK, type TabActionBlock } from '@/components/kit'
import { noticesOf, standingOf, type Notice } from './evidenceBlock'
import type { Study } from './studyBlock'
import { ThemeNameBlock } from './quoteRowsBlock'

// The whole study at a glance: every person against every theme. It answers "who said what" and,
// under it, what the person writing should look at again.

function noticeText(notice: Notice): { title: string; detail: string } {
  if (notice.kind === 'overclaim') return { title: `You wrote “${notice.word}”. ${notice.says} of ${notice.of} said it.`, detail: notice.sentence }
  if (notice.kind === 'unheard') return { title: `${notice.people} people say the opposite of “${notice.theme.title}”.`, detail: 'Your chapter uses this theme. Does it mention them?' }
  return {
    title: `${notice.person.title} asked to be left out.`,
    detail: `Their words are in ${formatTabCountBlock(notice.themes, 'theme')} and ${formatTabCountBlock(notice.sentences, 'sentence')} of what you wrote.`,
  }
}

export default function GridPageBlock({ study, localAi, actions, onOpenTheme, onOpenPerson, onOpenChapter, onOpenWithdrawn, onOpenWaiting }: {
  study: Study
  localAi: string
  actions: TabActionBlock[]
  onOpenTheme: (id: string) => void
  onOpenPerson: (id: string, passage?: string) => void
  onOpenChapter: () => void
  onOpenWithdrawn: () => void
  onOpenWaiting: () => void
}) {
  const { people, themes, passages, waiting } = study
  const notices = noticesOf({ people, themes, passages, chapters: study.chapters, claims: study.claims })
  const agreed = passages.filter(passage => passage.state === 'agreed' && people.some(person => person.id === passage.interview))
  return (
    <TabPageBlock
      title="Who said what"
      description="Every interview against every theme. A number is how many passages; an outline is someone who says the opposite."
      meta={formatTabCountBlock(people.length, 'interview')}
      actions={actions}
    >
      <StatStripBlock>
        <StatCellBlock label="Passages marked" value={agreed.length} />
        <StatCellBlock label="Interviews read twice" value={`${people.filter(person => person.read_twice).length} of ${people.length}`} />
        <StatCellBlock label="AI that may read them" value={localAi} />
      </StatStripBlock>
      <WorkspacePanelBlock className="p-3">
        <NumberGridBlock
          look="tiles"
          headings="quiet"
          pinLabels
          minWidth={Math.max(560, 170 + people.length * 25)}
          columns={people.map(person => ({ key: person.id, label: person.title.replace(/^P0?/, ''), title: `${person.title}, ${person.who}`, align: 'center' as const, onPick: () => onOpenPerson(person.id) }))}
          rows={themes.map((theme) => {
            const standing = standingOf(theme.id, passages, people)
            return {
              key: theme.id,
              label: <button type="button" /* kit-exception: a row label that opens its theme, inside the kit's grid */ className="whitespace-nowrap text-left hover:text-info" onClick={() => onOpenTheme(theme.id)}><ThemeNameBlock theme={theme} /></button>,
              cells: people.map((person) => {
                const mine = standing.passages.filter(passage => passage.interview === person.id)
                const reverse = standing.opposite.includes(person.id)
                const tone = TONE_CLASS_BLOCK[theme.tone]
                return {
                  value: mine.length || null,
                  title: mine.length ? `${person.title}: ${mine[0].quote.slice(0, 120)}` : undefined,
                  className: mine.length === 0 ? 'bg-muted/60' : reverse ? `outline outline-2 -outline-offset-2 font-semibold ${tone.text}` : `font-semibold ${tone.text} ${tone.wash}`,
                  onClick: mine.length ? () => onOpenPerson(person.id, mine[0].id) : undefined,
                }
              }),
            }
          })}
        />
      </WorkspacePanelBlock>
      {(notices.length > 0 || waiting.length > 0) && (
        <TabSectionBlock title="Worth a second look">
          <ListGroupBlock>
            {notices.map((notice, at) => {
              const { title, detail } = noticeText(notice)
              return <ListRowBlock key={at} title={<span className="whitespace-normal">{title}</span>} subtitle={detail} onClick={notice.kind === 'overclaim' ? onOpenChapter : notice.kind === 'unheard' ? () => onOpenTheme(notice.theme.id) : onOpenWithdrawn} />
            })}
            {waiting.length > 0 && <ListRowBlock title={`${formatTabCountBlock(waiting.length, 'passage')} you may have missed`} subtitle="Say yes or no to each. A quiet minute on the phone is enough." onClick={onOpenWaiting} />}
          </ListGroupBlock>
        </TabSectionBlock>
      )}
    </TabPageBlock>
  )
}
