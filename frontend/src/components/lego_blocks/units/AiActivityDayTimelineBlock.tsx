import { grownSizeBlock } from '@/services/lego_blocks/units/systemTextSizeBlock'
import { formatTabCountBlock, formatTabHourBlock, formatTabTimeBlock } from '@/services/lego_blocks/units/tabFormatBlock'
import { useEffect, useMemo, useRef, useState } from 'react'
import { clockHoursSinceBlock } from '@/services/lego_blocks/units/localDateBlock'
import { wakingDayBlock } from '@/services/lego_blocks/units/wakingDayBlock'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ActivityChain } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { getProjectColor } from '@/components/lego_blocks/units/aiActivityColorsBlock'
import { projectLabelBlock } from '@/services/lego_blocks/units/projectRegistryBlock'
import { useWheelScrollCaptureBlock } from '@/components/lego_blocks/hooks/shared/useWheelScrollCaptureBlock'
import { useDarkModeClassBlock } from '@/components/lego_blocks/hooks/shared/useDarkModeClassBlock'
import { useVisibleIntervalBlock } from '@/components/lego_blocks/hooks/shared/useVisibleIntervalBlock'
import { dayPillsBlock, dayStripHoursBlock, placeDayPillsBlock, type PlacedDayPillBlock } from '@/services/lego_blocks/units/aiActivityDayTimelineBlock'
import { chartPartsBlock } from '@/services/lego_blocks/units/chartPaletteBlock'

interface AiActivityDayTimelineBlockProps {
  /** ISO day this timeline represents (anchor for the 00:00 baseline). */
  dateIso: string
  /** Chains belonging to that day (caller-filtered, already includes overnight tail). */
  chains: ActivityChain[]
  /** When set, non-matching pills dim so the active project's pills pop. */
  highlightProject?: string | null
  /** Narrow host (a phone page): show only the hours that have sessions, an
   *  hour of margin either side, and let an hour shrink below the usual floor
   *  so the day fits the width instead of scrolling. */
  fitActive?: boolean
  /** Permission approvals to mark on the strip — the person's presence inside
   *  agent work. Ticks only; they add no length to anything. */
  touchIsos?: string[]
}

/** Floor for an hour's width. The strip stretches its hours to fill the card,
 *  so this only bites on a card too narrow for that — where it scrolls. At 32 an upright
 *  iPad was 8px short of the day, and an arrow lay over the last hour for them. */
const MIN_PIXELS_PER_HOUR = 28
/** The floor when fitting a phone: low enough that a long day still fits a
 *  ~350px strip without scrolling. Hour labels thin out to stay legible. */
const MIN_PIXELS_PER_HOUR_FIT = 12
/** Narrowest slot an hour label can sit in without touching its neighbour. */
const HOUR_LABEL_MIN_PX = 26
const ROW_HEIGHT = 16
/* Gap between the strip and the hour labels on the strip that shows "now":
   room for the now dot to sit below the pills instead of on them. */
const NOW_GAP_PX = 14
const ROW_GAP = 3

/** The box the strip slides in: whether there is more of the day to either side, and a step that way. */
function useScrollHints(contentPx: number, chainCount: number, onWidth: (width: number) => void) {
  // Horizontal-overflow affordances: chevrons + edge fades appear when there's
  // offscreen content. macOS overlay scrollbars hide the default affordance,
  // so without these the user has no idea more timeline exists to the right.
  const scrollWrapRef = useRef<HTMLDivElement | null>(null)
  // Trackpad scroll over the timeline scrolls it in place instead of panning the
  // canvas underneath; releases to the canvas once scrolled to either end.
  useWheelScrollCaptureBlock(scrollWrapRef, 'x')
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    const el = scrollWrapRef.current
    if (!el) return
    const update = () => {
      onWidth(el.clientWidth)
      setCanScrollLeft(el.scrollLeft > 0)
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [contentPx, chainCount, onWidth])

  const scrollBy = (direction: 'left' | 'right') => {
    const el = scrollWrapRef.current
    if (!el) return
    const delta = el.clientWidth * 0.5 * (direction === 'left' ? -1 : 1)
    el.scrollBy({ left: delta, behavior: 'smooth' })
  }
  return { scrollWrapRef, canScrollLeft, canScrollRight, scrollBy }
}

