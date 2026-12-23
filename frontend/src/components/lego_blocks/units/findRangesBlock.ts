import { findInTextBlock } from '@/services/lego_blocks/units/documentFindBlock'

/* Elements whose words never run on into the next one's. */
const BREAKS = /^(?:br|p|div|li|dt|dd|h[1-6]|blockquote|pre|td|th|tr|section|article|figcaption|hr)$/i

/** The places of `needle` (findNeedleBlock) under `root`, as ranges; one may cross several elements. */
export function findRangesBlock(root: Node, needle: string): Range[] {
  const doc = root.ownerDocument ?? (root as Document)
  const nodes: { node: Text; from: number }[] = []
  let text = ''
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (/^(?:script|style|title)$/i.test(node.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType !== Node.TEXT_NODE) {
      if (BREAKS.test(node.nodeName)) text += '\n'
      continue
    }
    nodes.push({ node: node as Text, from: text.length })
    text += node.nodeValue ?? ''
  }
  /* Matches come in order, so the nodes are walked once. */
  let at = 0
  const nodeAt = (offset: number) => {
    while (at + 1 < nodes.length && nodes[at + 1].from <= offset) at += 1
    return nodes[at]
  }
  return findInTextBlock(text, needle).map(({ from, to }) => {
    const range = doc.createRange()
    const first = nodeAt(from)
    range.setStart(first.node, from - first.from)
    const last = nodeAt(to - 1)
    range.setEnd(last.node, to - last.from)
    return range
  })
}
