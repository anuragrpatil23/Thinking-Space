// A training run, drawn as one picture: the world, the text, the counted
// shares, the model and the guessed shares, read left to right, with the gap
// between the two sets of shares (the loss) underneath and the slopes flowing
// back along the model to close it. One control, the training step, moves
// everything at once. Every part opens into its mechanics (TrainingZoomBlock),
// on the same snapshot. It reads any run in the training-run format; the page
// around it loads the files.
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import {
  TRAINING_AREA_ORDER,
  trainingFocusBlock,
  trainingTableGroupBlock,
  type TrainingCurveBlock,
  type TrainingRunBlock,
  type TrainingSnapshotBlock,
} from '@/services/lego_blocks/units/trainingRunFormatBlock'
import {
  formatShareBlock,
  fullShareSetBlock,
  groupTableSizesBlock,
  logLevelBlock,
  rungsDownBlock,
  shareSetBlock,
  shareStripBlock,
  thinOnLogAxisBlock,
} from '@/services/lego_blocks/units/trainingPictureMathBlock'
import { areaColourBlock, pieceLabelBlock } from '@/services/lego_blocks/units/trainingPictureStyleBlock'
import { useTrainingSnapshotBlock } from '../hooks/useTrainingSnapshotBlock'
import TrainingStepControlBlock from '../units/TrainingStepControlBlock'
import ShareStripBlock from '../units/ShareStripBlock'
import LogLadderBlock from '../units/LogLadderBlock'
import AreaLossCurveBlock from '../units/AreaLossCurveBlock'
import TrainingZoomBlock, { TRAINING_ZOOM_PARTS, type TrainingZoomPartBlock } from './TrainingZoomBlock'
import { HeldBackGridBlock, PieceArrowsBlock, QuestionBarsBlock, type TrainingPictureViewBlock, type TrainingRunDataBlock } from './TrainingPicturePartsBlock'

export type { TrainingRunDataBlock } from './TrainingPicturePartsBlock'

export interface TrainingPictureBlockProps {
  data: TrainingRunDataBlock
  loadSnapshot: (step: number) => Promise<TrainingSnapshotBlock>
  /** Index into run.snapshot_steps. */
  index: number
  onIndex: (index: number) => void
  /** Which chosen position the shares, ladder and slopes follow. */
  focus: number
  onFocus: (focus: number) => void
  zoom: TrainingZoomPartBlock | null
  onZoom: (zoom: TrainingZoomPartBlock | null) => void
}

const LABEL = 'font-sans text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground'
const STRIP_W = 168

function areaSeriesBlock(curve: TrainingCurveBlock, areas: string[], lastStep: number) {
  const loss = areas.map(area => {
    // The first 100 steps come from the snapshots' test scores, the rest from the training loss every 100 steps.
    const early = curve.snapshots.filter(s => s.step < (curve.train[0]?.step ?? Infinity) && s.interpolate[area]).map(s => [s.step, s.interpolate[area].answer_loss] as [number, number])
    const late = curve.train.filter(p => p.answer_loss_by_area[area] !== undefined).map(p => [p.step, p.answer_loss_by_area[area]] as [number, number])
    return { key: area, colour: areaColourBlock(area), points: [...early, ...thinOnLogAxisBlock(late, lastStep)] }
  })
  const accuracy = areas.map(area => ({
    key: area, colour: areaColourBlock(area),
    points: curve.snapshots.filter(s => s.interpolate[area]).map(s => [s.step, s.interpolate[area].accuracy] as [number, number]),
  }))
  return { loss, accuracy }
}

