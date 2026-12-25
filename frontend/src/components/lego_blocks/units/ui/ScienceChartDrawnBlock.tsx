import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { InputBlock } from '@/components/lego_blocks/units/ui/ControlsBlock'
import ContextMenuBlock from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { ScienceComparePictureBlock, scienceCompareWordsBlock, type ScienceCompareStateBlock } from '@/components/lego_blocks/units/ui/ScienceCompareBlock'
import { ScienceChoiceBlock, ScienceFrameBlock } from '@/components/lego_blocks/units/ui/ScienceFrameBlock'
import { ScienceLinesPictureBlock, scienceIsLongBlock, type ScienceLinesStateBlock } from '@/components/lego_blocks/units/ui/ScienceLinesBlock'
import type { ScienceLinesShowBlock } from '@/components/lego_blocks/units/ui/ScienceLinesPartsBlock'
import { scienceGroupsBlock, ScienceRelationPictureBlock, type ScienceFitBlock, type ScienceRelationStateBlock } from '@/components/lego_blocks/units/ui/ScienceRelationBlock'
import { ScienceManyPictureBlock } from '@/components/lego_blocks/units/ui/ScienceManyBlock'
import { ScienceSpreadPictureBlock, type ScienceSpreadStateBlock } from '@/components/lego_blocks/units/ui/ScienceSpreadBlock'
import { SciencePartsPictureBlock } from '@/components/lego_blocks/units/ui/SciencePartsBlock'
import { ScienceBarsPictureBlock } from '@/components/lego_blocks/units/ui/ScienceBarsBlock'
import { ScienceTimePictureBlock } from '@/components/lego_blocks/units/ui/ScienceTimePictureBlock'
import { scienceTimeDayBlock, scienceTimesBlock, scienceTimeValueBlock } from '@/services/lego_blocks/units/scienceTimeReadBlock'
import type { ScienceTimeBlock, ScienceBarsBlock, ScienceChartPropsBlock, ScienceCompareBlock, ScienceLinesBlock, ScienceManyBlock, SciencePartsBlock, ScienceRelationBlock, ScienceSpreadBlock } from '@/components/lego_blocks/units/ui/scienceChartTypesBlock'
import { chartQuantileBlock } from '@/services/lego_blocks/units/chartStatsBlock'
import { scienceBarLogEndsBlock, scienceBarTotalBlock, scienceBarsWantLogBlock } from '@/services/lego_blocks/units/scienceBarsReadBlock'
import { scienceAmountBlock, scienceCanDifferBlock, scienceComparedBlock, scienceDrawnLinesBlock, sciencePlacesBlock } from '@/services/lego_blocks/units/scienceReadBlock'
import { SCIENCE_FEW_BLOCK, scienceReadWholesBlock, scienceSharesBlock } from '@/services/lego_blocks/units/sciencePartsReadBlock'

// The eight kinds of ScienceChartBlock, each with its choices, what its marks
// mean in words, and its numbers. Loaded when one is first shown.

const SHOWS: Array<{ key: ScienceLinesShowBlock; label: string }> = [{ key: 'band', label: 'Band' }, { key: 'runs', label: 'Every run' }, { key: 'line', label: 'Line only' }]

