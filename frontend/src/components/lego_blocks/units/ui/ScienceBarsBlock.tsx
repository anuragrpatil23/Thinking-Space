import { memo, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import { useScienceMovesBlock } from '@/components/lego_blocks/hooks/units/useScienceMovesBlock'
import { SCIENCE_EACH_BLOCK, ScienceAxisXBlock, ScienceAxisYBlock, scienceNumberBlock, sciencePillWidthBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { ScienceBarReadBlock } from '@/components/lego_blocks/units/ui/SciencePointedBlock'
import { ScienceTipBlock, type ScienceTipRowBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import type { ScienceBarRowBlock, ScienceBarsBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartColorBlock, chartPieceBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { chartWordsWidthBlock } from '@/services/lego_blocks/units/chartNamesBlock'
import { chartBarLogScaleBlock, chartRoomBlock, chartScaleBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { scienceBarLogEndsBlock, scienceBarPiecesBlock, scienceBarsPlanBlock, scienceMarkWordsFitBlock, scienceBarAddsUpBlock, scienceBarTotalBlock, type ScienceBarPanelBlock, type ScienceBarPlacedBlock, type ScienceBarsPlanBlock } from '@/services/lego_blocks/units/scienceBarsReadBlock'

/** What every part is drawn with. */
interface Look { plan: ScienceBarsPlanBlock; layout: Props['layout']; colors: readonly string[]; faded: readonly boolean[]; say: (value: number) => string; /** By the row's key, where it has a colour of its own. */ own: ReadonlyMap<string, string>; hatch: string; mark?: string; /** By series: striped in its colour. */ striped: readonly boolean[] }

/** A row's key as part of an id that a style can point to. */
const keyId = (key: string) => key.replace(/[^\w-]/g, letter => `_${letter.codePointAt(0)}`)
const percent = (share: number) => `${Math.round(share * 100)}%`
const usual = (value: number) => scienceNumberBlock(value, Number.isInteger(value) ? 0 : 2)

/** Expected, not in yet: stripes of the colour with the card between them, as in AI activity. */
export const ScienceHatchBlock = ({ id, color, strength = 1 }: { id: string; color: string; strength?: number }) => (
  <pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={3} height={6} style={{ fill: color, opacity: strength }} /></pattern>
)

/** A bar from one amount to another, round at its far end. `along` is where it starts across the page, `thick` how wide it is. */
function barPath(isLying: boolean, from: number, to: number, along: number, thick: number, isRound: boolean): string {
  const way = Math.sign(to - from)
  const r = isRound ? Math.min(4, Math.abs(to - from), thick / 2) : 0
  return isLying
    ? `M${from} ${along}H${to - way * r}q${way * r} 0 ${way * r} ${r}V${along + thick - r}q0 ${r} ${-way * r} ${r}H${from}Z`
    : `M${along} ${from}V${to - way * r}q0 ${way * r} ${r} ${way * r}H${along + thick - r}q${r} 0 ${r} ${-way * r}V${from}Z`
}

/** What a row comes to in one panel, and where each amount ends: one for the pile, or one for every bar beside another. */
function endsOf(row: ScienceBarRowBlock, panel: ScienceBarPanelBlock, layout: Props['layout'], count: number): Array<{ value: number; to: number; lane: number; series: number }> {
  const pieces = scienceBarPiecesBlock(row, panel.series, layout)
  if (layout === 'side') return pieces.map(piece => ({ value: piece.to, to: piece.to, lane: piece.lane, series: piece.series }))
  const total = panel.series.length < count ? row.values[panel.series[0]] : scienceBarTotalBlock(row)
  if (total === null || total === undefined) return []
  const tops = pieces.map(piece => piece.to)
  return [{ value: total, to: total < 0 && tops.every(to => to <= 0) ? Math.min(...tops, 0) : Math.max(...tops, 0), lane: 0, series: panel.series[0] }]
}

/** One row in one panel: its pieces, or (`isWords`, which do not grow with them) how much they come to. */
function Bar({ placed: { row, at }, panel, scale, look, isWords = false }: { placed: ScienceBarPlacedBlock; panel: ScienceBarPanelBlock; scale: ChartScaleBlock; look: Look; isWords?: boolean }) {
  const { plan, layout, colors, faded, own, hatch, mark } = look
  const say = row.said === undefined ? look.say : () => row.said!
  const { isLying, thick, lanes } = plan
  const start = at - (thick * lanes) / 2
  const end = scale.range[1]
  const past = (value: number) => (isLying ? scale(value) > end + 1 : scale(value) < end - 1)
  const pieces = scienceBarPiecesBlock(row, panel.series, layout)
  const isPast = pieces.some(piece => past(piece.to))
  const fillOf = (series: number) => (look.striped[series] && !row.isRest ? `url(#${hatch}-series-${series})` : colorOf(series))
  const colorOf = (series: number) => (row.isRest && layout === 'stack' ? 'var(--science-base-soft)' : own.get(row.key) ?? colors[series])
  const at0 = row.mark ? scale(row.mark.value) : null
  if (isWords) return endsOf(row, panel, layout, colors.length).map(({ value, to, lane }) => {
    const bare = past(to) ? end : scale(to)
    // Never under the row's own mark: past it, where the two would meet.
    const place = isLying && at0 !== null && to >= 0 && at0 > bare - 3 && at0 < bare + say(value).length * 7.4 + 12 ? at0 + 2 : bare
    return isLying
      ? <text key={lane} className="science-value science-bar" transform={`translate(${place + (to < 0 ? -7 : 7)} ${start + (lane + 0.5) * thick + 4.2})`} textAnchor={to < 0 ? 'end' : undefined} style={{ fontSize: thick < 14 ? 11 : 12.5 }}>{say(value)}</text>
      : <text key={lane} className="science-value science-bar" transform={`translate(${start + (lanes > 1 ? lane + 0.5 : lanes / 2) * thick} ${place + (to < 0 ? 15 : -7)})`} textAnchor="middle" style={{ fontSize: 'var(--science-small, 12.5px)' }}>{say(value)}</text>
  })
  return (
    <>
      {pieces.map((piece) => {
        // On a log scale a pile's colours are shares of its height: the scale itself would make the first one the largest
        const whole = scale.isLog && layout === 'stack' ? pieces[pieces.length - 1].to : 0
        const placeOf = (value: number) => (whole ? scale(0) + ((scale(whole) - scale(0)) * value) / whole : scale(value))
        const [from, to] = [placeOf(piece.from), past(piece.to) ? end : placeOf(piece.to)]
        if (past(piece.from)) return null
        // A hair of the card between two pieces of one pile. Not in a thin bar: there it would cut the colours to crumbs.
        const gap = thick >= 8 && !piece.isEnd && Math.abs(to - from) > 3 ? Math.sign(to - from) : 0
        return <path key={piece.series} className="science-bar" d={barPath(isLying, from, to - gap, start + piece.lane * thick, lanes > 1 ? thick - 1.5 : thick, piece.isEnd && !isPast)} style={{ fill: row.isExpected ? `url(#${hatch}-${keyId(row.key)})` : fillOf(piece.series), stroke: row.isExpected ? colorOf(piece.series) : undefined, strokeWidth: 1, opacity: faded[piece.series] ? 0.22 : 1 }} />
      })}
      {isPast && <path d={isLying ? `M${end - 13} ${start - 3}l-5 ${thick * lanes + 6}m9 0l5 ${-thick * lanes - 6}` : `M${start - 3} ${end + 13}l${thick * lanes + 6} -5m0 9l${-thick * lanes - 6} 5`} style={{ stroke: 'var(--science-ground)', strokeWidth: 3, fill: 'none' }} />}
      {row.isExpected && <defs><ScienceHatchBlock id={`${hatch}-${keyId(row.key)}`} color={colorOf(0)} /></defs>}
      {at0 !== null && <path d={isLying ? `M${at0} ${start - (plan.isOver ? 1 : 4)}v${thick * lanes + (plan.isOver ? 5 : 8)}` : `M${start - 4} ${at0}h${thick * lanes + 8}`} style={{ stroke: mark, strokeWidth: 2.5, strokeLinecap: 'round' }} />}
    </>
  )
}

/** How many round amounts a panel's axis has room for. */
function roundsOf({ isLying, panels }: ScienceBarsPlanBlock, scale: ChartScaleBlock, isWhole?: boolean): number {
  const count = chartRoomBlock(scale, isLying ? (panels.length > 1 ? 90 : SCIENCE_EACH_BLOCK.x * 0.7) : panels.length > 1 ? 40 : SCIENCE_EACH_BLOCK.y)
  return isWhole ? Math.max(1, Math.min(count, Math.floor(scale.domain[1] - scale.domain[0]))) : count
}

/** The amount that is pointed at, on the axis of its panel. */
interface Answer { panel: number; at: number; words: string; color?: string; /** Where the thin line to the axis begins. */ from: number }

/** The axis of every panel; the one that is read makes room for its answer. */
function Axes({ plan, scales, axis, width, bottom, answer, isSmall, onSwitch }: { isSmall: boolean; onSwitch?: () => void; plan: ScienceBarsPlanBlock; scales: readonly ChartScaleBlock[]; axis: Props['measure']; width: number; bottom: number; answer: Answer | null }) {
  const { isLying, isOver, left, top, panels } = plan
  return panels.map((_, at) => {
    const scale = scales[at]
    const [low, high] = scale.range
    const place = isLying ? { left: low, right: high, top, bottom } : { left, right: width, top: high, bottom: low }
    const rest = { scale, place, count: roundsOf(plan, scale, axis.isWhole), isLog: scale.isLog, onSwitch, read: answer?.panel === at ? [answer.at] : undefined }
    const isNamed = isLying ? at === panels.length - 1 : at === 0
    const own = isNamed ? axis : { ...axis, name: '', unit: undefined }
    return isLying
      ? <ScienceAxisXBlock key={at} {...rest} axis={own} hasLines={!isOver} readRoom={answer ? sciencePillWidthBlock(answer.words) / 2 + 4 : undefined} />
      : <ScienceAxisYBlock key={at} {...rest} axis={own} nameAt={isSmall ? null : 12} hasRuler={!isSmall} />
  })
}

/** Everything that stays when the pointer moves: hundreds of bars are drawn once. */
const Still = memo(function Still({ look, scales, width, isTime }: { look: Look; scales: readonly ChartScaleBlock[]; width: number; isTime: boolean }) {
  const { plan, colors } = look
  const { isLying, isOver, left, top, length, panels, rows, heads } = plan
  const bottom = isLying ? top + length : panels[panels.length - 1].range[0]
  return (
    <>
      {panels.map((panel, at) => {
        const scale = scales[at]
        const [low, high] = scale.range
        return (
          <g key={at}>
            {panel.name && (
              <g transform={isLying ? `translate(${low} 13)` : `translate(${left} ${high - 10})`}>
                <circle cx={4} cy={-4} r={4} style={{ fill: colors[panel.series[0]] }} />
                <text className="science-name" x={14}>{panel.name}</text>
              </g>
            )}
            <g className={isLying ? 'science-grows-over' : 'science-grows-up'} style={{ transformOrigin: isLying ? `${scale(0)}px 0` : `0 ${scale(0)}px` }}>
              {rows.map(placed => <Bar key={placed.row.key} placed={placed} panel={panel} scale={scale} look={look} />)}
            </g>
            {plan.hasTotals && <g className="science-comes">{rows.map(placed => <Bar key={placed.row.key} isWords placed={placed} panel={panel} scale={scale} look={look} />)}</g>}
            <path d={isLying && isOver ? rows.map(({ at }) => `M${scale(0)} ${at - (plan.thick * plan.lanes) / 2 - 2}v${plan.thick * plan.lanes + 4}`).join('') : isLying ? `M${scale(0)} ${top}V${bottom}` : `M${left} ${scale(0)}H${width}`} style={{ stroke: 'var(--science-mark-strong)', strokeWidth: 1.1 }} />
          </g>
        )
      })}
      {rows.map(({ row, at, name, isShort, hasName }) => hasName && (
        <text
          key={row.key}
          className={isTime ? 'science-number' : undefined}
          x={isLying ? 0 : Math.min(at, width - chartWordsWidthBlock(row.more ? `${name} ${row.more}` : name, 12.5) / 2)}
          y={isLying ? (isOver ? at - (plan.thick * plan.lanes) / 2 - 6 : at + 4.2) : bottom + (isTime ? 31 : 21)}
          textAnchor={isLying ? undefined : 'middle'}
          style={{ fontSize: isTime ? 'var(--science-small, 12.5px)' : 12.5, fill: row.isRest ? 'var(--science-quiet)' : isTime ? 'var(--science-number)' : 'var(--science-ink)' }}
        >
          {name}{row.more && <tspan dx={6} style={{ fill: 'var(--science-quiet)' }}>{row.more}</tspan>}
          {isShort && <title>{row.name}</title>}
        </text>
      ))}
      {isLying && rows.map(({ row, at }) => row.note && <text key={row.key} x={width} y={isOver ? at - (plan.thick * plan.lanes) / 2 - 6 : at + 4.2} textAnchor="end" style={{ fontSize: 12.5 }}>{row.note}</text>)}
      {isTime && !isLying && rows.map(({ row, at, hasName }) => <path key={row.key} className={`science-mark${hasName ? ' science-mark-strong' : ''}`} d={`M${at} ${bottom + 5}v${hasName ? 11 : 5}`} />)}
      {heads.map((head, at) => (isLying
        ? <text key={at} className="science-key" x={0} y={head.at}>{head.name}</text>
        : <g key={at}>
            <text className="science-key" textAnchor="middle" x={head.at} y={bottom + (isTime ? 58 : 44)}>{head.name}</text>
            <path className="science-hair" d={`M${head.from + 6} ${bottom + (isTime ? 41 : 29)}H${head.to - 6}`} style={{ stroke: 'var(--science-mark)' }} />
          </g>))}
    </>
  )
})

/** The amount at the end of the bar that is pointed at: of several beside each other, the nearest. */
function answerOf({ placed: { row, at }, on, look: { plan, layout, colors, own, say }, scales }: { placed: ScienceBarPlacedBlock; on: { x: number; y: number }; look: Look; scales: readonly ChartScaleBlock[] }): Answer | null {
  const { isLying, isOver, panels, thick, lanes } = plan
  const start = at - (thick * lanes) / 2
  const [along, over] = isLying ? [on.y + (isOver ? 9 : 0), on.x] : [on.x, on.y]
  const away = (range: readonly [number, number]) => Math.max(Math.min(...range) - over, over - Math.max(...range), 0)
  const panel = panels.reduce((best, one, place) => (away(one.range) < away(panels[best].range) ? place : best), 0)
  const ends = endsOf(row, panels[panel], layout, colors.length)
  if (ends.length === 0 || (layout === 'stack' && !scienceBarAddsUpBlock(row))) return null
  const gap = (lane: number) => Math.abs(start + (lane + 0.5) * thick - along)
  const near = ends.reduce((best, one) => (gap(one.lane) < gap(best.lane) ? one : best))
  const [low, high] = scales[panel].range
  const end = Math.max(Math.min(low, high), Math.min(Math.max(low, high), scales[panel](near.to)))
  const isPile = layout === 'stack' && panels.length === 1 && colors.length > 1
  return { panel, at: end, words: row.said ?? say(near.value), color: isPile ? undefined : own.get(row.key) ?? colors[near.series], from: start + (isLying ? (near.lane + 1) * thick : near.lane * thick) }
}

/** Bars for amounts: upright while each name fits under its bar, else lying with the names at the left, one line each. */
export function ScienceBarsPictureBlock({ width, isNarrow, props, isLog = false, onSwitch }: { width: number; isNarrow: boolean; props: Props; isLog?: boolean; /** Left out where its scale stays as it is. */ onSwitch?: () => void }) {
  const { rows, series, layout, measure, isTime = false, tall, lit = null, tip, onPick, legend = true, isSmall = false, isLying: mustLie, marks } = props
  const { hostRef, isDark: isNight } = useDarkModeClassBlock<HTMLDivElement>()
  const isDark = useScienceLookBlock() === 'night' || isNight
  const [on, setOn] = useState<{ key: string; x: number; y: number } | null>(null)
  const [own, setOwn] = useState<string | null>(null)
  const say = props.say ?? measure.format ?? usual
  const plan = useMemo(() => scienceBarsPlanBlock({ rows, series, layout, isTime, isLying: mustLie, marks, tall, isSmall, width, isNarrow, say }), [rows, series, layout, isTime, mustLie, marks, tall, isSmall, width, isNarrow, say])
  const scales = useMemo(() => {
    const ends = isLog ? scienceBarLogEndsBlock({ rows, layout }) : null
    return plan.panels.map(panel => (ends ? chartBarLogScaleBlock(ends.most, ends.least, panel.range) : chartScaleBlock(plan.domain, panel.range)))
  }, [plan, isLog, rows, layout])
  const near = own ?? lit
  const colors = useMemo(() => series.map((one, at) => chartColorBlock(one.color ?? chartPieceBlock(at, one.isQuiet), isDark)), [series, isDark])
  const rowColors = useMemo(() => new Map(rows.flatMap(row => (row.color ? [[row.key, chartColorBlock(row.color, isDark)] as const] : []))), [rows, isDark])
  const hatch = useId().replace(/:/g, '')
  const mark = marks && chartColorBlock(marks.color, isDark)
  const look = useMemo((): Look => ({ plan, layout, colors, say, own: rowColors, hatch, mark, striped: series.map(one => one.isHatched === true), faded: series.map(one => near !== null && near !== one.key) }), [plan, layout, colors, say, series, near, rowColors, hatch, mark])
  const { isLying, isOver, slot, top, length, panels } = plan
  const pointed = plan.rows.find(placed => placed.row.key === on?.key) ?? null
  const bottom = isLying ? top + length : panels[panels.length - 1].range[0]

  const moves = useScienceMovesBlock(width)
  // A share of a whole has no amount of its own on the axis, only the sum so far: there the box says it
  const answer = pointed && on && layout !== 'share' ? answerOf({ placed: pointed, on, look, scales }) : null

  // Each bar with its amount and its words: the box covers others only where it must, and never the one it tells of
  const way = useMemo(() => plan.rows.map(({ row, at }) => {
    const ends = plan.panels.flatMap((panel, own) => scienceBarPiecesBlock(row, panel.series, layout).map(piece => scales[own](piece.to)))
    const half = (plan.thick * plan.lanes) / 2 + 2
    const [least, most] = [Math.min(...ends, bottom), Math.max(...ends, isLying ? plan.left : 0)]
    return isLying ? { x0: 0, x1: row.note ? width : most + 60, y0: at - half - (isOver ? 18 : 0), y1: at + half, weight: 4 } : { x0: at - half, x1: at + half, y0: least - 18, y1: bottom, weight: 4 }
  }), [plan, scales, layout, isLying, isOver, bottom, width])

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const [x, y] = [event.clientX - box.left, event.clientY - box.top]
    const along = isLying ? y + (isOver ? 9 : 0) : x
    const found = plan.rows.find(placed => Math.abs(placed.at - along) <= slot / 2)
    setOn(found && y <= bottom + (isLying ? 0 : 40) && (isLying || x >= plan.left) ? { key: found.row.key, x, y } : null)
  }
  const step = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return setOn(null)
    if (event.key === 'Enter' && pointed) return onPick?.(pointed.row)
    const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!by) return
    event.preventDefault()
    const from = pointed ? plan.rows.indexOf(pointed) : by > 0 ? -1 : 0
    const next = plan.rows[(from + by + rows.length) % rows.length]
    setOn({ key: next.row.key, ...(isLying ? { x: plan.left + 60, y: next.at } : { x: next.at, y: top + 60 }) })
  }
  const told = pointed && (tip?.(pointed.row) ?? { title: pointed.row.name, side: pointed.row.more ?? pointed.row.group, rows: [...tipRowsOf(pointed.row, props, colors, say).map(row => (rowColors.has(pointed.row.key) && row.color ? { ...row, color: rowColors.get(pointed.row.key), value: pointed.row.said ?? row.value } : row)), ...(pointed.row.mark ? [{ key: '#mark', color: mark, name: pointed.row.mark.words, value: '' }] : [])] })

  // One amount, and its name in full beside the bar: the axis has said it all
  const isAllSaid = answer !== null && series.length === 1 && !tip && pointed !== null && pointed.hasName && !pointed.isShort && !pointed.row.more && !pointed.row.mark

  return (
    <div ref={hostRef} className="relative">
      {legend && series.length > 1 && panels.length === 1 && (
        <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-label" onPointerLeave={() => setOwn(null)}>
          {series.map((one, at) => <span key={one.key} className="flex items-center gap-1.5" onPointerEnter={() => setOwn(one.key)}><i aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: colors[at] }} />{one.name}</span>)}
        </div>
      )}
      <div className="relative">
        <svg
          width={width} height={plan.height} viewBox={`0 0 ${width} ${plan.height}`} role="group" tabIndex={0}
          aria-label={`${props.title ?? measure.name}. ${rows.length} bars; read them with the arrow keys, or as numbers.`}
          style={{ touchAction: 'pan-y', cursor: onPick && pointed ? 'pointer' : 'default' }}
          onPointerMove={point} onPointerDown={point} onPointerLeave={() => setOn(null)} onKeyDown={step} onBlur={() => setOn(null)}
          onClick={() => { if (pointed) onPick?.(pointed.row) }}
        >
          {pointed && <rect x={isLying ? -6 : pointed.at - slot / 2} y={isLying ? pointed.at - slot / 2 - (isOver ? 9 : 0) : top - 6} width={isLying ? width + 12 : slot} height={isLying ? slot : bottom - top + 6} rx={6} style={{ fill: 'color-mix(in srgb, var(--science-ink) 5%, transparent)' }} />}
          {!isLying && <Behind plan={plan} bottom={bottom} isDark={isDark} props={props} />}
          {series.some(one => one.isHatched) && <defs>{series.map((one, at) => one.isHatched && <ScienceHatchBlock key={one.key} id={`${hatch}-series-${at}`} color={colors[at]} />)}</defs>}
          {marks && isLying && <MarksWords marks={marks} plan={plan} scale={scales[0]} color={mark!} width={width} />}
          <Axes onSwitch={onSwitch} plan={plan} scales={scales} axis={layout === 'share' ? { name: 'Share', format: percent } : measure} width={width} bottom={bottom} answer={answer} isSmall={isSmall} />
          <g className={moves}><Still look={look} scales={scales} width={width} isTime={isTime} /></g>
          {answer && <ScienceBarReadBlock isLying={isLying} at={answer.at} from={answer.from} edge={isLying ? bottom : plan.left} scale={scales[answer.panel]} count={roundsOf(plan, scales[answer.panel], measure.isWhole)} words={answer.words} color={answer.color} width={width} />}
        </svg>
        {told && on && !isAllSaid && <ScienceTipBlock x={on.x} y={on.y} edge={width} way={way} never={way.filter((_, at) => plan.rows[at] === pointed)} title={told.title} side={told.side} rows={told.rows} />}
      </div>
    </div>
  )
}