function NowLine({ leftPx }: { leftPx: number }) {
  return (
    <div
      aria-label="Now"
      // Above the pills (they lift to z-10 on hover): under them the
      // line vanished into a running session. It runs on into the gap
      // below the strip and the dot sits in the middle of that gap,
      // clear of the pills above and the hour labels below.
      className="pointer-events-none absolute top-0 z-20"
      style={{ left: leftPx, width: 1.5, bottom: -NOW_GAP_PX / 2 }}
    >
      {/* The Explorer's selection colour, so "now" and "selected"
          speak the same accent across the app; a hairline of the
          background around it keeps it legible on top of a pill. */}
      <div
        className="h-full w-full bg-[var(--ltm-explorer-selected-color,#c73773)]"
        style={{ boxShadow: '0 0 0 1px hsl(var(--background) / 0.55)' }}
      />
      <div className="absolute bottom-0 left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-[var(--ltm-explorer-selected-color,#c73773)]" />
    </div>
  )
}

function PillButton({ place: { pill, leftPx, widthPx, row }, isDark, isHover, highlightProject, onHover }: {
  place: PlacedDayPillBlock
  isDark: boolean
  isHover: boolean
  highlightProject: string | null
  onHover: (over: boolean) => void
}) {
  const color = getProjectColor(pill.project, isDark)
  const isHighlighted = highlightProject != null && pill.project === highlightProject
  const isDimmed = highlightProject != null && !isHighlighted
  // Pills use the project's chipBg as a soft fill with NO border —
  // borders were reading as dark outlines that fought the color
  // language. Hover/highlight states use a project-tinted ring so the
  // chrome stays in the same hue family as the pill itself.
  const ringStyle = (isHighlighted || isHover) ? color.stroke : undefined
  return (
    <button
      type="button"
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      // The focus brings it to the front too.
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className={cn(
        'absolute overflow-hidden rounded-md transition-all',
        (isHover || isHighlighted) && 'z-10 shadow-sm',
        isDimmed && 'opacity-30',
      )}
      style={{
        left: leftPx,
        width: widthPx,
        top: row * (ROW_HEIGHT + ROW_GAP),
        height: ROW_HEIGHT,
        // Use the project's `fill` (≈45% alpha) instead of `chipBg`
        // (≈15%) — chipBg was too faint to read at small pill sizes.
        // Agents' work is hatched: same hue, so the project still
        // reads, but never mistakable for the person's own time.
        background: pill.agent
          ? `repeating-linear-gradient(135deg, ${color.fill} 0 4px, transparent 4px 7px)`
          : color.fill,
        boxShadow: ringStyle
          ? `inset 0 0 0 1.5px ${ringStyle}`
          : undefined,
      }}
      title={`${pill.agent ? 'Agents · ' : ''}${formatTabTimeBlock(pill.startedIso)}–${formatTabTimeBlock(pill.endedIso)} · ${projectLabelBlock(pill.project)} · ${formatTabCountBlock(pill.msgCount, 'message')} — ${pill.topic}`}
      aria-label={`${projectLabelBlock(pill.project)} · ${formatTabCountBlock(pill.msgCount, 'message')} at ${formatTabTimeBlock(pill.startedIso)}`}
    />
  )
}

/** Waits: a dotted line on the agent pill's row from when it went idle to when what it was
 *  waiting on came back. Drawn, not counted — no total anywhere includes these. */
function Waits({ placed, dayStartMs, startHour, endHour, pxPerHour, isDark }: {
  placed: PlacedDayPillBlock[]
  dayStartMs: number
  startHour: number
  endHour: number
  pxPerHour: number
  isDark: boolean
}) {
  return (
    <>
      {placed.flatMap(({ key, pill, row }) =>
        pill.waits.map((w, i) => {
          const sH = Math.max(clockHoursSinceBlock(w.startMs, dayStartMs), startHour)
          const eH = Math.min(clockHoursSinceBlock(w.endMs, dayStartMs), endHour)
          if (eH <= sH) return null
          const color = getProjectColor(pill.project, isDark)
          return (
            <div
              key={`${key}::wait::${i}`}
              className="pointer-events-auto absolute"
              style={{
                left: (sH - startHour) * pxPerHour,
                width: (eH - sH) * pxPerHour,
                top: row * (ROW_HEIGHT + ROW_GAP) + ROW_HEIGHT / 2 - 1,
                height: 2,
                backgroundImage: `repeating-linear-gradient(90deg, ${color.stroke} 0 2px, transparent 2px 5px)`,
                opacity: 0.55,
              }}
              title={`${formatTabTimeBlock(new Date(w.startMs).toISOString())}–${formatTabTimeBlock(new Date(w.endMs).toISOString())} · ${w.label}`}
            />
          )
        }),
      )}
    </>
  )
}

