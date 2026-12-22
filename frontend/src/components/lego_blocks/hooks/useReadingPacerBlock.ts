import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { measurePacerLinesBlock, scrollPacerSurfaceBlock, type ReadingPacerSurfaceBlock } from '@/components/lego_blocks/units/readingPacerSurfaceBlock'
import { appendReadingPaceBlock, type ReadingPaceRecordBlock } from '@/services/lego_blocks/integrations/readingPaceStoreBlock'
import {
  baselineWordsBlock,
  baselineWpmBlock,
  clampPacerWpmBlock,
  pacerLineAtBlock,
  pacerLineIdBlock,
  pacerLineMsBlock,
  PACER_BASELINE_MIN_MS,
  PACER_BASELINE_MIN_WORDS,
  PACER_BASELINE_MS,
  PACER_DEFAULT_WPM,
  PACER_UNATTENDED_MS,
  startingPacerWpmBlock,
  type PacerKeyBlock,
  type PacerLineBlock,
} from '@/services/lego_blocks/units/readingPacerBlock'
import { STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// The reading pacer: a soft band over the line being read, moving at a pace in
// words a minute, and a three-minute baseline that measures the reader's own
// pace. One hook for every reader; each reader only says where its text is
// (ReadingPacerSurfaceBlock).
//
// Timer-free when not playing: one timeout per line while it plays, a
// one-second tick only while a baseline counts down (ENERGY.md). It pauses
// itself after PACER_UNATTENDED_MS with no key, tap or wheel, because its own
// scrolling and page turns look like reading to the reading tracker.

export type PacerPhaseBlock = 'off' | 'pacing' | 'baseline' | 'baseline-end' | 'baseline-done'

export interface PacerBaselineResultBlock { words: number; wpm: number; ms: number }

interface PacerPrefsBlock { wpm: number; baselineWpm: number | null }

const readPrefs = (): PacerPrefsBlock => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEYS.readingPacer) ?? '{}') as Partial<PacerPrefsBlock>
    const baselineWpm = typeof parsed.baselineWpm === 'number' ? parsed.baselineWpm : null
    return { wpm: typeof parsed.wpm === 'number' ? clampPacerWpmBlock(parsed.wpm) : startingPacerWpmBlock(baselineWpm), baselineWpm }
  } catch {
    return { wpm: PACER_DEFAULT_WPM, baselineWpm: null }
  }
}
const writePrefs = (prefs: PacerPrefsBlock) => {
  try { localStorage.setItem(STORAGE_KEYS.readingPacer, JSON.stringify(prefs)) } catch { /* private mode: the pace lasts this visit */ }
}

const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null
  if (!element || !element.closest) return false
  if (element.closest('input, textarea, select')) return true
  return element.isContentEditable && element.closest('[contenteditable="true"]') !== null
}

export interface ReadingPacerOptionsBlock {
  /** Where the reader's text is. A reader that only scrolls gives scrollRef instead. */
  surface?: ReadingPacerSurfaceBlock
  scrollRef?: RefObject<HTMLElement | null>
  filePath: string
  title?: string
  source: ReadingPaceRecordBlock['source']
}

