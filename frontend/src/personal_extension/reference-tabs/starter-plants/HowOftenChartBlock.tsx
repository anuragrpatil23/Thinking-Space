import { CHART_HUES_BLOCK, chartLineBlock, chartSurfaceBlock, ScienceChartBlock, TabSectionBlock, formatTabCountBlock, formatTabDayBlock, formatTabNumberBlock, tabDaysBetweenBlock } from '@/kit/UIKit'

/** How often it really happens: the days from each watering to the next, against what was meant. Nothing until there are two gaps to compare. */
export default function HowOftenChartBlock({ days, every }: { days: string[]; every: number }) {
  const gaps = days.slice(1).map((day, index) => ({ day, from: days[index], gap: tabDaysBetweenBlock(days[index], day) }))
  if (gaps.length < 2) return null
  const [first, last] = [Date.parse(gaps[0].from), Date.parse(gaps[gaps.length - 1].day)]
  return (
    <TabSectionBlock title="How often it really is">
      {/* Each wait is a block, as wide and as high as it was long; the line is what was meant. */}
      <ScienceChartBlock
        kind="time"
        tall={240}
        y={{ name: 'Days between waterings', range: [0, Math.max(every, ...gaps.map(entry => entry.gap)) * 1.15], format: value => formatTabNumberBlock(value, 0) }}
        pieces={gaps.map(({ day, from, gap }) => ({ key: day, from: Date.parse(from), to: Date.parse(day), low: 0, high: gap, color: chartSurfaceBlock(CHART_HUES_BLOCK.sky) }))}
        lines={[{ key: 'meant', name: `Every ${formatTabCountBlock(every, 'day')}`, points: [first, ...gaps.map(entry => Date.parse(entry.day))].map(at => ({ at, value: every })), color: chartLineBlock(CHART_HUES_BLOCK.orange), look: 'dashed' }]}
        edge={[{ key: 'meant', value: every, label: formatTabCountBlock(every, 'day'), note: 'meant' }]}
        from={first}
        to={last}
        tip={(at) => { const wait = gaps.find(entry => Date.parse(entry.day) >= at); return wait ? `${formatTabDayBlock(wait.day)}: ${formatTabCountBlock(wait.gap, 'day')} after the one before` : null }}
      />
    </TabSectionBlock>
  )
}
