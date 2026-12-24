// A method step's sum, written out the way a model page writes its own: the
// equation in symbols, what it does in words, the real numbers put in, and
// what they come to. One standard form for each kind of part that works
// something out, made from the part's own data.
//
// The sums are meant to be done by hand, so each uses the fewest digits that
// make the numbers on the page come to the result on the page.
import type { MethodPartBlock, MethodUpdateValuesBlock } from './methodDiagramFormatBlock'
import { methodLimitedBlock } from './methodDiagramLimitBlock'
import {
  methodChanceInSumBlock, methodExactBlock, methodLimitsBlock, methodMarkBlock, methodNumberBlock, methodStepDigitsBlock, methodWordBlock, type MethodPartContextBlock,
} from './methodDiagramPartsBlock'

const fmt = (n: number) => n.toLocaleString('en-US')
const inBrackets = (s: string) => (s.startsWith('−') || s.startsWith('-') ? `(${s})` : s)
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
/** "1 in 18,000", for a chance too small to picture. */
const oneIn = (p: number) => (p > 0 && p < 0.01 ? `, about 1 in ${fmt(Number((1 / p).toPrecision(2)))}` : '')

/** Numbers written with the fewest digits that, put into the sum by hand, give the result as it is written. */
export function methodWorkedBlock(numbers: number[], sum: (xs: number[]) => number, result: number, write: (x: number) => string = methodNumberBlock): string[] {
  const want = write(result)
  for (let digits = 3; digits <= 7; digits++) {
    if (write(sum(numbers.map((x) => Number(x.toPrecision(digits))))) === want) return numbers.map((x) => methodExactBlock(x, digits))
  }
  return numbers.map((x) => methodExactBlock(x, 7))
}

/** A long sum cut to its first terms, the rest together, and the total: decimals are added until all three add up as written. */
export function methodLongSumBlock(xs: number[], shown: number, count: number, result: number): { terms: string[]; first: string; rest: string; total: string } {
  const add = (ys: number[]) => ys.reduce((s, y) => s + y, 0)
  const head = xs.slice(0, shown), first = add(head), rest = add(xs.slice(shown))
  const at = (x: number, d: number) => Number(x.toFixed(d))
  const write = (x: number, d: number) => (x < 0 && at(x, d) !== 0 ? '−' : '') + Math.abs(at(x, d)).toFixed(d)
  let pick: [number, number] = [6, 4]
  search: for (let d = 2; d <= 5; d++) for (let t = d; t <= 6; t++) {
    const ok = at(add(head.map((x) => at(x, t))), d) === at(first, d) && at(at(first, d) + at(rest, d), d) === at(first + rest, d) &&
      methodNumberBlock(at(first + rest, d) / count) === methodNumberBlock(result)
    if (ok) { pick = [t, d]; break search }
  }
  return { terms: head.map((x) => write(x, pick[0])), first: write(first, pick[1]), rest: write(rest, pick[1]), total: write(first + rest, pick[1]) }
}

