import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useScienceMovesBlock } from '@/components/lego_blocks/hooks/units/useScienceMovesBlock'
import { ScienceAxisYBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { ScienceBarReadBlock } from '@/components/lego_blocks/units/ui/SciencePointedBlock'
import { ScienceTipBlock, type ScienceTipRowBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import type { SciencePartsBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartScaleBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import {
  SCIENCE_FEW_BLOCK, sciencePartHuesBlock, sciencePartsKeyBlock, scienceReadWholesBlock, scienceSharesBlock, scienceStandingBarsBlock,
  type ScienceHueOfPartBlock, type ScienceKeyWordBlock, type ScienceReadWholeBlock, type ScienceStandingBarBlock, type ScienceStandingRowBlock,
} from '@/services/lego_blocks/units/sciencePartsReadBlock'
import { cn } from '@/lib/utils'

export interface SciencePartsStateBlock { isShare: boolean }

const LINE = 18
const NAME = 14
/** How much of the grey bar shows at each side of what stands in it. */
const INSET = 0.16
const percent = (share: number) => `${Math.round(share * 100)}%`
const count = (value: number) => value.toLocaleString('en-US')

interface Look { hues: Map<string, ScienceHueOfPartBlock>; stripes: string; y: ChartScaleBlock; isShare: boolean; width: number; lit: string | null }
const fillOf = (hue: ScienceHueOfPartBlock, stripes: string) => (hue.isStriped ? `url(#${stripes})` : hue.color)

/** The whole, in grey, and its parts standing inside it: narrower, so that the grey is seen round them. */
function Bar({ bar, look }: { bar: ScienceStandingBarBlock; look: Look }) {
  const { read, x } = bar
  const { hues, y, width, lit } = look
  const per = look.isShare ? 1 / (read.size || 1) : 1
  const inset = width * INSET
  const [floor, top] = [y(0), y(read.size * per)]
  const radius = Math.min(4, (floor - top) / 2)
  return (
    <>
      <path className="science-bar" d={`M${x - width / 2} ${floor}V${top + radius}q0 ${-radius} ${radius} ${-radius}H${x + width / 2 - radius}q${radius} 0 ${radius} ${radius}V${floor}Z`} style={{ fill: 'var(--science-whole)' }} />
      {read.filled.map(({ part, from, value }) => {
        const hue = hues.get(part.key)!
        const end = y((from + value) * per) + (hue.isStriped ? inset : 0)
        const high = y(from * per) - end - (hue.isStriped && from === 0 ? 0 : hue.isStriped ? inset / 2 : 0)
        // A part of one in a thousand is still seen; the stripes of one are not worth a mark.
        if (value <= 0 || (hue.isStriped && high < 1)) return null
        return <rect key={part.key} className="science-bar" x={x - width / 2 + inset} y={end} width={width - 2 * inset} height={Math.max(0.6, high)} style={{ fill: fillOf(hue, look.stripes), opacity: lit && lit !== part.key ? 0.16 : 1 }} />
      })}
    </>
  )
}

function Key({ words, look, onLit }: { words: readonly ScienceKeyWordBlock[]; look: Look; onLit: (part: string | null) => void }) {
  return (
    <g onPointerLeave={() => onLit(null)}>
      {words.map((word) => {
        const y = 12 + word.line * 20
        if (!word.part && !word.isRest) return <text key={word.words} className="science-name" x={word.x} y={y}>{word.words}</text>
        const hue = word.part ? look.hues.get(word.part)! : null
        return (
          <g key={word.part ?? '#rest'} onPointerEnter={() => onLit(word.part ?? null)}>
            <rect x={word.x - 4} y={y - 14} width={word.words.length * 6.3 + 30} height={20} fill="transparent" />
            <rect x={word.x} y={y - 9.5} width={11} height={11} rx={3} style={{ fill: hue ? fillOf(hue, look.stripes) : 'var(--science-whole)' }} />
            <text className="science-number" x={word.x + 17} y={y} style={{ fontSize: 12 }}>{word.words}</text>
          </g>
        )
      })}
    </g>
  )
}

interface Placed { row: ScienceStandingRowBlock; panelAt: number | null; nameAt?: number; headAt: number; top: number; bottom: number; end: number }

/** How high every row stands, with what is written over and under it. */
function placeRows(rows: readonly ScienceStandingRowBlock[], { start, tall, left, shares, isNarrow }: { start: number; tall: number; left: number; shares: number; isNarrow: boolean }): Placed[] {
  let y = start
  return rows.map((row) => {
    const isOwnLine = Boolean(row.panel) && (isNarrow || row.panel!.length * 7.2 > left)
    const panelAt = row.panel ? y + 13 : null
    if (isOwnLine) y += 20
    const nameAt = isNarrow ? y + 13 : undefined
    if (isNarrow) y += 20
    const headAt = y + 13
    const top = y + (row.groups.some(group => group.name) ? 40 : isNarrow ? 8 : 22)
    const bottom = top + tall
    const lines = row.hasNames ? Math.max(...row.groups.flatMap(group => group.bars.map(bar => bar.name.length))) : 0
    const end = bottom + 6 + shares * LINE + (lines > 0 ? 8 + lines * NAME : 0)
    y = end + 26
    return { row, panelAt, nameAt: nameAt ?? top + 4, headAt, top, bottom, end }
  })
}

const same = (one: ScienceReadWholeBlock, other: ScienceReadWholeBlock | null) => other !== null && one.whole.name === other.whole.name && one.whole.group === other.whole.group

function tipRows(read: ScienceReadWholeBlock, props: Props, hues: Look['hues'], isNarrow: boolean): ScienceTipRowBlock[] {
  const shares = scienceSharesBlock(props)
  const said = new Set(shares.flatMap(share => [share.part, ...(share.of ?? [])]))
  return [
    ...shares.flatMap((share, at): ScienceTipRowBlock[] => {
      const own = read.shares[at]
      return own ? [{ key: `#${share.name}`, color: hues.get(share.part)?.color, name: share.name, value: percent(own.estimate.value), more: `${isNarrow ? '' : `${Math.round(own.estimate.low * 100)}–${percent(own.estimate.high)} · `}${count(own.hits)} of ${count(own.of)}` }] : []
    }),
    ...read.filled.filter(({ part }) => !said.has(part.key)).map(({ part, value }) => ({ key: part.key, color: hues.get(part.key)!.color, name: part.name, value: count(value) })),
    ...(props.rest && read.rest > 0 ? [{ key: '#rest', color: 'var(--science-base-soft)', name: props.rest, value: count(read.rest) }] : []),
  ]
}

/** Upright bars, each a whole with its parts inside it, and under each the shares that matter, in rows that can be read across. */
export function SciencePartsPictureBlock({ width, isNarrow, props, state }: { width: number; isNarrow: boolean; props: Props; state: SciencePartsStateBlock }) {
  const { parts, measure, rest, onPick } = props
  const { isShare } = state
  const stripes = useId()
  const moves = useScienceMovesBlock(width)
  const [on, setOn] = useState<string | null>(null)
  const [lit, setLit] = useState<string | null>(null)
  const shares = scienceSharesBlock(props)
  const reads = useMemo(() => scienceReadWholesBlock(props), [props])
  const most = Math.max(...reads.map(read => read.size), 1)
  const say = isNarrow ? 0 : Math.min(200, Math.max(...shares.map(share => share.name.length), 0) * 6.4 + 26)
  const left = Math.max(say, isNarrow ? 52 : measure.name.length * 7 + 62)
  const { rows, placed, key, bar } = useMemo(() => {
    const { rows, width: bar } = scienceStandingBarsBlock(reads, left, width)
    const key = sciencePartsKeyBlock(parts, reads.some(read => read.rest > 0) ? rest : undefined, width)
    return { rows, bar, key, placed: placeRows(rows, { start: key.lines * 20 + 14, tall: isNarrow ? 150 : 200, left, shares: shares.length, isNarrow }) }
  }, [reads, parts, rest, left, width, isNarrow, shares.length])
  const hues = useMemo(() => sciencePartHuesBlock(parts), [parts])
  const all = rows.flatMap((row, at) => row.groups.flatMap(group => group.bars.map(one => ({ one, at }))))
  const pointed = all.find(({ one }) => one.read.whole.key === on) ?? null
  const height = placed[placed.length - 1].end + 4
  const axis = isShare ? { name: 'Share', format: percent } : measure

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const [px, py] = [event.clientX - box.left, event.clientY - box.top]
    const at = placed.findIndex(one => py >= one.headAt && py <= one.end)
    setOn(all.find(({ one, at: own }) => own === at && Math.abs(px - one.x) <= one.slot / 2)?.one.read.whole.key ?? null)
  }
  const step = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setOn(null)
    if (event.key === 'Enter' && pointed && onPick) return onPick(pointed.one.read.whole)
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!by) return
    event.preventDefault()
    const from = pointed ? all.indexOf(pointed) : by > 0 ? -1 : 0
    setOn(all[(from + by + all.length) % all.length].one.read.whole.key)
  }

  return (
    <>
      <svg
        width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" tabIndex={0}
        aria-label={`${props.title ?? measure.name}. ${all.length} bars; read them with the arrow keys, or as numbers.`}
        style={{ touchAction: 'pan-y', cursor: onPick && pointed ? 'pointer' : 'default' }}
        onPointerMove={point} onPointerDown={point} onPointerLeave={() => setOn(null)} onKeyDown={step} onBlur={() => setOn(null)}
        onClick={() => { if (pointed) onPick?.(pointed.one.read.whole) }}
      >
        <defs>
          <pattern id={stripes} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={5} height={5} style={{ fill: 'var(--science-whole)' }} />
            <path d="M0 0V5" style={{ stroke: 'var(--science-stripe)', strokeWidth: 1.6 }} />
          </pattern>
        </defs>
        <Key words={key.words} look={{ hues, stripes, y: chartScaleBlock([0, 1], [1, 0]), isShare, width: bar, lit }} onLit={setLit} />
        {placed.map(({ row, panelAt, nameAt, headAt, top, bottom }, at) => {
          const y = chartScaleBlock([0, isShare ? 1 : most], [bottom, top])
          const look: Look = { hues, stripes, y, isShare, width: bar, lit }
          const rounds = isShare ? 4 : isNarrow ? 3 : 5
          // As shares every bar ends at the whole: the axis has nothing to add
          const readAt = pointed?.at === at && !isShare ? y(pointed.one.read.size) : null
          return (
            <g key={at}>
              {panelAt !== null && <text className="science-key" x={0} y={panelAt}>{row.panel}</text>}
              <ScienceAxisYBlock scale={y} axis={axis} place={{ left, right: width, top, bottom }} count={rounds} nameAt={nameAt} isLog={false} read={readAt === null ? undefined : [readAt]} />
              {row.groups.map(group => <GroupHead key={`${group.name}${group.from}`} name={group.name} group={group} y={headAt} unit={measure.name} />)}
              {row.groups.flatMap(group => group.bars).map(one => (
                <g key={one.read.whole.key} className="science-fades" style={{ opacity: pointed && !same(one.read, pointed.one.read) ? 0.55 : 1 }}>
                  <g className={cn('science-grows-up', moves)} style={{ transformOrigin: `0 ${bottom}px` }}><Bar bar={one} look={look} /></g>
                  {one.read.shares.map((own, place) => (
                    <text key={place} className="science-number" textAnchor="middle" x={one.x} y={bottom + 20 + place * LINE} style={own && own.of >= SCIENCE_FEW_BLOCK ? { fill: 'var(--science-ink)', fontSize: 11.5, fontWeight: 600 } : { fontSize: 11.5, opacity: 0.5 }}>{own ? percent(own.estimate.value) : '–'}</text>
                  ))}
                  {row.hasNames && one.name.map((line, place) => <text key={`n${place}`} className="science-number" textAnchor="middle" x={one.x} y={bottom + 28 + shares.length * LINE + place * NAME}>{line}</text>)}
                </g>
              ))}
              <path d={`M${left} ${bottom}H${width}`} style={{ stroke: 'var(--science-mark)', strokeWidth: 1.2 }} />
              {readAt !== null && <ScienceBarReadBlock at={readAt} from={pointed!.one.x - bar / 2} edge={left} scale={y} count={rounds} words={count(pointed!.one.read.size)} width={width} />}
              {shares.map((share, place) => (
                <g key={share.name} transform={`translate(0 ${bottom + 20 + place * LINE})`}>
                  <circle cx={isNarrow ? left - 24 : 4} cy={-4} r={4} style={{ fill: hues.get(share.part)?.color }} />
                  {!isNarrow && <text className="science-number" x={14} style={{ fontSize: 11.5 }}>{share.name.length > 28 ? `${share.name.slice(0, 27)}…` : share.name}</text>}
                </g>
              ))}
            </g>
          )
        })}
      </svg>
      {pointed && (
        <ScienceTipBlock x={pointed.one.x + bar / 2 - 6} y={placed[pointed.at].top + 70} edge={width} title={pointed.one.read.whole.name} side={pointed.one.read.whole.group} rows={tipRows(pointed.one.read, props, hues, isNarrow)} />
      )}
    </>
  )
}

function GroupHead({ name, group, y, unit }: { name?: string; group: ScienceStandingRowBlock['groups'][number]; y: number; unit: string }) {
  if (!name) return null
  const [x, sizes] = [(group.from + group.to) / 2, new Set(group.bars.map(bar => bar.read.size))]
  const letters = Math.max(8, Math.floor((group.to - group.from + 20) / 6.6))
  return (
    <>
      <text className="science-name" textAnchor="middle" x={x} y={y}>{name.length > letters ? `${name.slice(0, letters - 1)}…` : name}<title>{name}</title></text>
      {/* Said once for all of its bars, when they are as large. */}
      {sizes.size === 1 && <text textAnchor="middle" x={x} y={y + 15} style={{ fontSize: 11 }}>{count([...sizes][0])}{group.to - group.from > 90 ? ` ${unit.toLowerCase()}` : ''}</text>}
    </>
  )
}
