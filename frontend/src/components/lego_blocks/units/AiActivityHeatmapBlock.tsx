import { useCallback, useEffect, useId, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { ActivityDay } from '@/components/lego_blocks/hooks/shared/useAiActivityBlock'
import { useAiActivityHeatmapSettingsBlock } from '@/components/lego_blocks/hooks/shared/useAiActivityHeatmapSettingsBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useWheelScrollCaptureBlock } from '@/components/lego_blocks/hooks/shared/useWheelScrollCaptureBlock'
import AiActivityHeatmapDayBlock, { type HeatmapLookBlock } from '@/components/lego_blocks/units/AiActivityHeatmapDayBlock'
import AiActivityHeatmapReadoutBlock from '@/components/lego_blocks/units/AiActivityHeatmapReadoutBlock'
import ContextMenuBlock, { type ContextMenuEntryBlock } from '@/components/lego_blocks/units/ui/ContextMenuBlock'
import { RestHatchBlock } from '@/components/lego_blocks/units/WorkMixRingsBlock'
import { cn } from '@/lib/utils'
import {
  currentSetBoxesBlock,
  heatmapColumnsBlock,
  heatmapMonthsBlock,
  isLastDayOfSetBlock,
  stripCellSizeBlock,
} from '@/services/lego_blocks/units/aiActivityHeatmapBlock'
import { isStripRangeBlock } from '@/services/lego_blocks/units/aiActivityStripBlock'
import { foldWorkMixDayBlock } from '@/services/lego_blocks/units/aiActivityWorkMixBlock'
import { isoDayLocalBlock } from '@/services/lego_blocks/units/localDateBlock'
import type { ProjectKindBlock } from '@/services/lego_blocks/units/projectKindBlock'
import { setAiActivityCalendarMode, setAiActivityWorkMixMode } from '@/services/lego_blocks/units/storageKeyBlock'

interface AiActivityHeatmapBlockProps {
  days: ActivityDay[]
  loading?: boolean
  startIso: string
  endIso: string
  /** Today's local day, kept current by the caller. */
  todayIso: string
  /** When set, the days are coloured by that project, and count only it. */
  filterProject?: string | null
  /** The day pressed. */
  selectedDate?: string | null
  onSelectDate?: (date: string | null) => void
  /** Days dragged over, for a comparison. */
  selectedRange?: { startIso: string; endIso: string } | null
  onSelectRange?: (range: { startIso: string; endIso: string } | null) => void
  /** Project name to kind, from `buildProjectKindMapBlock`, for the view by kind
   *  of work. Without it every project is unclassified, and the days stay empty
   *  rather than wrong. */
  kindByProject?: Record<string, ProjectKindBlock>
  /** Entries above the grid's own in its right-click menu, for whoever owns the selection. */
  menuEntries?: ContextMenuEntryBlock[]
  /** A phone page: the plain grid's days grow to fill the width (up to 28px), big enough to tap. */
  fillWidth?: boolean
}

const WEEKDAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', '']
const NO_KINDS: Record<string, ProjectKindBlock> = {}

const CELL_PX = 12
const CELL_GAP = 3
/** Large enough for the day's number. */
const NUMBERED_CELL_PX = 18
/** Large enough for three rings and a disc that is still the largest mark: the disc is what matters. */
const RINGS_CELL_PX = 30
/** Circles touch at one point, and the eye reads the nearest distance: at 3px the rings of neighbours looked joined. */
const RINGS_CELL_GAP = 7

/** Two days, earlier one first. */
function daysBetween(a: string, b: string): { startIso: string; endIso: string } {
  return a < b ? { startIso: a, endIso: b } : { startIso: b, endIso: a }
}

/** How large a day is drawn, and how far from the next. */
function cellSize({ columns, containerWidth, monthLines, strip, workMix, dayNumbers, fillWidth }: {
  columns: number
  containerWidth: number
  monthLines: number
  strip: boolean
  workMix: boolean
  dayNumbers: boolean
  fillWidth: boolean
}): { cellPx: number; cellGap: number } {
  let cellPx = CELL_PX
  let cellGap = CELL_GAP
  if (strip) {
    ({ cellPx, cellGap } = stripCellSizeBlock(columns, containerWidth))
  } else if (workMix) {
    cellPx = RINGS_CELL_PX
    cellGap = RINGS_CELL_GAP
  } else if (dayNumbers) {
    cellPx = NUMBERED_CELL_PX
  } else if (fillWidth && containerWidth > 0 && columns > 0) {
    // Beside the weekday labels (32px) and the month lines.
    const even = Math.floor((containerWidth - 32 - monthLines * 4 + CELL_GAP) / columns) - CELL_GAP
    cellPx = Math.max(CELL_PX, Math.min(28, even))
  }
  return { cellPx, cellGap }
}

/** The box the grid slides in, and its width. */
function useGridScroller(loading: boolean) {
  // Both effects wait for `loading` to end: the scroller is not there before.
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  useWheelScrollCaptureBlock(scrollerRef, 'x', !loading)
  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    const update = () => setContainerWidth(el.clientWidth)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [loading])
  return { scrollerRef, containerWidth }
}

