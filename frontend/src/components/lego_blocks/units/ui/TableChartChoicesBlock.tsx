import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { FOCUS_RING_CLASS_BLOCK } from '@/components/lego_blocks/units/ui/selectedStyleBlock'
import { WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'
import {
  whyNotTableChartBlock,
  type TableChartChoiceBlock,
  type TableChartFieldBlock,
  type TableChartKindBlock,
  type TableChartMeasureBlock,
} from '@/services/lego_blocks/units/tableChartBlock'
import { cn } from '@/lib/utils'

const KINDS: Array<{ kind: TableChartKindBlock; label: string; drawing: ReactNode }> = [
  { kind: 'stack', label: 'Stacked', drawing: <path d="M3 9h4v7H3zM3 4h4v4H3zM9 7h4v9H9zM9 1h4v5H9zM15 11h4v5h-4zM15 7h4v3h-4z" /> },
  { kind: 'side', label: 'Side by side', drawing: <path d="M2 6h3v10H2zM6 9h3v7H6zM12 2h3v14h-3zM16 7h3v9h-3z" /> },
  { kind: 'share', label: 'Share', drawing: <path d="M3 8h4v8H3zM3 1h4v6H3zM9 11h4v5H9zM9 1h4v9H9zM15 5h4v11h-4zM15 1h4v3h-4z" /> },
  { kind: 'line', label: 'Line', drawing: <path d="M2 13 8 6l5 4 7-8" fill="none" stroke="currentColor" strokeWidth="2" /> },
  { kind: 'area', label: 'Area', drawing: <path d="M2 16v-5l6-5 5 3 7-7v14z" /> },
  { kind: 'many', label: 'Many small', drawing: <path d="m2 7 3-3 4 1M13 7l3-1 4-4M2 15l3-1 4-3M13 13l3 1 4 1" fill="none" stroke="currentColor" strokeWidth="1.8" /> },
  { kind: 'dots', label: 'Dots', drawing: <path d="M4 13h.01M8 8h.01M13 10h.01M18 4h.01" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" /> },
  { kind: 'spread', label: 'Spread', drawing: <path d="M2 15c5 0 5-12 9-12s4 12 9 12" fill="none" stroke="currentColor" strokeWidth="2" /> },
]

/** One choice at the side: a line, ticked when it is on, unless it has a drawing of its own. What makes no sense now is faint and says why. */
function Choice({ on, mark, drawing, whyNot, isLine, onClick, children }: { on: boolean; isLine: boolean; mark?: ReactNode; drawing?: ReactNode; whyNot?: string | null; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-disabled={whyNot ? true : undefined}
      title={whyNot ?? undefined}
      onClick={() => { if (!whyNot) onClick() }}
      className={cn('flex min-h-7 items-center gap-1.5 rounded-control px-2 py-0.5 text-left text-body', isLine ? 'ltm-touch-reach min-h-8 shrink-0 whitespace-nowrap' : 'w-full', FOCUS_RING_CLASS_BLOCK, on ? 'ltm-on font-medium' : whyNot ? 'cursor-default text-muted-foreground' : 'text-foreground hover:bg-muted')}
    >
      <span className={cn('flex shrink-0 justify-center tabular-nums', !isLine && (drawing ? 'w-[18px]' : 'w-4'))}>{drawing ?? (on ? mark ?? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.4} /> : null)}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2">{children}</span>
      {whyNot && <span className="sr-only">{whyNot}</span>}
    </button>
  )
}
/** A name too long for its place is cut, and whole under the pointer. */
const Name = ({ children }: { children: string }) => (
  <span className="truncate" onPointerEnter={(event) => { const own = event.currentTarget; own.title = own.scrollWidth > own.clientWidth ? children : '' }}>{children}</span>
)
const Part = ({ title, isLine, children }: { title: string; isLine: boolean; children: ReactNode }) => (
  <div role="group" aria-label={title} className={cn(isLine && 'flex items-center')}>
    <h3 className={cn('px-2 text-label font-semibold text-muted-foreground', isLine ? 'w-[76px] shrink-0 leading-tight' : 'mb-1')}>{title}</h3>
    <div className={isLine ? 'ltm-table-line min-w-0 flex-1 py-1.5' : 'grid grid-cols-[minmax(0,1fr)] gap-px'}>{children}</div>
  </div>
)

/** What the chart is made of: its axes, what splits it by colour, how it is drawn, and whether it adds up or averages. */
export function TableChartChoicesBlock<T>({ fields, measures, choice, onChoice, isTime, hasNegative, hasSplit, rows, isNarrow }: {
  fields: Array<TableChartFieldBlock<T>>
  measures: Array<TableChartMeasureBlock<T>>
  choice: TableChartChoiceBlock
  onChoice: (next: TableChartChoiceBlock) => void
  isTime: boolean
  hasNegative: boolean
  hasSplit: boolean
  /** How many there are to draw. */
  rows: number
  /** Each group a line that scrolls sideways. */
  isNarrow: boolean
}) {
  const change = (patch: Partial<TableChartChoiceBlock>) => onChoice({ ...choice, ...patch })
  const pickX = (field: TableChartFieldBlock<T>) => {
    const isOn = choice.x.includes(field.key)
    if (isOn) { if (choice.x.length > 1) change({ x: choice.x.filter(key => key !== field.key) }); return }
    // The name is one bar per row: nothing stands within it.
    const others = field.isName ? [] : choice.x.filter(key => !fields.find(entry => entry.key === key)?.isName)
    change({ x: [...others, field.key].slice(-2), split: choice.split === field.key ? null : choice.split })
  }
  const pickY = (key: string) => {
    const next = choice.y.includes(key) ? choice.y.filter(entry => entry !== key) : measures.map(measure => measure.key).filter(entry => entry === key || choice.y.includes(entry))
    if (next.length) change({ y: next })
  }

  return (
    <>
      <Part isLine={isNarrow} title="X axis">
        {fields.map((field) => {
          const at = choice.x.indexOf(field.key)
          return <Choice isLine={isNarrow} key={field.key} on={at >= 0} mark={choice.x.length > 1 ? at + 1 : undefined} onClick={() => pickX(field)}><Name>{field.name}</Name></Choice>
        })}
      </Part>
      <Part isLine={isNarrow} title="Y axis">
        {measures.map(measure => <Choice isLine={isNarrow} key={measure.key} on={choice.y.includes(measure.key)} onClick={() => pickY(measure.key)}><Name>{measure.name}</Name></Choice>)}
      </Part>
      <Part isLine={isNarrow} title="Split by colour">
        <Choice isLine={isNarrow} on={!hasSplit} onClick={() => change({ split: null })}>Nothing</Choice>
        {fields.filter(field => !field.isName && !field.isDate).map(field => (
          <Choice isLine={isNarrow} key={field.key} on={choice.split === field.key} whyNot={choice.x.includes(field.key) ? 'It is on the X axis' : null} onClick={() => change({ split: field.key })}><Name>{field.name}</Name></Choice>
        ))}
      </Part>
      <Part isLine={isNarrow} title="Drawn as">
        {KINDS.map(({ kind, label, drawing }) => (
          <Choice isLine={isNarrow} key={kind} on={choice.kind === kind} whyNot={whyNotTableChartBlock(kind, { choice, isTime, hasNegative, rows })} onClick={() => change({ kind })} drawing={<svg aria-hidden viewBox="0 0 22 17" className="h-3.5 w-[18px] shrink-0" fill="currentColor">{drawing}</svg>}>
            {kind === 'stack' && !hasSplit ? 'Bars' : label}
          </Choice>
        ))}
      </Part>
      <Part isLine={isNarrow} title="Count up">
        <div className="px-2"><WorkspaceSegmentedBlock size="sm" ariaLabel="Count up" value={choice.how} onChange={how => change({ how })} options={[{ value: 'sum', label: 'Total' }, { value: 'average', label: 'Average' }]} /></div>
      </Part>
    </>
  )
}
