// What a grid of figures looks like as a chart: its sections, the amounts in
// them from old to new, and which kinds of chart they make. NumberGridChartBlock draws it.

export type NumberGridChartKindBlock = 'lines' | 'compare' | 'many' | 'stack'

/** The part of a grid that a chart is made of. */
interface GridColumn { key: string; name?: string; part?: string; before?: string }
interface GridRow { key: string; label: unknown; name?: string; kind?: 'row' | 'heading' | 'under'; isParts?: boolean; cells?: ReadonlyArray<unknown> }

export interface NumberGridChartPlaceBlock { key: string; name: string; /** "3 months": not a whole one. */ part?: string; before?: string }
export interface NumberGridChartRowBlock { key: string; name: string; /** One for each place, old to new. `null` where there is none, which is not 0. */ values: Array<number | null> }
export interface NumberGridChartSectionBlock { key: string; name: string; isParts: boolean; rows: NumberGridChartRowBlock[] }

const amountOf = (cell: unknown): number | null => {
  const amount = cell !== null && typeof cell === 'object' ? (cell as { amount?: unknown; value?: unknown }).amount ?? (cell as { value?: unknown }).value : cell
  return typeof amount === 'number' && Number.isFinite(amount) ? amount : null
}
const nameOf = (one: { label: unknown; name?: string }): string | null => one.name ?? (typeof one.label === 'string' ? one.label : null)

/** The columns from old to new. One without a `name` in plain words is no place on a chart. */
export function numberGridPlacesBlock(columns: readonly GridColumn[], isNewestFirst: boolean): NumberGridChartPlaceBlock[] {
  const places = columns.flatMap(({ key, name, part, before }) => (name ? [{ key, name, part, before }] : []))
  return isNewestFirst ? places.reverse() : places
}

/** Each heading of the grid with the rows after it; rows without a single amount are left out, and so is a section without rows. */
export function numberGridSectionsBlock(columns: readonly GridColumn[], rows: readonly GridRow[], isNewestFirst: boolean, first = 'All rows'): NumberGridChartSectionBlock[] {
  const at = numberGridPlacesBlock(columns, isNewestFirst).map(place => columns.findIndex(column => column.key === place.key))
  const sections: NumberGridChartSectionBlock[] = [{ key: '', name: first, isParts: false, rows: [] }]
  for (const row of rows) {
    if (row.kind === 'heading') { sections.push({ key: row.key, name: nameOf(row) ?? first, isParts: row.isParts === true, rows: [] }); continue }
    const name = nameOf(row)
    if (row.kind === 'under' || name === null) continue
    const values = at.map(place => amountOf(row.cells?.[place]))
    if (values.some(value => value !== null)) sections[sections.length - 1].rows.push({ key: row.key, name, values })
  }
  return sections.filter(section => section.rows.length > 0)
}

/** The two places that are held against each other: the last whole one, and the one it says it is compared with or else the whole one before it. */
export function numberGridComparedBlock(places: readonly NumberGridChartPlaceBlock[]): { now: number; then: number } | null {
  const whole = places.map((_, at) => at).filter(at => !places[at].part)
  const now = whole[whole.length - 1]
  if (now === undefined) return null
  const asked = places[now].before
  const then = asked ? places.findIndex(place => place.key === asked) : whole[whole.length - 2] ?? -1
  return then < 0 || then === now ? null : { now, then }
}

/** Why a kind makes no sense of these rows; null when it does. */
export function whyNotNumberGridChartBlock(kind: NumberGridChartKindBlock, section: NumberGridChartSectionBlock, places: readonly NumberGridChartPlaceBlock[]): string | null {
  if (kind === 'compare') return numberGridComparedBlock(places) ? null : places.filter(place => !place.part).length > 1 ? 'The column it is compared with is not shown' : 'Needs two whole columns'
  if (kind !== 'stack') return places.filter(place => !place.part).length > 1 ? null : 'Needs two whole columns'
  if (!section.isParts) return 'These rows are not the parts of one whole'
  return section.rows.some(row => row.values.some(value => value !== null && value < 0)) ? 'Some amounts are below zero' : null
}

/** From one amount to another in words: "+21% from $35.5B", or `isShort` "+21%"; what began near nothing says from what, since its percentage says little. */
export function numberGridChangeBlock(then: number | null, now: number | null, say: (value: number) => string, isShort = false): string {
  if (now === null) return then === null ? '' : `was ${say(then)}`
  if (then === null) return 'new'
  if (then === now) return 'the same'
  const change = then > 0 ? now / then - 1 : null
  if (change === null || change > 9.995) return `from ${say(then)}`
  const percent = Math.round(change * 100)
  const words = `${percent === 0 ? '' : percent < 0 ? '−' : '+'}${Math.abs(percent)}%`
  return isShort ? words : `${words} from ${say(then)}`
}

/** The last place a row has an amount at, when it ends before the others do: a business that is no longer reported. */
export function numberGridEndedBlock(row: NumberGridChartRowBlock, places: readonly NumberGridChartPlaceBlock[]): string | null {
  const last = row.values.reduce<number>((found, value, at) => (value === null ? found : at), -1)
  return row.values.slice(last + 1).some((_, at) => !places[last + 1 + at].part) ? places[last].name : null
}
