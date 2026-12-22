import { ListGroupBlock, ListRowBlock, NumberGridBlock, TabPageBlock, TabSectionBlock, WorkspacePanelBlock, formatTabCountBlock, formatTabPercentBlock } from '@/components/kit'
import { changesOf } from './planBlock'
import type { Studying } from './studyingBlock'

/** Every topic against every year: what the exam has asked for, and how much of it they can do. */
export default function TenYearsPageBlock({ studying, onTopic, onQuestion, onPaper }: { studying: Studying; onTopic: (id: string) => void; onQuestion: (code: string) => void; onPaper: (id: string) => void }) {
  const { standing, papers, questions, course } = studying
  const changes = changesOf(standing)
  const always = standing.topics.filter(topic => topic.able === null && topic.years.length > 1 && topic.years.every(year => year.marks > 0))
  return (
    <TabPageBlock title={`${papers.length === 10 ? 'Ten years' : formatTabCountBlock(papers.length, 'paper')} of ${course?.title.toLowerCase() ?? 'papers'}`} description="How many marks each topic was worth, every year. The green is how much of it you can do." meta={`${formatTabCountBlock(questions.length, 'question')}, ${standing.tried} tried`}>
      <WorkspacePanelBlock className="p-3">
        <NumberGridBlock
          look="tiles"
          headings="quiet"
          pinLabels
          minWidth={Math.max(620, 240 + papers.length * 48)}
          columns={[
            ...papers.map(paper => ({ key: paper.id, label: String(paper.year ?? paper.title), title: paper.kept ? `${paper.title}, kept for a mock exam` : paper.title, align: 'center' as const, onPick: () => onPaper(paper.id) })),
            { key: 'able', label: 'You can do', align: 'right' as const, className: 'whitespace-nowrap' },
          ]}
          rows={standing.topics.map(({ topic, years, able }) => ({
            key: topic.id,
            label: <button type="button" /* kit-exception: a row label that opens its topic, inside the kit's grid */ className="whitespace-nowrap py-1.5 text-left text-body font-medium hover:text-info" onClick={() => onTopic(topic.id)}>{topic.title}</button>,
            cells: [
              ...years.map(({ paper, marks, questions: asked }) => ({
                value: marks || null,
                title: marks ? `${topic.title}, ${paper.year ?? paper.title}: ${marks} marks` : undefined,
                className: marks ? 'bg-muted align-middle text-body font-medium' : 'bg-muted/40',
                style: marks && able ? { backgroundImage: `linear-gradient(to top, hsl(var(--success-vivid) / 0.28) ${Math.round(able * 100)}%, transparent 0)` } : undefined,
                onClick: asked.length ? () => onQuestion([...asked].sort((a, b) => (b.marks ?? 0) - (a.marks ?? 0))[0].code) : undefined,
              })),
              { value: able === null ? 'Not tried' : formatTabPercentBlock(able), className: able === null ? 'align-middle text-muted-foreground' : 'align-middle font-semibold' },
            ],
          }))}
        />
      </WorkspacePanelBlock>
      {(changes.length > 0 || always.length > 0) && (
        <TabSectionBlock title="What the years show">
          <ListGroupBlock>
            {changes.map(({ topic, from, to }) => <ListRowBlock key={topic.id} title={`${topic.title} went from ${from} marks to ${to}`} subtitle={to > from ? 'Expect it to be worth at least that again.' : 'It is worth less of your time than it was.'} onClick={() => onTopic(topic.id)} />)}
            {always.map(({ topic, worth }) => <ListRowBlock key={`always-${topic.id}`} title={`${topic.title} has come up every year`} subtitle={`About ${Math.round(worth)} marks each time, and you have not tried one.`} onClick={() => onTopic(topic.id)} />)}
          </ListGroupBlock>
        </TabSectionBlock>
      )}
    </TabPageBlock>
  )
}
