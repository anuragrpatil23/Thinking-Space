// The side rail's names under its icons, when Settings → Navigation shows them.

/** A rail item's padding: the icon alone, or the icon with its name under it (Settings → Navigation). */
export const railItemShapeBlock = (labelsShown: boolean): string => (labelsShown ? 'flex-col gap-0.5 px-0.5 py-1.5' : 'px-2 py-2')

/**
 * A name as at most two lines, split where it splits by itself ("si-research" is "si" over
 * "research", "New note" is "New" over "note"), never inside a word. One line when it fits.
 */
export function railLabelLinesBlock(text: string, fits = 7): string[] {
  const clean = text.trim()
  if (clean.length <= fits) return [clean]
  const parts = clean.split(/[\s_-]+/).filter(Boolean)
  if (parts.length < 2) return [clean]
  // The break that makes the longer line shortest.
  let best = 1
  let bestLongest = Infinity
  for (let at = 1; at < parts.length; at += 1) {
    const longest = Math.max(parts.slice(0, at).join(' ').length, parts.slice(at).join(' ').length)
    if (longest < bestLongest) { best = at; bestLongest = longest }
  }
  return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')]
}

/** The name under a rail icon: one or two lines, never wider than the rail; a word too long ends in "…". */
export function RailLabelBlock({ text }: { text: string }) {
  return (
    <span className="flex w-full flex-col items-center text-center text-micro leading-tight">
      {railLabelLinesBlock(text).map((line, index) => <span key={index} className="block w-full truncate">{line}</span>)}
    </span>
  )
}
