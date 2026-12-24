// Cuts a transcript's turns into sittings: runs of work by one actor, the person or an agent, without a long
// silence in them. Decided over the whole stream, so it is worked out anew each time from the record.

import { IDLE_GAP_MS } from '@/services/lego_blocks/units/aiActivityParserBlock'
import {
  actorOfAuthorBlock,
  classifyUserTurnBlock,
  extractAutomationIdBlock,
  isSpawnedKickoffBlock,
  isWorkAuthorBlock,
  resolveAuthorshipBlock,
} from '@/services/lego_blocks/units/sessionAuthorshipBlock'
import type { TranscriptEventBlock, TranscriptRecordBlock, WaitBlock } from '@/services/lego_blocks/units/transcriptRecordBlock'
import { NIGHT_BREAK_MS } from '@/services/lego_blocks/units/wakingDayBlock'

/** Waits shorter than this are the pace of work, not a hand-off. */
const MIN_WAIT_MS = 2 * 60_000

export interface TranscriptSittingsBlock {
  sittings: TranscriptEventBlock[][]
  /** What a timer or a hook said. It belongs to no sitting and holds none open. */
  automation: TranscriptEventBlock[]
  /** The first lines a person, or whoever started the session, wrote. */
  openingPrompt: string | null
  /** Started by a launcher, and by whom when its first message says so. */
  isSpawned: boolean
  spawnedBy?: string
  /** When an agent sat idle for something running elsewhere, in order. */
  waits: WaitBlock[]
  /** The time of the last copied turn; -Infinity without a copy. */
  copiedUntil: number
}

const authorOf = (event: TranscriptEventBlock) => event.author ?? 'human'
export const actorOfTurnBlock = (event: TranscriptEventBlock) => actorOfAuthorBlock(authorOf(event))

/** Whether the person wrote this: not a tool's result, a hook or another session. */
export const personSpokeBlock = (event: TranscriptEventBlock): boolean =>
  event.isUser && event.author === 'human' && classifyUserTurnBlock(event.body, event.flags) === 'human'

/** Copies of the turns in the order of time, the ones a fork copied marked. */
function turnsInOrder(record: TranscriptRecordBlock): { turns: TranscriptEventBlock[]; copiedUntil: number } {
  const turns = record.events.map(event => ({ ...event })) // more lines may come, and what follows sorts and marks them
  let copiedUntil = -Infinity
  // Before the sort: the copy is the head of the file.
  for (const turn of turns.slice(0, record.copiedEvents)) {
    turn.copied = true
    copiedUntil = Math.max(copiedUntil, turn.ts)
  }
  turns.sort((a, b) => a.ts - b.ts)
  // Some builds of Codex wrote both shapes of one turn. Then the older one is only a moment on the clock, or every
  // message would count twice.
  if (turns.some(turn => turn.stream === 'item')) {
    for (const turn of turns) if (turn.stream === 'legacy') Object.assign(turn, { isUser: false, body: '' })
  }
  return { turns, copiedUntil }
}

/** An agent waiting for another session: from its last work to the message that came. */
function waitsForPeers(turns: TranscriptEventBlock[]): WaitBlock[] {
  const waits: WaitBlock[] = []
  let lastWorkTs: number | null = null
  for (const turn of turns) {
    if (turn.isUser && turn.author === 'delegated' && lastWorkTs !== null && turn.ts - lastWorkTs >= MIN_WAIT_MS) {
      const from = /from-name="([^"]+)"/.exec(turn.body)?.[1]
      if (from) waits.push({ start: lastWorkTs, end: turn.ts, label: `waiting on ${from}` })
    }
    if (turn.author && isWorkAuthorBlock(turn.author)) lastWorkTs = turn.ts
  }
  return waits
}

/**
 * A new sitting starts after an idle gap, where the work changes hands between the person and the agents (so no
 * duration is partly yours and partly a peer's), and where the person speaks again after a night's silence, also when
 * the work they left running filled the night. The idle gap is the one `buildChains` uses, the same constant: a
 * file split here and joined there would mean the two had drifted, and nothing would say so.
 */
function cutIntoSittings(work: TranscriptEventBlock[]): TranscriptEventBlock[][] {
  const sittings: TranscriptEventBlock[][] = []
  let lastSaid = Infinity
  let before: TranscriptEventBlock | null = null
  for (const turn of work) {
    const said = personSpokeBlock(turn)
    const slept = said && turn.ts - lastSaid >= NIGHT_BREAK_MS
    if (said) lastSaid = turn.ts
    if (!before || slept || turn.ts - before.ts > IDLE_GAP_MS || actorOfTurnBlock(turn) !== actorOfTurnBlock(before)) sittings.push([turn])
    else sittings[sittings.length - 1].push(turn)
    before = turn
  }
  return sittings
}

export function transcriptSittingsBlock(record: TranscriptRecordBlock, spawnKickoffPatterns?: readonly string[]): TranscriptSittingsBlock {
  const { turns, copiedUntil } = turnsInOrder(record)

  // The kickoff is decided first: a launcher's first prompt is recorded exactly like typing, so only its text can
  // say otherwise.
  const kickoff = turns.find(turn => turn.isUser && classifyUserTurnBlock(turn.body, turn.flags) === 'human')
  const isSpawned = !!kickoff && isSpawnedKickoffBlock(kickoff.body, spawnKickoffPatterns)
  if (kickoff && isSpawned) kickoff.flags = { ...kickoff.flags, spawnedKickoff: true }
  // After the sort, for it goes through the stream in order, and after the older shapes were emptied: an empty body
  // reads as a continuation, not as the person speaking.
  resolveAuthorshipBlock(turns)
  for (const turn of turns) if (turn.author === 'automation') turn.automationId = extractAutomationIdBlock(turn.body)

  const own = turns.filter(turn => !turn.copied)
  return {
    // Automation is real and costs tokens, but it holds no sitting open: a heartbeat every ten minutes kept every
    // gap short, and a session that ended at 17:30 was shown as running until 20:56.
    sittings: cutIntoSittings(own.filter(turn => isWorkAuthorBlock(authorOf(turn)))),
    automation: own.filter(turn => turn.author === 'automation'),
    openingPrompt: kickoff ? kickoff.body.trim().split('\n').slice(0, 2).join('\n').slice(0, 200) : null,
    isSpawned,
    spawnedBy: /^\[spawned-by:\s*([^\]\n]*?)\s+via\s+[^\]\n]*\]/.exec(kickoff?.body.trim() ?? '')?.[1]?.trim() || undefined,
    waits: [...record.taskWaits, ...waitsForPeers(turns)]
      .filter(wait => wait.end - wait.start >= MIN_WAIT_MS && wait.end > copiedUntil)
      .sort((a, b) => a.start - b.start),
    copiedUntil,
  }
}
