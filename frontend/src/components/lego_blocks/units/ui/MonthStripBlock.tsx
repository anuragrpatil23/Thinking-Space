import { appLocaleBlock } from '@/services/lego_blocks/units/regionFormatBlock'
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { WorkspacePanelBlock, WorkspaceSegmentedBlock } from '@/components/lego_blocks/units/ui/WorkspacePartsBlock'

// The month strip: a column per month on one baseline, each thing that
// happened that month as its mark (a logo, a dot, an initial), a light count
// above. Months with nothing stay as quiet slots, which is the point: it shows
// when things happened and when they did not. First used by F9's Study,
// Noticed and Gaps views.
// One calendar year at a time (Jan–Dec), with a year toggle once there is more
// than one; it opens on the latest year with anything in it.
// As tall as its fullest month; taller only where it is told to stretch beside something (`flex-1` in a page's `lead`).

const MONTHS_BLOCK = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_MIN_WIDTH_BLOCK = 64

export interface MonthStripItemBlock {
  key: string
  /** YYYY-MM-DD */
  day: string
  /** Shown on hover, after the date. */
  title: string
  mark: ReactNode
  onOpen?: () => void
}

function monthKeyBlock(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export default function MonthStripBlock({ title, note, items, className, startAtFirst = false }: {
  /** Begin at the first month with anything in it, rather than January. */
  startAtFirst?: boolean
  title: string
  note?: string
  items: MonthStripItemBlock[]
  className?: string
}) {
  const dated = useMemo(() => items.filter((item) => /^\d{4}-\d{2}-\d{2}/.test(item.day)), [items])
  // One year at a time, Jan to Dec; the toggle shows only years with something in them.
  const years = useMemo(() => [...new Set(dated.map((item) => item.day.slice(0, 4)))].sort(), [dated])
  const [pickedYear, setPickedYear] = useState<string | null>(null)
  const year = pickedYear && years.includes(pickedYear) ? pickedYear : (years[years.length - 1] ?? String(new Date().getFullYear()))

  const months = useMemo(() => {
    const byMonth = new Map<string, MonthStripItemBlock[]>()
    for (const item of dated) byMonth.set(item.day.slice(0, 7), [...(byMonth.get(item.day.slice(0, 7)) ?? []), item])
    const nowKey = monthKeyBlock(new Date())
    return MONTHS_BLOCK.map((label, index) => {
      const key = `${year}-${String(index + 1).padStart(2, '0')}`
      return {
        key,
        label,
        future: key > nowKey,
        items: (byMonth.get(key) ?? []).sort((a, b) => b.day.localeCompare(a.day)),
      }
    }).filter(month => !startAtFirst || month.key >= [...byMonth.keys()].sort()[0])
  }, [dated, year, startAtFirst])

  // Too narrow for a whole year: it opens on the latest month with anything in it, not on an empty January.
  const strip = useRef<HTMLDivElement>(null)
  const latest = months.reduce((last, month, index) => month.items.length > 0 ? index : last, 0)
  useLayoutEffect(() => {
    const box = strip.current
    if (!box) return
    const place = () => { box.scrollLeft = (latest + 1) * (box.scrollWidth / months.length) - box.clientWidth }
    place()
    if (box.clientWidth > 0 || typeof ResizeObserver === 'undefined') return
    // Drawn on a page not in view yet (a tab's first page, behind its list on the phone): what has no width does not scroll.
    const shown = new ResizeObserver(() => {
      if (box.clientWidth === 0) return
      place()
      shown.disconnect()
    })
    shown.observe(box)
    return () => shown.disconnect()
  }, [latest, months.length, year])

  if (dated.length === 0) return null

  const dayWord = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString(appLocaleBlock() ?? 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })

  return (
    <WorkspacePanelBlock className={`flex flex-col px-5 pb-3 pt-4 text-body ${className ?? ''}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{title}</p>
        <div className="flex items-center gap-3">
          {note && <p className="text-label leading-4 text-muted-foreground">{note}</p>}
          {years.length > 1 && (
            <WorkspaceSegmentedBlock ariaLabel="Year" value={year} onChange={setPickedYear} options={years.map((y) => ({ value: y, label: y }))} />
          )}
        </div>
      </div>
      <div ref={strip} className="flex flex-1 overflow-x-auto overflow-y-hidden [scrollbar-width:thin]">
        <div className="flex w-full items-stretch" style={{ minWidth: months.length * MONTH_MIN_WIDTH_BLOCK }}>
          {months.map((month, index) => (
            <div key={month.key} className={index > 0 ? 'flex flex-1 flex-col border-l-[0.5px] border-border/60' : 'flex flex-1 flex-col'}>
              <div className="flex flex-1 flex-col items-center justify-end gap-1 px-2 pb-2 pt-1">
                {month.items.length > 0 && (
                  <span className="mb-0.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-muted px-1.5 text-caption font-semibold tabular-nums text-muted-foreground">
                    {month.items.length}
                  </span>
                )}
                <div className="flex flex-wrap items-end justify-center gap-1">
                  {month.items.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={item.onOpen}
                      disabled={!item.onOpen}
                      title={`${item.title} · ${dayWord(item.day)}`}
                      className="rounded-full transition-transform enabled:hover:scale-110"
                    >
                      {item.mark}
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-t-[0.5px] border-border py-1.5 text-center">
                <span className={month.items.length > 0 ? 'text-caption text-foreground/80' : month.future ? 'text-caption text-muted-foreground/30' : 'text-caption text-muted-foreground/45'}>{month.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </WorkspacePanelBlock>
  )
}
