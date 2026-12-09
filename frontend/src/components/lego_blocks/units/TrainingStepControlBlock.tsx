// The one control of a training picture: which snapshot is shown, scrubbed
// with a slider or played. The slider moves over the snapshots in order, so a
// log-spaced schedule plays the fast early change and the slow late one at the
// same pace. While playing it moves on only once the shown snapshot has
// loaded, so no step is skipped; it stops by itself at the last one. A timer
// runs only while playing.
import { useEffect } from 'react'
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { formatStepBlock } from '@/services/lego_blocks/units/trainingPictureMathBlock'

export interface TrainingStepControlBlockProps {
  steps: number[]
  index: number
  onIndex: (index: number) => void
  playing: boolean
  onPlaying: (playing: boolean) => void
  /** False while the shown snapshot is still loading. */
  ready: boolean
  /** Milliseconds each snapshot stays while playing. */
  pace?: number
}

const BUTTON = 'inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-foreground hover:bg-muted disabled:opacity-40'

export default function TrainingStepControlBlock({ steps, index, onIndex, playing, onPlaying, ready, pace = 320 }: TrainingStepControlBlockProps) {
  const last = steps.length - 1
  useEffect(() => {
    if (!playing || !ready) return
    if (index >= last) { onPlaying(false); return }
    const timer = window.setTimeout(() => onIndex(index + 1), pace)
    return () => window.clearTimeout(timer)
  }, [playing, ready, index, last, pace, onIndex, onPlaying])

  return (
    <div data-training-step-control className="flex flex-wrap items-center gap-2 font-sans">
      <button type="button" className={BUTTON} aria-label={playing ? 'Pause' : 'Play'} onClick={() => {
        if (!playing && index >= last) onIndex(0)
        onPlaying(!playing)
      }}>
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
      <button type="button" className={BUTTON} aria-label="Previous snapshot" disabled={index <= 0} onClick={() => { onPlaying(false); onIndex(index - 1) }}><SkipBack className="h-3.5 w-3.5" /></button>
      <button type="button" className={BUTTON} aria-label="Next snapshot" disabled={index >= last} onClick={() => { onPlaying(false); onIndex(index + 1) }}><SkipForward className="h-3.5 w-3.5" /></button>
      <input
        type="range" min={0} max={last} step={1} value={index}
        aria-label="Training step"
        onChange={e => { onPlaying(false); onIndex(Number(e.target.value)) }}
        className="h-2 min-w-[160px] flex-1 cursor-pointer accent-sky-600"
      />
      <span className="min-w-[190px] text-right text-[13px] tabular-nums text-foreground">
        step <b>{formatStepBlock(steps[index] ?? 0)}</b> <span className="text-muted-foreground">of {formatStepBlock(steps[last] ?? 0)}</span>
        {!ready && <span className="ml-1.5 text-muted-foreground">loading…</span>}
      </span>
    </div>
  )
}
