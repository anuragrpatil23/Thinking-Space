// A quotation an AI gave, held against the text it says it is from. Models make quotations up, so
// nothing is shown as someone's words until it is found here, and what is shown is the text's own.

/** The text with quotation marks, capitals and spaces made alike, and where each letter of it came from. */
function alike(text: string): { letters: string; from: number[] } {
  let letters = ''
  const from: number[] = []
  let isSpace = false
  for (let at = 0; at < text.length; at += 1) {
    if (/\s/.test(text[at])) { isSpace = letters !== ''; continue }
    if (isSpace) { letters += ' '; from.push(at); isSpace = false }
    // One letter for one: a few capitals are two letters when small, and would shift every place after them.
    const small = text[at].toLowerCase()
    letters += /[“”„]/.test(text[at]) ? '"' : /[‘’‚]/.test(text[at]) ? "'" : small.length === 1 ? small : text[at]
    from.push(at)
  }
  return { letters, from }
}

const LEAST_LETTERS = 8

/**
 * Where a quotation stands in a text, with the text's own words, or null when it is not there. Only
 * the kind of quotation marks, capitals and spaces may differ; a near match is no match. Marks around
 * it are left out. Too short a one (under 8 letters) is null as well: it would be found anywhere.
 */
export function findQuotationBlock(text: string, quotation: string): { start: number; end: number; text: string } | null {
  const { letters: said } = alike(quotation)
  const wanted = said.replace(/^["']+\s*|\s*["']+$/g, '')
  if (wanted.length < LEAST_LETTERS) return null
  const { letters, from } = alike(text)
  // Whole words: "the rain" is not in "the raincoat".
  const isLetter = (letter: string | undefined) => letter !== undefined && /[\p{L}\p{N}]/u.test(letter)
  for (let at = letters.indexOf(wanted); at >= 0; at = letters.indexOf(wanted, at + 1)) {
    const after = at + wanted.length
    if ((isLetter(letters[at - 1]) && isLetter(wanted[0])) || (isLetter(letters[after]) && isLetter(wanted[wanted.length - 1]))) continue
    const start = from[at]
    const end = from[after - 1] + 1
    return { start, end, text: text.slice(start, end) }
  }
  return null
}
