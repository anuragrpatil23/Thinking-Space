#!/usr/bin/env node
// What a piece of work cost, and on what: reads the transcript of a Claude Code session.
//
//   npm run -s spent -- FILE.jsonl [...]      (~/.claude/projects/<folder>/<session>.jsonl, or the output of `claude -p --output-format stream-json --verbose`)
//
// "Weight" is one number for all four kinds of token, in fresh input tokens, by the ratios of the
// price list: read from cache a tenth, written to the cache 1.25 (kept five minutes) or 2 (an hour), written by the model five.
// A result weighs its size once when it arrives and a tenth again in every turn after it: "carried"
// (too high for a session so long that it was summarized on the way).

import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const CHARS = 3.6 // characters in a token, near enough for code and prose
const PICTURE = 1500
const TOP = 12

const sizeOf = (content) => typeof content === 'string' ? content.length / CHARS
  : (content ?? []).reduce((sum, part) => sum + (part.type === 'image' ? PICTURE : (part.text ?? '').length / CHARS), 0)
const picturesIn = (content) => Array.isArray(content) ? content.filter((part) => part.type === 'image').length : 0
const nameOf = ({ name, input }) => `${name} ${String(input.command ?? input.file_path ?? input.pattern ?? input.skill ?? input.description ?? '').replace(/\s+/g, ' ')}${input.offset ? ` from ${input.offset}` : ''}`

/** Counts one transcript. An answer is written on several lines with one id: its last line has the whole count. */
export function countSpent(lines) {
  const answers = new Map()
  const calls = new Map()
  const results = []
  for (const line of lines) {
    let entry
    try { entry = JSON.parse(line) } catch { continue }
    const message = entry.message
    if (entry.type === 'assistant' && message?.usage) {
      answers.set(message.id, message.usage)
      for (const part of message.content ?? []) if (part.type === 'tool_use') calls.set(part.id, nameOf(part))
    }
    if (entry.type === 'user' && Array.isArray(message?.content)) {
      for (const part of message.content) if (part.type === 'tool_result') results.push({ call: calls.get(part.tool_use_id) ?? '?', tokens: sizeOf(part.content), pictures: picturesIn(part.content), turn: answers.size })
    }
  }
  const sum = (pick) => [...answers.values()].reduce((total, usage) => total + (pick(usage) ?? 0), 0)
  const hour = sum((usage) => usage.cache_creation?.ephemeral_1h_input_tokens)
  const kept = sum((usage) => usage.cache_creation_input_tokens)
  const spent = { turns: answers.size, fresh: sum((usage) => usage.input_tokens), kept, cached: sum((usage) => usage.cache_read_input_tokens), written: sum((usage) => usage.output_tokens) }
  const first = answers.values().next().value
  return {
    ...spent,
    start: first ? (first.input_tokens ?? 0) + (first.cache_creation_input_tokens ?? 0) + (first.cache_read_input_tokens ?? 0) : 0,
    pictures: results.reduce((total, one) => total + one.pictures, 0),
    weight: Math.round(spent.fresh + 1.25 * (kept - hour) + 2 * hour + 0.1 * spent.cached + 5 * spent.written),
    results: results.map((one) => ({ ...one, tokens: Math.round(one.tokens), carried: Math.round(one.tokens * (1 + 0.1 * (answers.size - one.turn))) })).sort((a, b) => b.carried - a.carried),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2)
  if (!files.length) console.log('npm run -s spent -- FILE.jsonl')
  const said = (number) => number.toLocaleString('en-US')
  for (const file of files) {
    const { results, ...one } = countSpent(readFileSync(file, 'utf-8').split('\n'))
    console.log(`${basename(file)}: weight ${said(one.weight)}; ${one.turns} turns, ${one.pictures} pictures; in at the start ${said(one.start)}; fresh ${said(one.fresh)}, put in cache ${said(one.kept)}, read from cache ${said(one.cached)}, written ${said(one.written)}`)
    for (const result of results.slice(0, TOP)) console.log(`  ${said(result.tokens).padStart(7)}  ${said(result.carried).padStart(7)} carried  ${result.call.slice(0, 150)}`)
  }
}
