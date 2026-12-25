// The names beside a chart's marks: how wide they are, and how they are made
// shorter without two of them coming to look alike.

const NARROW = /[iljI.,:;|!'’()[\]\s·]/
const SLIM = /[ftr-]/
const WIDE = /[mwMW@%—…]/
/** About how wide words are in the interface's letters, a few hundredths over: measured letter by letter, so that a plan needs no page. */
export function chartWordsWidthBlock(words: string, size = 12): number {
  let units = 0
  for (const letter of words) units += NARROW.test(letter) ? 0.27 : SLIM.test(letter) ? 0.38 : WIDE.test(letter) ? 0.86 : /[A-Z0-9$€£+−=×]/.test(letter) ? 0.67 : letter > '\u2e80' ? 1.02 : 0.585
  return units * size
}

/** The first and the last letters, as many as there is room for. `share` is what the beginning gets. */
function middleOut(words: string, room: number, size: number, share: number): string {
  if (chartWordsWidthBlock(words, size) <= room) return words
  const letters = [...words]
  const left = room - chartWordsWidthBlock('…', size)
  let [head, tail, used] = [0, 0, 0]
  while (head + tail < letters.length) {
    const isHead = head <= (head + tail) * share
    const wide = chartWordsWidthBlock(isHead ? letters[head] : letters[letters.length - 1 - tail], size)
    if (used + wide > left) break
    used += wide
    if (isHead) head += 1
    else tail += 1
  }
  return `${letters.slice(0, head).join('').trimEnd()}…${letters.slice(letters.length - tail).join('').trimStart()}`
}

/** From the first letter in which it differs from one that looks the same. */
function fromWhereItDiffers(words: string, others: readonly string[], room: number, size: number): string {
  const [own, each] = [[...words], others.map(other => [...other])]
  const at = Math.max(...each.map((other) => { const found = own.findIndex((letter, place) => letter !== other[place]); return found < 0 ? own.length : found }))
  const rest = own.slice(Math.max(0, at - 2)).join('')
  const start = middleOut(own.join(''), room * 0.3, size, 1).replace(/…$/, '')
  return middleOut(`${start}…${rest}`, room, size, 0.75)
}

/**
 * Names no wider than `room`: in full where they fit, else without their middle.
 * Two different names never come out the same while there is a cut that tells them apart.
 */
export function chartNamesShortBlock(names: readonly string[], room: number, size = 12): string[] {
  const out = names.map(name => middleOut(name, room, size, 0.5))
  for (const share of [0.3, 0.7, 0.1, 0.9]) {
    const twins = twinsOf(names, out)
    if (twins.size === 0) return out
    for (const list of twins.values()) {
      const tried = list.map(at => middleOut(names[at], room, size, share))
      if (new Set(tried).size === new Set(list.map(at => names[at])).size) list.forEach((at, place) => { out[at] = tried[place] })
    }
  }
  for (const list of twinsOf(names, out).values()) {
    list.map(at => fromWhereItDiffers(names[at], list.filter(other => names[other] !== names[at]).map(other => names[other]), room, size)).forEach((words, place) => { out[list[place]] = words })
  }
  return out
}

/** Which different names look the same now. */
function twinsOf(names: readonly string[], out: readonly string[]): Map<string, number[]> {
  const same = new Map<string, number[]>()
  out.forEach((words, at) => { const list = same.get(words); if (list) list.push(at); else same.set(words, [at]) })
  for (const [words, list] of same) if (new Set(list.map(at => names[at])).size < 2) same.delete(words)
  return same
}
