import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { transcriptLinesBlock } from '../electron/src/lego_blocks/transcriptLineBlock'
import { parseNativeAiSession } from '@/services/lego_blocks/units/nativeAiSessionParserBlock'

// Main leaves out what the session parse does not read, by rules of its own (transcriptLineBlock.ts). So the
// parse's business is known in two places, and a rule forgotten in one loses data without a sound. What must
// hold, whatever the rules are: a whole transcript parses to the same rows with and without the filter.

type Line = Record<string, unknown>

/** The same numbers for the same seed. */
function dice(seed: number) {
  let at = seed + 1
  const next = () => { at = (at * 1103515245 + 12345) & 0x7fffffff; return at / 0x7fffffff }
  return { chance: (share: number) => next() < share, upTo: (most: number) => Math.floor(next() * most), one: <T>(of: readonly T[]): T => of[Math.floor(next() * of.length)] }
}

const LONG = 'a "quoted" word, back\\slash\\, "type":"user", "data":"x" — 東京\n'.repeat(40)
const UNREAD = ['system', 'progress', 'summary', 'attachment', 'file-history-snapshot', 'queue-operation', 'a-kind-of-tomorrow']

/** A made-up transcript with everything a real one has, in any order. */
function transcript(seed: number): string {
  const { chance, upTo, one } = dice(seed)
  const lines: Line[] = []
  const launched: string[] = []
  const said: string[] = []
  let ms = Date.UTC(2026, 3, 2, 8)
  let count = 0
  const words = () => `${one(['Plant the beans', 'Is the tide in?', '[spawned-by: garden] Water the rows', '<command-name>/clear</command-name>'])} ${chance(0.3) ? LONG : count}`
  const put = (type: string, rest: Line) => {
    ms += chance(0.06) ? 3 * 3_600_000 : upTo(240_000)
    const uuid = `u${++count}`
    lines.push({ ...(chance(0.95) ? { sessionId: 's1', cwd: '/made/up' } : {}), type, uuid, timestamp: new Date(ms).toISOString(), ...rest })
    return uuid
  }
  const result = (id: string) => ({ type: 'tool_result', tool_use_id: id, content: chance(0.6) ? LONG : 'done' })
  const picture = { type: 'image', source: { type: 'base64', data: 'A'.repeat(3000) } }
  if (chance(0.5)) lines.push({ type: 'summary', summary: LONG }, { type: 'mode', sessionId: 's1' })
  // A fork opens with a copy of the session it left
  for (let i = chance(0.3) ? 3 : 0; i > 0; i--) {
    put('user', { message: { content: words() } })
    put('assistant', { requestSessionId: 's0', requestId: `copy${i}`, message: { model: 'm-large', usage: { input_tokens: 9, output_tokens: 9 }, content: [{ type: 'text', text: LONG }] } })
  }
  for (let i = 20 + upTo(50); i > 0; i--) {
    const kind = upTo(12)
    if (kind < 3) {
      const text = { type: 'text', text: words() }
      put('user', { ...(chance(0.1) ? { isMeta: true } : {}), ...(chance(0.1) ? { isSidechain: true } : {}), ...(chance(0.1) ? { isCompactSummary: true } : {}), ...(chance(0.2) ? { turnOrigin: 'peer' } : {}), message: { content: one<unknown>([text.text, [text], [picture, text], [result('t0'), text], [text.text, picture]]) } })
    } else if (kind < 7) {
      const id = `t${count}`
      const tool = one<[string, Line]>([
        ['Edit', { file_path: `/made/up/${count}.md`, new_string: LONG }], ['Write', { content: LONG, file_path: `rows/${count}.md` }], ['NotebookEdit', { notebook_path: '/made/up/n.ipynb', new_source: LONG }],
        ['Read', { file_path: '/made/up/read.md' }], ['Bash', { command: LONG }], ['Bash', { command: `count ${LONG}`, run_in_background: true }], ['Agent', { prompt: LONG }], ['Task', { description: 'Look at the tide', prompt: LONG }],
      ])
      if (tool[1].run_in_background || tool[0] === 'Agent' || tool[0] === 'Task') launched.push(id)
      const usage = { input_tokens: upTo(900), output_tokens: upTo(900), cache_read_input_tokens: upTo(9000), cache_creation_input_tokens: upTo(900), cache_creation: { ephemeral_1h_input_tokens: upTo(500) } }
      const message = { model: one(['m-large', 'm-small']), usage, content: [{ type: 'text', text: LONG }, { type: 'thinking', thinking: LONG }, { type: 'tool_use', id, name: tool[0], input: tool[1] }] }
      const requestId = `r${count}`
      said.push(put('assistant', { requestId, message }))
      if (chance(0.3)) put('assistant', { requestId, message: { ...message, usage: { ...usage, output_tokens: 2000 }, content: [] } })
    } else if (kind < 9) {
      put('user', { toolUseResult: { stdout: LONG }, message: { content: [result('t1'), ...(chance(0.3) ? [result('t2')] : [])] }, ...(chance(0.4) && said.length ? { sourceToolAssistantUUID: one(said), permissionDecision: { source: 'user_temporary', note: LONG } } : {}) })
    } else if (kind === 9 && launched.length > 0) {
      put('user', { message: { content: `<task-notification>\n<tool-use-id>${launched.shift()}</tool-use-id>\n<result>${LONG}</result>\n</task-notification>` } })
    } else if (kind === 10) {
      lines.push(one<Line>([{ type: 'ai-title', aiTitle: `Title ${count}` }, { type: 'agent-name', agentName: `name-${count}` }, { type: 'custom-title', customTitle: `Own ${count} ${chance(0.3) ? LONG : ''}` }]))
    } else {
      put(one(UNREAD), { content: LONG, message: { type: 'message', content: [{ type: 'text', text: LONG }] } })
    }
  }
  const text = lines.map(line => JSON.stringify(line)).join('\n')
  return chance(0.2) ? `${text}\n{"type":"user","message":{"content":"half a li` : text
}

