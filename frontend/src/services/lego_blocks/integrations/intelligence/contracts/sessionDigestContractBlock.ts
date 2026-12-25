import type { ParsedSession } from '@/services/lego_blocks/units/aiActivityParserBlock'
import { defineContractBlock, type ContractOutput } from '@/services/lego_blocks/units/intelligence/promptContractBlock'
import { s } from '@/services/lego_blocks/units/intelligence/schemaBlock'
import { isTooShortForTitleBlock, plainNameBlock } from '@/services/lego_blocks/units/intelligence/titleWordsBlock'
import {
  CHAIN_DIGEST_LEAK_PREFIX_RE,
  CHAIN_DIGEST_USER_QUOTE_LEAD_RE,
  extractSessionContextBlock,
  formatSessionShapeBlock,
  stripWrappersBlock,
} from './chainContextExtractionBlock'

// Contract that produces a one-line TITLE and a numbered-bullet SUMMARY for ONE
// session — the atom of the whole AI-activity stack.
//
// This is the only contract that reads a transcript. Chain, day, and range
// digests compose *these outputs*, never raw material. That is what makes the
// layering honest: one model call per sitting, each with the full input budget,
// and every higher layer a cheap composition over complete summaries.
//
// It replaces the chain-digest contract, whose own system prompt opened with
// "You describe what an AI-assisted session was about" — the prompt was always
// written for a session; only its input was a chain. Feeding it a chain meant
// splitting one budget across up to five sittings and dropping turns from the
// middle of the merged stream to fit, so in a multi-session chain every member
// reached the model already thinned, and any member past the fifth never
// reached it at all.
//
// Output format is delimited plain text, not JSON. Small local models (Qwen,
// Gemma, Llama-3-8B) reliably follow a "TITLE:" + blank line + summary layout
// but stumble on strict JSON — a string schema keeps this contract portable
// across the openai-compat provider matrix.

const MAX_TITLE_CHARS = 240
// Deep ideation sessions (e.g. sfpi) legitimately produce 7 numbered bullets
// ~200 chars each ≈ 1400 chars. Cap gives headroom without being loose.
const MAX_SUMMARY_CHARS = 1800

const TITLE_LINE_RE = /^\s*(?:title\s*[:\-—]\s*)?(.+)$/i

/** The title the system prompt explicitly asks for when a session has nothing
 *  in it. It has to survive sanitizing: the prompt instructs the model to write
 *  it, and the three-word minimum below was silently rejecting it — so the model
 *  obeyed, the contract discarded the output as empty, nothing was persisted,
 *  and the next view queued the same session again. A prompt that asks for a
 *  string the parser refuses is an infinite loop with extra steps. */
const EMPTY_SESSION_TITLE = '(empty session)'
const EMPTY_SESSION_RE = /^\(?\s*empty session\s*\)?$/i

function sanitizeTitle(raw: string, projectName: string): string | null {
  const lines = raw.split('\n').map(stripWrappersBlock).filter(Boolean)
  let pick: string | null = null
  for (const rawLine of lines) {
    let line = rawLine
    for (let i = 0; i < 2; i += 1) {
      const next = line.replace(CHAIN_DIGEST_LEAK_PREFIX_RE, '').trim()
      if (next === line) break
      line = next
    }
    line = stripWrappersBlock(line)
    if (!line) continue
    if (CHAIN_DIGEST_USER_QUOTE_LEAD_RE.test(line)) continue
    // Checked before the word-count floor, which this deliberately short title
    // cannot clear.
    if (EMPTY_SESSION_RE.test(line.replace(/^title\s*[:\-—]\s*/i, '').trim())) {
      return EMPTY_SESSION_TITLE
    }
    if (isTooShortForTitleBlock(line)) continue
    pick = line
    break
  }
  if (!pick) return null
  pick = pick
    .replace(/^(topic( label)?|title|label|summary|description|project)\s*[:\-—]\s*/i, '')
    .trim()
  pick = pick.replace(/[.!?;]+$/, '').trim()
  if (!pick) return null
  if (projectName && plainNameBlock(pick) === plainNameBlock(projectName)) return null
  if (pick.length > MAX_TITLE_CHARS) {
    const cut = pick.slice(0, MAX_TITLE_CHARS)
    const lastSpace = cut.lastIndexOf(' ')
    pick = (lastSpace > MAX_TITLE_CHARS * 0.6 ? cut.slice(0, lastSpace) : cut).trim() + '…'
  }
  return pick
}

