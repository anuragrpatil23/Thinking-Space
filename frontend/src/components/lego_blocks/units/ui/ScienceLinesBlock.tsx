import { useCallback, useId, useMemo } from 'react'
import { useSciencePointerBlock } from '@/components/lego_blocks/hooks/units/useSciencePointerBlock'
import { useSlidingScalesBlock } from '@/components/lego_blocks/hooks/units/useSlidingScalesBlock'
import { ScienceAxisXBlock, ScienceAxisYBlock, scienceNumberBlock } from '@/components/lego_blocks/units/ui/ScienceAxesBlock'
import { scienceNameColumnsBlock, ScienceLineNamesBlock, ScienceLinesPointedBlock, ScienceLinesTipBlock, ScienceStillLinesBlock, ScienceStretchBlock, type ScienceLinesPlotBlock, type ScienceLinesShowBlock } from '@/components/lego_blocks/units/ui/ScienceLinesPartsBlock'
import type { ScienceLinesBlock as Props } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartScaleBlock } from '@/services/lego_blocks/units/chartScaleBlock'
import { scienceDecimalsBlock, scienceLineHuesBlock, type ScienceDrawnLineBlock } from '@/services/lego_blocks/units/scienceReadBlock'

export interface ScienceLinesStateBlock {
  show: ScienceLinesShowBlock
  smooth: number
  isDifference: boolean
  xLog: boolean
  yLog: boolean
  /** The stretch that is zoomed into. */
  view: readonly [number, number] | null
}
interface PictureProps {
  width: number
  isNarrow: boolean
  props: Props
  drawn: readonly ScienceDrawnLineBlock[]
  places: readonly number[]
  state: ScienceLinesStateBlock
  change: (patch: Partial<ScienceLinesStateBlock>) => void
}

/** The amounts' ends with a little air, or as asked. */
function ends(values: number[], range?: readonly [number, number]): [number, number] {
  if (range) return [range[0], range[1]]
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const air = (high - low || Math.abs(high) || 1) * 0.05
  return [low - air, high + air]
}

/** The whole of the bottom axis: from zero where the first place is close to it. */
export function scienceWholeXBlock(places: readonly number[], isLog: boolean, range?: readonly [number, number]): [number, number] {
  if (range) return [range[0], range[1]]
  const [low, high] = [places[0], places[places.length - 1]]
  return !isLog && low > 0 && low < high * 0.1 ? [0, high] : low === high ? [low - 1, high + 1] : [low, high]
}

/** Where everything stands and how it is written: the scales over what is in view. */
function usePlot({ width, isNarrow, props, drawn, places, state }: PictureProps) {
  const { x: xAxis, y: yAxis, lines, levels } = props
  const { show, isDifference, xLog, view } = state
  const canLogY = useMemo(() => !isDifference && !yAxis.range && drawn.every(one => one.amounts.every(amount => !amount || amount.low > 0)), [isDifference, yAxis.range, drawn])
  const yLog = state.yLog && canLogY
  const hues = useMemo(() => scienceLineHuesBlock(lines), [lines])
  const shown = useMemo(() => drawn.map((_, at) => at).filter(at => !(isDifference && lines[at].isBaseline)), [drawn, isDifference, lines])
  const [left, top] = [48, 46]
  const right = width - (isNarrow ? 2 : Math.min(230, 118 + Math.max(...lines.map(line => line.name.length)) * 7.4))
  const bottom = top + (isNarrow ? 278 : 366)
  const whole = useMemo(() => scienceWholeXBlock(places, xLog, xAxis.range), [places, xLog, xAxis.range])
  const xEnds = view ?? whole
  const [from, to] = useMemo(() => {
    const inView = places.map((_, at) => at).filter(at => places[at] >= xEnds[0] && places[at] <= xEnds[1])
    return inView.length ? [inView[0], inView[inView.length - 1]] : [0, places.length - 1]
  }, [places, xEnds])
  const yEnds = useMemo((): [number, number] => {
    const seen = shown.flatMap(at => drawn[at].amounts.slice(from, to + 1).flatMap((amount, place) => (!amount ? [] : show === 'runs' && drawn[at].runs ? drawn[at].runs!.map(run => run[from + place]).filter(Number.isFinite) : [amount.low, amount.high])))
    const all = [...seen, ...(isDifference ? [0] : (levels ?? []).map(level => level.value))]
    const found = ends(all.length ? all : [0, 1], isDifference ? undefined : yAxis.range)
    return yLog && found[0] <= 0 ? [Math.min(...all) * 0.9, found[1]] : found
  }, [shown, drawn, from, to, show, isDifference, levels, yAxis.range, yLog])
  // A pinch moves by itself: only the ends of a stretch that was asked for in one go slide.
  const scales = useMemo(() => ({ x: chartScaleBlock(xEnds, [left + 12, right - 12], xLog), y: chartScaleBlock(yEnds, [bottom - 12, top], yLog) }), [xEnds, yEnds, left, right, top, bottom, xLog, yLog])
  const { x, y } = useSlidingScalesBlock(scales, `${xLog}|${yLog}|${isDifference}|${view ? 'part' : 'whole'}`)
  const decimals = useMemo(() => scienceDecimalsBlock(drawn.flatMap(one => one.raw)), [drawn])
  const say = useCallback((value: number) => {
    const words = yAxis.format?.(Math.abs(value)) ?? scienceNumberBlock(Math.abs(value), decimals)
    return `${value < 0 ? '−' : isDifference && value > 0 ? '+' : ''}${words}`
  }, [yAxis, decimals, isDifference])
  const sayX = useCallback((value: number) => xAxis.places?.find(one => one.at === value)?.label ?? xAxis.format?.(value) ?? value.toLocaleString('en-US', { maximumSignificantDigits: 6 }), [xAxis])
  const plot = useMemo((): ScienceLinesPlotBlock => ({ lines, drawn, hues, shown, places, from, to, x, y, left, right, top, bottom, isDifference, say, sayX }), [lines, drawn, hues, shown, places, from, to, x, y, left, right, top, bottom, isDifference, say, sayX])
  return { plot, whole, xEnds, yLog, canLogY }
}

