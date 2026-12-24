import { ChartBlock, TabSectionBlock, formatTabCountBlock, formatTabDayBlock, formatTabNumberBlock } from '@/kit/UIKit'
import { daysBetween } from './plantsBlock'

/** How often it really happens: the days from each watering to the next, against what was meant. Nothing until there are two gaps to compare. */
export default function HowOftenChartBlock({ days, every }: { days: string[]; every: number }) {
  const gaps = days.slice(1).map((day, index) => ({ day, gap: daysBetween(days[index], day) }))
  if (gaps.length < 2) return null
  // Room over the highest bar for the words on the line; a multiple of four, so that the scale is in whole days
  const top = Math.ceil(Math.max(every, ...gaps.map(entry => entry.gap)) * 1.25 / 4) * 4
  return (
    <TabSectionBlock title="How often it really is">
      <ChartBlock
        kind="bar"
        data={gaps}
        xKey="day"
        series={[{ key: 'gap', label: 'Days since the one before' }]}
        marks={[{ kind: 'line', y: every, label: `Every ${formatTabCountBlock(every, 'day')}`, labelAt: 'bottom-left' }]}
        yDomain={[0, top]}
        y={{ whole: true, format: value => formatTabNumberBlock(value, 0) }}
        formatX={value => formatTabDayBlock(String(value))}
        formatValue={value => formatTabCountBlock(value, 'day')}
        height={220}
      />
    </TabSectionBlock>
  )
}
