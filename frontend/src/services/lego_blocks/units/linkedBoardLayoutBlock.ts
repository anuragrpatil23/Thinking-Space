// Where each thing sits on a linked board: boxes joined by arrows, laid out
// from what each grew out of. Time runs top to bottom: a later day is always
// further down, and a thing is always below what it grew out of. In the code
// `col` is the step in time and `row` is the lane across the board.
// Lanes are derived, so nobody maintains them: a thing continues the lane of
// its most recent parent, its longest branch stays in that lane, and every
// other branch opens the nearest free lane to the right.
//
// First written for si-research's project board; it knows only ids, days and
// parents, so any set of things that grow out of one another can use it.
// Drawn by LinkedBoardBlock.

export const LINKED_BOARD_BOX_WIDTH_BLOCK = 232
export const LINKED_BOARD_BOX_HEIGHT_BLOCK = 104
const TIME_STEP = 156
const LANE_STEP = 272
/** Room at the top for the board's name. */
const TOP = 136
/** Room on the left for the days, in the hand. */
export const LINKED_BOARD_LEFT_BLOCK = 136
const LEFT = LINKED_BOARD_LEFT_BLOCK

export interface LinkedBoardNodeBlock {
  id: string
  /** `YYYY-MM-DD`; things of one day share a band. Empty for no date. */
  day: string
  /** The ids of what this grew out of. Unknown ids, and its own, are ignored. */
  parents: string[]
}

export interface LinkedBoardPlacedBlock {
  id: string
  col: number
  row: number
  x: number
  y: number
}

export interface LinkedBoardLinkBlock {
  from: string
  to: string
}

export interface LinkedBoardLayoutBlock {
  boxes: LinkedBoardPlacedBlock[]
  links: LinkedBoardLinkBlock[]
  days: Array<{ day: string; y: number }>
  width: number
  height: number
}

/** `mainLine`: these ids keep the first lane, straight down, whatever branches off them. */
export function layoutLinkedBoardBlock(nodes: LinkedBoardNodeBlock[], mainLine?: ReadonlySet<string>): LinkedBoardLayoutBlock {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const sorted = [...nodes].sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id))
  const parentsOf = (node: LinkedBoardNodeBlock) => [...new Set(node.parents)].filter(id => id !== node.id && byId.has(id))

  // Parents before children. A link that would close a loop is left out of the
  // placing, so a mistake in a file cannot hang the page.
  const order: LinkedBoardNodeBlock[] = []
  const state = new Map<string, 'visiting' | 'done'>()
  const placedParents = new Map<string, string[]>()
  const visit = (node: LinkedBoardNodeBlock) => {
    if (state.has(node.id)) return
    state.set(node.id, 'visiting')
    const parents: string[] = []
    for (const parentId of parentsOf(node)) {
      if (state.get(parentId) === 'visiting') continue
      visit(byId.get(parentId) as LinkedBoardNodeBlock)
      parents.push(parentId)
    }
    placedParents.set(node.id, parents)
    state.set(node.id, 'done')
    order.push(node)
  }
  sorted.forEach(visit)

  const cols = new Map<string, number>()
  const days: Array<{ day: string; col: number }> = []
  let lastDay: string | null = null
  let dayStart = 0
  let maxCol = -1
  for (const node of order) {
    if (node.day !== lastDay) {
      dayStart = maxCol + 1
      lastDay = node.day
      days.push({ day: node.day, col: dayStart })
    }
    const parents = placedParents.get(node.id) ?? []
    const col = Math.max(dayStart, ...parents.map(id => (cols.get(id) ?? -1) + 1))
    cols.set(node.id, col)
    maxCol = Math.max(maxCol, col)
  }

  // Each thing hangs from its most recent parent; the rest are drawn as links only.
  const children = new Map<string, string[]>()
  const roots: string[] = []
  for (const node of order) {
    const parents = placedParents.get(node.id) ?? []
    const onLine = mainLine?.has(node.id) ?? false
    const candidates = onLine ? parents.filter(id => mainLine?.has(id)) : parents
    if (candidates.length === 0) {
      roots.push(node.id)
      continue
    }
    const main = candidates.reduce((best, id) => ((cols.get(id) ?? 0) > (cols.get(best) ?? 0) ? id : best))
    children.set(main, [...(children.get(main) ?? []), node.id])
  }
  const reach = new Map<string, number>()
  for (const node of [...order].reverse()) {
    const below = (children.get(node.id) ?? []).map(id => reach.get(id) ?? 1)
    reach.set(node.id, 1 + Math.max(0, ...below))
  }

  const rows = new Map<string, number>()
  let nextRow = 0
  const taken: Array<Array<[number, number]>> = []
  const isFree = (row: number, from: number, to: number) => !(taken[row] ?? []).some(([a, b]) => from <= b && a <= to)
  const branchesOf = (id: string) => [...(children.get(id) ?? [])]
    .sort((a, b) => Number(mainLine?.has(b) ?? false) - Number(mainLine?.has(a) ?? false) || (reach.get(b) ?? 0) - (reach.get(a) ?? 0) || (cols.get(a) ?? 0) - (cols.get(b) ?? 0))
  // A branch's longest line takes the nearest row at or below `fromRow` that is
  // empty for its whole span, so a side branch sits close to where it left.
  const place = (start: string, fromRow: number) => {
    const line = [start]
    for (let next = branchesOf(start)[0]; next; next = branchesOf(next)[0]) line.push(next)
    const firstCol = (cols.get(start) ?? 0) - 1
    const lastCol = cols.get(line[line.length - 1]) ?? 0
    let row = fromRow
    while (!isFree(row, firstCol, lastCol)) row += 1
    taken[row] = [...(taken[row] ?? []), [firstCol, lastCol]]
    nextRow = Math.max(nextRow, row + 1)
    line.forEach(id => rows.set(id, row))
    for (const id of line) branchesOf(id).slice(1).forEach(child => place(child, row + 1))
  }
  for (const root of [...roots].sort((a, b) => Number(mainLine?.has(b) ?? false) - Number(mainLine?.has(a) ?? false))) place(root, 0)

  const yOf = (col: number) => TOP + col * TIME_STEP
  const boxes = order.map((node) => {
    const col = cols.get(node.id) ?? 0
    const row = rows.get(node.id) ?? 0
    return { id: node.id, col, row, x: LEFT + row * LANE_STEP, y: yOf(col) }
  })
  const links = order.flatMap(node => (placedParents.get(node.id) ?? []).map(from => ({ from, to: node.id })))
  return {
    boxes,
    links,
    days: days.map(({ day, col }) => ({ day, y: yOf(col) })),
    width: LEFT + Math.max(0, nextRow - 1) * LANE_STEP + LINKED_BOARD_BOX_WIDTH_BLOCK + 32,
    height: yOf(Math.max(0, maxCol)) + LINKED_BOARD_BOX_HEIGHT_BLOCK + 32,
  }
}