function Lines({ back, ...props }: ScienceLinesBlock & { back?: { label: string; onClick: () => void } }) {
  const { lines, runWord = 'runs', x: xAxis, y: yAxis } = props
  const [state, setState] = useState<ScienceLinesStateBlock>({ show: 'band', smooth: 0, isDifference: false, xLog: Boolean(xAxis.log), yLog: Boolean(yAxis.log), view: null })
  const change = (patch: Partial<ScienceLinesStateBlock>) => setState(now => ({ ...now, ...patch }))
  const places = useMemo(() => sciencePlacesBlock(lines), [lines])
  const canDiffer = useMemo(() => scienceCanDifferBlock(lines), [lines])
  const isDifference = canDiffer && state.isDifference
  const drawn = useMemo(() => scienceDrawnLinesBlock(lines, places, state.smooth, isDifference), [lines, places, state.smooth, isDifference])
  const base = lines.find(line => line.isBaseline)?.name
  const count = lines[0]?.points[0]?.runs?.length ?? 0
  const hasRuns = drawn.some(one => one.runs)
  const hasBand = drawn.some(one => one.amounts.some(amount => amount && amount.high > amount.low))
  const isLong = scienceIsLongBlock(places)
  const note = [
    count > 1 ? `Line: mean of ${count} ${runWord}.` : '',
    hasBand && state.show === 'band' ? `Band: 95% interval${count > 1 ? ' of the mean' : ''}.` : state.show === 'runs' && hasRuns ? `Thin lines: the ${runWord}.` : hasBand ? 'The ± is the 95% interval.' : '',
    isDifference ? `Differences are taken ${runWord.replace(/s$/, '')} by ${runWord.replace(/s$/, '')}.` : '',
    state.smooth > 0 ? 'Smoothed over the neighbours on both sides, so it does not lag; the thin line is before it.' : '',
    drawn.some(one => one.points.some(point => point?.apart)) ? 'Rings stand apart and are not joined to the line.' : '',
  ].filter(Boolean).join(' ')
  const options = (back || hasBand || isLong || canDiffer || state.view) && (
    <>
      {back && <ScienceChoiceBlock onClick={back.onClick}>‹ {back.label}</ScienceChoiceBlock>}
      {hasBand && SHOWS.filter(one => one.key !== 'runs' || hasRuns).map(one => <ScienceChoiceBlock key={one.key} on={state.show === one.key} onClick={() => change({ show: one.key })}>{one.label}</ScienceChoiceBlock>)}
      {isLong && (
        <label className="flex shrink-0 items-center gap-2 px-2.5 text-body">
          Smooth
          <InputBlock type="range" min={0} max={10} value={state.smooth} onChange={event => change({ smooth: Number(event.target.value) })} className="w-24" style={{ '--range-fill': `${state.smooth * 10}%` } as CSSProperties} />
        </label>
      )}
      {canDiffer && <ScienceChoiceBlock on={isDifference} onClick={() => change({ isDifference: !isDifference })}>Difference from {base}</ScienceChoiceBlock>}
      {state.view && <ScienceChoiceBlock onClick={() => change({ view: null })}>Show all</ScienceChoiceBlock>}
    </>
  )
  const numbers = () => ({
    headings: [xAxis.unit ? `${xAxis.name} (${xAxis.unit})` : xAxis.name, ...lines.flatMap(line => (hasBand ? [line.name, `${line.name} low`, `${line.name} high`] : [line.name]))],
    rows: places.map((at, place) => [xAxis.places?.find(one => one.at === at)?.label ?? at, ...drawn.flatMap(({ amounts }) => { const own = amounts[place]; return (hasBand ? [own?.value, own?.low, own?.high] : [own?.value]).map(value => (value === undefined ? null : Number(value.toPrecision(5)))) })]),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{note}{note && props.note ? ' ' : ''}{props.note}</>} options={options || undefined} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className}>
      {(width, isNarrow) => (places.length === 0 ? <Nothing /> : <ScienceLinesPictureBlock width={width} isNarrow={isNarrow} props={props} drawn={drawn} places={places} state={{ ...state, isDifference, xLog: state.xLog && places[0] > 0 }} change={change} />)}
    </ScienceFrameBlock>
  )
}

const Nothing = () => <p className="py-16 text-center text-body text-muted-foreground">Nothing to chart yet</p>