/** Behind upright bars: the weeks they belong to, the one that is picked, and the days that are marked. */
const Behind = memo(function Behind({ plan, bottom, isDark, props: { picked, guides = [], spans = [] } }: { plan: ScienceBarsPlanBlock; bottom: number; isDark: boolean; props: Pick<Props, 'picked' | 'guides' | 'spans'> }) {
  const { slot, top } = plan
  const at = new Map(plan.rows.map(placed => [placed.row.key, placed.at]))
  const chosen = picked ? at.get(picked) : undefined
  // Around its bar, not over half the picture where there are few.
  const band = Math.min(slot, plan.thick * plan.lanes + 64)
  return (
    <g pointerEvents="none">
      {spans.map((span) => {
        const [from, to] = [at.get(span.from), at.get(span.to)]
        if (from === undefined || to === undefined) return null
        return (
          <g key={span.from}>
            {span.isShaded && <rect x={from - slot / 2} y={top - 6} width={to - from + slot} height={bottom - top + 6} style={{ fill: 'color-mix(in srgb, var(--science-ink) 4.5%, transparent)' }} />}
            {span.label && <text className="science-number" x={(from + to) / 2} y={top - 27} textAnchor="middle">{span.label}</text>}
          </g>
        )
      })}
      {chosen !== undefined && <rect x={chosen - band / 2} y={top - 24} width={band} height={bottom - top + 24} rx={Math.min(6, slot / 4)} style={{ fill: 'color-mix(in srgb, hsl(var(--info)) 11%, transparent)' }} />}
      {guides.map(guide => at.has(guide.row) && <path key={`${guide.row}${guide.isDashed ? '-' : ''}`} d={`M${at.get(guide.row)} ${top - 6}V${bottom}`} style={{ stroke: chartColorBlock(guide.color, isDark), strokeWidth: 1, strokeDasharray: guide.isDashed ? '3 3' : undefined }} />)}
    </g>
  )
})

