// A formula between single dollars (`$k_B T$`), told apart from money. A pair
// of dollars is a formula only when it is certain: nothing but the formula
// between them, no space inside either dollar, on one line, and a sign only a
// formula has (a backslash command, `_`, `^`), an equation, or a single letter. "From $5 to
// $10" is two prices and stays as written. A remark plugin beside remark-math,
// which keeps `$$…$$`; it changes how a page is shown and never the file.

/** Whether what stands between two single dollars is a formula for certain. */
export function isSingleDollarFormulaBlock(inside: string): boolean {
  if (!inside || /^\s|\s$|[$\n]/.test(inside)) return false
  if (/^[A-Za-z]$/.test(inside)) return true
  // "PE = mgh": an equation that starts with a letter, which no price does.
  if (/^[A-Za-z][\w\s=+*/().,-]*$/.test(inside) && /\w\s?=\s?[\w(-]/.test(inside)) return true
  if (!/\\[A-Za-z]|[_^]/.test(inside)) return false
  // "$5 for snake_case and more": a price with words after it, whatever signs they hold.
  return !/^\d[\d.,]*[KMBTkmbt%]?\s+[A-Za-z]{2,}/.test(inside)
}

// The few parts of micromark's tokenizer this uses; its own types are not a direct dependency.
type Code = number | null
type State = (code: Code) => State | undefined
interface Effects { enter(type: string): void; exit(type: string): void; consume(code: Code): void }

const DOLLAR = 36
const isWord = (code: Code): boolean => code !== null && code > 0 && /[\p{L}\p{N}]/u.test(String.fromCodePoint(code))

function tokenize(this: { previous: Code }, effects: Effects, ok: State, nok: State): State {
  const before = this.previous
  let inside = ''
  const open: State = code => {
    if (before === DOLLAR || isWord(before)) return nok(code)
    effects.enter('mathText')
    effects.enter('mathTextSequence')
    effects.consume(code)
    effects.exit('mathTextSequence')
    return first
  }
  const first: State = code => {
    // a line's end, a tab or a space (all below 0, or 32), the end, or a second dollar
    if (code === null || code <= 32 || code === DOLLAR) return nok(code)
    effects.enter('mathTextData')
    return data(code)
  }
  const data: State = code => {
    if (code === null || code < 0) return nok(code)
    if (code !== DOLLAR) { inside += String.fromCodePoint(code); effects.consume(code); return data }
    if (!isSingleDollarFormulaBlock(inside)) return nok(code)
    effects.exit('mathTextData')
    effects.enter('mathTextSequence')
    effects.consume(code)
    effects.exit('mathTextSequence')
    effects.exit('mathText')
    return after
  }
  const after: State = code => code === DOLLAR || isWord(code) ? nok(code) : ok(code)
  return open
}

/** remark plugin: use it together with remark-math, which turns the tokens into formulas. */
export function remarkSingleDollarMathBlock(this: unknown): void {
  const data = (this as { data(): { micromarkExtensions?: unknown[] } }).data()
  ;(data.micromarkExtensions ??= []).push({ text: { [DOLLAR]: { name: 'singleDollarMath', tokenize } } })
}