/** Lines over something that goes on: its picture, and what the pointer, the keys and a drag do on it. */
export function ScienceLinesPictureBlock(own: PictureProps) {
  const { width, isNarrow, props, drawn, places, state, change } = own
  const { x: xAxis, y: yAxis, lines, levels } = props
  const { isDifference, xLog, view } = state
  const { plot, whole, xEnds, yLog, canLogY } = usePlot(own)
  const { shown, x, y, left, right, top, bottom, sayX } = plot
  const clip = useId()
  const { focus, setFocus, now, clearNow, part, clearPart, stretch, on } = useSciencePointerBlock({
    x, area: plot, places, from: plot.from, to: plot.to, lines: shown, sees: 26, whole, ends: xEnds, view, onView: next => change({ view: next }), canZoom: !xAxis.places,
    heightOf: (line, at) => { const amount = drawn[line].amounts[at]; return amount ? y(amount.value) : null },
    onPress: (at, line) => { const point = line === null ? null : drawn[line].points[at]; if (point) props.onPick?.(lines[line!], point) },
  })
  const under = bottom + 72 + (xAxis.places?.some(place => place.under) ? 15 : 0)
  const readY = now && now.line !== null ? drawn[now.line].amounts[now.at] : null
  const height = isNarrow ? under + Math.ceil(shown.length / scienceNameColumnsBlock(width, lines)) * 26 - 6 : under - 14
  const place = { left, right, top: top - 14, bottom }
  const canLogX = !xAxis.places && !xAxis.range && places[0] > 0 && places[places.length - 1] / places[0] >= 5
  return (
    <>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="group"
        tabIndex={0}
        aria-label={`${props.title ?? yAxis.name}. ${yAxis.name} over ${xAxis.name}: ${lines.map(one => one.name).join(', ')}. The arrow keys read it.`}
        style={{ touchAction: 'pan-y' }}
        {...on}
      >
        <defs><clipPath id={clip}><rect className="science-open" x={left} y={top - 14} width={Math.max(0, right - left)} height={bottom - top + 14} /></clipPath></defs>
        <ScienceAxisXBlock scale={x} axis={xAxis} place={place} isLog={xLog} read={now && !xAxis.places ? [x(places[now.at])] : undefined} onSwitch={canLogX ? () => { clearNow(); change({ xLog: !xLog, view: null }) } : undefined} />
        <ScienceAxisYBlock isNameHidden={part !== null} scale={y} axis={isDifference ? { ...yAxis, name: `${yAxis.name} minus ${lines.find(one => one.isBaseline)?.name}` } : yAxis} place={place} isLog={yLog} read={readY ? [y(readY.value)] : undefined} onSwitch={canLogY ? () => { clearNow(); change({ yLog: !yLog }) } : undefined} />
        {part && <rect x={x(part[0])} y={top - 14} width={Math.max(1, x(part[1]) - x(part[0]))} height={bottom - top + 14} style={{ fill: 'hsl(var(--info))', opacity: 0.12, pointerEvents: 'none' }} />}
        <ScienceStillLinesBlock plot={plot} clip={clip} show={state.show} isSmooth={state.smooth > 0} focus={focus} near={now?.line ?? null} levels={levels} />
        <ScienceLineNamesBlock plot={plot} width={width} under={under} isNarrow={isNarrow} stretch={stretch} focus={focus} onFocus={setFocus} />
        {now && <ScienceLinesPointedBlock plot={plot} now={now} hasPlaces={Boolean(xAxis.places)} />}
      </svg>
      {now && <ScienceLinesTipBlock plot={plot} now={now} width={width} isNarrow={isNarrow} axis={xAxis} />}
      {part && <ScienceStretchBlock words={`${sayX(part[0])} to ${sayX(part[1])}`} said="the change is beside each name" onZoom={xAxis.places ? undefined : () => { change({ view: part }); clearPart() }} />}
    </>
  )
}

/** Whether a line is worth smoothing: many points in a row. */
export const scienceIsLongBlock = (places: readonly number[]): boolean => places.length >= 30
