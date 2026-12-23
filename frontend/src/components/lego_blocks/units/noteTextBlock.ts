// Which words on the page are the note's own. A table in a note has tools that
// say things too ("36 rows"), and shows its rows in the order the reader asked
// for. Find, highlights and the reading pacer read the note, not the tools.

/** Marks what stands within a note and is not of it. */
const NOT_TEXT = '[data-not-text]'

export const isNoteTextBlock = (node: Node): boolean => !(node instanceof Element ? node : node.parentElement)?.closest(NOT_TEXT)

/** Whether any of these changes touched the note's own words. */
export const touchesNoteTextBlock = (changes: readonly MutationRecord[]): boolean => changes.some(change => isNoteTextBlock(change.target))

/** The note's text nodes in the order of its file, however a table's rows are sorted now. */
export function noteTextNodesBlock(container: HTMLElement): Text[] {
  const nodes: Text[] = []
  const walker = container.ownerDocument.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if ((node as Text).data && isNoteTextBlock(node)) nodes.push(node as Text)
  for (const body of container.querySelectorAll('table[data-in-text] > tbody')) {
    const first = nodes.findIndex(node => body.contains(node))
    if (first < 0) continue
    let end = first
    while (end < nodes.length && body.contains(nodes[end])) end += 1
    const place = (node: Text) => Number(node.parentElement?.closest<HTMLElement>('tr[data-row]')?.dataset.row ?? 0)
    const rows = nodes.slice(first, end).map(node => ({ node, at: place(node) }))
    if (rows.some((row, at) => at > 0 && row.at < rows[at - 1].at)) nodes.splice(first, end - first, ...rows.sort((a, b) => a.at - b.at).map(row => row.node))
  }
  return nodes
}
