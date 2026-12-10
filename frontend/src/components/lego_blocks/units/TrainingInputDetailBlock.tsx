// The input a training picture is following, in full: the question and its
// answer as text, then piece by piece as the model reads it, what the model
// gives the piece to be guessed at the training step shown, and the other
// inputs of the saved batch that can be followed instead. It is the body of the
// app's side sheet (the sheet's head carries the question itself). Every number is the run's own, or an exact
// function of one (the loss is minus the log of the share); a share the run
// did not save is said, not drawn.
import type { ReactNode } from 'react'
import type { TrainingFocusBlock, TrainingRunBlock } from '@/services/lego_blocks/units/trainingRunFormatBlock'
import { trainingPieceNameBlock } from '@/services/lego_blocks/units/trainingDiagramLayoutBlock'

export interface TrainingInputDetailBlockProps {
  run: TrainingRunBlock
  /** The position followed; null when the run has none. */
  focus: TrainingFocusBlock | null
  /** The training step whose guess is shown; null while its snapshot loads. */
  step: number | null
  /** Follow the position that guesses the piece at `position + 1` of a window. */
  onPosition: (window: number, position: number) => void
  /** Follow one of the run's chosen positions, which have every share saved. */
  onChosen: (index: number) => void
}

const percent = (share: number) => (share >= 0.9995 ? '100%' : share >= 0.1 ? `${(share * 100).toFixed(1)}%` : share >= 0.001 ? `${(share * 100).toFixed(2)}%` : share > 0 ? 'under 0.1%' : '0%')
const kindWords = (kind: string) => kind.replace(/__/g, ': ').replace(/_/g, ' ')

function SectionBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h3 className="mb-2 text-[15px] font-semibold">{title}</h3>
      {children}
    </section>
  )
}

/** The first position of a question that guesses an answer piece; else its first scored one. */
function firstScoredOf(run: TrainingRunBlock, q: TrainingRunBlock['questions'][number]): number | null {
  const part = run.windows[q.window]?.part ?? []
  let scored: number | null = null
  for (let p = q.start; p < q.start + q.length; p++) {
    if (part[p] === 'a') return p
    if (part[p] === 'q' && scored === null) scored = p
  }
  return scored
}

/** The sheet's head for the position followed: the small line, and the question as its title. */
export function trainingInputDetailHeadBlock(focus: TrainingFocusBlock | null): { kind: string; title: string } {
  const q = focus?.question
  if (!focus) return { kind: 'The input followed', title: 'Nothing to follow' }
  return { kind: `The input followed · ${focus.area}${q ? ` · ${kindWords(q.kind)}` : ''}`, title: q ? q.text.replace(/<end>$/, '').split('<sep>')[0] : `Window ${focus.window + 1}, position ${focus.position + 1}` }
}

