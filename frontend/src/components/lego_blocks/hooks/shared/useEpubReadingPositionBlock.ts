import { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  readEpubReadingPositionBlock,
  writeEpubReadingPositionBlock,
  type EpubReadingPositionEntryBlock,
} from '@/services/lego_blocks/units/epubReaderBlock'
import { pushReadingPositionsOrch, readRoamedEpubReadingPositionOrch } from '@/services/orchestrators/pdfReadingPositionSyncOrch'

const VAULT_PUSH_DEBOUNCE_MS_BLOCK = 5000

export interface EpubReadingPlaceBlock {
  /** Begins an opening. `best` is the newest place known by the time it is asked for. */
  begin: () => {
    best: () => EpubReadingPositionEntryBlock | null
    /** A newer place from another device that came after `used`; null when there is none, or the reader has begun. */
    later: (used: EpubReadingPositionEntryBlock | null) => Promise<EpubReadingPositionEntryBlock | null>
  }
  /** The reader has done something: from here, where the book is is where they are. */
  touch: () => void
  record: (cfi: string, fraction: number) => void
}

/* A book's place, on this device and between devices, by the PDF reader's
   rules (usePdfReadingPositionBlock): nothing is recorded until the reader
   touches the book, or opening it would stamp an old place with "now" and
   beat the newer one another device wrote. `shared` is off for a book
   assembled in memory, whose place is this device's own. */
export function useEpubReadingPositionBlock(path: string, shared: boolean): EpubReadingPlaceBlock {
  const touchedRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  const push = useCallback(() => {
    if (timerRef.current === null) return
    window.clearTimeout(timerRef.current)
    timerRef.current = null
    void pushReadingPositionsOrch()
  }, [])

  useEffect(() => {
    /* On iOS this is the last thing heard before the process may be killed. */
    const onHidden = () => { if (document.visibilityState === 'hidden') push() }
    document.addEventListener('visibilitychange', onHidden)
    window.addEventListener('pagehide', push)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', push)
      push()
    }
  }, [path, push])

  return useMemo(() => ({
    begin: () => {
      touchedRef.current = false
      let roamed: EpubReadingPositionEntryBlock | null = null
      const asked = shared
        ? readRoamedEpubReadingPositionOrch(path).then((entry) => { roamed = entry; return entry })
        : Promise.resolve(null)
      const newer = (entry: EpubReadingPositionEntryBlock | null, than: EpubReadingPositionEntryBlock | null) =>
        entry !== null && (than === null || entry.at > than.at)
      /* Kept with its own time: this device was not there. */
      const adopt = (entry: EpubReadingPositionEntryBlock) => { writeEpubReadingPositionBlock(path, entry.cfi, entry.fraction, entry.at); return entry }
      return {
        best: () => {
          const own = readEpubReadingPositionBlock(path)
          return newer(roamed, own) ? adopt(roamed!) : own
        },
        later: async (used) => {
          const entry = await asked
          return !touchedRef.current && newer(entry, used) ? adopt(entry!) : null
        },
      }
    },
    touch: () => { touchedRef.current = true },
    record: (cfi, fraction) => {
      if (!touchedRef.current) return
      writeEpubReadingPositionBlock(path, cfi, fraction)
      if (!shared) return
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(push, VAULT_PUSH_DEBOUNCE_MS_BLOCK)
    },
  }), [path, push, shared])
}
