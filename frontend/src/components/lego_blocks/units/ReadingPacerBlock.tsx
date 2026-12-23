import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Pause, Play, Plus, Ruler, Timer, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/lego_blocks/units/ui/button'
import { useReadingPacerBlock, type ReadingPacerOptionsBlock } from '@/components/lego_blocks/hooks/useReadingPacerBlock'
import { useNativeChromeImmersionBlock } from '@/components/lego_blocks/hooks/shared/useNativeChromeImmersionBlock'
import { TextFieldBlock } from '@/components/lego_blocks/units/ui/FieldsBlock'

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
  // While it runs the page is for reading: on the iPhone the bars and the
  // dock step aside (they would sit on the controls), as in full-screen reading.
  useNativeChromeImmersionBlock(on)

  // A thin fill along the band: how long this line is held at the pace.
  const fillRef = useRef<HTMLDivElement | null>(null)
  const lineKey = pacer.line ? `${pacer.line.key.join(':')}:${pacer.line.top}` : ''
  useEffect(() => {
    const fill = fillRef.current
    if (!fill || !pacer.playing || pacer.phase !== 'pacing' || !pacer.lineMs) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const run = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: pacer.lineMs, easing: 'linear', fill: 'forwards' })
    return () => run.cancel()
  }, [lineKey, pacer.lineMs, pacer.phase, pacer.playing])

  const button = look === 'toolbar' ? (
    <Button type="button" variant="ghost" size="sm" className={cn('w-8 border border-transparent px-0', on && 'bg-muted text-foreground')} onClick={toggle} disabled={disabled} title={title} aria-pressed={on}>
      <Ruler className="h-4 w-4" strokeWidth={1.75} />
    </Button>
  ) : (
    <button type="button" onClick={toggle} disabled={disabled} title={title} aria-label="Reading pacer" aria-pressed={on} className={cn('ltm-touch-reach rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50', on && 'bg-muted text-foreground')}>
      <Ruler className="h-4 w-4" />
    </button>
  )

  const line = pacer.line
  const band = line && (pacer.phase === 'pacing' || pacer.phase === 'baseline-done') ? (
    <div aria-hidden="true" className="pointer-events-none fixed z-[80] overflow-hidden rounded-control bg-info-vivid/15 ring-1 ring-info-vivid/40 transition-[top,left,width,height] duration-200 ease-out motion-reduce:transition-none" style={{ left: line.left - 6, top: line.top - 2, width: line.width + 12, height: line.height + 4 }}>
      <div ref={fillRef} className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-info-vivid/70" />
    </div>
  ) : line && pacer.phase === 'baseline' ? (
    <div aria-hidden="true" className="pointer-events-none fixed z-[80] w-1 rounded-control bg-info-solid" style={{ left: line.left - 10, top: line.top, height: line.height }} />
  ) : null

  // 28pt with a pointer, 44pt on a touch screen.
  const iconButton = 'h-7 w-7 px-0 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11'
  const textButton = 'h-7 px-2 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:px-3'
  let body: JSX.Element
  if (pacer.phase === 'baseline') {
    body = (
      <>
        <span className="px-1 text-caption text-muted-foreground">Read as you always do, from the marked line.</span>
        <span className="tabular-nums px-1 text-body font-medium">{clock(pacer.leftMs)}</span>
        <Button type="button" variant="ghost" size="sm" className={textButton} onClick={pacer.endBaseline}>Done</Button>
      </>
    )
  } else if (pacer.phase === 'baseline-end') {
    body = (
      <>
        <span className="px-1 text-body">Tap the last line you read.</span>
        <Button type="button" variant="ghost" size="sm" className={textButton} onClick={pacer.leaveBaseline}>Cancel</Button>
      </>
    )
  } else if (pacer.phase === 'baseline-done' && pacer.result) {
    body = pacer.tooShort || pacer.tooFewWords ? (
      <>
        <span className="px-1 text-body">{pacer.tooShort ? `Only ${clock(pacer.result.ms)}: read for at least a minute to tell a pace.` : `Only ${pacer.result.words} words: too few to tell a pace. Try a longer stretch.`}</span>
        <Button type="button" variant="ghost" size="sm" className={textButton} onClick={pacer.startBaseline}>Try again</Button>
        <Button type="button" variant="ghost" size="sm" className={textButton} onClick={pacer.leaveBaseline}>Close</Button>
      </>
    ) : (
      <form className="flex flex-wrap items-center gap-1" onSubmit={(event) => { event.preventDefault(); void pacer.saveBaseline(summary).then(() => setSummary('')) }}>
        <span className="px-1 text-body"><span className="font-medium">{pacer.result.wpm} words a minute</span> <span className="text-muted-foreground">({pacer.result.words} words in {clock(pacer.result.ms)})</span></span>
        <TextFieldBlock value={summary} onChange={setSummary} placeholder="In one line, what was it about?" autoFocus className="w-64 max-w-full" />
        <Button type="submit" size="sm" className={textButton}>Save</Button>
        <Button type="button" variant="ghost" size="sm" className={textButton} onClick={pacer.leaveBaseline}>Discard</Button>
      </form>
    )
  } else {
    body = (
      <>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={pacer.playing ? pacer.pause : pacer.play} title={pacer.playing ? 'Pause (Space)' : 'Go (Space)'}>
          {pacer.playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={() => pacer.setWpm(pacer.wpm - 10)} title="Slower (↓)"><Minus className="h-4 w-4" /></Button>
        <span className="min-w-[4rem] text-center text-body tabular-nums sm:min-w-[6.5rem]" title={pacer.baselineWpm ? `Your measured pace: ${pacer.baselineWpm}` : 'Measure your pace to start from it'}>{pacer.wpm}<span className="max-sm:hidden"> words</span>/min</span>
        <Button type="button" variant="ghost" size="sm" className={iconButton} onClick={() => pacer.setWpm(pacer.wpm + 10)} title="Faster (↑)"><Plus className="h-4 w-4" /></Button>
        <div className="mx-1 h-4 w-px bg-border" />
        <Button type="button" variant="ghost" size="sm" className={cn(textButton, 'gap-1')} onClick={pacer.startBaseline} title="Three minutes of your own reading, then tap where you stopped">
          <Timer className="h-4 w-4" /><span className="max-sm:sr-only">Measure my pace</span>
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
          <div data-pacer-control role="toolbar" aria-label="Reading pacer" style={{ bottom: 'max(1.5rem, calc(var(--ltm-safe-bottom, 0px) + 0.75rem))' }} className="pointer-events-none fixed inset-x-2 z-[80] flex flex-col items-center gap-1 sm:inset-x-4">
            {pacer.notice && <div role="status" className="pointer-events-auto rounded-control bg-popover px-2 py-1 text-caption text-muted-foreground shadow-float">{pacer.notice}</div>}
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-panel border border-border bg-popover px-1.5 py-1 shadow-float">{body}</div>
          </div>
        </>,
        document.body,
      )}
    </>
  )
}