function HourLabels({ ticks, startHour, pxPerHour, marginTop }: { ticks: number[]; startHour: number; pxPerHour: number; marginTop: number }) {
  // Label every hour while there is room, then every 2nd, 3rd… so they never
  // run into each other on a squeezed strip.
  const labelStep = Math.max(1, Math.ceil(HOUR_LABEL_MIN_PX / pxPerHour))
  return (
    <div className="relative" style={{ height: grownSizeBlock(16, 'small'), marginTop }}>
      {ticks.map((h, i) => {
        if (i % labelStep !== 0) return null
        // The two at the ends hang inward, towards the next one, which needs that much more room
        const isNextToEnd = i === labelStep || i === ticks.length - 1 - labelStep
        if (isNextToEnd && ticks.length > 3 * labelStep && pxPerHour * labelStep < HOUR_LABEL_MIN_PX * 1.5) return null
        const x = (h - startHour) * pxPerHour
        const isMidnight = h % 24 === 0 && h !== 0
        return (
          <div
            key={h}
            className={cn(
              'absolute text-micro tabular-nums',
              // The end labels hang inward. Centred on their ticks, half of
              // each sat outside the strip and the scroller cut it off —
              // the first one read "2a".
              i === 0
                ? 'translate-x-0'
                : i === ticks.length - 1
                  ? '-translate-x-full'
                  : '-translate-x-1/2',
              isMidnight ? 'font-semibold text-foreground/70' : 'text-muted-foreground',
            )}
            style={{ left: x }}
          >
            {formatTabHourBlock(h)}
          </div>
        )
      })}
    </div>
  )
}

/** Edge fades and small arrows where there is more of the day than fits. */
function ScrollHints({ left, right, onScroll }: { left: boolean; right: boolean; onScroll: (direction: 'left' | 'right') => void }) {
  return (
    <>
      {/* Edge fades hint at offscreen content; pointer-events-none so they don't
          block clicks on pills underneath. */}
      {left && (
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-background/95 to-transparent"
          aria-hidden
        />
      )}
      {right && (
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-background/95 to-transparent"
          aria-hidden
        />
      )}

      {/* Chevron nav — anchored to the bottom corners so they sit on the hour
          axis row instead of overlapping pills in the strip. Smaller + softer
          than before to disappear visually when not needed. */}
      {left && (
        <button
          type="button"
          onClick={() => onScroll('left')}
          className="absolute bottom-0 left-0 z-20 rounded-full border border-border/30 bg-background/85 p-0.5 text-muted-foreground shadow-sm transition-colors hover:border-border/60 hover:text-foreground"
          aria-label="Scroll timeline earlier"
        >
          <ChevronLeft className="h-3 w-3" />
        </button>
      )}
      {right && (
        <button
          type="button"
          onClick={() => onScroll('right')}
          className="absolute bottom-0 right-0 z-20 rounded-full border border-border/30 bg-background/85 p-0.5 text-muted-foreground shadow-sm transition-colors hover:border-border/60 hover:text-foreground"
          aria-label="Scroll timeline later"
        >
          <ChevronRight className="h-3 w-3" />
        </button>
      )}
    </>
  )
}

/**
 * Project chains onto a horizontal time strip for a single day. The strip
 * covers from 00:00 to 24:00, and on past it for as long as the day went on: a
 * day ends at the next waking up (`wakingDayBlock`).
 */