export default function TrainingPictureBlock({ data, loadSnapshot, index, onIndex, focus, onFocus, zoom, onZoom }: TrainingPictureBlockProps) {
  const { run, world, curve } = data
  const steps = run.snapshot_steps
  const [playing, setPlaying] = useState(false)
  const { snapshot, first, ready, error } = useTrainingSnapshotBlock(steps, index, loadSnapshot)
  const lastStep = steps[steps.length - 1] ?? 1
  const areas = useMemo(() => {
    const found = [...new Set(run.windows.map(w => w.area))]
    return found.sort((a, b) => (TRAINING_AREA_ORDER.indexOf(a) + 99) % 99 - (TRAINING_AREA_ORDER.indexOf(b) + 99) % 99)
  }, [run])
  const series = useMemo(() => areaSeriesBlock(curve, areas, lastStep), [curve, areas, lastStep])
  const focusView = useMemo(() => trainingFocusBlock(run, world, snapshot, focus), [run, world, snapshot, focus])
  const pickStep = useCallback((step: number) => {
    let best = 0
    steps.forEach((s, i) => { if (Math.abs(Math.log(s + 1) - Math.log(step + 1)) < Math.abs(Math.log(steps[best] + 1) - Math.log(step + 1))) best = i })
    setPlaying(false)
    onIndex(best)
  }, [steps, onIndex])
  const view: TrainingPictureViewBlock = { data, snapshot, first, step: steps[index] ?? 0, focus: focusView, series, lastStep, pickStep }

  return (
    <div data-training-picture={data.name} className="font-sans text-foreground">
      <div className="sticky top-0 z-10 -mx-2 border-b border-border bg-background/95 px-2 py-2 backdrop-blur">
        <TrainingStepControlBlock steps={steps} index={index} onIndex={onIndex} playing={playing} onPlaying={setPlaying} ready={ready} />
        <FocusPickerBlock run={run} focus={focus} onFocus={onFocus} />
      </div>
      {error && <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100">{error}</p>}

      <nav className="mt-3 flex flex-wrap gap-1.5" aria-label="Zoom">
        <ZoomTabBlock active={zoom === null} onClick={() => onZoom(null)}>The whole picture</ZoomTabBlock>
        {TRAINING_ZOOM_PARTS.map(p => <ZoomTabBlock key={p.id} active={zoom === p.id} onClick={() => onZoom(p.id)}>{p.name}</ZoomTabBlock>)}
      </nav>

      {zoom ? <TrainingZoomBlock part={zoom} view={view} /> : <TopViewBlock view={view} onZoom={onZoom} areas={areas} />}
    </div>
  )
}

function ZoomTabBlock({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`rounded-full border px-2.5 py-0.5 text-[12px] ${active ? 'border-foreground bg-foreground text-background' : 'border-border text-muted-foreground hover:text-foreground'}`}>
      {children}
    </button>
  )
}

function FocusPickerBlock({ run, focus, onFocus }: { run: TrainingRunBlock; focus: number; onFocus: (i: number) => void }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1" aria-label="Which position the shares follow">
      <span className="mr-1 text-[11px] text-muted-foreground">following</span>
      {run.chosen_positions.map((c, i) => (
        <button key={i} type="button" onClick={() => onFocus(i)} aria-pressed={focus === i} title={`${c.what} in ${run.windows[c.window]?.area}`}
          className={`rounded border px-1.5 py-[1px] text-[11px] ${focus === i ? 'border-foreground text-foreground' : 'border-border text-muted-foreground hover:text-foreground'}`}
          style={{ borderLeft: `3px solid ${areaColourBlock(run.windows[c.window]?.area ?? '')}` }}>
          {c.what.replace('template ', '').replace(' digit', '')} <span className="font-mono">{pieceLabelBlock(c.next_piece)}</span>
        </button>
      ))}
    </div>
  )
}

/** A part of the top view: its name, its picture, and a click that opens it. */
function PartBlock({ name, onOpen, children, className = '' }: { name: string; onOpen: () => void; children: ReactNode; className?: string }) {
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={e => { if (e.key === 'Enter') onOpen() }}
      className={`group rounded-lg border border-border bg-card p-2.5 text-left outline-none transition-shadow hover:shadow-[0_2px_12px_rgba(0,0,0,0.10)] focus-visible:ring-2 focus-visible:ring-sky-500/40 ${className}`}>
      <div className="flex items-baseline justify-between gap-2"><span className={LABEL}>{name}</span><span className="text-[10.5px] text-muted-foreground opacity-0 group-hover:opacity-100">open</span></div>
      <div className="mt-1.5">{children}</div>
    </div>
  )
}

const FLOW = <span aria-hidden className="self-center px-0.5 text-[18px] text-muted-foreground">→</span>

