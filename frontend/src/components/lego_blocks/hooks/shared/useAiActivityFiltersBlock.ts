import { useCallback, useMemo, useState } from 'react'
import { calendarRangeBlock } from '@/services/lego_blocks/units/aiActivityRangeBlock'
import { getJsonStorageItem, setJsonStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// Local preset list — the shared DashboardRangePreset is tuned for the file
// dashboard above and doesn't include the 6m midpoint that's useful for
// month-over-month evolution watching.
export type AiActivityPreset = '7d' | '30d' | '90d' | '180d' | '365d' | 'all'

export const AI_ACTIVITY_PRESETS: ReadonlyArray<{
  id: AiActivityPreset
  label: string
  /** Days back from today. `null` = no cap (everything cached). */
  days: number | null
}> = [
  { id: '7d', label: '7d', days: 7 },
  { id: '30d', label: '30d', days: 30 },
  { id: '90d', label: '90d', days: 90 },
  { id: '180d', label: '6m', days: 180 },
  { id: '365d', label: '1y', days: 365 },
  { id: 'all', label: 'all', days: null },
]

export type AiSourceFilter = 'all' | 'claude-code' | 'codex' | 'chatgpt' | 'grok' | 'reading'

/** Whose time is on screen. `me` (default) is the person's own sittings — what
 *  they typed and the work it asked for. `agents` is work other sessions or
 *  launchers asked for. `both` shows them together, always drawn apart. */
export type AiActorView = 'me' | 'agents' | 'both'
export const AI_ACTOR_VIEWS: ReadonlyArray<{ id: AiActorView; label: string }> = [
  { id: 'me', label: 'Me' },
  { id: 'agents', label: 'Agents' },
  { id: 'both', label: 'Me + agents' },
]

/** Sub-source filter shown only when the "Reading" source pill is active. Acts
 *  as a second filter dimension within reading — the way the project chips
 *  filter AI sessions. 'all' shows every reading-family source. */
export type ReadingSourceFilter =
  | 'all'
  | 'memorized'
  | 'reading-md'
  | 'reading-draw'
  | 'reading-pdf'
  | 'reading-epub'
  | 'working-app'

/** A named calendar range used as a whole-panel data filter. */
export interface CustomRange {
  /** Stable id for active-state matching (e.g. 'week', 'lastweek', 'month'). */
  id: string
  /** Short label for the active-range chip (e.g. 'This week'). */
  label: string
  startIso: string
  endIso: string
}

function readStoredActorView(): AiActorView {
  const v = getJsonStorageItem<unknown>(STORAGE_KEYS.aiActivityActorView, 'me')
  return v === 'agents' || v === 'both' ? v : 'me'
}

const PRESET_STORAGE_KEY = 'thinkspc.aiActivity.preset.v1'
const SOURCE_FILTER_STORAGE_KEY = 'thinkspc.aiActivity.sourceFilter.v1'
const READING_SOURCE_STORAGE_KEY = 'thinkspc.aiActivity.readingSource.v1'
const VALID_PRESET_IDS = new Set(AI_ACTIVITY_PRESETS.map(p => p.id))
const VALID_SOURCE_FILTERS: ReadonlySet<AiSourceFilter> = new Set([
  'all',
  'claude-code',
  'codex',
  'chatgpt',
  'grok',
  'reading',
])
const VALID_READING_SOURCES: ReadonlySet<ReadingSourceFilter> = new Set([
  'all',
  'memorized',
  'reading-md',
  'reading-draw',
  'reading-pdf',
  'reading-epub',
  'working-app',
])

function readStoredSourceFilter(): AiSourceFilter | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SOURCE_FILTER_STORAGE_KEY)
    // Migrate the pre-umbrella 'goodnotes' pill onto the unified 'reading' pill.
    if (raw === 'goodnotes') return 'reading'
    if (raw && VALID_SOURCE_FILTERS.has(raw as AiSourceFilter)) {
      return raw as AiSourceFilter
    }
  } catch {
    /* localStorage unavailable */
  }
  return null
}

function writeStoredSourceFilter(value: AiSourceFilter): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SOURCE_FILTER_STORAGE_KEY, value)
  } catch {
    /* localStorage unavailable */
  }
}

function readStoredReadingSource(): ReadingSourceFilter | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(READING_SOURCE_STORAGE_KEY)
    if (raw && VALID_READING_SOURCES.has(raw as ReadingSourceFilter)) {
      return raw as ReadingSourceFilter
    }
  } catch {
    /* localStorage unavailable */
  }
  return null
}

function writeStoredReadingSource(value: ReadingSourceFilter): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(READING_SOURCE_STORAGE_KEY, value)
  } catch {
    /* localStorage unavailable */
  }
}

function readStoredPreset(): AiActivityPreset | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY)
    if (raw && VALID_PRESET_IDS.has(raw as AiActivityPreset)) {
      return raw as AiActivityPreset
    }
  } catch {
    /* localStorage unavailable */
  }
  return null
}

function writeStoredPreset(preset: AiActivityPreset): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PRESET_STORAGE_KEY, preset)
  } catch {
    /* localStorage unavailable */
  }
}

/** What the AI activity card is narrowed to: which days, whose time, which source. Each choice but a calendar range is kept on this device.
 *  `whole` is for a place without those menus, which could not say what is left out: all sources, and whose time it gives. */
export function useAiActivityFiltersBlock(initialPreset: AiActivityPreset, todayIso: string, whole?: AiActorView) {
  // Persisted choice wins over the caller's initialPreset so the user's range
  // stays put across reloads (and across HMR-preserved component state).
  const [preset, setPresetState] = useState<AiActivityPreset>(
    () => (whole ? initialPreset : readStoredPreset() ?? initialPreset),
  )
  // A calendar-relative override (this week / last week / this month). When
  // set it replaces the preset-derived range for ALL aggregations. Picking a
  // preset pill clears it so the two range controls never silently conflict.
  const [pickedRange, setCustomRangeState] = useState<CustomRange | null>(null)
  // "This week" means the week of today, not of the day it was picked.
  const customRange = useMemo<CustomRange | null>(
    () => pickedRange && { ...pickedRange, ...calendarRangeBlock(pickedRange.id, todayIso) },
    [pickedRange, todayIso],
  )
  const setPreset = useCallback((next: AiActivityPreset) => {
    writeStoredPreset(next)
    setPresetState(next)
    setCustomRangeState(null)
  }, [])
  const setCustomRange = useCallback((range: CustomRange | null) => {
    setCustomRangeState(range)
  }, [])
  const [sourceFilter, setSourceFilterState] = useState<AiSourceFilter>(
    () => (whole ? 'all' : readStoredSourceFilter() ?? 'all'),
  )
  const setSourceFilter = useCallback((next: AiSourceFilter) => {
    writeStoredSourceFilter(next)
    setSourceFilterState(next)
  }, [])
  const [actorView, setActorViewState] = useState<AiActorView>(() => whole ?? readStoredActorView())
  const setActorView = useCallback((next: AiActorView) => {
    setJsonStorageItem(STORAGE_KEYS.aiActivityActorView, next)
    setActorViewState(next)
  }, [])
  const [readingSource, setReadingSourceState] = useState<ReadingSourceFilter>(
    () => (whole ? 'all' : readStoredReadingSource() ?? 'all'),
  )
  const setReadingSource = useCallback((next: ReadingSourceFilter) => {
    writeStoredReadingSource(next)
    setReadingSourceState(next)
  }, [])

  return { preset, setPreset, customRange, setCustomRange, sourceFilter, setSourceFilter, actorView, setActorView, readingSource, setReadingSource }
}