function Compare(props: ScienceCompareBlock) {
  const { rows, isPaired = false, runWord = 'runs', measure } = props
  const [state, setState] = useState<ScienceCompareStateBlock>({ base: rows.find(row => row.isBaseline)?.name ?? null, isDifference: false, sort: 'given' })
  const change = (patch: Partial<ScienceCompareStateBlock>) => setState(now => ({ ...now, ...patch }))
  const compared = useMemo(() => scienceComparedBlock(rows, state.base, isPaired), [rows, state.base, isPaired])
  const words = scienceCompareWordsBlock(props, compared.map(one => one.amount))
  const [isPicking, setIsPicking] = useState(false)
  const picker = useRef<HTMLElement>(null)
  const names = [...new Set(rows.map(row => row.name))]
  const differences = compared.filter(one => one.difference).length
  const count = rows[0]?.runs?.length ?? 0
  const hasInterval = compared.some(one => one.amount && one.amount.high > one.amount.low)
  const isDifference = state.isDifference && differences > 0
  const note = [
    count > 1 ? `Dot: mean of ${count} ${runWord}, on its 95% interval; the thick part is the 50% one.` : hasInterval ? 'Dot: the amount, on its 95% interval; the thick part is the 50% one.' : '',
    differences > 0 ? `In colour: higher or lower than ${state.base}, because the 95% interval of the difference${count > 1 && isPaired ? `, taken ${runWord.replace(/s$/, '')} by ${runWord.replace(/s$/, '')},` : ''} leaves out zero. Grey and hollow: cannot tell.${differences > 1 ? ` ${differences} comparisons, without a correction.` : ''}` : '',
  ].filter(Boolean).join(' ')
  const options = names.length > 1 && (
    <>
      <span ref={picker as React.RefObject<HTMLSpanElement>}><ScienceChoiceBlock menu onClick={() => setIsPicking(now => !now)}>Compared with <b className="font-semibold text-foreground">{state.base ?? 'nothing'}</b></ScienceChoiceBlock></span>
      {isPicking && <ContextMenuBlock position={picker} onClose={() => setIsPicking(false)} entries={[...names.map(name => ({ key: name, label: name, checked: name === state.base, onClick: () => change({ base: name }) })), { key: '#line', kind: 'separator' as const }, { key: '#none', label: 'Nothing', checked: state.base === null, onClick: () => change({ base: null, isDifference: false }) }]} />}
      {differences > 0 && <ScienceChoiceBlock on={isDifference} onClick={() => change({ isDifference: !isDifference })}>Difference</ScienceChoiceBlock>}
    </>
  )
  const isGrouped = rows.some(row => row.group)
  const hasCounts = rows.some(row => row.of)
  const numbers = () => ({
    headings: [...(isGrouped ? ['Group'] : []), props.rowWord ?? 'Name', measure.name, 'Low', 'High', ...(hasCounts ? ['Count', 'Of'] : []), ...(differences > 0 ? [`Minus ${state.base}`, 'Low', 'High'] : [])],
    rows: compared.map(({ row, amount, difference, hasInterval: isKnown }) => [
      ...(isGrouped ? [row.group ?? ''] : []), row.name, amount ? words.say(amount.value) : row.none ?? null, amount && words.say(amount.low), amount && words.say(amount.high),
      ...(hasCounts ? [row.of ? row.value ?? null : null, row.of ?? null] : []),
      ...(differences > 0 ? [difference && words.signed(difference.value), isKnown ? words.signed(difference!.low) : null, isKnown ? words.signed(difference!.high) : null] : []),
    ]),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{note}{note && props.note ? ' ' : ''}{props.note}</>} options={options || undefined} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className}>
      {(width, isNarrow) => (rows.length === 0 ? <Nothing /> : <ScienceComparePictureBlock width={width} isNarrow={isNarrow} props={props} rows={compared} state={{ ...state, isDifference }} change={change} />)}
    </ScienceFrameBlock>
  )
}

const FITS: Array<{ key: ScienceFitBlock; label: string }> = [{ key: 'one', label: 'One fit' }, { key: 'each', label: 'One for each group' }, { key: 'none', label: 'No fit' }]

function Relation(props: ScienceRelationBlock) {
  const { dots, x: xAxis, y: yAxis } = props
  const [state, setState] = useState<ScienceRelationStateBlock>({ fit: 'one', xLog: Boolean(xAxis.log) })
  const xLog = state.xLog && dots.every(dot => dot.x > 0)
  const groups = useMemo(() => scienceGroupsBlock(dots), [dots])
  const isGrouped = groups.length > 1
  const note = state.fit === 'none' ? 'The hills show where the dots gather.' : `Line: least squares${xLog ? ` on the log of ${xAxis.name.toLowerCase()}` : ''}. Band: 95% interval of the line, not of single dots.`
  const numbers = () => ({ headings: ['Name', ...(isGrouped ? ['Group'] : []), ...[xAxis, yAxis].map(axis => (axis.unit ? `${axis.name} (${axis.unit})` : axis.name))], rows: dots.map(dot => [dot.name, ...(isGrouped ? [dot.group ?? ''] : []), Number(dot.x.toPrecision(5)), Number(dot.y.toPrecision(5))]) })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{note} {props.note}</>} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className} options={FITS.filter(one => isGrouped || one.key !== 'each').map(one => <ScienceChoiceBlock key={one.key} on={state.fit === one.key} onClick={() => setState(now => ({ ...now, fit: one.key }))}>{one.label}</ScienceChoiceBlock>)}>
      {(width, isNarrow) => (dots.length === 0 ? <Nothing /> : <ScienceRelationPictureBlock width={width} isNarrow={isNarrow} props={props} state={{ ...state, xLog }} change={patch => setState(now => ({ ...now, ...patch }))} />)}
    </ScienceFrameBlock>
  )
}

