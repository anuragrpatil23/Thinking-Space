// Each part of the training picture opened into its mechanics, on the same
// snapshot as the top view: the world, the text, the counted shares, the
// model, the guessed shares, the gap and the loop. Where the run did not
// record what a mechanic needs, the panel says so instead of drawing it.
import { lazy, Suspense, useState, type ReactNode } from 'react'
import {
  countedShareOfBlock,
  deepestCountedLevelBlock,
  trainingFocusBlock,
  trainingTableGroupBlock,
  type TrainingCountedLevelBlock,
} from '@/services/lego_blocks/units/trainingRunFormatBlock'
import {
  bowlLossBlock,
  curveOverSharesBlock,
  formatCountBlock,
  formatShareBlock,
  fullShareSetBlock,
  groupTableSizesBlock,
  proportionalScoreBlock,
  rungsDownBlock,
  scoreSlopeGapBlock,
  scoresFromSharesBlock,
  shareSetBlock,
  shareStripBlock,
} from '@/services/lego_blocks/units/trainingPictureMathBlock'
import { areaColourBlock, kindColourBlock, pieceLabelBlock } from '@/services/lego_blocks/units/trainingPictureStyleBlock'
import ShareStripBlock from '../units/ShareStripBlock'
import LogLadderBlock from '../units/LogLadderBlock'
import ConverterCurveBlock from '../units/ConverterCurveBlock'
import AreaLossCurveBlock from '../units/AreaLossCurveBlock'
import SlopeTrianglesBlock from '../units/SlopeTrianglesBlock'
import AveragingArrowsBlock from '../units/AveragingArrowsBlock'
import { HeldBackGridBlock, PieceArrowsBlock, QuestionBarsBlock, type TrainingPictureViewBlock } from './TrainingPicturePartsBlock'

const Engine = lazy(() => import('./ModelDiagramBlock'))

export const TRAINING_ZOOM_PARTS = [
  { id: 'world', name: 'World' },
  { id: 'text', name: 'Text' },
  { id: 'counted', name: 'Counted shares' },
  { id: 'model', name: 'Model' },
  { id: 'guessed', name: 'Guessed shares' },
  { id: 'gap', name: 'Gap' },
  { id: 'loop', name: 'Loop' },
] as const
export type TrainingZoomPartBlock = (typeof TRAINING_ZOOM_PARTS)[number]['id']
export const isTrainingZoomPartBlock = (v: string | null): v is TrainingZoomPartBlock => TRAINING_ZOOM_PARTS.some(p => p.id === v)

