import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useScienceLookBlock } from '@/components/lego_blocks/hooks/units/useScienceLookBlock'
import { useSciencePointerBlock } from '@/components/lego_blocks/hooks/units/useSciencePointerBlock'
import { useScienceTogetherBlock } from '@/components/lego_blocks/hooks/units/useScienceTogetherBlock'
import { useSlidingScalesBlock } from '@/components/lego_blocks/hooks/units/useSlidingScalesBlock'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { ScienceAxisXBlock, ScienceAxisYBlock, ScienceDotMarkBlock, scienceNumberBlock, SciencePillBlock, sciencePillWidthBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { ScienceTipBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import { ScienceStretchBlock } from '@/components/lego_blocks/units/ui/ScienceLinesPartsBlock'
import { SciencePointedBlock } from '@/components/lego_blocks/units/ui/SciencePointedBlock'
import { ScienceTimeBehindBlock, scienceTimeCanLogBlock, ScienceTimeFrontBlock, scienceTimeLinesUpBlock, scienceTimeRangeBlock, useScienceTimeWordsBlock, type ScienceTimePlotBlock } from '@/components/lego_blocks/units/ui/ScienceTimeBlock'
import type { ScienceTimeBlock as Props, ScienceTimeLineBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartColorBlock, chartPieceLineBlock } from '@/services/lego_blocks/units/chartPaletteBlock'
import { chartScaleBlock, type ChartRulerMarkBlock, type ChartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { SCIENCE_TIME_NARROW_BLOCK, scienceChangeWordsBlock, scienceNearestTimeBlock, scienceTimeDayBlock, scienceTimeEdgeWidthBlock, scienceTimeRulerBlock, scienceTimesBlock, scienceTimeSpanBlock, scienceTimeStretchBlock, scienceTimeValueBlock, scienceTimeWordsBlock } from '@/services/lego_blocks/units/scienceTimeReadBlock'

/** The same nothing each time, so that what is worked out once stays. */
const NONE: readonly never[] = []
const usual = (value: number) => scienceNumberBlock(value, Number.isInteger(value) ? 0 : 2)
type Ends = readonly [number, number]

/** The height the page leaves, where the picture is to fill it. */
function useTall(tall: Props['tall']): { ref: React.RefObject<HTMLDivElement>; height: number } {
  const ref = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(300)
  const fills = tall === 'fill'
  useLayoutEffect(() => {
    const element = ref.current
    if (!fills || !element) return
    const measure = () => { if (element.clientHeight > 0) setOwn(element.clientHeight) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [fills])
  return { ref, height: tall === 'fill' ? Math.max(220, own) : tall ?? 380 }
}

/** What the axis below says: the page's own amounts, or the days, with the small marks between them. */
function useBottom(own: Props['x'], x: ChartScaleBlock) {
  return useMemo(() => {
    const [[from, to], [left, right]] = [x.domain, x.range]
    if (own) return { axis: own, ruler: own.places?.map((one): ChartRulerMarkBlock => ({ at: x(one.at), size: 3 })) }
    return { axis: { name: '', places: scienceTimeWordsBlock(from, to, right - left + 4) }, ruler: scienceTimeRulerBlock(from, to, right - left + 4).map((mark): ChartRulerMarkBlock => ({ at: x(mark.at), size: mark.size })) }
  }, [own, x])
}

/** What the amounts at the side need: room for the widest that can be read there. */
function roomAtSide(lines: readonly ScienceTimeLineBlock[], [low, high]: readonly [number, number], say: (value: number) => string): number {
  const values = lines.flatMap(({ points }) => { const every = Math.max(1, Math.floor(points.length / 40)); return points.filter((point, at) => point.value !== null && at % every === 0).map(point => point.value!) })
  return Math.max(48, ...[low, high, ...values].map(value => sciencePillWidthBlock(say(value)) + 14))
}

/** Where everything stands: over the whole, or over the stretch that is zoomed into, sliding from the one to the other. */
function useTimePlot({ width, height, props, isLog: wantsLog, view, jumps }: { width: number; height: number; props: Props; isLog: boolean; view: Ends | null; jumps: number }) {
  const { lines, y: yAxis, edge = NONE, strip } = props
  const { hostRef, isDark: isNight } = useDarkModeClassBlock<HTMLDivElement>()
  const isDark = useScienceLookBlock() === 'night' || isNight
  const id = useId().replace(/:/g, '')
  const times = useMemo(() => scienceTimesBlock(lines), [lines])
  const whole = useMemo((): Ends => {
    const ends = [...(times.length ? [times[0], times[times.length - 1]] : []), ...(props.pieces ?? []).flatMap(piece => [piece.from, piece.to])]
    return [props.from ?? Math.min(...ends), props.to ?? Math.max(...ends)]
  }, [times, props.pieces, props.from, props.to])
  // Another range of the page's is another whole: what was zoomed into is gone.
  // Charts read together show one stretch, also one that ended before it.
  const ends = view && (props.together || (view[0] >= whole[0] && view[1] <= whole[1])) ? view : whole
  const canLog = useMemo(() => scienceTimeCanLogBlock(props), [props])
  const isLog = wantsLog && canLog
  const say = props.say ?? yAxis.format ?? usual
  const [low, high] = useMemo(() => scienceTimeRangeBlock(props, ends[0], ends[1], isLog, ends !== whole), [props, ends, whole, isLog])
  const [least, most] = useMemo(() => scienceTimeRangeBlock(props, whole[0], whole[1], isLog, false), [props, whole, isLog])
  // The room at the side is the whole's: it stays where it is while one zooms.
  const side = useMemo(() => roomAtSide(lines, [least, most], say), [lines, least, most, say])
  const hasTop = Boolean(props.pieces?.some(piece => piece.title))
  const fixed = useMemo(() => {
    const [left, right, top] = [side, width - Math.max(8, scienceTimeEdgeWidthBlock(width < SCIENCE_TIME_NARROW_BLOCK ? edge.filter(one => one.isBadge).map(one => ({ ...one, note: undefined })) : edge)), (yAxis.isInTitle ? 26 : 44) + (props.today ? 6 : 0) + (hasTop ? 8 : 0)]
    const bottom = height - (props.x ? 64 : 50) - (strip ? 48 : 0)
    return { left, right, top, bottom, width, id, paint: (color: Parameters<typeof chartColorBlock>[0]) => chartColorBlock(color, isDark) }
  }, [width, height, side, edge, strip, yAxis.isInTitle, isDark, id, props.today, hasTop, props.x])
  const to = useMemo(() => ({ x: chartScaleBlock(ends, [fixed.left + 2, fixed.right - 2]), y: chartScaleBlock([low, high], [fixed.bottom, fixed.top], isLog) }), [ends, low, high, isLog, fixed])
  // A pinch moves by itself, and today's price a little: another range, measure or scale slides, and a zoom asked for in one go.
  const { x, y } = useSlidingScalesBlock(to, `${(props.x ? whole : whole.map(at => Math.round(at / SOME))).join('|')}|${yAxis.name}|${isLog}|${jumps}`)
  const plot = useMemo((): ScienceTimePlotBlock => ({ ...fixed, x, y }), [fixed, x, y])
  /** Where it will stand: words are placed once, not on the way. */
  const settled = useMemo((): ScienceTimePlotBlock => ({ ...fixed, ...to }), [fixed, to])
  const colors = useMemo(() => lines.map((line, at) => chartColorBlock(line.color ?? chartPieceLineBlock(at), isDark)), [lines, isDark])
  const [first, last] = useMemo(() => {
    const inView = times.map((_, at) => at).filter(at => times[at] >= ends[0] && times[at] <= ends[1])
    return inView.length ? [inView[0], inView[inView.length - 1]] : [0, -1]
  }, [times, ends])
  return { hostRef, plot, settled, colors, times, first, last, whole, ends, canLog, isLog, say, hasTop }
}
/** Less than this at either end is the same range, a day further on: three days. */
const SOME = 3 * 86_400_000

/** The stretch that was dragged: its days on the axis, and a ring on each line where it begins and ends. */
function Stretch({ part: [from, to], plot: { x, y, top, bottom, width }, changes, sayAt }: { part: Ends; plot: ScienceTimePlotBlock; changes: readonly Change[]; sayAt: (at: number) => string }) {
  const [a, b] = [x(from), x(to)]
  const hasBoth = b - a > (sciencePillWidthBlock(sayAt(from)) + sciencePillWidthBlock(sayAt(to))) / 2 + 6
  return (
    <g pointerEvents="none">
      <rect x={a} y={top - 12} width={Math.max(1, b - a)} height={bottom - top + 12} style={{ fill: 'hsl(var(--info))', opacity: 0.12 }} />
      {changes.map(one => (
        <g key={one.key}>
          <path d={`M${x(one.from.at)} ${y(one.from.value)}L${x(one.to.at)} ${y(one.to.value)}`} style={{ stroke: one.color, strokeWidth: 1.2, strokeDasharray: '3 4', opacity: 0.7 }} />
          {[one.from, one.to].map(end => <ScienceDotMarkBlock key={end.at} x={x(end.at)} y={y(end.value)} color={one.color} />)}
        </g>
      ))}
      <SciencePillBlock x={a} y={bottom + 27} words={sayAt(from)} width={width} />
      {hasBoth && <SciencePillBlock x={b} y={bottom + 27} words={sayAt(to)} width={width} />}
    </g>
  )
}

interface Change { key: string; name: string; color: string; from: { at: number; value: number }; to: { at: number; value: number } }

/** How much each line changed over the stretch, in words. */
function ChangeWords({ changes, say }: { changes: readonly Change[]; say: (value: number) => string }) {
  return changes.slice(0, 4).map((one) => {
    const { much, share } = scienceChangeWordsBlock(one.from.value, one.to.value, say)
    return (
      <span key={one.key} className="ml-3 whitespace-nowrap">
        {changes.length > 1 && <><i aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: one.color }} />{one.name}{' '}</>}
        <b className="font-semibold text-popover-foreground">{share ?? much}</b>{share && <> {much}</>}
      </span>
    )
  })
}

/** Lines over days, each day as it was, with what stands behind them and beside them. */
export function ScienceTimePictureBlock({ width, props }: { width: number; props: Props }) {
  const { lines, y: yAxis, strip, tip } = props
  const { ref, height } = useTall(props.tall)
  const [isLogAsked, setIsLogAsked] = useState(Boolean(yAxis.log))
  const { together } = props
  const shared = useScienceTogetherBlock(together)
  const [ownView, setOwnView] = useState<Ends | null>(null)
  const view = together ? shared.view : ownView
  const setView = together ? together.zoom : setOwnView
  const [jumps, setJumps] = useState(0)
  const [item, setItem] = useState<string | null>(null)
  const { hostRef, plot, settled, colors, times, first, last, whole, ends, canLog, isLog, say, hasTop } = useTimePlot({ width, height, props, isLog: isLogAsked, view, jumps })
  const { x, y, left, right, top, bottom } = plot
  const words = useScienceTimeWordsBlock(props, settled)
  const below = useBottom(props.x, x)
  const sayAt = props.x ? props.x.format ?? usual : scienceTimeDayBlock
  const canZoom = !props.x?.places
  const isPart = ends !== whole
  const jumpTo = (next: Ends | null) => { setView(next); setJumps(now => now + 1) }

  const { now, clearNow, part, clearPart, on: listens } = useSciencePointerBlock({
    x, area: plot, places: times, from: first, to: last, lines: lines.flatMap((line, at) => (line.isBehind ? [] : [at])), whole, ends, view: isPart ? ends : null, canZoom,
    // A pinch follows the fingers; a way back in one go slides.
    onView: next => (next ? setView(next) : jumpTo(null)),
    heightOf: (line, at) => { const value = scienceTimeValueBlock(lines[line], times[at]); return value === null ? null : y(value) },
    onPress: at => props.onPick?.(times[at]),
  })
  const own = now ? times[now.at] : null
  const pointerId = plot.id
  useEffect(() => { together?.point(pointerId, own) }, [together, pointerId, own])
  useEffect(() => () => together?.point(pointerId, null), [together, pointerId])
  /** Pointed at in another chart: the nearest place here, unless this one had not begun or was over. */
  const isFollowing = own === null && shared.at !== null && last >= first && shared.at >= times[first] && shared.at <= times[last]
  const on = isFollowing ? times[scienceNearestTimeBlock(times, shared.at!)] : own
  const read = on === null ? [] : lines.flatMap((line, at) => { const value = line.isBehind ? null : scienceTimeValueBlock(line, on); return value === null ? [] : [{ key: line.key, line: at, name: line.name, color: colors[at], y: y(value), words: say(value) }] })
  /** The line the axis at the side reads: the nearest one. */
  const near = now && now.line !== null ? read.findIndex(one => one.line === now.line) : -1
  const nearest = near < 0 ? null : read[near]
  const changes = useMemo(() => (!part ? [] : lines.flatMap((line, at): Change[] => {
    // A level says nothing here: it does not change.
    const found = line.points.length > 2 && !line.isBehind ? scienceTimeStretchBlock(line, part[0], part[1]) : null
    return found ? [{ key: line.key, name: line.name, color: colors[at], ...found }] : []
  })), [part, lines, colors])
  const held = strip?.items.find(one => one.key === item)
  /** Several lines that go on: a level has only its two ends, and says itself. */
  const isMany = lines.filter(line => line.points.length > 2 && !line.isBehind).length > 1
  const told = on === null ? null : tip?.(on)
  const place = { left, right, top: top - 12, bottom }
  const box = (words: ReactNode) => <div className="text-popover-foreground">{words}</div>
  const count = scienceTimeLinesUpBlock(top, bottom)

  return (
    <div ref={hostRef} className={props.tall === 'fill' ? 'absolute inset-0' : 'relative'}>
      <div ref={ref} className="relative h-full">
        <svg
          width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" tabIndex={0}
          aria-label={`${props.title ?? yAxis.name}: ${lines.map(line => line.name).join(', ')}. ${last >= first ? `${sayAt(times[first])} to ${sayAt(times[last])}. ` : ''}The arrow keys read it, with Shift in larger steps.`}
          style={{ touchAction: 'pan-y' }}
          {...listens}
        >
          <ScienceTimeBehindBlock props={props} plot={plot} />
          <ScienceAxisXBlock scale={x} axis={below.axis} ruler={below.ruler} place={place} isLog={false} read={on !== null ? [x(on)] : part ? part.map(at => x(at)) : undefined} readRoom={on === null && !part ? undefined : sciencePillWidthBlock(sayAt(on ?? part![0])) / 2 + 4} />
          <ScienceAxisYBlock scale={y} axis={yAxis} place={place} nameAt={yAxis.isInTitle ? null : 12} isNameHidden={part !== null} count={count} isLog={isLog} read={nearest ? [nearest.y] : undefined} onSwitch={canLog ? () => { clearNow(); setIsLogAsked(was => !was) } : undefined} />
          <ScienceTimeFrontBlock props={props} plot={plot} words={words} colors={colors} near={isMany && nearest ? nearest.line : null} isPart={isPart} stripAt={height - 34} onItem={setItem} />
          {part && <Stretch part={part} plot={plot} changes={changes} sayAt={sayAt} />}
          {on !== null && <SciencePointedBlock at={x(on)} dots={read} near={near < 0 ? null : near} xAxis={{ scale: x, marks: below.ruler }} yAxis={{ scale: y, count }} place={place} words={sayAt(on)} width={width} />}
        </svg>
        {on !== null && !isFollowing && !part && !held && (told || !tip) && (tip || isMany) && (
          <ScienceTipBlock
            x={x(on)} y={nearest?.y ?? top + 40} edge={right} floor={bottom} roof={top - (props.today || hasTop ? 32 : 16)} spans={width < SCIENCE_TIME_NARROW_BLOCK} way={words.covered}
            never={nearest ? [{ x0: 0, x1: left - 13, y0: nearest.y - 10, y1: nearest.y + 10 }, ...read.map(one => ({ x0: x(on) - 6, x1: x(on) + 6, y0: one.y - 6, y1: one.y + 6 }))] : undefined}
            title={told ? box(told) : sayAt(on)} rows={told ? [] : read.map(one => ({ key: one.key, name: one.name, color: one.color, value: one.words, on: one === nearest }))}
          />
        )}
        {held && <ScienceTipBlock x={x(held.at)} y={height - 44} edge={width} title={box(held.tip ?? held.name)} rows={[]} />}
        {part && <ScienceStretchBlock words={props.x ? `${sayAt(part[0])} to ${sayAt(part[1])}` : scienceTimeSpanBlock(part[0], part[1])} said={<ChangeWords changes={changes} say={say} />} onZoom={canZoom ? () => { jumpTo(part); clearPart() } : undefined} />}
        {isPart && !part && <Button type="button" size="sm" variant="outline" className="absolute top-0" style={{ right: width - right }} onClick={() => jumpTo(null)}>Show all</Button>}
      </div>
    </div>
  )
}
