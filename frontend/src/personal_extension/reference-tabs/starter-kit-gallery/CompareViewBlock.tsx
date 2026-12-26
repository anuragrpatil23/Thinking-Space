import type { ReactNode } from 'react'
import GallerySqlBlock from './GallerySqlBlock'
import {
  ChartBlock, DataTableBlock, formatTabDayBlock, DonutChartBlock, NumberGridBlock, SparklineBlock, StatCellBlock, StatStripBlock,
  SummaryPanelBlock, TabSectionBlock, TableNameCellBlock, WorkspacePanelBlock, copyTabTextOrch, formatTabMoneyBlock, Button, WorkspaceFactRowBlock, type MadeOfBlock, type MadeOfLookBlock,
} from '@/kit/UIKit'

// The gallery's numbers: charts that mix and mark, a table whose years fold and
// whose rows sit under one another, a grid of figures, shares of a whole.

interface Bed { id: string; name: string; year: string; cost: number; harvest: number; plants?: Bed[] }

const BEDS: Bed[] = [
  { id: 'south', name: 'South bed', year: '2026', cost: 64, harvest: 41, plants: [
    { id: 'tomato', name: 'Tomatoes', year: '2026', cost: 38, harvest: 30 },
    { id: 'pepper', name: 'Peppers', year: '2026', cost: 26, harvest: 11 },
  ] },
  { id: 'pots', name: 'Pots by the door', year: '2026', cost: 22, harvest: 9 },
  { id: 'north', name: 'North bed', year: '2025', cost: 51, harvest: 18 },
]

const sum = (beds: Bed[], of: 'cost' | 'harvest') => beds.reduce((total, bed) => total + bed[of], 0)
const totals = (year: string) => {
  const own = BEDS.filter(bed => bed.year === year)
  return { cost: formatTabMoneyBlock(sum(own, 'cost')), harvest: `${sum(own, 'harvest')} lb` }
}