/** Over the first mark, its words, with a thread down to it, as far as the row's own words. */
function MarksWords({ marks, plan, scale, color, width }: { marks: NonNullable<Props['marks']>; plan: ScienceBarsPlanBlock; scale: ChartScaleBlock; color: string; width: number }) {
  const first = plan.rows.find(({ row }) => row.mark)
  if (!first) return null
  const x = scale(first.row.mark!.value)
  const isOneLine = scienceMarkWordsFitBlock(marks, width)
  const under = isOneLine ? undefined : marks.more!.replace(/^[,;]\s*/, '')
  const start = Math.max(0, Math.min(x - 1, width - (under ? Math.max(chartWordsWidthBlock(marks.words, 12.5), chartWordsWidthBlock(under, 12.5)) : chartWordsWidthBlock(`${marks.words}${marks.more ?? ''}`, 12.5))))
  return (
    <g pointerEvents="none">
      <text className="science-name" x={start} y={12}>{marks.words}{isOneLine && marks.more && <tspan>{marks.more}</tspan>}</text>
      {under && <text x={start} y={28} style={{ fontSize: 12 }}>{under}</text>}
      <path d={`M${x} ${under ? 34 : 18}V${first.at - (plan.thick * plan.lanes) / 2 - (plan.isOver ? 22 : 6)}`} style={{ stroke: color, strokeWidth: 1.25, strokeDasharray: '2 3' }} />
    </g>
  )
}

/** What one bar is made of, the last piece of the pile first, as it is seen. */
function tipRowsOf(row: ScienceBarRowBlock, { series, measure, layout }: Props, colors: readonly string[], say: (value: number) => string): ScienceTipRowBlock[] {
  const total = scienceBarTotalBlock(row)
  const whole = row.values.reduce((all: number, value) => all + Math.abs(value ?? 0), 0)
  if (series.length === 1) return [{ key: 'one', color: colors[0], name: measure.name, value: total === null ? '–' : say(total) }]
  const parts = series.flatMap((one, at): ScienceTipRowBlock[] => { const value = row.values[at]; return value ? [{ key: one.key, color: colors[at], name: one.name, value: say(value), more: layout === 'share' && whole ? percent(Math.abs(value) / whole) : undefined }] : [] })
  return [...(layout === 'side' ? parts : parts.reverse()), ...(row.total === null ? [] : [{ key: '#total', name: 'Total', value: total === null ? '–' : say(total), on: true }])]
}