const H = 'font-sans text-[10.5px] font-semibold uppercase tracking-[0.1em] text-muted-foreground'
const NOTE = 'mt-1 max-w-[620px] text-[11.5px] leading-snug text-muted-foreground'
const MISSING = 'mt-2 rounded-md border border-dashed border-border px-2.5 py-1.5 text-[11.5px] leading-snug text-muted-foreground'

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-border bg-card p-3 ${className}`}>
      <h3 className={H}>{title}</h3>
      <div className="mt-2">{children}</div>
    </section>
  )
}

export default function TrainingZoomBlock({ part, view }: { part: TrainingZoomPartBlock; view: TrainingPictureViewBlock }) {
  const body = {
    world: <WorldZoom view={view} />,
    text: <TextZoom view={view} />,
    counted: <CountedZoom view={view} />,
    model: <ModelZoom view={view} />,
    guessed: <GuessedZoom view={view} />,
    gap: <GapZoom view={view} />,
    loop: <LoopZoom view={view} />,
  }[part]
  return <div className="mt-4 grid gap-2" data-training-zoom={part}>{body}</div>
}

// ── world ───────────────────────────────────────────────────────────────────

function WorldZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, step } = view
  const { run, world, curve } = data
  const now = curve.snapshots.find(s => s.step === step)
  return (
    <>
      <Panel title={`The areas: ${run.windows.length}, one window of test questions from each`}>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-muted-foreground"><th className="pr-3 font-normal">area</th><th className="pr-3 font-normal">one of its questions</th><th className="pr-3 text-right font-normal">exactly right</th><th className="pr-3 text-right font-normal">on harder ones</th><th className="text-right font-normal">answer loss</th></tr></thead>
            <tbody>
              {run.windows.map((w, i) => {
                const q = run.questions.find(x => x.window === i)
                const inter = now?.interpolate[w.area]; const extra = now?.extrapolate[w.area]
                return (
                  <tr key={i} className="border-t border-border align-top">
                    <td className="py-1 pr-3"><span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: areaColourBlock(w.area) }} />{w.area}</td>
                    <td className="max-w-[460px] py-1 pr-3 font-mono text-[11px]">{q?.text.replace('<sep>', '  →  ').replace('<end>', '')}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{inter ? `${Math.round(inter.accuracy * 100)}%` : '-'}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{extra ? `${Math.round(extra.accuracy * 100)}%` : '-'}</td>
                    <td className="py-1 text-right tabular-nums">{inter ? inter.answer_loss.toFixed(2) : '-'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className={NOTE}>"Harder ones" are the test's extrapolation questions (bigger numbers, longer chains), which not every area has.</p>
      </Panel>
      <Panel title="How the problems are chosen">
        <p className="text-[12.5px] leading-relaxed">
          Training text: <span className="font-mono">{world.dataset || run.dataset}</span>. The run read {run.questions_read ? formatCountBlock(run.questions_read) : '?'} questions,
          {' '}{run.pieces_read ? formatCountBlock(run.pieces_read) : '?'} pieces, in {run.steps ? run.steps.toLocaleString('en-US') : '?'} steps of {run.batch_windows ?? '?'} windows of {run.model.window} pieces.
          Run <span className="font-mono">{run.run_id}</span>, commit <span className="font-mono">{run.commit}</span>.
        </p>
        <p className={MISSING}>How often each kind of question was written down is not in the run's files, so it is not drawn.</p>
      </Panel>
      <Panel title="Held back: never seen in training">
        <HeldBackGridBlock view={view} />
      </Panel>
    </>
  )
}

// ── text ────────────────────────────────────────────────────────────────────

function WindowStripBlock({ view }: { view: TrainingPictureViewBlock }) {
  const { data, focus } = view
  if (!focus) return null
  const w = data.run.windows[focus.window]
  const colour = areaColourBlock(w.area)
  return (
    <svg width="100%" height={30} viewBox={`0 0 ${w.pieces.length} 30`} preserveAspectRatio="none" role="img" aria-label="The whole window, piece by piece">
      {w.part.map((p, i) => (
        <rect key={i} x={i} y={4} width={1} height={18} fill={p === '-' ? 'transparent' : colour} fillOpacity={p === 'a' ? 0.95 : 0.35} />
      ))}
      {focus.question && <rect x={focus.question.start} y={1} width={focus.question.length} height={24} fill="none" stroke="currentColor" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />}
      <rect x={focus.position} y={0} width={1.5} height={30} className="fill-foreground" />
    </svg>
  )
}

function TextZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, focus } = view
  if (!focus) return null
  const w = data.run.windows[focus.window]
  const menu = data.run.menu
  const levels = Object.keys(focus.world?.levels ?? {}).map(Number).sort((a, b) => a - b)
  return (
    <>
      <Panel title={`The window: ${w.pieces.length} pieces, several questions packed end to end`}>
        <WindowStripBlock view={view} />
        <p className={NOTE}>Faint: question pieces. Solid: answer pieces. The box is the question followed below; the line is the position whose next piece is scored. Each question sees only itself.</p>
      </Panel>
      <Panel title="The question, piece by piece">
        <QuestionBarsBlock view={view} large />
      </Panel>
      <Panel title="Overlapping conditions: the last 1, 2 and 3 pieces">
        <ul className="space-y-1.5 text-[12.5px]">
          {levels.map(n => {
            const before = Array.from({ length: n }, (_, k) => focus.position - n + 1 + k)
            const startOfQuestion = focus.question?.start ?? 0
            const shown = before.map(p => (p < startOfQuestion ? 'start' : pieceLabelBlock(menu[w.pieces[p]]?.piece ?? '?')))
            return (
              <li key={n} className="flex flex-wrap items-center gap-1.5">
                <span className="w-[70px] text-muted-foreground">{n} piece{n > 1 ? 's' : ''}</span>
                {shown.map((s, i) => <span key={i} className="rounded border border-border px-1 font-mono text-[11.5px]">{s}</span>)}
                <span className="text-muted-foreground">→ next</span>
                <span className="tabular-nums">seen {focus.world!.levels[n].times.toLocaleString('en-US')} times</span>
              </li>
            )
          })}
        </ul>
        <p className={MISSING}>Each level's total over the whole training text (which should equal the number of pieces) is not in the run's files, so it is not drawn.</p>
      </Panel>
    </>
  )
}

// ── counted shares ──────────────────────────────────────────────────────────

function LevelStrip({ level, right, menu, emptyLabel }: { level: TrainingCountedLevelBlock | null; right: number; menu: { piece: string; kind: string }[]; emptyLabel?: string }) {
  const pieces = shareStripBlock({ counted: level ? shareSetBlock(level.ids, level.shares, level.other) : null, guessed: null, right })
  return <ShareStripBlock pieces={pieces} menu={menu} width={380} mode="counted" emptyLabel={emptyLabel} />
}

function CountedZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, focus } = view
  if (!focus) return null
  const { run, world } = data
  const levels = Object.keys(focus.world?.levels ?? {}).map(Number).sort((a, b) => a - b)
  const firstOf = (what: string) => run.chosen_positions.findIndex(c => c.what === what)
  const qd = trainingFocusBlock(run, world, null, firstOf('question digit'))
  const ad = trainingFocusBlock(run, world, null, firstOf('answer digit'))
  return (
    <>
      <Panel title="The same pile, cut finer: a slice of a slice">
        <div className="space-y-2">
          {levels.map((n, i) => {
            const level = focus.world!.levels[n]
            const parent = i > 0 ? focus.world!.levels[levels[i - 1]] : null
            return (
              <div key={n} className="flex flex-wrap items-center gap-3">
                <span className="w-[80px] text-[12px] text-muted-foreground">last {n} piece{n > 1 ? 's' : ''}</span>
                <LevelStrip level={level} right={focus.right} menu={run.menu} />
                <span className="text-[11.5px] leading-snug text-muted-foreground">
                  seen <b className="tabular-nums text-foreground">{formatCountBlock(level.times)}</b> times
                  {parent && parent.times > 0 && <> · {formatShareBlock(level.times / parent.times)} of its parent's</>}
                  <br />right piece: {(() => { const s = countedShareOfBlock(level, focus.right); return s === null ? 'not in the top 16' : formatShareBlock(s) })()}
                </span>
              </div>
            )
          })}
        </div>
        <p className={NOTE}>Each line down adds one more piece of condition: the pile it is counted from is a slice of the line above, and its shares are those of that slice.</p>
        <p className={NOTE}>Check from the run: the 2-piece counts, added up by their first piece, give back the 1-piece counts: <b>{String(world.check.two_piece_folded_equals_one_piece ?? 'not recorded')}</b>.</p>
      </Panel>
      <Panel title="The question's chance against the answer's certainty">
        <div className="grid gap-4 md:grid-cols-2">
          {[qd, ad].map(f => f && (
            <div key={f.index}>
              <p className="text-[12px]">{f.chosen.what} <span className="font-mono">{pieceLabelBlock(f.chosen.next_piece)}</span> <span className="text-muted-foreground">in {f.area}</span></p>
              <p className="mt-1 text-[11px] text-muted-foreground">counted, last {deepestCountedLevelBlock(f.world)?.level ?? '?'} pieces</p>
              <LevelStrip level={deepestCountedLevelBlock(f.world)?.counted ?? null} right={f.right} menu={run.menu} />
              <p className="mt-1 text-[11px] text-muted-foreground">{f.target && f.world?.true_share ? 'decided by the maths' : 'true chance'}</p>
              {f.world?.true_share
                ? <ShareStripBlock pieces={shareStripBlock({ counted: shareSetBlock([f.world.true_share.id], [f.world.true_share.share], 0), guessed: null, right: f.right })} menu={run.menu} width={380} mode="counted" />
                : <p className={MISSING}>The true shares of question pieces are not known yet (sub-goal sg-c4d3ce), so only the counts are shown.</p>}
            </div>
          ))}
        </div>
      </Panel>
    </>
  )
}

// ── model ───────────────────────────────────────────────────────────────────

function ModelZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, snapshot, first } = view
  const [step, setStep] = useState(0)
  const groups = snapshot ? groupTableSizesBlock(snapshot.tables, trainingTableGroupBlock) : []
  const firstGroups = first ? groupTableSizesBlock(first.tables, trainingTableGroupBlock) : []
  const max = Math.max(1e-9, ...groups.map(g => g.weight), ...firstGroups.map(g => g.weight))
  const bar = (v: number, top: number, colour: string) => <span className="inline-block h-2 align-middle" style={{ width: `${Math.max(1, (Math.log10(1 + v) / Math.log10(1 + top)) * 120)}px`, background: colour }} />
  return (
    <>
      <Panel title={`The model at this run's sizes: ${data.run.model.layers} blocks, width ${data.run.model.width}, ${data.run.model.heads} heads, a menu of ${data.run.menu.length}`}>
        {data.spec ? (
          <Suspense fallback={<p className="py-8 text-center text-[13px] text-muted-foreground">Loading the drawing…</p>}>
            <Engine spec={data.spec} inputs={[]} loadValues={() => Promise.reject(new Error('This run has no values files.'))} step={step} onStep={n => setStep(n)} />
          </Suspense>
        ) : <p className={MISSING}>The run's model file does not connect, so the block drawing is not shown.</p>}
        <p className={MISSING}>Which earlier pieces an answer digit looks back at needs the attention weights at the chosen positions; the snapshots do not record them, so that is not drawn.</p>
      </Panel>
      <Panel title="Each part's weights, slope and change at this step">
        <div className="overflow-x-auto">
          <table className="text-[12px]">
            <thead><tr className="text-left text-muted-foreground"><th className="pr-4 font-normal">part</th><th className="pr-4 font-normal">size of weights</th><th className="pr-4 font-normal">size of slope</th><th className="font-normal">size of change</th></tr></thead>
            <tbody>
              {groups.map(g => (
                <tr key={g.group} className="border-t border-border">
                  <td className="py-0.5 pr-4">{g.group}</td>
                  <td className="py-0.5 pr-4 tabular-nums">{bar(g.weight, max, '#64748b')} {g.weight.toPrecision(3)}</td>
                  <td className="py-0.5 pr-4 tabular-nums">{bar(g.slope, Math.max(...groups.map(x => x.slope)), '#f97316')} {g.slope.toPrecision(3)}</td>
                  <td className="py-0.5 tabular-nums">{g.change ? g.change.toPrecision(3) : 'none'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={NOTE}>Sizes are the root of the sum of squares over a part's tables. {snapshot?.tables_note ?? ''}</p>
      </Panel>
    </>
  )
}

// ── guessed shares ──────────────────────────────────────────────────────────

function GuessedZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, focus } = view
  const menu = data.run.menu
  if (!focus) return null
  const g = focus.guessed
  const top = g ? [...g.keys()].sort((a, b) => g[b] - g[a]).slice(0, 10) : []
  if (g && focus.right >= 0 && !top.includes(focus.right)) top.push(focus.right)
  const scores = g ? scoresFromSharesBlock(g) : []
  return (
    <>
      <div className="grid gap-2 lg:grid-cols-[auto_1fr]">
        <Panel title="The output arrow against every piece's arrow">
          <PieceArrowsBlock view={view} size={300} />
          <p className={NOTE}>Each piece's score is how far the output arrow's shadow falls along that piece's arrow. In 3D only part of the spread is shown, so the shadow here is not the full score.</p>
        </Panel>
        <Panel title="Scores into shares: e^score, then the pile made to add to 100%">
          {g ? (
            <>
              <ConverterCurveBlock width={420} height={210} from={Math.max(-14, Math.min(-6, Math.floor(Math.min(...top.map(id => scores[id])))))}
                points={top.map(id => ({ score: scores[id], label: pieceLabelBlock(menu[id].piece), colour: kindColourBlock(menu[id].kind), right: id === focus.right }))} />
              <p className="mt-2 text-[11px] text-muted-foreground">the heights, divided by their total:</p>
              <ShareStripBlock pieces={shareStripBlock({ counted: null, guessed: fullShareSetBlock(g), right: focus.right })} menu={menu} width={420} mode="guessed" />
              <p className={NOTE}>Scores are recovered from the recorded shares, as ln(share) plus one shift shared by every piece. Only the gaps between scores matter, so the top score is put at 2.</p>
            </>
          ) : <p className="text-[12px] text-muted-foreground">…</p>}
        </Panel>
      </div>
    </>
  )
}

// ── the gap ─────────────────────────────────────────────────────────────────

function BowlBlock({ c, q }: { c: number; q: number | null }) {
  const W = 360, Hh = 200, left = 34, right = W - 10, top = 10, base = Hh - 24
  const log = curveOverSharesBlock(x => bowlLossBlock(c, x))
  const prop = curveOverSharesBlock(x => proportionalScoreBlock(c, x))
  const yMax = Math.min(5, Math.max(...log.map(p => p[1])))
  const x = (v: number) => left + v * (right - left)
  const yl = (v: number) => base - (Math.min(v, yMax) / yMax) * (base - top)
  const yp = (v: number) => base - v * (base - top)
  const path = (pts: [number, number][], y: (v: number) => number) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)},${y(b).toFixed(1)}`).join('')
  return (
    <svg width={W} height={Hh} viewBox={`0 0 ${W} ${Hh}`} role="img" aria-label="The loss bowl and the proportional score" className="text-foreground">
      <line x1={left} y1={base} x2={right} y2={base} stroke="currentColor" strokeOpacity={0.4} />
      {[0, 0.25, 0.5, 0.75, 1].map(t => <text key={t} x={x(t)} y={base + 14} textAnchor="middle" fontSize={10} className="fill-muted-foreground font-mono">{Math.round(t * 100)}%</text>)}
      <text x={right} y={Hh - 1} textAnchor="end" fontSize={10} className="fill-muted-foreground font-sans">guessed share of the right piece</text>
      <path d={path(log, yl)} fill="none" stroke="#0284c7" strokeWidth={2} />
      <path d={path(prop, yp)} fill="none" stroke="#f97316" strokeWidth={1.5} strokeDasharray="5 3" />
      <line x1={x(c)} y1={top} x2={x(c)} y2={base} stroke="currentColor" strokeDasharray="3 2" strokeOpacity={0.7} />
      <text x={x(c) + 3} y={top + 10} fontSize={10} className="fill-foreground font-sans">counted {formatShareBlock(c)}</text>
      {q !== null && <circle cx={x(q)} cy={yl(bowlLossBlock(c, q))} r={5} fill="#0284c7" />}
      <text x={right} y={top + 24} textAnchor="end" fontSize={10} fill="#0284c7" className="font-sans">log loss: lowest at the count</text>
      <text x={right} y={top + 38} textAnchor="end" fontSize={10} fill="#f97316" className="font-sans">proportional score (dashed): best at an end</text>
    </svg>
  )
}

function GapZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, focus, snapshot } = view
  const menu = data.run.menu
  if (!focus) return null
  const share = focus.guessed && focus.right >= 0 ? focus.guessed[focus.right] : null
  const deepest = deepestCountedLevelBlock(focus.world)
  const counted = deepest ? countedShareOfBlock(deepest.counted, focus.right) : null
  const target = focus.target && focus.target.ids.includes(focus.right) ? focus.target.shares[focus.target.ids.indexOf(focus.right)] : null
  const guessedRest = share === null ? null : 1 - share
  return (
    <>
      <div className="grid gap-2 lg:grid-cols-[auto_1fr]">
        <Panel title="The ladder: −ln of the right piece's share">
          <LogLadderBlock loss={share === null ? null : rungsDownBlock(share)} floor={target ? rungsDownBlock(target) : null} height={300} width={230} maxRungs={10} />
        </Panel>
        <Panel title="Only the right piece counts">
          <p className="text-[12.5px] leading-relaxed">
            The right next piece was <b className="font-mono">{pieceLabelBlock(menu[focus.right]?.piece ?? '?')}</b>. Its share, {share === null ? '…' : formatShareBlock(share)}, is the only number that enters the loss here:
            {' '}−ln({share === null ? '…' : share.toPrecision(3)}) = <b>{share === null ? '…' : rungsDownBlock(share).toFixed(3)}</b>.
            The other {menu.length - 1} shares ({guessedRest === null ? '…' : formatShareBlock(guessedRest)} together) are not looked at; they only shrink because the shares add up to one.
          </p>
          <p className="mt-3 text-[11px] text-muted-foreground">Two outcomes, the right piece and everything else, with the right piece's count from the last {deepest?.level ?? '?'} pieces:</p>
          {counted !== null ? <BowlBlock c={counted} q={share} /> : <p className={MISSING}>The right piece is not among the counted top 16 here, so the bowl is not drawn.</p>}
          <p className={NOTE}>Scored the log way, the average loss is lowest when the guess equals the count. Rewarded with the share it gave, a guess would do best putting everything on the more common outcome.</p>
        </Panel>
      </div>
      <Panel title="The gap over training, per area">
        <div className="flex flex-wrap gap-4">
          <AreaLossCurveBlock series={view.series.loss} lastStep={view.lastStep} yMax={Math.ceil(Math.log(menu.length))} cursorStep={view.step} yLabel="answer loss" onPickStep={view.pickStep}
            floor={{ value: 0, label: 'floor: every answer piece is decided' }} ceiling={{ value: Math.log(menu.length), label: `knowing nothing, ln ${menu.length}` }} width={540} height={230} />
          <AreaLossCurveBlock series={view.series.accuracy} lastStep={view.lastStep} yMax={1} cursorStep={view.step} yLabel="answers exactly right" formatY={v => `${Math.round(v * 100)}%`} onPickStep={view.pickStep} width={540} height={230} />
        </div>
        <p className={NOTE}>Drawn-batch loss at this step: {snapshot?.drawn_loss?.toFixed(3) ?? '…'}. The floor is shown for answer pieces only: the maths decides each, so it is 0. The floor for question pieces waits on their true shares (sg-c4d3ce).</p>
      </Panel>
    </>
  )
}

// ── the loop ────────────────────────────────────────────────────────────────

function LoopZoom({ view }: { view: TrainingPictureViewBlock }) {
  const { data, focus, snapshot } = view
  const menu = data.run.menu
  if (!focus) return null
  const slopes = focus.scoreSlopes
  const shares = focus.guessed
  const shown = slopes ? [...slopes.keys()].sort((a, b) => Math.abs(slopes[b]) - Math.abs(slopes[a])).slice(0, 14) : []
  const gap = slopes && shares ? scoreSlopeGapBlock(slopes, shares, focus.right) : null
  const groups = snapshot ? groupTableSizesBlock(snapshot.tables, trainingTableGroupBlock) : []
  const back = [...groups].reverse()
  const maxSlope = Math.max(1e-12, ...shown.map(id => Math.abs(slopes![id])))
  return (
    <>
      <Panel title="The slope at the scores: share − 1 on the right piece, share on every other">
        {slopes ? (
          <svg width={800} height={130} viewBox="0 0 800 130" role="img" aria-label="The slope on each score" className="text-foreground">
            <line x1={0} y1={65} x2={800} y2={65} stroke="currentColor" strokeOpacity={0.3} />
            {shown.map((id, i) => {
              const h = (slopes[id] / maxSlope) * 50
              return (
                <g key={id}>
                  <rect x={10 + i * 56} y={h >= 0 ? 65 - h : 65} width={40} height={Math.max(1, Math.abs(h))} fill={id === focus.right ? '#0284c7' : kindColourBlock(menu[id].kind)} fillOpacity={0.85} />
                  <text x={30 + i * 56} y={h >= 0 ? 78 : 60} textAnchor="middle" fontSize={10.5} className="fill-foreground font-mono">{pieceLabelBlock(menu[id].piece)}</text>
                  <text x={30 + i * 56} y={h >= 0 ? 65 - h - 3 : 65 - h + 11} textAnchor="middle" fontSize={9} className="fill-muted-foreground font-mono">{Math.abs(slopes[id]) >= 0.01 ? slopes[id].toFixed(2) : slopes[id].toExponential(0)}</text>
                </g>
              )
            })}
          </svg>
        ) : <p className="text-[12px] text-muted-foreground">…</p>}
        <p className={NOTE}>Recorded by the run, then checked here against share − 1 and share: largest difference {gap === null ? '…' : gap.toExponential(1)}. The right piece is pushed up, every other piece down in proportion to its share.</p>
      </Panel>
      <Panel title="The triangles multiplied back: the slope's size at each part, from the output back to the input">
        <SlopeTrianglesBlock chain log triangles={back.map(g => ({ label: g.group.replace('block ', 'b'), slope: g.slope, colour: '#f97316' }))} each={78} height={130} />
        <p className={NOTE}>Each part's slope is the slope after it multiplied by how that part changes what comes after; the highway lets it pass back without fading. Drawn on a log scale.</p>
      </Panel>
      <Panel title="Many small arrows, one per scored piece, adding into the average">
        <div className="grid gap-4 md:grid-cols-3">
          {(snapshot?.few_weights ?? []).map((f, i) => (
            <div key={i}>
              <p className="text-[11.5px] leading-snug">{data.run.chosen_weights[i]?.what ?? f.table}</p>
              <AveragingArrowsBlock each={f.each_piece} recorded={f.averaged_slope} width={260} height={190} />
              <SlopeTrianglesBlock triangles={[
                { label: 'averaged', slope: f.averaged_slope, note: 'from the slopes' },
                { label: 'nudged', slope: f.nudge_slope, note: 'loss re-measured' },
              ]} each={120} height={110} />
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Step size × slope: how far each part moved">
        <table className="text-[12px]">
          <thead><tr className="text-left text-muted-foreground"><th className="pr-4 font-normal">part</th><th className="pr-4 font-normal">slope size</th><th className="pr-4 font-normal">change size</th><th className="font-normal">change ÷ slope</th></tr></thead>
          <tbody>
            {groups.map(g => (
              <tr key={g.group} className="border-t border-border tabular-nums">
                <td className="py-0.5 pr-4">{g.group}</td><td className="pr-4">{g.slope.toPrecision(3)}</td><td className="pr-4">{g.change ? g.change.toPrecision(3) : 'none'}</td><td>{g.change && g.slope ? (g.change / g.slope).toPrecision(2) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className={MISSING}>The run does not record its step size (learning rate) or how the optimiser rescales slopes, so the change is shown as measured, beside the slope, rather than worked out from them.</p>
      </Panel>
    </>
  )
}