export default function AiActivityDayTimelineBlock({
  dateIso,
  chains,
  touchIsos,
  highlightProject = null,
  fitActive = false,
}: AiActivityDayTimelineBlockProps) {
  const { hostRef, isDark } = useDarkModeClassBlock()
  const chart = chartPartsBlock(isDark)
  const [hoverId, setHoverId] = useState<string | null>(null)

  const dayStartMs = useMemo(
    () => Date.parse(dateIso + 'T00:00:00'),
    [dateIso],
  )

  // Now marker, whenever "now" falls on this strip: today, which after midnight
  // is still the day before until the person wakes up. Ticks once
  // a minute only while visible and in range (ENERGY: no unconditional
  // timers); any other day holds no interval at all.
  const [nowMs, setNowMs] = useState(() => Date.now())
  const nowHour = clockHoursSinceBlock(nowMs, dayStartMs)
  const nowOnStrip = wakingDayBlock(nowMs) === dateIso
  useVisibleIntervalBlock(() => setNowMs(Date.now()), nowOnStrip ? 60_000 : null)

  const pills = useMemo(() => dayPillsBlock(chains), [chains])

  const { startHour, endHour } = useMemo(
    () => dayStripHoursBlock({ pills, dayStartMs, fitActive, nowHour: nowOnStrip ? nowHour : null }),
    [pills, dayStartMs, fitActive, nowOnStrip, nowHour],
  )

  // An hour is as wide as the card allows: the day spans the full width, so
  // the timeline's right edge lands where the day row's and the legend's do
  // instead of stopping wherever 32px × 24 happened to end. Measured from the
  // scroll wrapper; until that has a width, the floor.
  const [wrapWidth, setWrapWidth] = useState(0)
  const pxPerHour = Math.max(
    fitActive ? MIN_PIXELS_PER_HOUR_FIT : MIN_PIXELS_PER_HOUR,
    wrapWidth / (endHour - startHour),
  )
  const widthPx = (endHour - startHour) * pxPerHour
  const hourTicks = useMemo(() => {
    const out: number[] = []
    for (let h = startHour; h <= endHour; h += 1) out.push(h)
    return out
  }, [startHour, endHour])

  const placed = useMemo(() => placeDayPillsBlock({ pills, dayStartMs, startHour, endHour, pxPerHour }), [pills, dayStartMs, startHour, endHour, pxPerHour])

  const stripHeight = placed.rows * (ROW_HEIGHT + ROW_GAP) - ROW_GAP
  const showNow = nowOnStrip && nowHour >= startHour && nowHour <= endHour

  const { scrollWrapRef, canScrollLeft, canScrollRight, scrollBy } = useScrollHints(widthPx, chains.length, setWrapWidth)

  // Below every hook, not above them. This return used to sit before the
  // scroll-affordance hooks, so a day crossing between "has sessions" and
  // "none" changed how many hooks this component called between two renders —
  // which is the one thing React cannot tolerate, and which shows up later as
  // "rendered fewer hooks than expected" or as state landing on the wrong
  // component. The hooks are inert on an empty day anyway: the ref is null, so
  // the effect returns immediately and observes nothing.
  if (chains.length === 0) {
    return (
      <div className="text-caption text-muted-foreground">
        No sessions on this day.
      </div>
    )
  }

  return (
    <div ref={hostRef} className="relative">
    {/* Horizontal only. `overflow-x-auto` alone does not mean the other axis
        stays put: CSS promotes a `visible` axis to `auto` as soon as its
        partner is not visible, so the wrapper was quietly scrollable up and
        down too — on a touch screen that reads as the timeline sliding under
        your finger when you meant to scroll the page. Hidden on y pins it and
        lets the vertical swipe fall through to the page, and
        overscroll-x-contain stops a horizontal fling from chaining out to
        whatever is behind the card. */}
    <div
      ref={scrollWrapRef}
      className="ltm-hscroll-bare overflow-x-auto overflow-y-hidden"
    >
      <div className="relative" style={{ width: Math.max(widthPx, 320) }}>
        {/* Hour grid + pills. The strip has no height cap and never scrolls
            vertically: a busy day makes it taller and the card grows with it,
            which is the panel's whole layout contract. It used to cap at 440px
            and scroll internally, which put a second, silent scroll axis inside
            a view whose only real axis is time. */}
        <div className="relative">
        <div className="relative" style={{ height: stripHeight }}>
          {hourTicks.map((h, i) => {
            const isLast = i === hourTicks.length - 1
            // The closing line sits just inside the strip's right edge — at
            // the edge itself it would be clipped — and stays as faint as the
            // opening one, so the day reads as bracketed, not underlined.
            const x = (h - startHour) * pxPerHour - (isLast ? 1 : 0)
            const isMidnight = h % 24 === 0 && h !== 0 && !isLast
            return (
              <div
                key={h}
                className="absolute top-0 bottom-0"
                style={{
                  left: x,
                  width: 1,
                  background: isMidnight
                    ? chart.nothing
                    : chart.hour,
                }}
              />
            )
          })}

          {showNow && <NowLine leftPx={(nowHour - startHour) * pxPerHour - 0.75} />}

          {placed.placed.map(place => (
            <PillButton
              key={place.key}
              place={place}
              isDark={isDark}
              isHover={hoverId === place.key}
              highlightProject={highlightProject}
              onHover={over => setHoverId(h => (over ? place.key : h === place.key ? null : h))}
            />
          ))}

          <Waits placed={placed.placed} dayStartMs={dayStartMs} startHour={startHour} endHour={endHour} pxPerHour={pxPerHour} isDark={isDark} />

          {/* Touches: the person approving a prompt inside agent work. */}
          {(touchIsos ?? []).map((iso, i) => {
            const h = clockHoursSinceBlock(Date.parse(iso), dayStartMs)
            if (h < startHour || h > endHour) return null
            return (
              <div
                key={`touch::${i}`}
                className="absolute w-[2px] rounded-full bg-foreground/55"
                style={{ left: (h - startHour) * pxPerHour - 1, bottom: -5, height: 5 }}
                title={`You approved a prompt at ${formatTabTimeBlock(iso)}`}
              />
            )
          })}
        </div>
        </div>

        <HourLabels ticks={hourTicks} startHour={startHour} pxPerHour={pxPerHour} marginTop={showNow ? NOW_GAP_PX : 4} />
      </div>
    </div>

    <ScrollHints left={canScrollLeft} right={canScrollRight} onScroll={scrollBy} />
    </div>
  )
}