function Spread(props: ScienceSpreadBlock) {
  const { groups, measure } = props
  const [state, setState] = useState<ScienceSpreadStateBlock>({ hasDots: true, isLog: Boolean(measure.log) })
  const change = (patch: Partial<ScienceSpreadStateBlock>) => setState(now => ({ ...now, ...patch }))
  const note = `Shape: how the values are spread, each to its own height. Thick line: the middle half; its dot: the middle one.${state.hasDots ? ' Small dots: every value.' : ''}`
  const numbers = () => ({
    headings: ['Name', 'Values', 'Lowest', 'Quarter', 'Middle', 'Three quarters', 'Highest'],
    rows: groups.map((group) => { const sorted = [...group.values].sort((a, b) => a - b); return [group.name, sorted.length, ...[0, 0.25, 0.5, 0.75, 1].map(share => (sorted.length ? Number(chartQuantileBlock(sorted, share).toPrecision(5)) : null))] }),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{note} {props.note}</>} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className} options={<ScienceChoiceBlock on={state.hasDots} onClick={() => change({ hasDots: !state.hasDots })}>Every value</ScienceChoiceBlock>}>
      {(width, isNarrow) => (groups.every(group => group.values.length === 0) ? <Nothing /> : <ScienceSpreadPictureBlock width={width} isNarrow={isNarrow} props={props} state={state} change={change} />)}
    </ScienceFrameBlock>
  )
}

function Many(props: ScienceManyBlock) {
  const { charts, x: xAxis, y: yAxis, runWord = 'runs' } = props
  const [isOwn, setIsOwn] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const large = charts.find(chart => chart.name === open)
  // One of them large is a chart of lines like any other, with a way back.
  if (large) return <Lines kind="lines" x={xAxis} y={yAxis} lines={large.lines} title={large.name} subtitle={props.title} note={props.note} runWord={runWord} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className} back={{ label: `All ${charts.length}`, onClick: () => setOpen(null) }} />
  const count = charts[0]?.lines[0]?.points[0]?.runs?.length ?? 0
  const note = `${count > 1 ? `Line: mean of ${count} ${runWord}. Band: 95% interval. ` : ''}${isOwn ? 'Every chart has its own scale, so heights do not compare.' : 'All on the same scales, so heights compare.'}`
  const numbers = () => ({
    headings: ['Name', ...(charts[0]?.lines ?? []).flatMap(line => (count > 1 ? [line.name, 'Low', 'High'] : [line.name]))],
    rows: charts.map(chart => [chart.name, ...chart.lines.flatMap((line) => { const last = line.points[line.points.length - 1]; const own = last && scienceAmountBlock(last); return (count > 1 ? [own?.value, own?.low, own?.high] : [own?.value]).map(value => (value === undefined ? null : Number(value.toPrecision(5)))) })]),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{note} {props.note}</>} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className} options={<><ScienceChoiceBlock on={!isOwn} onClick={() => setIsOwn(false)}>Same scale</ScienceChoiceBlock><ScienceChoiceBlock on={isOwn} onClick={() => setIsOwn(true)}>Own scale</ScienceChoiceBlock></>}>
      {(width, isNarrow) => (charts.length === 0 ? <Nothing /> : <ScienceManyPictureBlock width={width} isNarrow={isNarrow} props={props} isOwn={isOwn} onOpen={setOpen} />)}
    </ScienceFrameBlock>
  )
}

