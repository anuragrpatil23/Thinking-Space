#!/usr/bin/env node
// `npm run -s kit -- <words>`: which piece of the kit does this? A few lines instead of the map and
// a whole page of it. With a piece's own name: everything its page says about it.
//
//   npm run -s kit -- days calendar
//   npm run -s kit -- CalendarMonthBlock

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { kitOfNames } from './kit-names.mjs'

const DOCS = join(dirname(fileURLToPath(import.meta.url)), '../../docs/personal-tabs')
const MOST = 6
const SHOWN = 230

/** Words cut to what they share: "calendars" finds "calendar", "sorting" finds "sort". */
const stem = (word) => word.toLowerCase().replace(/(ing|ed|es|s)$/, '')
const wordsOf = (text) => [...text.replace(/([a-z])([A-Z])/g, '$1 $2').matchAll(/[A-Za-z]{2,}/g)].map((one) => stem(one[0]))
const piecesIn = (text, kits) => [...new Set([...text.matchAll(/[A-Za-z]\w+/g)].map((one) => one[0]).filter((name) => kits.has(name)))]

/** Every row that describes a piece, and what people need it for, from the map. */
export function readKit(docs = DOCS, kits = kitOfNames()) {
  const found = new Map()
  for (const page of readdirSync(join(docs, 'kit')).filter((name) => name.endsWith('.md')).sort()) {
    readFileSync(join(docs, 'kit', page), 'utf-8').split('\n').forEach((line, at) => {
      if (!line.startsWith('| `')) return
      const [head, ...rest] = line.slice(2).split(' | ')
      for (const name of piecesIn(head, kits)) if (!found.has(name)) found.set(name, { name, kit: kits.get(name), says: rest.join(' ').replace(/\s*\|\s*$/, ''), at: `docs/personal-tabs/kit/${page}:${at + 1}`, needs: [] })
    })
  }
  for (const line of readFileSync(join(docs, 'KIT.md'), 'utf-8').split('\n')) {
    const [need, use] = line.startsWith('| ') ? line.slice(2).split(' | ') : []
    for (const name of use ? piecesIn(use, kits) : []) found.get(name)?.needs.push(need)
  }
  return [...found.values()]
}

/** The pieces that fit the words best: what one needs it for counts most, then its name, then what is said of it. */
export function findInKit(words, pieces) {
  const asked = [...new Set(words.flatMap(wordsOf))]
  // A word that few pieces share says more: "calendar" more than "day".
  const told = pieces.map((piece) => new Set(wordsOf(`${piece.name} ${piece.says} ${piece.needs.join(' ')}`)))
  const weight = new Map(asked.map((word) => [word, Math.log(1 + pieces.length / (1 + told.filter((own) => own.has(word)).length))]))
  const has = (text) => { const own = new Set(wordsOf(text)); return asked.reduce((sum, word) => sum + (own.has(word) ? weight.get(word) : 0), 0) }
  return pieces
    .map((piece) => ({ piece, score: 3 * Math.max(0, ...piece.needs.map(has)) + 3 * has(piece.name) + has(piece.says) }))
    .filter((one) => one.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST)
    .map((one) => one.piece)
}

const short = (text) => (text.length > SHOWN ? `${text.slice(0, text.lastIndexOf(' ', SHOWN))} …` : text)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const words = process.argv.slice(2)
  const pieces = readKit()
  const named = pieces.filter((piece) => words.includes(piece.name))
  const found = named.length ? named : findInKit(words, pieces)
  for (const { name, kit, says, at, needs } of found) console.log(named.length ? `${name}  (@/kit/${kit}, ${at})\n${says}${needs.length ? `\nfor: ${needs.join('; ')}` : ''}\n` : `${name}  (@/kit/${kit}, ${at})\n  ${short(says)}`)
  if (!found.length) console.log(words.length ? 'Nothing by these words. Try others, or look through docs/personal-tabs/KIT.md.' : 'npm run -s kit -- <what it should do, or the name of a piece>')
}
