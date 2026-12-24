// The limited mark's sum, in a file of its own: the checker works it out again (methodDiagramFormatBlock) and
// the drawings show it, and the checker needs the drawings' registry to load. Pure, and imports nothing.

/** A limited mark: the smaller of ratio x number, and the same with the ratio kept within the limit. */
export function methodLimitedBlock(ratio: number, number: number, limit: number): { kept: number; mark: number; outside: boolean; held: boolean } {
  const kept = Math.min(Math.max(ratio, 1 - limit), 1 + limit)
  // held: the limit is what counts, so the mark does not change with the ratio
  return { kept, mark: Math.min(ratio * number, kept * number), outside: ratio !== kept, held: kept * number < ratio * number }
}
