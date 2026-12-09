// The pieces of the training picture that the top view and the zooms share:
// what the picture derives from one snapshot, the question drawn piece by
// piece, the held-back questions, and the piece arrows' shadow.
import type { ModelSpec } from '@/services/lego_blocks/units/modelDiagramFormatBlock'
import {
  countedShareOfBlock,
  deepestCountedLevelBlock,
  trainingWorldAtBlock,
  type TrainingCurveBlock,
  type TrainingFocusBlock,
  type TrainingRunBlock,
  type TrainingSnapshotBlock,
  type TrainingWorldBlock,
} from '@/services/lego_blocks/units/trainingRunFormatBlock'
import { formatShareBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'
import { kindColourBlock, pieceLabelBlock } from '@/services/lego_blocks/units/trainingPictureStyleBlock'
import ArrowShadowBlock from '../units/ArrowShadowBlock'
import type { AreaLossSeriesBlock } from '../units/AreaLossCurveBlock'

export interface TrainingRunDataBlock {
  name: string
  run: TrainingRunBlock
  world: TrainingWorldBlock
  curve: TrainingCurveBlock
  /** The model's structure, for the model part; null when it does not connect. */
  spec: ModelSpec | null
}

/** What the picture derives from one snapshot, shared by the top view and every zoom. */
export interface TrainingPictureViewBlock {
  data: TrainingRunDataBlock
  snapshot: TrainingSnapshotBlock | null
  first: TrainingSnapshotBlock | null
  step: number
  focus: TrainingFocusBlock | null
  series: { loss: AreaLossSeriesBlock[]; accuracy: AreaLossSeriesBlock[] }
  lastStep: number
  pickStep: (step: number) => void
}

/** The focus question piece by piece: under each piece, its outline (counted or decided) and the guess filling it. */
export function QuestionBarsBlock({ view, large = false }: { view: TrainingPictureViewBlock; large?: boolean }) {
  const { data, snapshot, focus } = view
  if (!focus?.question) return <p className="text-[12px] text-muted-foreground">…</p>
  const { run, world } = data
  const q = focus.question
  const w = run.windows[q.window]
  const cells: { at: number; piece: number; part: string; counted: number | null; guessed: number | null }[] = []
  for (let p = q.start; p < q.start + q.length; p++) {
    const before = p - 1
    const scored = before >= 0 && w.part[before] !== '-' && w.question[before] === w.question[p]
    const wAt = scored ? trainingWorldAtBlock(world, q.window, before) : null
    let counted: number | null = null
    if (wAt?.true_share) counted = wAt.true_share.id === w.pieces[p] ? wAt.true_share.share : 0
    else { const d = deepestCountedLevelBlock(wAt); if (d) counted = countedShareOfBlock(d.counted, w.pieces[p]) }
    const g = scored ? snapshot?.positions[q.window]?.[before] : null
    cells.push({ at: p, piece: w.pieces[p], part: scored ? w.part[before] : '-', counted, guessed: g ? g.share : null })
  }
  const h = large ? 40 : 26
  return (
    <div>
      <div className="flex flex-wrap gap-x-[1px] gap-y-1.5">
        {cells.map(c => {
          const isFocus = c.at === focus.position + 1
          return (
            <div key={c.at} className="flex flex-col items-center" title={`${pieceLabelBlock(run.menu[c.piece]?.piece ?? '')}: guessed ${c.guessed === null ? '-' : formatShareBlock(c.guessed)}, ${c.part === 'a' ? 'decided' : 'counted'} ${c.counted === null ? 'not among the top 16' : formatShareBlock(c.counted)}`}>
              <div className="relative" style={{ width: large ? 12 : 7, height: h }}>
                {c.counted !== null && <div className="absolute inset-x-0 bottom-0 border border-foreground/70" style={{ height: `${c.counted * 100}%` }} />}
                {c.guessed !== null && <div className="absolute inset-x-[1px] bottom-0" style={{ height: `${c.guessed * 100}%`, background: c.part === 'a' ? '#0284c7' : '#94a3b8' }} />}
              </div>
              <span className={`font-mono leading-none ${large ? 'text-[11px]' : 'text-[8.5px]'} ${isFocus ? 'rounded-sm bg-foreground px-[1px] text-background' : c.part === 'a' ? 'text-sky-700 dark:text-sky-400' : 'text-muted-foreground'}`}>
                {pieceLabelBlock(run.menu[c.piece]?.piece ?? '?')}
              </span>
            </div>
          )
        })}
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-muted-foreground">
        <span className="mr-1 inline-block h-2 w-2 bg-[#94a3b8]" />question pieces settle at the chance; <span className="mx-1 inline-block h-2 w-2 bg-[#0284c7]" />answer pieces climb to 100%. Outline: counted or decided.
      </p>
    </div>
  )
}

/** The held-back questions: never seen in training (count 0), and the guess at each answer piece. */
export function HeldBackGridBlock({ view, compact = false }: { view: TrainingPictureViewBlock; compact?: boolean }) {
  const { data, snapshot } = view
  const rows = data.run.held_back.map((h, i) => ({ h, shares: snapshot?.held_back[i] ?? [] }))
  const right = rows.filter(r => r.shares.length && r.shares.every(s => s > 0.5)).length
  const cell = compact ? 7 : 14
  return (
    <div>
      <div className="space-y-[2px]">
        {rows.map(({ h, shares }, i) => (
          <div key={i} className="flex items-center gap-[1px]" title={h.text}>
            {!compact && <span className="mr-1.5 w-[260px] truncate text-[11px] text-muted-foreground">{h.text.split('<sep>')[0]}</span>}
            {shares.map((s, j) => (
              <span key={j} className="inline-block border border-dashed border-foreground/40" style={{ width: cell, height: cell, background: `rgba(2,132,199,${s.toFixed(3)})` }} />
            ))}
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[10.5px] leading-snug text-muted-foreground">
        {data.run.held_back.length} questions never seen in training: dashed, count 0. Fill: the guess on the right answer piece. <b className="text-foreground">{right}</b> with every answer piece above 50%.
      </p>
    </div>
  )
}

/** Every piece's input arrow by its shadow; digits named. With the focus, its output arrow too. */
export function PieceArrowsBlock({ view, size = 260, showOutput = true }: { view: TrainingPictureViewBlock; size?: number; showOutput?: boolean }) {
  const { data, snapshot, focus } = view
  const menu = data.run.menu
  if (!snapshot) return <p className="text-[12px] text-muted-foreground">…</p>
  const points = snapshot.arrows.pieces.map((at, id) => ({
    at, colour: kindColourBlock(menu[id]?.kind ?? ''), strong: menu[id]?.kind === 'digit' || id === focus?.right,
    label: menu[id]?.kind === 'digit' || id === focus?.right ? pieceLabelBlock(menu[id].piece) : undefined,
  }))
  const out = focus ? snapshot.arrows.chosen_outputs[focus.index] : null
  return (
    <ArrowShadowBlock points={points} held={snapshot.arrows.share_of_spread_held} size={size}
      arrow={showOutput && out ? { at: out, colour: '#0284c7', label: 'output' } : null}
      shadowOnto={showOutput && focus && focus.right >= 0 ? focus.right : null} />
  )
}
