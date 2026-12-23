import { useCallback, useEffect, useRef, useState } from 'react'

import type { CanvasTile } from '@/components/lego_blocks/hooks/shared/useCanvasTilesBlock'
import type { CanvasStorageAdapter } from '@/services/lego_blocks/integrations/canvasStorageBlock'
import { tellFailureBlock } from '@/services/lego_blocks/units/debugLogBlock'
import { saveRetryDelayBlock } from '@/services/lego_blocks/units/noteComposerBlock'

const WRITE_DEBOUNCE_MS = 500

/**
 * Loads a board and keeps its file up to date. Nothing is written until the
 * board has been read: until then the screen shows only the starter tiles, and
 * writing those would replace the person's board. What is typed is written a
 * moment later, and at once when the board is left; a write that fails is
 * tried again. See docs/contracts/DURABILITY.md.
 */
export function useCanvasSavingBlock({ storage, tiles, setAllTiles, onWritten }: {
  storage: CanvasStorageAdapter
  tiles: CanvasTile[]
  setAllTiles: (tiles: CanvasTile[]) => void
  onWritten?: (tiles: CanvasTile[]) => void
}): { loaded: boolean } {
  const [loaded, setLoaded] = useState(false)
  const latest = useRef(tiles)
  latest.current = tiles
  const written = useRef(onWritten)
  written.current = onWritten
  const [starting] = useState(tiles)
  const [starters] = useState(() => new Set(tiles.map(tile => tile.id)))
  const loadedRef = useRef(loaded)
  loadedRef.current = loaded
  const waiting = useRef(false)
  const running = useRef<Promise<void>>(Promise.resolve())
  const failures = useRef(0)
  const left = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    let attempt: ReturnType<typeof setTimeout> | undefined
    const load = (failed: number) => {
      storage.read().then((saved) => {
        if (cancelled) return
        if (saved && saved.length > 0) {
          // A post-it made before the board arrived stays on it.
          setAllTiles([...saved, ...latest.current.filter(tile => !starters.has(tile.id))])
        }
        setLoaded(true)
      }, (error: unknown) => {
        if (cancelled) return
        if (failed === 0) tellFailureBlock('Your board could not be read. Nothing is changed in it; it is tried again.', error, 'Home')
        attempt = setTimeout(() => load(failed + 1), saveRetryDelayBlock(failed + 1))
      })
    }
    load(0)
    return () => {
      cancelled = true
      clearTimeout(attempt)
    }
  }, [storage, setAllTiles, starters])

  /** Done when the board as it is now is in its file, also when that write was already on its way. */
  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    if (!waiting.current) return running.current
    waiting.current = false
    const mine = latest.current
    const write = async () => {
      try {
        await storage.write(mine)
        failures.current = 0
        written.current?.(mine)
      } catch (error) {
        waiting.current = true
        failures.current += 1
        if (failures.current === 1) tellFailureBlock('Your board is not saved yet. It is tried again.', error, 'Home')
        if (!left.current) timer.current = setTimeout(() => void flush(), saveRetryDelayBlock(failures.current))
      }
    }
    running.current = write()
    return running.current
  }, [storage])

  useEffect(() => {
    if (!loaded) return
    waiting.current = true
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), WRITE_DEBOUNCE_MS)
  }, [tiles, loaded, flush])

  useEffect(() => {
    left.current = false
    const leave = () => { void flush() }
    const hide = () => { if (document.visibilityState === 'hidden') leave() }
    window.addEventListener('pagehide', leave)
    document.addEventListener('visibilitychange', hide)
    const api = (window as unknown as {
      electronAPI?: { onFlushBeforeQuit?: (handler: (done: () => void) => void) => () => void }
    }).electronAPI
    const offQuit = api?.onFlushBeforeQuit?.(done => { void flush().finally(done) })
    return () => {
      left.current = true
      window.removeEventListener('pagehide', leave)
      document.removeEventListener('visibilitychange', hide)
      offQuit?.()
      leave()
      // Left before the board arrived: what was made is put onto it, once it can be read.
      const made = loadedRef.current ? [] : latest.current.filter(tile => !starters.has(tile.id))
      if (made.length > 0) {
        void storage.read().then(saved => storage.write([...(saved ?? starting), ...made]))
          .catch((error: unknown) => tellFailureBlock('What you put on your board just now could not be saved.', error, 'Home'))
      }
    }
  }, [flush, storage, starters, starting])

  return { loaded }
}