function TopViewBlock({ view, onZoom, areas }: { view: TrainingPictureViewBlock; onZoom: (z: TrainingZoomPartBlock) => void; areas: string[] }) {
  const { data, snapshot, first, focus, step } = view
  const { run } = data
  const menu = run.menu
  const target = focus?.target ? shareSetBlock(focus.target.ids, focus.target.shares, focus.target.other) : null
  const guessed = focus?.guessed ? fullShareSetBlock(focus.guessed) : null
  const strip = shareStripBlock({ counted: target, guessed, right: focus?.right ?? null })
  const guessShare = focus?.guessed && focus.right >= 0 ? focus.guessed[focus.right] : null
  const targetShare = focus?.target ? (focus.target.ids.includes(focus.right) ? focus.target.shares[focus.target.ids.indexOf(focus.right)] : null) : null
  const accuracyAt = (area: string) => {
    const s = data.curve.snapshots.find(x => x.step === step)
    return s?.interpolate[area]?.accuracy ?? null
  }
  return (
    <div className="mt-4">
      {/* left to right */}
      <div className="flex flex-wrap items-stretch gap-1 xl:flex-nowrap">
        <PartBlock name="World" onOpen={() => onZoom('world')} className="w-[132px] shrink-0">
          <ul className="space-y-[3px]">
            {areas.map(area => {
              const acc = accuracyAt(area)
              return (
                <li key={area} className="flex items-center gap-1.5 text-[11px]" title={`${area}: ${acc === null ? '?' : Math.round(acc * 100)}% of test answers exactly right`}>
                  <span className="relative h-2.5 w-10 overflow-hidden rounded-sm border" style={{ borderColor: areaColourBlock(area) }}>
                    <span className="absolute inset-y-0 left-0" style={{ width: `${(acc ?? 0) * 100}%`, background: areaColourBlock(area) }} />
                  </span>
                  <span className="truncate">{area}</span>
                </li>
              )
            })}
          </ul>
          <p className="mt-1.5 text-[10px] text-muted-foreground">bar: answers exactly right</p>
        </PartBlock>
        {FLOW}
        <PartBlock name="Text" onOpen={() => onZoom('text')} className="min-w-[220px] flex-1">
          <QuestionBarsBlock view={view} />
        </PartBlock>
        {FLOW}
        <PartBlock name="Counted shares" onOpen={() => onZoom('counted')} className="w-[190px] shrink-0">
          <ShareStripBlock pieces={strip} menu={menu} width={STRIP_W} mode="counted" />
          <p className="mt-1 text-[10.5px] text-muted-foreground">{focus?.target?.label ?? 'no count'}{focus?.target?.times ? `, seen ${focus.target.times.toLocaleString('en-US')} times` : ''}</p>
        </PartBlock>
        {FLOW}
        <PartBlock name="Model" onOpen={() => onZoom('model')} className="w-[200px] shrink-0">
          <ModelSchematicBlock snapshot={snapshot} first={first} run={run} />
        </PartBlock>
        {FLOW}
        <PartBlock name="Guessed shares" onOpen={() => onZoom('guessed')} className="w-[190px] shrink-0">
          <ShareStripBlock pieces={strip} menu={menu} width={STRIP_W} mode="guessed" />
          <p className="mt-1 text-[10.5px] text-muted-foreground">right piece <b className="font-mono text-foreground">{pieceLabelBlock(menu[focus?.right ?? 0]?.piece ?? '')}</b>: {guessShare === null ? '…' : formatShareBlock(guessShare)}</p>
        </PartBlock>
      </div>

      {/* the loop underneath */}
      <div className="mt-2 grid items-start gap-1.5 md:grid-cols-[1fr_auto]">
        <PartBlock name="Loop: slopes flow back" onOpen={() => onZoom('loop')}>
          <LoopLineBlock snapshot={snapshot} first={first} />
        </PartBlock>
        <PartBlock name="Gap = loss" onOpen={() => onZoom('gap')} className="md:w-[270px]">
          <div className="flex items-start gap-2">
            <LogLadderBlock loss={guessShare === null ? null : rungsDownBlock(guessShare)} floor={targetShare ? rungsDownBlock(targetShare) : null} height={150} width={170} maxRungs={7} />
            <div className="pt-2 text-[10.5px] leading-snug text-muted-foreground">
              <p>the drawn batch</p>
              <p className="text-[15px] font-semibold tabular-nums text-foreground">{snapshot?.drawn_loss?.toFixed(3) ?? '…'}</p>
              <p>average loss</p>
            </div>
          </div>
        </PartBlock>
      </div>

      {/* over training */}
      <div className="mt-2 grid gap-1.5 lg:grid-cols-[1fr_auto_auto]">
        <PartBlock name="Loss per area" onOpen={() => onZoom('gap')}>
          <div onClick={e => e.stopPropagation()}>
            <AreaLossCurveBlock series={view.series.loss} lastStep={view.lastStep} yMax={Math.ceil(Math.log(menu.length))} cursorStep={step} yLabel="answer loss"
              floor={{ value: 0, label: 'floor: every answer piece is decided' }} ceiling={{ value: Math.log(menu.length), label: `knowing nothing, ln ${menu.length}` }}
              onPickStep={view.pickStep} width={560} height={220} />
          </div>
        </PartBlock>
        <PartBlock name="Held back" onOpen={() => onZoom('world')} className="lg:w-[220px]">
          <HeldBackGridBlock view={view} compact />
        </PartBlock>
        <PartBlock name="Piece arrows" onOpen={() => onZoom('guessed')} className="lg:w-[220px]">
          <div onClick={e => e.stopPropagation()}>
            <PieceArrowsBlock view={view} size={196} />
          </div>
        </PartBlock>
      </div>
    </div>
  )
}

