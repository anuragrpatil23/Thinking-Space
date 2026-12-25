// Who works for a session: the sessions it started, those they started, and so
// on. A session's first words name who started it (`[spawned-by: …]`), so nobody
// has to write it down anywhere. Pure, for a page and for the command line.

export interface StartedSessionBlock {
  id: string
  /** The name it was given; null for none. */
  name: string | null
  /** The name of the session that started it; null when a person did. */
  startedBy: string | null
  /** ISO. */
  startedAt: string
}

/** As a session signs what it writes, where a name is one word. */
const inOneWord = (name: string): string => name.trim().replace(/\s+/g, '-').toLowerCase()

/**
 * Every session of the name `lead`, and everyone started under it since `since` (ISO), however deep.
 * One it started before that worked for something else.
 */
export function sessionsUnderBlock<T extends StartedSessionBlock>(lead: string, since: string, sessions: readonly T[]): T[] {
  const names = new Set([inOneWord(lead)])
  const found = new Set(sessions.filter(({ name }) => name !== null && names.has(inOneWord(name))))
  const from = Date.parse(since)
  const later = sessions.filter(({ startedBy, startedAt }) => startedBy !== null && Date.parse(startedAt) >= from)
  for (let known = -1; known !== found.size;) {
    known = found.size
    for (const session of later) {
      if (!names.has(inOneWord(session.startedBy!))) continue
      found.add(session)
      if (session.name) names.add(inOneWord(session.name))
    }
  }
  return [...found]
}
