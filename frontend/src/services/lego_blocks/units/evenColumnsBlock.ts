/** More figures than this beside each other, and none is read. */
const MOST = 7

/**
 * How many of `count` cells may stand beside each other so that the lines come
 * out even, the most first: 8 gives 4 (two lines of four), 3, 2, 1. Never a
 * number that leaves one cell alone on the last line; with two columns the
 * first cell takes both, so an odd number is even there too.
 */
export function evenColumnChoicesBlock(count: number): number[] {
  const choices = new Set<number>()
  for (let lines = 1; lines <= count; lines += 1) {
    const columns = Math.ceil(count / lines)
    if (columns <= MOST && (columns <= 2 || count % columns !== 1)) choices.add(columns)
  }
  return choices.size > 0 ? [...choices] : [1]
}
