import { WorkspacePanelBlock, formatTabCountBlock } from '@/components/kit/UIKit'
import type { Studying } from './studyingBlock'
import { standingOf } from './planBlock'

/** Where they would stand today, against the pass mark and their own goal. */
export default function ScoreBlock({ studying }: { studying: Studying }) {
  const { course, standing, topics, papers, questions, attempts, today } = studying
  const { score, tried } = standing
  const before = standingOf(topics, papers, questions, attempts.filter(attempt => attempt.day !== today), today).score
  const change = score !== null && before !== null ? score - before : 0
  const pass = course?.pass ?? null
  const goal = course?.goal ?? null
  return (
    <WorkspacePanelBlock className="flex flex-col gap-3 p-4">
      <p className="text-body text-muted-foreground"><span className="mr-1.5 text-3xl font-semibold tracking-tight text-foreground">{score ?? '?'}</span>{score === null ? 'Try a question to see' : 'of 100, if you sat it today'}</p>
      <div className="relative mb-5 h-2 rounded-full bg-muted" role="img" aria-label={`${score ?? 0} of 100${pass !== null ? `, pass ${pass}` : ''}${goal !== null ? `, your goal ${goal}` : ''}`}>
        <span className="absolute inset-y-0 left-0 rounded-full bg-success-vivid" style={{ width: `${score ?? 0}%` }} />
        {([['pass', pass], ['goal', goal]] as const).map(([label, at]) => at !== null && (
          <span key={label} className="absolute -top-1 h-4 w-px bg-foreground/60" style={{ left: `${at}%` }}>
            <span className="absolute left-1/2 top-4 -translate-x-1/2 whitespace-nowrap text-caption text-muted-foreground">{label} {at}</span>
          </span>
        ))}
      </div>
      <p className="text-label leading-relaxed text-muted-foreground">
        {change !== 0 && `Tonight changed it by ${change > 0 ? '+' : '−'}${Math.abs(change)}. `}
        {tried === 0 ? 'It is worked out from questions you mark yourself.' : `A guess, from ${formatTabCountBlock(tried, 'question')} you marked yourself. What you never tried counts for nothing.`}
      </p>
    </WorkspacePanelBlock>
  )
}
