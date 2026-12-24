// The saved counts that may only go down (file sizes, style drift) follow a change
// that makes them lower by themselves: `npm run check` saves the lower number and says so in a line.
// It never saves a higher one, so a count that rose still fails.
import { readFileSync, writeFileSync } from 'node:fs'
import { relative } from 'node:path'

/** The saved counts, each at today's number where that is lower. What is gone is left out; what is new or higher is not taken. */
export function lowered(now, before) {
  return Object.fromEntries(Object.entries(before).flatMap(([key, was]) => {
    const is = now[key]
    if (!is) return []
    if (typeof was === 'number') return [[key, Math.min(is, was)]]
    const kinds = lowered(is, was)
    return Object.keys(kinds).length > 0 ? [[key, kinds]] : []
  }))
}

/** Saves what became lower in `file`, and says so in one line that `npm run check` shows. `follow` gives a number whose key changed its new key. */
export function saveLowered(file, now, follow = (_now, before) => before) {
  const before = JSON.parse(readFileSync(file, 'utf-8'))
  const after = lowered(now, follow(now, before))
  const fell = Object.keys(before).filter((key) => JSON.stringify(after[key]) !== JSON.stringify(before[key]))
  if (fell.length === 0) return
  writeFileSync(file, `${JSON.stringify(after, null, 1)}\n`)
  console.log(`Saved lower: ${fell.join(', ')}. Commit ${relative('', file)} with your change.`)
}