const pounds = (amount: number) => `${amount} lb`
/** What was picked, day by day. Of the peppers one day was not written down: the card says how much is not in its rows. */
const PICKED: Record<string, Array<[string, number]>> = {
  tomato: [['2026-08-30', 12], ['2026-08-16', 11], ['2026-08-02', 7]],
  pepper: [['2026-09-06', 5], ['2026-08-20', 4]],
  pots: [['2026-07-19', 6], ['2026-06-21', 3]],
}
/** One day: nothing further to add up, only what is known of it and the paper it is from. */
const dayOf = (bed: Bed, day: string, amount: number): MadeOfLookBlock => ({
  title: `${bed.name}, ${formatTabDayBlock(day)}`,
  facts: [{ label: 'Picked', value: pounds(amount) }, { label: 'Weather', value: 'dry, warm' }],
  papers: [{ id: 'slip', label: `Weighing slip, ${formatTabDayBlock(day)}`, draw: () => <WorkspacePanelBlock className="p-4"><p className="mb-2 text-body font-semibold">Weighing slip</p><WorkspaceFactRowBlock label={bed.name} value={pounds(amount)} /><WorkspaceFactRowBlock divided label="Total" value={pounds(amount)} /></WorkspacePanelBlock> }],
})
const pickedIn = (bed: Bed): (() => MadeOfBlock) | null => {
  if (bed.plants) return () => ({ title: `${bed.name} · Picked`, amount: bed.harvest, format: pounds, rows: bed.plants!.map(plant => ({ id: plant.id, label: plant.name, amount: plant.harvest, madeOf: pickedIn(plant) ?? undefined })) })
  const days = PICKED[bed.id]
  return days ? () => ({ title: `${bed.name} · Picked`, amount: bed.harvest, format: pounds, rows: days.map(([day, amount]) => ({ id: day, day, label: bed.name, amount, madeOf: () => dayOf(bed, day, amount) })) }) : null
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const WEEKS = [2, 4, 7, 6, 9, 12, 8, 5].map((picked, index) => ({ week: index + 1, picked, usual: [3, 4, 5, 6, 8, 9, 8, 6][index] }))
const NET = [{ year: '2023', net: -40 }, { year: '2024', net: -12 }, { year: '2025', net: 18 }, { year: '2026', net: 31 }]

// Twenty years of daily spending: a long table, drawn only where it is on screen.
const YEAR = [
  { label: 'Rent', amount: 21600, sub: '45% of it', history: Array.from({ length: 12 }, () => 1800) },
  { label: 'Food', amount: 9315.5, sub: '$776 a month', history: [700, 740, 690, 780, 810, 760, 880, 920, 790, 730, 710, 805.5] },
  { label: 'Garden', amount: 1240, sub: 'two new beds', history: [0, 20, 240, 380, 210, 90, 60, 40, 80, 110, 10, 0] },
  { label: 'Set aside', amount: 14760, sub: 'more than last year', history: [900, 950, 980, 1040, 1100, 1180, 1210, 1290, 1340, 1400, 1460, 1910] },
]

const SPENDING = Array.from({ length: 20_000 }, (_, index) => {
  const day = new Date(Date.UTC(2006, 0, 1) + index * 86_400_000).toISOString().slice(0, 10)
  return { id: `s${index}`, day, what: ['Groceries', 'Fuel', 'Rent', 'Books', 'Dinner out'][index % 5], amount: ((index * 7919) % 50_000) / 100 }
})

const dollars = (value: number) => `${value < 0 ? '−' : ''}$${Math.abs(Math.round(value))}`

function Part({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <TabSectionBlock title={title}>
      <p className="-mt-0.5 max-w-[80ch] text-label leading-relaxed text-muted-foreground">{note}</p>
      {children}
    </TabSectionBlock>
  )
}

export default function CompareViewBlock() {
  return (
    <>
      <Part title="Where things stand" note="StatStripBlock, StatCellBlock, SparklineBlock. Two to four figures in one quiet strip, with the way one has gone beside it.">
        <StatStripBlock>
          <StatCellBlock label="Picked" value="53 lb" beside={<SparklineBlock values={[0, 2, 6, 11, 24, 38, 53]} />} sub="Last year: 18 lb by now" tone="up" />
          <StatCellBlock label="Spent" value="$86" beside="on seed and soil" sub="South bed: $64" />
          <StatCellBlock label="Waiting" value="–" tone="none" sub="Nothing to water until Friday" />
        </StatStripBlock>
      </Part>

      <Part title="A chart that mixes and marks" note="ChartBlock with a series drawn as a dashed line, a target range and a line at one week (marks).">
        <ChartBlock
          kind="bar"
          data={WEEKS}
          xKey="week"
          formatX={week => `Week ${week}`}
          formatValue={pounds => `${pounds} lb`}
          series={[{ key: 'picked', label: 'Picked' }, { key: 'usual', label: 'A usual year', draw: 'line', dash: 'dashed', dots: false }]}
          marks={[{ kind: 'area', y: [8, 10], label: 'what we eat', color: 'hsl(var(--success))' }, { kind: 'line', x: 6, label: 'heat wave', dash: 'dotted' }]}
        />
      </Part>

      <div className="mt-2 grid gap-5 md:grid-cols-2 md:[&>section]:mt-0">
        <Part title="A colour and an amount per bar" note="ChartBlock: colorOf, valueLabel.">
          <ChartBlock
            kind="bar"
            data={NET}
            xKey="year"
            y={{ domain: [-60, 40], tickCount: 6, format: dollars }}
            formatValue={value => formatTabMoneyBlock(value)}
            series={[{ key: 'net', label: 'Saved against the shop', round: 'all', colorOf: row => (Number(row.net) >= 0 ? 'hsl(var(--success))' : 'hsl(var(--destructive))'), valueLabel: dollars }]}
            marks={[{ kind: 'line', y: 0 }]}
          />
        </Part>
        <Part title="Shares of one whole" note="DonutChartBlock. The point of it goes in the hole.">
          <WorkspacePanelBlock className="flex justify-center p-4">
            <DonutChartBlock
              className="h-[220px] w-[300px]"
              inner={56}
              outer={82}
              formatValue={pounds => `${pounds} lb`}
              labelOf={slice => ({ primary: slice.label, secondary: `${slice.value} lb` })}
              slices={[
                { key: 'tomato', label: 'Tomatoes', value: 30, color: 'hsl(var(--destructive))' },
                { key: 'pepper', label: 'Peppers', value: 11, color: 'hsl(var(--warning))' },
                { key: 'pots', label: 'Herbs', value: 9, color: 'hsl(var(--success))' },
              ]}
            >
              <span className="text-title font-semibold tabular-nums">50 lb</span>
              <span className="text-caption text-muted-foreground">picked</span>
            </DonutChartBlock>
          </WorkspacePanelBlock>
        </Part>
      </div>

      <Part title="A table with rows under rows" note="DataTableBlock with childrenOf: a bed and its plants, named by TableNameCellBlock. The years are groups with totals, which fold. madeOf on the column of what was picked: a click on a number with a dotted line, also a year's, says what makes it up, and its button opens it as a panel, down to the slip of one day.">
        <DataTableBlock
          rows={BEDS}
          rowKey={bed => bed.id}
          childrenOf={(bed, isOpen) => (isOpen ? bed.plants ?? [] : [])}
          rowFolds={bed => Boolean(bed.plants)}
          rowStartsOpen={() => true}
          isTotalRow={bed => Boolean(bed.plants)}
          groups={['2026', '2025'].map(year => ({ id: year, label: year, totals: totals(year) }))}
          groupOf={bed => bed.year}
          groupName="Year"
          foldGroups
          groupStartsOpen={year => year === '2026'}
          columns={[
            { key: 'name', header: 'Bed', cell: (bed, place) => <TableNameCellBlock place={place} name={bed.name} strong={Boolean(bed.plants)} under={bed.plants && `${bed.plants.length} plants`} /> },
            { key: 'cost', header: 'Cost', align: 'right', sortFirst: 'desc', cell: bed => formatTabMoneyBlock(bed.cost) },
            { key: 'harvest', header: 'Picked', align: 'right', sortFirst: 'desc', formatValue: pounds, madeOf: pickedIn },
          ]}
        />
      </Part>

      <Part title="The same figures, two other ways" note="SummaryPanelBlock across, with a look. lines: under each figure what it was, month by month, and with madeOf a click on it lists them, here at once in the panel (madeOfIn), under heads (group). parts: one bar, where the figures together are the whole. A look that is not true of the figures is drawn plain.">
        <SummaryPanelBlock
          across madeOfIn="panel" look="lines" label="Left this year" value={formatTabMoneyBlock(1284.5)} history={[20, 60, 90, 70, 110, 160, 150, 120, 170, 90, 120, 124.5]}
          rows={[
            { label: 'Came in', value: formatTabMoneyBlock(48200), sub: '12 months', history: [3800, 3800, 3900, 4000, 4000, 4000, 4100, 4100, 4100, 4100, 4100, 4200] },
            ...YEAR.map(({ label, amount, sub, history }) => ({ label, value: formatTabMoneyBlock(amount), sub, history, madeOf: () => ({ title: `${label} this year`, amount, format: formatTabMoneyBlock, rows: MONTHS.map((month, at) => ({ id: month, label: month, group: at < 6 ? 'First half' : 'Second half', amount: history[at] })) }) })),
          ]}
        />
        <SummaryPanelBlock
          across look="parts" label="Left this year" value={formatTabMoneyBlock(1284.5)} amount={1284.5}
          whole={{ amount: 48200, words: `of ${formatTabMoneyBlock(48200)} that came in` }}
          rows={YEAR.map(({ label, amount, sub }) => ({ label, amount, value: formatTabMoneyBlock(amount), sub }))}
        />
      </Part>

      <Part title="A long table, its figures above it" note="SummaryPanelBlock with across: more than four figures, in even lines, for a table that needs the page's whole width. DataTableBlock with 20,000 rows: only those on screen are drawn. maxHeight keeps the header in view; click a header to sort them all; filterable puts a filter in the headings with a filterValue. barStart puts a control of the tab's own on the table's bar.">
        <SummaryPanelBlock
          across
          label="Left this year"
          value={formatTabMoneyBlock(1284.5)}
          note="Made up, as everything here is."
          rows={[
            { label: 'Came in', value: formatTabMoneyBlock(48200), sub: '12 months' },
            { label: 'Rent', value: formatTabMoneyBlock(-21600), sub: '45% of it' },
            { label: 'Food', value: formatTabMoneyBlock(-9315.5), sub: '$776 a month' },
            { label: 'Garden', value: formatTabMoneyBlock(-1240), sub: 'two new beds' },
            { label: 'Set aside', value: formatTabMoneyBlock(14760), tone: 'up', sub: 'more than last year' },
          ]}
        />
        <DataTableBlock
          rows={SPENDING}
          rowKey={entry => entry.id}
          maxHeight={420}
          dense
          barStart={<Button size="sm" variant="outline" onClick={() => void copyTabTextOrch(SPENDING.slice(0, 100).map(entry => `${entry.day}\t${entry.what}\t${entry.amount}`).join('\n'))}>Copy the first 100</Button>}
          filterable
          initialSort={{ key: 'day', direction: 'desc' }}
          columns={[
            { key: 'day', header: 'Day', sortFirst: 'desc', cell: entry => formatTabDayBlock(entry.day), filterValue: entry => entry.day, filterLabel: day => formatTabDayBlock(day) },
            { key: 'what', header: 'What', filterValue: entry => entry.what },
            { key: 'amount', header: 'Amount', align: 'right', sortFirst: 'desc', cell: entry => formatTabMoneyBlock(entry.amount), formatValue: amount => formatTabMoneyBlock(amount) },
          ]}
        />
      </Part>

      <Part title="Ask the table in SQL" note="useTabSqlBlock + SqlQueryFieldBlock: the same 20,000 rows as a table called spending, and a saved query called rent. Only queries that read; amounts exact to the cent. Ctrl+Enter runs. Desktop app only.">
        <GallerySqlBlock spending={SPENDING} />
      </Part>

      <Part title="A grid of figures" note="NumberGridBlock. Read by its two headings; nothing in it sorts or opens.">
        <WorkspacePanelBlock className="p-4">
          <NumberGridBlock
            corner="Pounds picked"
            columns={[
              { key: 's25', label: 'South', over: ['2025'] },
              { key: 'n25', label: 'North', over: ['2025'] },
              { key: 's26', label: 'South', over: ['2026'], active: true },
              { key: 'n26', label: 'North', over: ['2026'] },
            ]}
            rows={[
              { key: 'tomato', label: 'Tomatoes', strong: true, cells: [12, 4, 30, null] },
              { key: 'expected', label: 'We expected', kind: 'under', cells: [15, 5, 24, null] },
              { key: 'pepper', label: 'Peppers', cells: [null, 6, 11, null] },
            ]}
          />
        </WorkspacePanelBlock>
      </Part>
    </>
  )
}
