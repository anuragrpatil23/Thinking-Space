import { ChipBadgeBlock, InitialMarkBlock, formatTabDayBlock } from '@/components/kit'
import { SOURCE_NAMES, STATE_NAMES, type Request, type Voice } from './askedBlock'
import { monthsOf } from './tellingBlock'

const SHADE = ['bg-muted', 'bg-info-vivid/35', 'bg-info-vivid/65', 'bg-info-vivid']

/** Twelve months as twelve small squares: it shows whether people still ask, which a total hides. */
export function MonthDotsBlock({ asks, today }: { asks: Voice[]; today: string }) {
  const months = monthsOf(asks, today)
  const name = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, { month: 'long' })
  return (
    <span className="flex gap-[3px]" role="img" aria-label={months.filter(({ count }) => count > 0).map(({ month, count }) => `${name(month)} ${count}`).join(', ') || 'Nobody in the last twelve months'}>
      {months.map(({ month, count }) => <span key={month} title={`${name(month)}: ${count || 'nobody'}`} className={`h-3.5 w-3.5 rounded-[3px] ${SHADE[Math.min(count, 3)]}`} />)}
    </span>
  )
}

export function StateChipBlock({ state }: { state: Request['state'] }) {
  if (state === 'open' || state === 'not-now') return <span className="text-label text-muted-foreground">{STATE_NAMES[state]}</span>
  return <ChipBadgeBlock color={state === 'shipped' ? 'emerald' : 'sky'} className="normal-case">{STATE_NAMES[state]}</ChipBadgeBlock>
}

/** Who said it, over what they said. */
export function SpeakerBlock({ name, place, voice, size = 24 }: { name: string; place?: string; voice: Voice; size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <InitialMarkBlock name={name} size={size} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium">{name}{place && <span className="font-normal text-muted-foreground">, {place}</span>}</p>
      </div>
      <p className="shrink-0 text-label text-muted-foreground">{formatTabDayBlock(voice.day)}, {SOURCE_NAMES[voice.source].toLowerCase().replace('github', 'GitHub')}</p>
    </div>
  )
}
