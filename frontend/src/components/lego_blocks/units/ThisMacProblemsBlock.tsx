import { cn } from '@/lib/utils'
import { thisMacSinceBlock, type ThisMacRowBlock } from '@/services/lego_blocks/units/thisMacWordsBlock'

/** The one line to read: all is well, or what is not, since when and what to do. */
export default function ThisMacProblemsBlock({ rows, now, className }: { rows: ThisMacRowBlock[]; now: Date; className?: string }) {
  const problems = rows.flatMap(({ id, problem }) => (problem ? [{ id, ...problem }] : []))
  return (
    <div role="status" className={cn('space-y-3', problems.length > 0 && 'bg-warning-vivid/10', className)}>
      {problems.length === 0 && <Line tone="good" title="Everything is working" words={rows.every(({ tone }) => tone === 'off') ? 'Nothing is switched on.' : 'Looked at just now.'} />}
      {problems.map(({ id, title, since, todo }) => <Line key={id} tone="bad" title={title} words={`${thisMacSinceBlock(since, now)}${todo}`} />)}
    </div>
  )
}

function Line({ tone, title, words }: { tone: 'good' | 'bad'; title: string; words: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', tone === 'bad' ? 'bg-warning-vivid' : 'bg-success-vivid')} aria-hidden />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-reading font-semibold leading-tight text-foreground">{title}</div>
        <div className="text-label leading-snug text-muted-foreground">{words}</div>
      </div>
    </div>
  )
}