/** Selecting: a day by a press, several by a drag or a press with Shift, a month by its name. A press of Enter, Space or VoiceOver is a click with no mouse in it. */
function useDaySelection({ startIso, endIso, selectedDate, onSelectDate, onSelectRange }: Pick<AiActivityHeatmapBlockProps, 'startIso' | 'endIso' | 'selectedDate' | 'onSelectDate' | 'onSelectRange'>) {
  const [dragAnchor, setDragAnchor] = useState<string | null>(null)

  // The range last: no day selected means nothing selected to the panel, which would clear the range again.
  function selectDays(range: { startIso: string; endIso: string }) {
    onSelectDate?.(null)
    onSelectRange?.(range)
  }

  /** The whole month, as far as it lies in the range. */
  function selectMonth(year: number, month: number) {
    const first = isoDayLocalBlock(new Date(year, month, 1))
    const last = isoDayLocalBlock(new Date(year, month + 1, 0))
    const from = first < startIso ? startIso : first
    const to = last > endIso ? endIso : last
    if (from <= to) selectDays({ startIso: from, endIso: to })
  }

  function toggleDay(date: string) {
    onSelectRange?.(null)
    onSelectDate?.(selectedDate === date ? null : date)
  }

  function pressDay(date: string, event: ReactMouseEvent) {
    if (event.type === 'click') return event.shiftKey && selectedDate ? selectDays(daysBetween(selectedDate, date)) : toggleDay(date)
    if (event.button !== 0) return // a right click opens the menu, and must not begin a drag
    if (event.shiftKey && selectedDate) selectDays(daysBetween(selectedDate, date))
    else setDragAnchor(date)
  }

  function releaseDay(date: string) {
    // Let go of a press that began no drag: one with Shift, which has selected its days, or of the right button.
    if (!dragAnchor) return
    if (dragAnchor === date) toggleDay(date)
    else selectDays(daysBetween(dragAnchor, date))
    setDragAnchor(null)
  }

  // The days are given the same functions every time, so a hover draws two days again and not the whole grid.
  const pressRef = useRef(pressDay)
  pressRef.current = pressDay
  const releaseRef = useRef(releaseDay)
  releaseRef.current = releaseDay
  const onPress = useCallback((date: string, event: ReactMouseEvent) => pressRef.current(date, event), [])
  const onRelease = useCallback((date: string) => releaseRef.current(date), [])
  return { selectMonth, onPress, onRelease, endDrag: () => setDragAnchor(null) }
}