function Parts(props: SciencePartsBlock) {
  const { parts, wholes, measure, rest } = props
  const [isShare, setIsShare] = useState(false)
  const reads = useMemo(() => scienceReadWholesBlock(props), [props])
  const shares = scienceSharesBlock(props)
  const unit = measure.name.toLowerCase()
  // Bars that are all as high as each other are shares already.
  const canShare = new Set(reads.map(read => read.size)).size > 1
  const isFew = reads.some(read => read.shares.some(own => own && own.of < SCIENCE_FEW_BLOCK))
  const note = [
    `Grey bar: all the ${unit}; its parts stand inside it.`,
    shares.some(share => share.of) && !props.shares ? `Percentages: the strong part, of the ${unit} in both shades of its colour.` : shares.length > 0 ? `Percentages: ${shares.map(share => (share.of ? share.name : `${share.name}, of all`)).join('; ')}.` : '',
    isFew ? `Faint: of fewer than ${SCIENCE_FEW_BLOCK}.` : '',
  ].filter(Boolean).join(' ')
  const has = { panel: wholes.some(one => one.panel), group: wholes.some(one => one.group) }
  const numbers = () => ({
    headings: [...(has.panel ? ['Setting'] : []), ...(has.group ? ['Group'] : []), 'Name', measure.name, ...parts.map(part => (part.group ? `${part.group}: ${part.name}` : part.name)), ...(rest ? [rest] : []), ...shares.flatMap(share => [`${share.name} %`, 'Low', 'High'])],
    rows: reads.map(read => [
      ...(has.panel ? [read.whole.panel ?? ''] : []), ...(has.group ? [read.whole.group ?? ''] : []), read.whole.name, read.size, ...parts.map(part => read.whole.parts[part.key] ?? 0), ...(rest ? [read.rest] : []),
      ...read.shares.flatMap(own => (own ? [own.estimate.value, own.estimate.low, own.estimate.high].map(value => Number((value * 100).toFixed(1))) : [null, null, null])),
    ]),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{note} {props.note}</>} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className} options={canShare && <><ScienceChoiceBlock on={!isShare} onClick={() => setIsShare(false)}>Count</ScienceChoiceBlock><ScienceChoiceBlock on={isShare} onClick={() => setIsShare(true)}>Share</ScienceChoiceBlock></>}>
      {(width, isNarrow) => (wholes.length === 0 || parts.length === 0 ? <Nothing /> : <SciencePartsPictureBlock width={width} isNarrow={isNarrow} props={props} state={{ isShare: isShare && canShare }} />)}
    </ScienceFrameBlock>
  )
}

function Bars(props: ScienceBarsBlock) {
  const { rows, series, measure, layout } = props
  const isGrouped = rows.some(row => row.group)
  const hasTotal = series.length > 1 && rows.some(row => scienceBarTotalBlock(row) !== null)
  // Until the person says, as the amounts ask for: other rows can ask for another
  const [chosen, setChosen] = useState<boolean | null>(null)
  const canLog = props.log !== undefined && !props.isSmall && scienceBarLogEndsBlock(props) !== null
  const isLog = canLog && (chosen ?? (props.log === 'auto' ? scienceBarsWantLogBlock(props) : props.log === true))
  const numbers = () => ({
    headings: [...(isGrouped ? ['Group'] : []), props.rowWord ?? 'Name', ...series.map(one => (series.length > 1 ? one.name : measure.name)), ...(hasTotal ? ['Total'] : [])],
    rows: rows.map(row => [...(isGrouped ? [row.group ?? ''] : []), row.name, ...row.values, ...(hasTotal ? [scienceBarTotalBlock(row)] : [])]),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={<>{layout === 'share' ? 'Each bar is a whole, and its colours their shares of it. ' : ''}{isLog && series.length > 1 && layout === 'stack' ? 'On the log scale a bar\'s height is its total, and its colours are their shares of it. ' : ''}{props.note}</>} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} className={props.className}>
      {(width, isNarrow) => (rows.length === 0 ? <Nothing /> : <ScienceBarsPictureBlock width={width} isNarrow={isNarrow} props={props} isLog={isLog} onSwitch={canLog ? () => setChosen(!isLog) : undefined} />)}
    </ScienceFrameBlock>
  )
}

function Time(props: ScienceTimeBlock) {
  const { lines, y } = props
  const numbers = () => ({
    headings: [props.x?.name ?? 'Day', ...lines.map(line => (y.unit ? `${line.name} (${y.unit})` : line.name))],
    rows: scienceTimesBlock(lines).map(at => [props.x ? at : scienceTimeDayBlock(at), ...lines.map(line => scienceTimeValueBlock(line, at))]),
  })
  return (
    <ScienceFrameBlock title={props.title} subtitle={props.subtitle} note={props.note} numbers={numbers} bare={props.bare} isQuiet={props.isQuiet} choices={props.choices} fills={props.tall === 'fill'} turn={props.turn} tall={typeof props.tall === 'number' ? props.tall : undefined} className={props.className}>
      {width => (lines.every(line => line.points.length === 0) && !props.pieces?.length ? <Nothing /> : <ScienceTimePictureBlock width={width} props={props} />)}
    </ScienceFrameBlock>
  )
}

export default function ScienceChartDrawnBlock(props: ScienceChartPropsBlock) {
  switch (props.kind) {
    case 'time': return <Time {...props} />
    case 'bars': return <Bars {...props} />
    case 'lines': return <Lines {...props} />
    case 'compare': return <Compare {...props} />
    case 'relation': return <Relation {...props} />
    case 'spread': return <Spread {...props} />
    case 'many': return <Many {...props} />
    case 'parts': return <Parts {...props} />
  }
}