/** The lines of a part's sum, the first one in symbols; none for a part that works nothing out, or at a word with no number. */
export function methodEquationBlock(part: MethodPartBlock, c: Pick<MethodPartContextBlock, 'values' | 'parts' | 'at' | 'cell'>): string[] {
  const { values } = c
  const v = values?.parts[part.id]
  if (!values || !v) return []
  const k = c.at.attempt, a = values.attempts[k], j = c.at.word - a.first_marked
  const many = values.attempts.length > 1
  const name = (id: string) => lower(c.parts.get(id)?.name ?? id)
  const wordOf = (id: string) => (values.parts[id]?.words as number[][] | undefined)?.[k]?.[j]
  const attemptsOf = (id: string) => values.parts[id]?.attempts
  const length = a.words.length - a.first_marked

  if (part.kind === 'mark') {
    const m = (v.words as number[][])[k]?.[j]
    if (j < 0 || m === undefined || part.rule === 'given') return []
    const head = `${lower(part.name ?? 'the mark')}, for “${methodWordBlock(a.words[c.at.word])}”:`
    if (part.rule === 'minus') {
      const s = attemptsOf(part.in[0])?.[k], g = wordOf(part.in[1])
      if (s === undefined || g === undefined) return []
      const [a1, g1] = methodWorkedBlock([s, g], ([p, q]) => p - q, m)
      return [`${head}  m = s − v`, `s is ${name(part.in[0])}${many ? `, for attempt ${k + 1}` : ''}`, `v is ${name(part.in[1])}`, `m = ${a1} − ${inBrackets(g1)} = ${methodNumberBlock(m)}`]
    }
    const x = wordOf(part.in[0])!, y = part.rule === 'scale' ? attemptsOf(part.in[1])?.[k] : part.in[1] ? wordOf(part.in[1]) : undefined
    const result = methodNumberBlock(m)
    if (part.rule === 'surprise' || part.rule === 'log') {
      const minus = part.rule === 'surprise' ? '−' : '', p = methodChanceInSumBlock(x)
      return [`${head}  m = ${minus}ln(p)`, `p is ${name(part.in[0])}`, 'ln is the natural logarithm: 0 for a chance of 1, and further below 0 the smaller the chance',
        `here p = ${p}${oneIn(x)}`, `m = ${minus}ln(${p}) = ${result}`]
    }
    if (y === undefined) return []
    if (part.rule === 'log_ratio') {
      const [p, q] = [methodChanceInSumBlock(x), methodChanceInSumBlock(y)]
      const [lp, lq] = methodWorkedBlock([Math.log(x), Math.log(y)], ([s, t]) => s - t, m)
      return [`${head}  m = ln(p) − ln(q)`, `p is ${name(part.in[0])}`, `q is ${name(part.in[1])}`,
        'above 0 when p is larger, below 0 when q is larger', `m = ln(${p}) − ln(${q})`, `= ${lp} − ${inBrackets(lq)} = ${result}`]
    }
    if (part.rule === 'ratio') {
      const write = (n: number) => methodMarkBlock(part, n)
      const [p, q] = methodWorkedBlock([x, y], ([s, t]) => s / t, m, write)
      return [`${head}  r = p ÷ q`, `p is ${name(part.in[0])}`, `q is ${name(part.in[1])}`,
        '1 when the two are the same, above 1 when p is larger, below 1 when q is larger', `r = ${p} ÷ ${q} = ${write(m)}`]
    }
    if (part.rule === 'limited') {
      const limit = part.limit!, [low, high] = methodLimitsBlock(limit)
      const whole = methodLimitedBlock(x, y, limit)
      const [r, b] = methodWorkedBlock([x, y], ([s, t]) => methodLimitedBlock(s, t, limit).mark, m)
      const kept = whole.outside ? (x < 1 ? low : high) : r
      return [`${head}  m = the smaller of r × a and c × a`, `r is ${name(part.in[0])}, and a is ${name(part.in[1])}`,
        `c is r, but never below ${low} or above ${high}`, `here r = ${r}, so c = ${kept}, and a = ${b}`,
        `r × a = ${r} × ${inBrackets(b)} = ${methodNumberBlock(x * y)}`, `c × a = ${kept} × ${inBrackets(b)} = ${methodNumberBlock(whole.kept * y)}`,
        `${!whole.outside ? 'r is inside the limit, so the two are the same' : whole.held ? 'the second is smaller, so the limit counts' : 'the first is smaller, so the limit does not count'}: m = ${methodNumberBlock(m)}`]
    }
    const [s, t] = methodWorkedBlock([x, y], ([n, f]) => n * f, m)
    return [`${head}  m = a × b`, `a is ${name(part.in[0])}`, `b is ${name(part.in[1])}${part.rule === 'scale' && many ? `, for attempt ${k + 1}` : ''}`, `m = ${s} × ${inBrackets(t)} = ${result}`]
  }

  if (part.kind === 'combine') {
    const words = part.over === 'words'
    const inRows = values.parts[part.in[0]]?.words as number[][] | undefined
    const xs = words ? inRows?.[k] : part.over === 'all_words' ? inRows?.flat() : attemptsOf(part.in[0])
    const result = v.value ?? v.attempts?.[k]
    if (!xs || result === undefined) return []
    const n = xs.length, mean = part.how === 'mean', shown = Math.min(8, n)
    const sum = methodLongSumBlock(xs, shown, mean ? n : 1, result)
    const what = words ? 'words' : part.over === 'all_words' ? 'words, in every attempt together' : 'attempts'
    const lines = [`${lower(part.name ?? 'the result')}${words && many ? `, for attempt ${k + 1}` : ''}:  L = ${mean ? '(' : ''}m1 + … + m${n}${mean ? `) ÷ ${fmt(n)}` : ''}`,
      `each m is ${name(part.in[0])}, one for each of the ${fmt(n)} ${what}`, mean ? 'add them all up, then divide by how many there are' : 'add them all up']
    for (let i = 0; i < shown; i += 4) lines.push(`${i ? '+' : '='} ${sum.terms.slice(i, i + 4).map(inBrackets).join(' + ')}`)
    if (n > shown) {
      lines.push(`the first ${shown} add to ${sum.first}`, `the other ${fmt(n - shown)}, added the same way, come to ${sum.rest}`, `all ${fmt(n)}: ${sum.first} + ${inBrackets(sum.rest)} = ${sum.total}`)
    } else lines.push(`which add to ${sum.total}`)
    lines.push(mean ? `L = ${sum.total} ÷ ${fmt(n)} = ${methodNumberBlock(result)}` : `L = ${methodNumberBlock(result)}`)
    return lines
  }

  if (part.kind === 'verdict') {
    const inputs: Record<string, number[]> = { ...(v.inputs ?? {}), cut_off: values.attempts.map((x) => (x.ended === 'cut_off' ? 1 : 0)) }
    const said = (n: string) => n.replace(/_/g, ' ')
    return [`the score of attempt ${k + 1}:  ${(part.terms ?? []).map((t) => [methodNumberBlock(t.times), ...t.of.map(said)].join(' × ')).join(' + ')}`,
      ...[...new Set((part.terms ?? []).flatMap((t) => t.of))].map((n) => `here ${said(n)} = ${methodNumberBlock(inputs[n]?.[k] ?? NaN)}`),
      `= ${(part.terms ?? []).map((t) => [t.times, ...t.of.map((n) => inputs[n]?.[k] ?? NaN)].map((x) => inBrackets(methodNumberBlock(x))).join(' × ')).join(' + ')} = ${methodNumberBlock(v.attempts?.[k] ?? NaN)}`]
  }

  if (part.kind === 'standing') {
    const xs = attemptsOf(part.in[0]), z = v.attempts?.[k]
    if (!xs || z === undefined) return []
    const n = xs.length, m = xs.reduce((s, x) => s + x, 0) / n, by = part.spread === 'sample' ? n - 1 : n
    const spread = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / by) + (part.plus ?? 0)
    if (!spread) return []
    const [x, avg, sd] = methodWorkedBlock([xs[k], m, spread], ([p, q, r]) => (p - q) / r, z)
    return [`where attempt ${k + 1} stands:  s = (x − average) ÷ spread`, `x is its number in ${name(part.in[0])}`, `average = (${xs.map(methodNumberBlock).join(' + ')}) ÷ ${n} = ${avg}`,
      `spread = √( the sum of every (x − average)² ÷ ${by} )${part.plus ? ` + ${part.plus}` : ''} = ${sd}`, `s = (${x} − ${inBrackets(avg)}) ÷ ${sd} = ${methodNumberBlock(z)}`]
  }

  if (part.kind === 'share') {
    const x = attemptsOf(part.in[0])?.[k], r = v.attempts?.[k]
    if (x === undefined || r === undefined) return []
    const [said] = methodWorkedBlock([x], ([s]) => s / length, r)
    return [`${lower(part.name ?? 'the share')}, in attempt ${k + 1}:  b = s ÷ n`, `s is ${name(part.in[0])}, and n is how many words the attempt has`, `b = ${said} ÷ ${fmt(length)} = ${methodNumberBlock(r)}`]
  }

  if (part.kind === 'update') {
    const u = v as unknown as MethodUpdateValuesBlock
    const nC = u.before[0].length, r = Math.floor(c.cell / nC), col = c.cell % nC
    const b = u.before[r]?.[col], s = u.slope[r]?.[col], f = u.after[r]?.[col]
    if (part.step !== 'plain' || u.rate === undefined || b === undefined) return []
    const up = part.direction === 'up', sign = up ? '+' : '−'
    const d = methodStepDigitsBlock(b, s, f, (up ? 1 : -1) * u.rate)
    const slope = methodExactBlock(s, d.slope), move = (up ? 1 : -1) * u.rate * Number(s.toPrecision(d.slope))
    const w = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(d.weight)
    return [`one weight, row ${r + 1}, column ${col + 1}:  new w = w ${sign} ${u.rate} × g`, `w is the weight now, and ${u.rate} is the rate: how big a step to take`,
      `g is its slope: how fast ${name(part.in[0])} goes up as w goes up`, `the step goes ${up ? 'the way that makes that number bigger' : 'the other way, to make that number smaller'}`,
      `here w = ${w(b)} and g = ${slope}`, `new w = ${w(b)} ${sign} ${u.rate} × ${inBrackets(slope)}`,
      `= ${w(b)} ${move < 0 ? '−' : '+'} ${methodExactBlock(Math.abs(move), d.slope)} = ${w(f)}`,
      u.weights_changed ? `all ${fmt(u.weights_changed)} weights change this way, each with its own slope` : 'every weight changes this way, each with its own slope']
  }
  return []
}
