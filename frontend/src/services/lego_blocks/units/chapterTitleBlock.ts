/* "CHAPTER FOUR: Printer" -> number "4", title "Printer", so a contents list
   can set the numbers in a column of their own. A title it cannot read that
   way is returned whole: nothing a book says is ever dropped. */

const UNITS_BLOCK = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
]
const TENS_BLOCK = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function numberWordBlock(word: string): number | null {
  const unit = UNITS_BLOCK.indexOf(word)
  if (unit >= 0) return unit
  const [tens, rest] = word.split(/[\s-]/)
  const ten = TENS_BLOCK.indexOf(tens)
  if (ten < 0) return null
  const last = rest === undefined ? 0 : UNITS_BLOCK.indexOf(rest)
  return last >= 0 && last <= 9 ? (ten + 2) * 10 + last : null
}

export function splitChapterTitleBlock(label: string): { number: string | null; title: string } {
  const title = label.trim().replace(/\s+/g, ' ')
  const digits = /^(?:chapter\s+)?(\d{1,3})\s?[.:)–—-]\s+(\S.*)$/i.exec(title)
  if (digits) return { number: digits[1], title: digits[2] }
  const roman = /^chapter\s+([IVXLC]{1,7})\s?[.:)–—-]\s+(\S.*)$/i.exec(title)
  if (roman) return { number: roman[1].toUpperCase(), title: roman[2] }
  const words = /^chapter\s+([a-z]+(?:[\s-][a-z]+)?)\s?[.:)–—]\s*(\S.*)$/i.exec(title)
  const value = words ? numberWordBlock(words[1].toLowerCase()) : null
  return words && value !== null ? { number: String(value), title: words[2] } : { number: null, title }
}