export function useReadingPacerBlock({ surface: given, scrollRef, filePath, title: givenTitle, source }: ReadingPacerOptionsBlock) {
  const scrolled = useMemo(() => scrollPacerSurfaceBlock(() => scrollRef?.current ?? null), [scrollRef])
  const surface = given ?? scrolled
  const title = givenTitle ?? (filePath.split('/').pop() ?? filePath).replace(/\.[^.]+$/, '')
  const [phase, setPhase] = useState<PacerPhaseBlock>('off')
  const [playing, setPlaying] = useState(false)
  const [wpm, setWpmState] = useState(() => readPrefs().wpm)
  const [line, setLine] = useState<PacerLineBlock | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [leftMs, setLeftMs] = useState(0)
  const [result, setResult] = useState<PacerBaselineResultBlock | null>(null)

  const phaseRef = useRef(phase)
  phaseRef.current = phase
  const playingRef = useRef(playing)
  playingRef.current = playing
  const wpmRef = useRef(wpm)
  wpmRef.current = wpm
  const surfaceRef = useRef(surface)
  surfaceRef.current = surface
  const linesRef = useRef<PacerLineBlock[]>([])
  const indexRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const lastHumanRef = useRef(Date.now())
  const movingRef = useRef(false)
  const seenRef = useRef(new Map<string, PacerLineBlock>())
  const baselineRef = useRef<{ key: PacerKeyBlock; startMs: number; endMs: number }>({ key: [0, 0, 0], startMs: 0, endMs: 0 })

  const clearTimer = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
  }

  const measure = useCallback(() => {
    const lines = measurePacerLinesBlock(surfaceRef.current)
    linesRef.current = lines
    if (phaseRef.current === 'baseline') for (const l of lines) seenRef.current.set(pacerLineIdBlock(l.key), l)
    return lines
  }, [])

  const show = useCallback((index: number) => {
    indexRef.current = index
    setLine(linesRef.current[index] ?? null)
  }, [])

  const pause = useCallback((why: string | null) => {
    clearTimer()
    setPlaying(false)
    setNotice(why)
  }, [])

  const step = useCallback(async () => {
    timerRef.current = null
    if (!playingRef.current || phaseRef.current !== 'pacing') return
    if (Date.now() - lastHumanRef.current > PACER_UNATTENDED_MS) {
      pause('Paused after five quiet minutes. Press Space to go on.')
      return
    }
    const next = indexRef.current + 1
    if (next < linesRef.current.length) {
      show(next)
    } else {
      const last = linesRef.current[linesRef.current.length - 1]
      movingRef.current = true
      const moved = last ? await surfaceRef.current.advance(last.top + last.height) : false
      const lines = measure()
      movingRef.current = false
      if (!moved || lines.length === 0) {
        pause(moved ? 'No more text here.' : 'End of the text.')
        return
      }
      show(0)
    }
    const current = linesRef.current[indexRef.current]
    if (current && playingRef.current) timerRef.current = window.setTimeout(() => { void step() }, pacerLineMsBlock(current.words, wpmRef.current))
  }, [measure, pause, show])

  const play = useCallback(() => {
    clearTimer()
    lastHumanRef.current = Date.now()
    setNotice(null)
    setPlaying(true)
    playingRef.current = true
    if (!linesRef.current.length) measure()
    const current = linesRef.current[indexRef.current] ?? linesRef.current[0]
    if (!current) { pause('No text on screen to pace.'); return }
    show(Math.max(0, linesRef.current.indexOf(current)))
    timerRef.current = window.setTimeout(() => { void step() }, pacerLineMsBlock(current.words, wpmRef.current))
  }, [measure, pause, show, step])

  const start = useCallback(() => {
    setPhase('pacing')
    phaseRef.current = 'pacing'
    setResult(null)
    measure()
    show(0)
    play()
    // The phone's bars leave as the pacer takes the screen, and the lines move with them.
    window.setTimeout(() => { if (phaseRef.current === 'pacing') { const id = linesRef.current[indexRef.current] ? pacerLineIdBlock(linesRef.current[indexRef.current].key) : null; const lines = measure(); show(Math.max(0, id ? lines.findIndex(l => pacerLineIdBlock(l.key) === id) : 0)) } }, 400)
  }, [measure, play, show])

  const stop = useCallback(() => {
    clearTimer()
    setPlaying(false)
    setPhase('off')
    setLine(null)
    setNotice(null)
    setResult(null)
    linesRef.current = []
  }, [])

  const setWpm = useCallback((next: number) => {
    const value = clampPacerWpmBlock(next)
    setWpmState(value)
    wpmRef.current = value
    writePrefs({ ...readPrefs(), wpm: value })
    restartRef.current()
  }, [])

  const moveLine = useCallback((by: number) => {
    const lines = linesRef.current
    if (!lines.length) return
    show(Math.min(lines.length - 1, Math.max(0, indexRef.current + by)))
    if (playingRef.current) play()
  }, [play, show])

  // A new pace applies to the line showing now, not from the next one.
  const restartRef = useRef<() => void>(() => undefined)
  restartRef.current = () => { if (playingRef.current && phaseRef.current === 'pacing') play() }

  const startBaseline = useCallback(() => {
    clearTimer()
    setPlaying(false)
    const lines = measure()
    const from = lines[indexRef.current] ?? lines[0]
    if (!from) { setNotice('No text on screen to measure.'); return }
    seenRef.current = new Map(lines.slice(lines.indexOf(from)).map(l => [pacerLineIdBlock(l.key), l]))
    const startMs = Date.now()
    baselineRef.current = { key: from.key, startMs, endMs: 0 }
    setLine(from)
    setNotice(null)
    setResult(null)
    setLeftMs(PACER_BASELINE_MS)
    setPhase('baseline')
    phaseRef.current = 'baseline'
  }, [measure])

  const endBaseline = useCallback(() => {
    if (phaseRef.current !== 'baseline') return
    baselineRef.current.endMs = Math.min(Date.now(), baselineRef.current.startMs + PACER_BASELINE_MS)
    measure()
    setLine(null)
    setPhase('baseline-end')
    phaseRef.current = 'baseline-end'
  }, [measure])

  const finishBaselineAt = useCallback((last: PacerLineBlock) => {
    seenRef.current.set(pacerLineIdBlock(last.key), last)
    const { key, startMs, endMs } = baselineRef.current
    const words = baselineWordsBlock(seenRef.current, key, last.key)
    const ms = endMs - startMs
    setResult({ words, wpm: baselineWpmBlock(words, ms), ms })
    setLine(last)
    setPhase('baseline-done')
    phaseRef.current = 'baseline-done'
  }, [])

  const saveBaseline = useCallback(async (summary: string) => {
    if (!result || result.words < PACER_BASELINE_MIN_WORDS || result.ms < PACER_BASELINE_MIN_MS) return
    const { startMs, endMs } = baselineRef.current
    const text = summary.trim()
    await appendReadingPaceBlock({
      kind: 'baseline',
      key: `baseline|${filePath}|${startMs}`,
      source,
      filePath,
      title,
      method: 'measured',
      startMs,
      endMs,
      activeMs: endMs - startMs,
      words: result.words,
      wpm: result.wpm,
      ...(text ? { summary: text.slice(0, 500) } : {}),
      recordedAt: Date.now(),
    })
    const next = startingPacerWpmBlock(result.wpm)
    writePrefs({ wpm: next, baselineWpm: result.wpm })
    setWpmState(next)
    wpmRef.current = next
    setPhase('pacing')
    phaseRef.current = 'pacing'
    setResult(null)
    setLine(linesRef.current[indexRef.current] ?? null)
    setNotice(next > result.wpm ? `Pace set to ${next}, a little above your ${result.wpm}.` : `Saved your ${result.wpm}. The pacer goes up to ${next}.`)
  }, [filePath, result, source, title])

  const leaveBaseline = useCallback(() => {
    setPhase('pacing')
    phaseRef.current = 'pacing'
    setResult(null)
    setNotice(null)
    setLine(measure()[0] ?? null)
    indexRef.current = 0
  }, [measure])

  // The baseline's clock: the end, and a tick for the countdown shown.
  useEffect(() => {
    if (phase !== 'baseline') return
    const end = window.setTimeout(endBaseline, PACER_BASELINE_MS)
    const tick = window.setInterval(() => setLeftMs(Math.max(0, baselineRef.current.startMs + PACER_BASELINE_MS - Date.now())), 1000)
    return () => { window.clearTimeout(end); window.clearInterval(tick) }
  }, [endBaseline, phase])

  // Listening, only while on: keys, taps and scrolls, in this window and in
  // every frame the reader's text is in (a book's pages are iframes).
  const on = phase !== 'off'
  useEffect(() => {
    if (!on) return
    const docs = new Set<Document>([document])
    let frame = 0
    let settle = 0
    const offsetOf = (doc: Document) => {
      const entry = surfaceRef.current.roots().find(r => (r.root.ownerDocument ?? r.root) === doc)
      return entry ? { x: entry.offsetX, y: entry.offsetY } : { x: 0, y: 0 }
    }
    const follow = () => {
      if (movingRef.current) return
      const id = linesRef.current[indexRef.current] ? pacerLineIdBlock(linesRef.current[indexRef.current].key) : null
      const lines = measure()
      bindFrames()
      if (phaseRef.current === 'pacing' || phaseRef.current === 'baseline-done') {
        const same = id ? lines.findIndex(l => pacerLineIdBlock(l.key) === id) : -1
        if (same >= 0 || phaseRef.current === 'pacing') show(Math.max(0, same))
      }
    }
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => { frame = 0; follow() })
    }
    const human = () => { lastHumanRef.current = Date.now() }
    const later = () => { window.clearTimeout(settle); settle = window.setTimeout(follow, 600) }
    const onKey = (event: KeyboardEvent) => {
      human()
      later()
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      const current = phaseRef.current
      let handled = true
      if (event.key === 'Escape') stop()
      else if (current !== 'pacing') handled = false
      else if (event.key === ' ') { if (playingRef.current) pause(null); else play() }
      else if (event.key === 'ArrowUp') setWpm(wpmRef.current + 10)
      else if (event.key === 'ArrowDown') setWpm(wpmRef.current - 10)
      else if (event.key === 'ArrowRight') moveLine(1)
      else if (event.key === 'ArrowLeft') moveLine(-1)
      else handled = false
      if (handled) { event.preventDefault(); event.stopPropagation() }
    }
    const onClick = (event: MouseEvent) => {
      const doc = (event.target as Node | null)?.ownerDocument ?? document
      const target = event.target as HTMLElement | null
      if (target?.closest?.('a, button, input, textarea, select, [role="button"], [data-pacer-control]')) return
      if ((doc.getSelection()?.toString() ?? '').trim()) return
      const { x, y } = offsetOf(doc)
      const lines = measure()
      if (!lines.length) return
      const at = lines[pacerLineAtBlock(lines, event.clientX + x, event.clientY + y)]
      if (phaseRef.current === 'baseline-end') finishBaselineAt(at)
      else if (phaseRef.current === 'pacing') { show(lines.indexOf(at)); if (playingRef.current) play() }
    }
    const bind = (doc: Document) => {
      doc.addEventListener('keydown', onKey, true)
      doc.addEventListener('pointerdown', human, true)
      doc.addEventListener('wheel', human, { capture: true, passive: true })
      doc.addEventListener('touchstart', human, { capture: true, passive: true })
      doc.addEventListener('pointerup', later, true)
      doc.addEventListener('scroll', onScroll, { capture: true, passive: true })
      doc.addEventListener('click', onClick)
    }
    const unbind = (doc: Document) => {
      doc.removeEventListener('keydown', onKey, true)
      doc.removeEventListener('pointerdown', human, true)
      doc.removeEventListener('wheel', human, true)
      doc.removeEventListener('touchstart', human, true)
      doc.removeEventListener('pointerup', later, true)
      doc.removeEventListener('scroll', onScroll, true)
      doc.removeEventListener('click', onClick)
    }
    const bindFrames = () => {
      for (const entry of surfaceRef.current.roots()) {
        const doc = entry.root.nodeType === Node.DOCUMENT_NODE ? (entry.root as Document) : entry.root.ownerDocument
        if (doc && !docs.has(doc)) { docs.add(doc); bind(doc) }
      }
    }
    // Away from the app, the pacer stops: it never reads on with nobody there.
    const onHidden = () => { if (document.visibilityState === 'hidden' && playingRef.current) pause('Paused while the app was in the background. Press Space or ▶ to go on.') }
    bind(document)
    bindFrames()
    window.addEventListener('resize', onScroll)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      window.removeEventListener('resize', onScroll)
      document.removeEventListener('visibilitychange', onHidden)
      for (const doc of docs) unbind(doc)
    }
  }, [finishBaselineAt, measure, moveLine, on, pause, play, setWpm, show, stop])

  useEffect(() => () => clearTimer(), [])

  return {
    phase, playing, wpm, line, notice, leftMs, result,
    /** How long the line showing is held, for the band's fill. */
    lineMs: line ? pacerLineMsBlock(line.words, wpm) : 0,
    baselineWpm: readPrefs().baselineWpm,
    start, stop, play, pause: () => pause(null), setWpm,
    startBaseline, endBaseline, saveBaseline, leaveBaseline,
    tooShort: result !== null && result.ms < PACER_BASELINE_MIN_MS,
    tooFewWords: result !== null && result.words < PACER_BASELINE_MIN_WORDS,
  }
}