function sanitizeSummary(raw: string): string {
  // Preserve newlines — the summary body is numbered bullets, not prose, so
  // collapsing whitespace would destroy the shape. Just strip leading labels
  // the model sometimes emits and collapse >2 blank lines.
  const cleaned = raw
    .split('\n')
    .map(l => l.replace(/^(summary|body|notes)\s*[:\-—]\s*/i, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!cleaned) return ''
  if (cleaned.length <= MAX_SUMMARY_CHARS) return cleaned
  const cut = cleaned.slice(0, MAX_SUMMARY_CHARS)
  // Try to end at the last complete bullet (line starting with `N.`); fall back
  // to the last sentence-terminating punctuation.
  const bulletEnds: number[] = []
  const re = /\n\d+\.\s/g
  let m: RegExpExecArray | null
  while ((m = re.exec(cut)) !== null) bulletEnds.push(m.index)
  const lastBullet = bulletEnds.length ? bulletEnds[bulletEnds.length - 1] : -1
  if (lastBullet > MAX_SUMMARY_CHARS * 0.6) return cut.slice(0, lastBullet).trimEnd() + '…'
  const lastPunct = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '))
  return (lastPunct > MAX_SUMMARY_CHARS * 0.6 ? cut.slice(0, lastPunct + 1) : cut).trim() + '…'
}

const SYSTEM_PROMPT = [
  'You describe what an AI-assisted session was about, in two parts: a',
  'title and a numbered-bullet summary. Sessions cover anything — coding,',
  'business research, studying, writing, math, life planning. Stay neutral',
  'on domain; describe the actual subject.',
  '',
  'INPUT FORMAT:',
  '  Line 1 is a session shape line (turn / tool-call counts).',
  '  Then alternating turns marked `USER:` and `ASST:` in original order.',
  '  Long turns may show `[…Nc omitted…]` mid-turn — that\'s a middle',
  '  section snipped for length. Work with what\'s there.',
  '  Tool_use JSON payloads and tool_results are already filtered out;',
  '  slash-commands and mid-loop assistant stubs too. What remains is signal.',
  '',
  'OUTPUT FORMAT (strict):',
  '  Line 1 must be: TITLE: <one line, no line breaks>',
  '  Line 2 must be blank.',
  '  Lines 3+ are the summary body as a numbered bullet list — one bullet',
  '  per distinct sub-task or phase of the session. Use `1.` `2.` `3.`',
  '  prefixes with a period.',
  '',
  '  Example (multi-task coding session — three unrelated bugs):',
  '  TITLE: Auth middleware token-storage fix + settings modal polish',
  '',
  '  1. Refactored auth middleware to stop storing raw session tokens',
  '     — moved storage into a signed-cookie helper and updated the two',
  '     callers. Legal-driven change flagged in the last compliance pass.',
  '  2. Fixed the settings modal briefly rendering the previous user\'s',
  '     avatar during account switch (races with the auth swap).',
  '  3. Tightened the retry backoff on the sync worker: exponential with',
  '     jitter capped at 30s, was previously fixed at 5s.',
  '',
  '  Example (single-arc research/writing session):',
  '  TITLE: Wrote the TSMC capacity note for Q3 planning',
  '',
  '  1. Read the last two TSMC earnings calls and pulled the wafer-capacity',
  '     numbers into a working table under Semiconductor/Foundry/TSMC/.',
  '  2. Landed the note at Q3-planning/tsmc-capacity.md — capacity vs.',
  '     announced demand, three named risks, one open question about',
  '     Arizona ramp timing.',
  '  3. Caught a units inconsistency in the source data (300mm equivalents',
  '     vs raw wafer starts) — normalized in the note and flagged the',
  '     upstream sheet for correction.',
  '',
  'RULES:',
  '  - NO preamble ("Here is the output", "Looking at the input"). NO',
  '    trailing meta-notes. NO quoting the user verbatim. NO markdown',
  '    headings or code fences.',
  '  - Bullet count = number of distinct sub-tasks. Usually 1-5; up to 7',
  '    for a deep ideation session; 1 for a tight single-issue session.',
  '  - Never refer to "the user" or "the assistant". Use the work-voice:',
  '    "Added X", "Caught Y", "Landed Z", "Deferred W".',
  '  - Concrete nouns: name the feature, file, company, decision. Avoid',
  '    generic words like "prompt", "request", "skill", "changes" when a',
  '    real noun exists.',
  '  - Title should lead with the dominant work; if the session touched',
  '    multiple things, mention a second briefly with `+` or `;`.',
  '  - Open loops (things left unfinished, script bugs flagged, questions',
  '    for later) appear as narrative inside a bullet — never as their own',
  '    structured field.',
  '  - If nothing substantive happened (session was empty scratch or a',
  '    single slash-command), write "TITLE: (empty session)" and one',
  '    bullet noting that; stop there.',
].join('\n')

async function buildUserPromptBlock(session: ParsedSession): Promise<string> {
  const ctx = await extractSessionContextBlock(session)
  if (ctx.turns.length === 0 && session.topic) {
    ctx.turns.push({ role: 'user', text: session.topic, order: 0 })
  }
  const lines: string[] = [formatSessionShapeBlock(ctx.meta), '']
  for (const turn of ctx.turns) {
    lines.push(`${turn.role === 'user' ? 'USER' : 'ASST'}: ${turn.text}`)
    lines.push('')
  }
  lines.push('---')
  lines.push('OUTPUT:')
  return lines.join('\n')
}

// The extraction step reads native JSONL from disk. The orchestrator's
// `buildRequest` hook is sync, so the extraction is pre-flighted here and the
// result stashed on the input via WeakMap.
const PREPARED = new WeakMap<ParsedSession, string>()

export async function prepareSessionDigestInputBlock(session: ParsedSession): Promise<void> {
  if (PREPARED.has(session)) return
  PREPARED.set(session, await buildUserPromptBlock(session))
}

export interface SessionDigestOutput {
  title: string
  summary: string
}

function splitTitleAndSummary(raw: string): { title: string; summary: string } {
  const lines = raw.split('\n')
  let titleIdx = -1
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim()
    if (!line) continue
    if (/^title\s*[:\-—]/i.test(line)) {
      titleIdx = i
      break
    }
    // Model dropped the TITLE: prefix — treat the first substantive line as
    // the title anyway, keep the rest as summary.
    titleIdx = i
    break
  }
  if (titleIdx < 0) return { title: '', summary: '' }
  const titleRaw = lines[titleIdx].replace(/^title\s*[:\-—]\s*/i, '').trim()
  const titleMatch = TITLE_LINE_RE.exec(titleRaw)
  const title = titleMatch ? titleMatch[1].trim() : titleRaw
  return { title, summary: lines.slice(titleIdx + 1).join('\n').trim() }
}