/** The model as blocks on a highway, each glowing with the size of its slope against step 0: bright early, faint late. */
function ModelSchematicBlock({ snapshot, first, run }: { snapshot: TrainingSnapshotBlock | null; first: TrainingSnapshotBlock | null; run: TrainingRunBlock }) {
  const groups = snapshot ? groupTableSizesBlock(snapshot.tables, trainingTableGroupBlock) : []
  const firstGroups = first ? groupTableSizesBlock(first.tables, trainingTableGroupBlock) : []
  const glow = (name: string) => {
    const now = groups.find(g => g.group === name)?.slope ?? 0
    const then = firstGroups.find(g => g.group === name)?.slope ?? now
    return logLevelBlock(now, then / 1000, then)
  }
  const names = ['piece table', ...Array.from({ length: run.model.layers }, (_, i) => `block ${i + 1}`), 'final norm']
  return (
    <svg width={180} height={118} viewBox="0 0 190 118" role="img" aria-label="The model: blocks on the highway, lit by the size of their slopes" className="text-foreground">
      <line x1={6} y1={58} x2={184} y2={58} stroke="currentColor" strokeOpacity={0.5} strokeWidth={2} />
      {names.map((name, i) => {
        const x = 8 + i * (174 / names.length)
        const w = 174 / names.length - 5
        const g = glow(name)
        return (
          <g key={name}>
            <rect x={x} y={i === 0 || i === names.length - 1 ? 44 : 34} width={w} height={i === 0 || i === names.length - 1 ? 28 : 48} rx={3}
              fill="#f97316" fillOpacity={0.08 + 0.75 * g} stroke="currentColor" strokeOpacity={0.6} />
            <text x={x + w / 2} y={100} textAnchor="middle" fontSize={8.5} className="fill-muted-foreground font-sans">{i === 0 ? 'table' : i === names.length - 1 ? 'norm' : i}</text>
          </g>
        )
      })}
      <text x={95} y={20} textAnchor="middle" fontSize={9.5} className="fill-muted-foreground font-sans">{run.model.layers} blocks · width {run.model.width} · {run.model.heads} heads</text>
      <text x={95} y={114} textAnchor="middle" fontSize={9} className="fill-muted-foreground font-sans">glow: slope size against step 0</text>
    </svg>
  )
}

/** The loop back: one bar per part of the model, from the output back to the input, as bright as its slope is big against step 0. */
function LoopLineBlock({ snapshot, first }: { snapshot: TrainingSnapshotBlock | null; first: TrainingSnapshotBlock | null }) {
  const groups = snapshot ? groupTableSizesBlock(snapshot.tables, trainingTableGroupBlock) : []
  const firstGroups = first ? groupTableSizesBlock(first.tables, trainingTableGroupBlock) : []
  const back = [...groups].reverse()
  const total = Math.sqrt(groups.reduce((a, g) => a + g.slope ** 2, 0))
  const firstTotal = Math.sqrt(firstGroups.reduce((a, g) => a + g.slope ** 2, 0)) || total
  const level = logLevelBlock(total, firstTotal / 1000, firstTotal)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <svg width={360} height={46} viewBox="0 0 360 46" role="img" aria-label="Slopes flowing back through the model" className="text-foreground">
        <path d="M352,23 L10,23" stroke="#f97316" strokeOpacity={0.15 + 0.85 * level} strokeWidth={2 + 6 * level} />
        <path d="M18,15 L6,23 L18,31" fill="none" stroke="#f97316" strokeOpacity={0.15 + 0.85 * level} strokeWidth={2.5} />
        {back.map((g, i) => {
          const then = firstGroups.find(f => f.group === g.group)?.slope ?? g.slope
          const l = logLevelBlock(g.slope, then / 1000, then)
          const x = 340 - (i * 320) / Math.max(1, back.length - 1)
          return <circle key={g.group} cx={x} cy={23} r={4 + 6 * l} fill="#f97316" fillOpacity={0.2 + 0.8 * l}><title>{`${g.group}: slope size ${g.slope.toPrecision(3)}`}</title></circle>
        })}
      </svg>
      <div className="text-[10.5px] leading-snug text-muted-foreground">
        <p>slopes, averaged over the batch, carried back along the highway</p>
        <p>size <b className="tabular-nums text-foreground">{total ? total.toPrecision(3) : '…'}</b>{firstTotal && total ? <> · {(total / firstTotal).toPrecision(2)}× step 0</> : null}</p>
      </div>
    </div>
  )
}

