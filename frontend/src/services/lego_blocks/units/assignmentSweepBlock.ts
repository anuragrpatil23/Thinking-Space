/**
 * The two facts filing needs about a session: which conversation a sitting is
 * part of, and whether it is under a line yet. What to file where is
 * sessionFilingBlock.ts.
 *
 * Contract: [ASSIGNMENT.md](../../../../../docs/contracts/ASSIGNMENT.md).
 */

/**
 * A windowed session id (`<uuid>::<first-event-uuid>`) reduced to its root.
 *
 * Windows exist because one conversation can carry two topics, and the chain
 * layer splits them. For *assignment* that split is invisible: the ask is
 * answered mid-conversation, before any window boundary is known, so the answer
 * can only ever name the whole session.
 *
 * Kept as the written-down statement of that rule — the window-identity tests
 * reason about it by name when they check that an id chosen as a window anchor
 * cannot itself contain a `::`.
 */
export function sessionRootBlock(sessionId: string): string {
  const cut = sessionId.indexOf('::')
  return cut === -1 ? sessionId : sessionId.slice(0, cut)
}

/**
 * Sessions that still owe a disposition.
 *
 * A session is disposed when it carries at least one undertaking key — and
 * "not an undertaking" is a key like any other, pointing at the project's
 * bucket record, so a judged-as-noise session is *not* undisposed. Leaving
 * noise blank instead would make this layer a second copy of the AI Activity
 * panel, which already shows every factual thing about a session; the point of
 * this layer is the judgement.
 *
 * Computed by inspection every time, never stored: a count that persists is a
 * count that goes stale the moment anything is stamped.
 */
export function undisposedChainsBlock<T extends { undertaking: string[] }>(chains: T[]): T[] {
  return chains.filter(chain => !chain.undertaking.some(key => key.trim()))
}