export const sessionDigestContract = defineContractBlock({
  id: 'session-digest',
  // v2: the extractor now clips a native transcript to the sitting's own time
  // window. Nothing about the *prompt* changed, but the input it receives did,
  // and `promptVersion` is the only lever in the freshness hash that can say so
  // — `computeSessionInputHashBlock` covers message count, window bounds and
  // mtime, all of which are identical before and after the fix.
  //
  // This is the case DERIVATION.md names: a derived record goes stale either
  // because its input changed or because the deriving code changed, and a hash
  // over inputs alone only ever catches the first. Every digest generated
  // between the session-digest refactor and this fix describes its whole file
  // rather than its window, and would match its own hash forever without this
  // bump. Raise it whenever a change alters what the model sees.
  //
  // NOT bumped for the 2026-08-28 authorship change, deliberately. Authorship
  // does alter what the model sees — a window that fed it 28 heartbeat wakes
  // plus one human line now feeds it the human line — which is normally exactly
  // the trigger. It is not bumped because this lever is *global* and the change
  // is not: it touches only sessions that contain automation.
  //
  // Note this is no longer a cost argument. Under the replacement rule in
  // `ensureSessionDigestOrch` (an automatic run may create a digest, never
  // replace one) a bump here cannot spend anything. What it would do is flag all
  // ~4,800 stored digests `stale` in the UI when only a handful actually moved —
  // false signal on the affordance that exists to tell the user what is worth
  // regenerating. A lever that cries wolf over the whole archive is worse than
  // no lever, because the next real bump is the one nobody acts on.
  //
  // The finer lever already exists and is exact. `computeSessionInputHashBlock`
  // hashes `userMsgCount` plus both window bounds, and an automation turn moves
  // at least one of them by construction: heartbeats used to reach the general
  // `scan.count += 1`, so every affected window's count drops, and a window an
  // automation was holding open also loses its end bound. Verified against a
  // real record rather than argued — in the transcript that motivated all of
  // this, three windows moved while window 0 kept `msgCount: 9` and identical
  // bounds, so its digest ("CDMDEID delta update kickoff") hashes the same and
  // is reused, in the same file.
  //
  // The general rule: prefer the narrowest lever that *provably* moves for every
  // affected record. Reach for a global version only when no per-record input
  // distinguishes the change — here one did.
  promptVersion: 2,
  outputSchema: s.string({ description: 'TITLE line + blank line + summary body' }),
  buildRequest: (session: ParsedSession) => {
    // Fallback prompt for callers that skipped the async prepare step —
    // matches the interleaved-turns shape with just the topic as the sole
    // user turn.
    const prompt =
      PREPARED.get(session) ??
      [
        'session shape: 1 substantive turn · 0 tool calls',
        '',
        `USER: ${session.topic || '(none)'}`,
        '',
        '---',
        'OUTPUT:',
      ].join('\n')
    return {
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user' as const, content: prompt }],
      temperature: 0.2,
    }
  },
  finalize: (raw: string, session: ParsedSession): ContractOutput<SessionDigestOutput> | null => {
    const { title: rawTitle, summary: rawSummary } = splitTitleAndSummary(raw)
    const title = sanitizeTitle(rawTitle, session.project)
    if (!title) return null
    return { value: { title, summary: sanitizeSummary(rawSummary) }, meta: {} }
  },
  // A session's content is fixed once it ends, so its id plus message count is
  // a complete key — no grouping input to invalidate it, which is the whole
  // reason this layer is cheap to keep warm.
  cacheKey: (session: ParsedSession) =>
    `${session.sessionId ?? session.path}#${session.userMsgCount}`,
})