export default function TrainingInputDetailBlock({ run, focus, step, onPosition, onChosen }: TrainingInputDetailBlockProps) {
  if (!focus) return <p className="font-sans text-[14px] text-muted-foreground">This run saved no position to follow.</p>
  const w = run.windows[focus.window]
  const q = focus.question
  const answer = q ? q.text.replace(/<end>$/, '').split('<sep>')[1] ?? '' : ''
  const name = (id: number) => trainingPieceNameBlock(run.menu[id]?.piece ?? '?')
  const guessAt = focus.position + 1

  // the guess: the right piece's share, and the pieces the model thinks most likely among those saved
  const guessed = focus.guessed
  const ids = guessed ? (focus.savedIds ?? guessed.map((_, id) => id)) : []
  const top = guessed ? [...ids].sort((a, b) => guessed[b] - guessed[a]).slice(0, 6) : []
  const rightShare = guessed && focus.right >= 0 ? guessed[focus.right] : null
  const targetAt = focus.target ? focus.target.ids.indexOf(focus.right) : -1

  return (
    <div className="font-sans text-[14px] leading-relaxed text-foreground">
      {q
        ? <p className="text-base font-medium"><span className="text-muted-foreground">Answer: </span><span className="font-mono">{answer}</span></p>
        : <p className="text-muted-foreground">The run did not save which question this position belongs to.</p>}

      {q && w && (
        <div>
          <SectionBlock title="Piece by piece">
            <p className="mb-2 text-muted-foreground">The marked piece is the one the model must guess, having read every piece before it. Click another piece to make it the one guessed.</p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: q.length }, (_, k) => q.start + k).map((p) => {
                const scored = p > 0 && (w.part[p - 1] === 'q' || w.part[p - 1] === 'a') && p - 1 >= q.start
                const isGuess = p === guessAt, read = p <= focus.position
                const inAnswer = p > q.start + q.sep
                const cls = `rounded-md px-2 py-1 font-mono text-[13px] leading-tight border ${isGuess ? 'border-primary bg-primary text-primary-foreground' : read ? 'border-border bg-muted/60 text-foreground' : 'border-border/60 text-muted-foreground'} ${inAnswer && !isGuess ? 'italic' : ''}`
                const label = name(w.pieces[p])
                return scored
                  ? <button key={p} type="button" className={`${cls} hover:border-primary`} title={isGuess ? 'The piece to be guessed' : 'Make this the piece guessed'} aria-pressed={isGuess} onClick={() => onPosition(focus.window, p - 1)}>{label}</button>
                  : <span key={p} className={cls} title="Nothing guesses this piece: it is where the question starts">{label}</span>
              })}
            </div>
            <p className="mt-2 text-muted-foreground">Pieces after the answer starts are slanted. Window {focus.window + 1} of {run.windows.length}, position {focus.position + 1} of {w.pieces.length}.</p>
          </SectionBlock>
        </div>
      )}

      <SectionBlock title={step === null ? 'The model’s guess' : `The model’s guess at training step ${step.toLocaleString('en-US')}`}>
        {!guessed ? <p className="text-muted-foreground">{step === null ? 'Loading this training step.' : 'This training step saved no guess for this position.'}</p> : (
          <>
            <p>
              Right piece <span className="font-mono font-semibold">{focus.right >= 0 ? name(focus.right) : '?'}</span>: the model gives it <span className="font-semibold">{rightShare !== null ? percent(rightShare) : 'not saved'}</span>
              {rightShare !== null && rightShare > 0 ? <>, a loss of <span className="font-mono">{(-Math.log(rightShare)).toFixed(3)}</span></> : null}.
            </p>
            {focus.target && (
              <p className="mt-1 text-muted-foreground">
                The outline to fill ({focus.target.label}{focus.target.times !== null ? `, seen ${focus.target.times.toLocaleString('en-US')} times` : ''}) gives it {targetAt >= 0 ? percent(focus.target.shares[targetAt]) : 'no share of its own: it is somewhere in the rest'}.
              </p>
            )}
            <table className="mt-2 w-full border-collapse">
              <tbody>
                {top.map((id) => (
                  <tr key={id}>
                    <td className={`w-[30%] truncate py-1 pr-3 font-mono text-[13px] ${id === focus.right ? 'font-semibold' : ''}`}>{name(id)}</td>
                    <td className="py-0.5"><div className="h-2 rounded-sm bg-muted"><div className={`h-2 rounded-sm ${id === focus.right ? 'bg-primary' : 'bg-foreground/40'}`} style={{ width: `${Math.max(0, Math.min(1, guessed[id])) * 100}%` }} /></div></td>
                    <td className="w-[22%] py-0.5 pl-2 text-right tabular-nums">{percent(guessed[id])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {focus.partial && <p className="mt-1.5 text-muted-foreground">For a piece picked in the batch the run saved the right piece and the 16 most likely; the other shares were not saved.</p>}
          </>
        )}
      </SectionBlock>

      <SectionBlock title="Positions the run saved in full">
        <ul className="flex flex-col gap-0.5">
          {run.chosen_positions.map((c, i) => (
            <li key={i}>
              <button type="button" aria-pressed={focus.index === i} onClick={() => onChosen(i)} className={`w-full rounded px-2 py-1 text-left hover:bg-muted ${focus.index === i ? 'bg-muted font-medium' : ''}`}>
                <span>{c.what}, next <span className="font-mono">{trainingPieceNameBlock(c.next_piece)}</span> <span className="text-muted-foreground">· {run.windows[c.window]?.area}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </SectionBlock>

      <SectionBlock title={`The ${run.questions.length} questions of the saved batch`}>
        <ul className="flex max-h-[420px] flex-col gap-0.5 overflow-y-auto">
          {run.questions.map((item, i) => {
            const at = firstScoredOf(run, item)
            const on = q !== null && item.window === q.window && item.start === q.start
            const text = item.text.replace(/<end>$/, '').split('<sep>')[0]
            return (
              <li key={i}>
                <button type="button" disabled={at === null} aria-pressed={on} onClick={() => { if (at !== null) onPosition(item.window, at) }} title={at === null ? 'Nothing is scored in this question' : 'Follow this question from where its answer starts'} className={`w-full rounded px-2 py-1 text-left hover:bg-muted disabled:opacity-50 ${on ? 'bg-muted font-medium' : ''}`}>
                  <span><span className="text-muted-foreground">{run.windows[item.window]?.area} · </span>{text}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </SectionBlock>
    </div>
  )
}
