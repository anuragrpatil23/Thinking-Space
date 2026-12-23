/** The one stretch in which `after` differs from `before`. Never cuts an emoji in two. */
export function smallestChangeBlock(before: string, after: string): { from: number; to: number; insert: string } {
  const isSplit = (text: string, at: number) => /[\uD800-\uDBFF]/.test(text[at - 1] ?? '') && /[\uDC00-\uDFFF]/.test(text[at] ?? '')
  const shortest = Math.min(before.length, after.length)
  let from = 0
  while (from < shortest && before[from] === after[from]) from += 1
  if (isSplit(before, from) || isSplit(after, from)) from -= 1
  let to = before.length
  let end = after.length
  while (to > from && end > from && before[to - 1] === after[end - 1]) { to -= 1; end -= 1 }
  if (isSplit(before, to) || isSplit(after, end)) { to += 1; end += 1 }
  return { from, to, insert: after.slice(from, end) }
}