/** The names over the grid, each where its month begins. */
function MonthNames({ months, step, width, indented, onPress }: {
  months: ReturnType<typeof heatmapMonthsBlock>
  step: number
  width: number
  /** Beside the weekday names. */
  indented: boolean
  onPress: (year: number, month: number) => void
}) {
  return (
    <div
      className={cn('relative mb-1', indented && 'ml-7')}
      style={{ height: months.length > 0 ? 14 : 0, width }}
    >
      {months.map(({ col, year, month, label }) => (
        <button
          key={col}
          type="button"
          onClick={() => onPress(year, month)}
          className="absolute top-0 whitespace-nowrap rounded-sm text-micro text-muted-foreground transition-colors hover:text-foreground"
          style={{ left: col * step }}
          title={`Select all of ${label}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** Today's set, outlined in the shape of its days. No wash: it would tint the very
 *  days it points at. Fainter in a strip, where the selected day's ring has to win. */
function SetOutline({ boxes, look: { cellPx, cellGap, strip, workMix } }: { boxes: ReturnType<typeof currentSetBoxesBlock>; look: HeatmapLookBlock }) {
  const step = cellPx + cellGap
  const air = workMix ? 3 : 2
  return (
    <>
      {boxes.map(box => (
        <div
          key={`set-${box.col}-${box.topRow}`}
          aria-hidden
          className={cn(
            'pointer-events-none absolute ring-1',
            strip ? 'ring-foreground/10' : 'ring-foreground/40',
            !workMix && 'rounded-[5px]',
          )}
          style={{
            left: box.col * step - air,
            top: box.topRow * step - air,
            width: box.colSpan * step - cellGap + 2 * air,
            height: (box.bottomRow - box.topRow + 1) * step - cellGap + 2 * air,
            borderRadius: workMix ? cellPx / 2 + air : undefined,
          }}
        />
      ))}
    </>
  )
}

function GridDays({ columns, look, range, selectedDate, selectedRange, hoverDate, thisMonth, restDays, setLines, onPress, onRelease, onHover }: {
  columns: ReturnType<typeof heatmapColumnsBlock>
  look: HeatmapLookBlock
  range: { startIso: string; endIso: string }
  selectedDate: string | null
  selectedRange: { startIso: string; endIso: string } | null
  hoverDate: string | null
  /** '2026-12' */
  thisMonth: string
  restDays: number[]
  setLines: boolean
  onPress: (date: string, event: ReactMouseEvent) => void
  onRelease: (date: string) => void
  onHover: (date: string, over: boolean) => void
}) {
  return (
    <>
      {columns.map((column, col) => (
        <div key={col} className="flex flex-col" style={{ gap: look.cellGap }}>
          {column.map((cell, row) => {
            const { date } = cell
            const isThisMonth = date.startsWith(thisMonth)
            // None beside rings: straight lines against circles read as debris, and the outline says where the set is.
            const endsSet = setLines && isThisMonth && isLastDayOfSetBlock(date)
            return (
              <AiActivityHeatmapDayBlock
                key={date}
                cell={cell}
                look={look}
                inRange={date >= range.startIso && date <= range.endIso}
                isHover={hoverDate === date}
                isSelected={selectedDate === date || (selectedRange !== null && date >= selectedRange.startIso && date <= selectedRange.endIso)}
                isRest={isThisMonth && restDays.includes(new Date(date + 'T00:00:00').getDay())}
                setEdge={endsSet ? (row === 6 ? 'right' : 'bottom') : null}
                onPress={onPress}
                onRelease={onRelease}
                onHover={onHover}
              />
            )
          })}
        </div>
      ))}
    </>
  )
}

function GridMenu({ at, entries, workMix, calendar, onClose }: {
  at: { x: number; y: number }
  entries: ContextMenuEntryBlock[]
  workMix: boolean
  calendar: boolean
  onClose: () => void
}) {
  return (
    <ContextMenuBlock
      position={at}
      onClose={onClose}
      entries={[
        ...entries.map(entry => (
          'kind' in entry ? entry : { ...entry, onClick: () => { entry.onClick(); onClose() } }
        )),
        ...(entries.length ? [{ key: 'sep', kind: 'separator' as const }] : []),
        // Through the stored setting, so that this and the switch in Settings always agree.
        {
          key: 'work-mix',
          label: workMix ? '✓ Color days by kind of work' : 'Color days by kind of work',
          onClick: () => { setAiActivityWorkMixMode(!workMix); onClose() },
        },
        {
          key: 'calendar',
          label: calendar ? '✓ Calendar look' : 'Calendar look',
          onClick: () => { setAiActivityCalendarMode(!calendar); onClose() },
        },
      ]}
    />
  )
}

/** The days of a range as a grid of weeks, or as one row when they are few. Press a day or drag over several to select. */
export default function AiActivityHeatmapBlock({
  days,
  loading = false,
  startIso,
  endIso,
  todayIso,
  filterProject = null,
  selectedDate = null,
  onSelectDate,
  selectedRange = null,
  onSelectRange,
  kindByProject = NO_KINDS,
  menuEntries = [],
  fillWidth = false,
}: AiActivityHeatmapBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const restHatchId = useId()
  const { setMode, calendarMode, restDays, workMixMode, poolHours } = useAiActivityHeatmapSettingsBlock()
  const strip = useMemo(() => isStripRangeBlock(startIso, endIso), [startIso, endIso])
  // A strip has no weekday labels, so the number is all that says which day it is.
  const dayNumbers = setMode || calendarMode || strip

  const [gridMenu, setGridMenu] = useState<{ x: number; y: number } | null>(null)
  const [hoverDate, setHoverDate] = useState<string | null>(null)

  const { scrollerRef, containerWidth } = useGridScroller(loading)

  const dayMap = useMemo(() => new Map(days.map(day => [day.date, day])), [days])
  const stripWidth = strip ? containerWidth : 0
  const columns = useMemo(() => heatmapColumnsBlock({
    dayMap, startIso, endIso, todayIso, strip, filterProject,
    containerWidth: stripWidth,
    workMix: workMixMode ? { kindByProject, poolHours } : null,
  }), [dayMap, startIso, endIso, todayIso, strip, stripWidth, filterProject, workMixMode, kindByProject, poolHours])
  const months = useMemo(() => heatmapMonthsBlock(columns), [columns])
  const monthStarts = months.filter(month => month.col > 0)
  const monthLabels = months.filter(month => month.label)
  // The date above a strip already names its one month.
  const monthRowShown = !strip || monthLabels.length > 1
  const setBoxes = useMemo(
    () => (setMode ? currentSetBoxesBlock(columns, todayIso, strip, selectedDate) : []),
    [columns, selectedDate, setMode, strip, todayIso],
  )

  const { cellPx, cellGap } = cellSize({ columns: columns.length, containerWidth, monthLines: monthStarts.length, strip, workMix: workMixMode, dayNumbers, fillWidth })
  const step = cellPx + cellGap
  const gridHeight = (strip ? 1 : 7) * step - cellGap
  const gridWidth = columns.length * step - cellGap

  // Newest days first in sight: they are at the right edge. Only when the range
  // or the width changes, so a place scrolled to by hand survives a hover.
  useEffect(() => {
    const el = scrollerRef.current
    if (!el || strip) return
    el.scrollLeft = el.scrollWidth
  }, [scrollerRef, startIso, endIso, strip, gridWidth, loading])

  const { selectMonth, onPress, onRelease, endDrag } = useDaySelection({ startIso, endIso, selectedDate, onSelectDate, onSelectRange })
  const onHover = useCallback((date: string, over: boolean) => {
    setHoverDate(prev => (over ? date : prev === date ? null : prev))
  }, [])
  const look = useMemo<HeatmapLookBlock>(
    () => ({ cellPx, cellGap, strip, workMix: workMixMode, dayNumbers, isDark, restHatchId }),
    [cellGap, cellPx, dayNumbers, isDark, restHatchId, strip, workMixMode],
  )

  // At rest the line below the grid is about the selected day, so it is found without a hover.
  const readoutDate = hoverDate ?? selectedDate
  const readoutDay = readoutDate ? dayMap.get(readoutDate) : undefined
  const readoutMix = useMemo(
    () => (workMixMode && readoutDay ? foldWorkMixDayBlock(readoutDay.byChainProjectDurationMs, kindByProject, poolHours, readoutDay.spansByProject) : null),
    [workMixMode, readoutDay, kindByProject, poolHours],
  )

  return (
    <div ref={hostRef} className="space-y-2" data-ltm-ai-activity-heatmap="">
      {workMixMode && <RestHatchBlock id={restHatchId} isDark={isDark} />}
      {loading ? (
        <div className="h-32 w-full animate-pulse rounded-lg bg-muted/20" />
      ) : (
        <div
          className="relative"
          onContextMenu={(event) => {
            event.preventDefault()
            // A canvas this may lie on has a menu of its own, which would open over this one.
            event.stopPropagation()
            setGridMenu({ x: event.clientX, y: event.clientY })
          }}
        >
          <div
            ref={scrollerRef}
            // Sideways only: with `overflow-x-auto` alone the grid slides under
            // an upward swipe meant for the page. The padding leaves room for the
            // days' rings; a strip's negative margin takes it back at the card's edge.
            className={cn(
              'ltm-hscroll-bare overflow-x-auto overflow-y-hidden pt-1.5 pb-1.5',
              strip && 'px-2 py-2 -mx-2',
            )}
          >
            <div className="inline-block min-w-full">
              <MonthNames months={monthRowShown ? monthLabels : []} step={step} width={gridWidth} indented={!dayNumbers} onPress={selectMonth} />
              <div className="flex">
                {!dayNumbers && (
                  <div className="mr-1 flex flex-col" style={{ gap: cellGap }}>
                    {WEEKDAY_LABELS.map((label, i) => (
                      <div
                        key={i}
                        className="flex items-center text-micro text-muted-foreground"
                        style={{ height: cellPx, width: 24 }}
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                )}
                <div
                  className="relative flex"
                  style={{ gap: cellGap }}
                  onMouseLeave={endDrag}
                >
                  {/* A faint line in the middle of the gap before each month. */}
                  {monthStarts.map(({ col }) => (
                    <div
                      key={`month-${col}`}
                      aria-hidden
                      className="pointer-events-none absolute bg-foreground/15"
                      style={{ left: col * step - cellGap / 2 - 0.5, top: 0, width: 1, height: gridHeight }}
                    />
                  ))}
                  <SetOutline boxes={setBoxes} look={look} />
                  <GridDays
                    columns={columns}
                    look={look}
                    range={{ startIso, endIso }}
                    selectedDate={selectedDate}
                    selectedRange={selectedRange}
                    hoverDate={hoverDate}
                    // Rest days and set lines are for pacing the days to come, so only this month has them.
                    thisMonth={todayIso.slice(0, 7)}
                    restDays={restDays}
                    setLines={setMode && !workMixMode}
                    onPress={onPress}
                    onRelease={onRelease}
                    onHover={onHover}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <div className="min-h-[1.5rem] text-label leading-4">
        {readoutDay ? (
          <AiActivityHeatmapReadoutBlock
            day={readoutDay}
            mix={readoutMix}
            isToday={readoutDate === todayIso}
            strip={strip}
            isOtherDay={hoverDate !== null && hoverDate !== selectedDate}
            isDark={isDark}
          />
        ) : (
          <span className="text-muted-foreground">
            {setMode && !workMixMode && 'Numbers are day-of-month · thin lines mark 3-day set boundaries · ringed cells are today’s set'}
          </span>
        )}
      </div>
      {gridMenu && (
        <GridMenu at={gridMenu} entries={menuEntries} workMix={workMixMode} calendar={calendarMode} onClose={() => setGridMenu(null)} />
      )}
    </div>
  )
}