const rowsOf = (text: string) => parseNativeAiSession({ source: 'claude', relPath: 'p/s1.jsonl', mtime: 1, text })
function filtered(text: string): string {
  const take = transcriptLinesBlock('claude')
  return text.split('\n').map(line => take(Buffer.from(line))).filter(line => line !== null).join('\n')
}

it('a whole transcript parses to the same rows with and without the filter', () => {
  let [whole, left] = [0, 0]
  const seen = new Set<string>()
  for (let seed = 0; seed < 150; seed++) {
    const text = transcript(seed)
    const less = filtered(text)
    const rows = rowsOf(text)
    expect(rows.length, `seed ${seed}`).toBeGreaterThan(0)
    expect(rowsOf(less), `seed ${seed}`).toEqual(rows)
    whole += text.length
    left += less.length
    for (const row of rows) for (const [key, value] of Object.entries(row)) if (value !== undefined && value !== null && JSON.stringify(value) !== '[]') seen.add(key)
  }
  // The filter does its work here, and the transcripts have what a row is made of: otherwise "the same" says little.
  expect(left / whole).toBeLessThan(0.5)
  expect([...seen].sort()).toMatchInlineSnapshot(`
    [
      "activeDurationMs",
      "actor",
      "aiTitle",
      "automationTurns",
      "cwd",
      "endedIso",
      "hadClear",
      "model",
      "mtime",
      "openingPrompt",
      "path",
      "project",
      "said",
      "sessionId",
      "sessionName",
      "source",
      "spawned",
      "startedIso",
      "tokens",
      "tokensByModel",
      "topic",
      "touchIsos",
      "touchedPaths",
      "userMsgCount",
      "waits",
    ]
  `)
})

it('every kind of line the parse takes something from comes through', () => {
  const parser = readFileSync(join(__dirname, '../src/services/lego_blocks/units/claudeTranscriptLineBlock.ts'), 'utf8')
  const kinds = [...parser.matchAll(/^\s*case '([\w-]+)':/gm)].map(match => match[1])
  expect(kinds.length).toBeGreaterThanOrEqual(5)
  const take = transcriptLinesBlock('claude')
  take(Buffer.from(JSON.stringify({ type: 'mode', sessionId: 's1', cwd: '/made/up' })))
  expect(kinds.filter(type => take(Buffer.from(JSON.stringify({ uuid: 'u', type, x: 1 }))) === null), 'to be added to KINDS in transcriptLineBlock.ts').toEqual([])
})
