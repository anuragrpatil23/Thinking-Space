/** Finding in a short list by typing: every word typed is somewhere in the row's words, in any order. */
export function findByNameBlock<Row>(rows: readonly Row[], typed: string, wordsOf: (row: Row) => string): Row[] {
  const wanted = typed.toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((row) => {
    const words = wordsOf(row).toLowerCase()
    return wanted.every(word => words.includes(word))
  })
}
