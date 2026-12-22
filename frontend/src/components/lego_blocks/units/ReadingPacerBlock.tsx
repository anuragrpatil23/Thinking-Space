import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Pause, Play, Plus, Ruler, Timer, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useReadingPacerBlock, type ReadingPacerOptionsBlock } from '@/components/lego_blocks/hooks/useReadingPacerBlock'

// The reading pacer's button, band and controls, for any reader that says
// where its text is. The band lies over the page and never touches it, so a
// note's markdown stays as it is on disk.

const clock = (ms: number) => {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export interface ReadingPacerBlockProps extends ReadingPacerOptionsBlock {
  /** The reader's toolbar (PDF, book) or a note's header. */
  look?: 'toolbar' | 'header'
  disabled?: boolean
}

export function ReadingPacerBlock({ look = 'toolbar', disabled, ...options }: ReadingPacerBlockProps) {
  const pacer = useReadingPacerBlock(options)
  const [summary, setSummary] = useState('')
  const on = pacer.phase !== 'off'
  const title = on ? 'Stop the reading pacer (Esc)' : 'Reading pacer: a band that moves down the lines at your pace'
  const toggle = () => { if (on) pacer.stop(); else pacer.start() }

  const button = look === 'toolbar' ? (
    <Button type="button" variant="ghost" size="sm" className={cn('w-8 border border-transparent px-0', on && 'bg-muted text-foreground')} onClick={toggle} disabled={disabled} title={title} aria-pressed={on}>
      <Ruler className="h-4 w-4" strokeWidth={1.75} />
    </Button>
  ) : (
    <button type="button" onClick={toggle} disabled={disabled} title={title} aria-label="Reading pacer" aria-pressed={on} className={cn('rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50', on && 'bg-muted text-foreground')}>
      <Ruler className="h-4 w-4" />
    </button>
  )

  const line = pacer.line
  const band = line && (pacer.phase === 'pacing' || pacer.phase === 'baseline-done') ? (
    <div aria-hidden="true" className="pointer-events-none fixed z-[80] rounded-control bg-info-vivid/15 ring-1 ring-info-vivid/40 transition-[top,left,width,height] duration-150 motion-reduce:transition-none" style={{ left: line.left - 6, top: line.top - 2, width: line.width + 12, height: line.height + 4 }} />
  ) : line && pacer.phase === 'baseline' ? (
    <div aria-hidden="true" className="pointer-events-none fixed z-[80] w-1 rounded-control bg-info-solid" style={{ left: line.left - 10, top: line.top, height: line.height }} />
  ) : null

  const iconButton = 'h-7 w-7 px-0'
  let body: JSX.Element
  if (pacer.phase === 'baseline') {
    body = (
      <>
        <span className="px-1 text-caption text-muted-foreground">Read as you always do, from the marked line.</span>
        <span className="tabular-nums px-1 text-body font-medium">{clock(pacer.leftMs)}</span>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={pacer.endBaseline}>Done</Button>
      </>
    )
  } else if (pacer.phase === 'baseline-end') {
    body = (
      <>
        <span className="px-1 text-body">Tap the last line you read.</span>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={pacer.leaveBaseline}>Cancel</Button>
      </>
    )
  } else if (pacer.phase === 'baseline-done' && pacer.result) {
    body = pacer.tooShort || pacer.tooFewWords ? (
      <>
        <span className="px-1 text-body">{pacer.tooShort ? `Only ${clock(pacer.result.ms)}: read for at least a minute to tell a pace.` : `Only ${pacer.result.words} words: too few to tell a pace. Try a longer stretch.`}</span>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={pacer.startBaseline}>Try again</Button>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={pacer.leaveBaseline}>Close</Button>
      </>
    ) : (
      <form className="flex flex-wrap items-center gap-1" onSubmit={(event) => { event.preventDefault(); void pacer.saveBaseline(summary).then(() => setSummary('')) }}>
        <span className="px-1 text-body"><span className="font-medium">{pacer.result.wpm} words a minute</span> <span className="text-muted-foreground">({pacer.result.words} words in {clock(pacer.result.ms)})</span></span>
        <input value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="In one line, what was it about?" aria-label="In one line, what was it about?" className="h-7 w-64 rounded-control border border-border bg-background px-2 text-body" />
        <Button type="submit" size="sm" className="h-7 px-2">Save</Button>
        <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={pacer.leaveBaseline}>Discard</Button>
      </form>
    )
  } else {
    body = (
      <>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={pacer.playing ? pacer.pause : pacer.play} title={pacer.playing ? 'Pause (Space)' : 'Go (Space)'}>
          {pacer.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={() => pacer.setWpm(pacer.wpm - 10)} title="Slower (↓)"><Minus className="h-4 w-4" /></Button>
        <span className="min-w-[5.5rem] text-center text-body tabular-nums" title={pacer.baselineWpm ? `Your measured pace: ${pacer.baselineWpm}` : 'Measure your pace to start from it'}>{pacer.wpm} a minute</span>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={() => pacer.setWpm(pacer.wpm + 10)} title="Faster (↑)"><Plus className="h-4 w-4" /></Button>
        <div className="mx-1 h-4 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2" onClick={pacer.startBaseline} title="Three minutes of your own reading, then tap where you stopped">
          <Timer className="h-4 w-4" />Measure my pace
        </Button>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={pacer.stop} title="Stop (Esc)"><X className="h-4 w-4" /></Button>
      </>
    )
  }

  return (
    <>
      {button}
      {on && createPortal(
        <>
          {band}
          <div data-pacer-control role="toolbar" aria-label="Reading pacer" className="fixed bottom-6 left-1/2 z-[80] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col items-center gap-1">
            {pacer.notice && <div role="status" className="rounded-control bg-popover px-2 py-1 text-caption text-muted-foreground shadow-float">{pacer.notice}</div>}
            <div className="flex flex-wrap items-center gap-0.5 rounded-panel border border-border bg-popover px-1.5 py-1 shadow-float">{body}</div>
          </div>
        </>,
        document.body,
      )}
    </>
  )
}
