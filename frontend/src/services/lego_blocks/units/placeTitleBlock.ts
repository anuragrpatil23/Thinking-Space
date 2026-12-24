// What a place was called when it was on screen, so that a list of places visited (the menu on
// Back) can say "Monstera" and not only the tab it is in. A page says its own title
// (PageBarBlock); a place that said none is named by its address (getPlaceLabelBlock).

/** Twice what one tab's history holds: a title is a few words, and the oldest go first. */
const LIMIT = 200
const titles = new Map<string, string>()

export function notePlaceTitleBlock(route: string, title: string): void {
  if (!title.trim()) return
  titles.delete(route)
  titles.set(route, title.trim())
  if (titles.size > LIMIT) titles.delete(titles.keys().next().value as string)
}

export function placeTitleOfBlock(route: string): string | null {
  return titles.get(route) ?? null
}
