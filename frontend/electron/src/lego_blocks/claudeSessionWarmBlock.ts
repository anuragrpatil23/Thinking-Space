// Until when going on with a Claude Code session costs little: the service keeps
// what the session last sent for an hour or for five minutes, and says which with
// each reply. Read from the end of the session's own transcript, in main; a page
// is given the time and nothing else. How long the session has been idle does not
// say it: one that was only opened again is new, and what it knows is long gone.

import * as fs from 'fs/promises';

const TAIL = 512 * 1024;
const HOUR = 60 * 60_000;
const FIVE_MINUTES = 5 * 60_000;

type Entry = Record<string, unknown>;

/** From its last reply; null when it has none, or was made short since. */
export function sessionWarmUntilBlock(entries: readonly Entry[]): number | null {
  let until: number | null = null;
  let kept = FIVE_MINUTES;
  for (const entry of entries) {
    if (entry.isSidechain) continue;
    // What it sends next is not what was kept.
    if (entry.type === 'system' && entry.subtype === 'compact_boundary') until = null;
    if (entry.type !== 'assistant' || entry.isApiErrorMessage) continue;
    const at = typeof entry.timestamp === 'string' ? Date.parse(entry.timestamp) : NaN;
    const usage = (entry.message as Entry | undefined)?.usage as Entry | undefined;
    if (Number.isNaN(at) || !usage) continue;
    const written = usage.cache_creation as Entry | undefined;
    if (Number(written?.ephemeral_1h_input_tokens) > 0) kept = HOUR;
    else if (Number(written?.ephemeral_5m_input_tokens) > 0) kept = FIVE_MINUTES;
    else if (!(Number(usage.cache_read_input_tokens) > 0)) continue;
    until = at + kept;
  }
  return until;
}

/** Reads transcripts, each again only when it has changed. */
export function createClaudeSessionWarmBlock() {
  const known = new Map<string, { size: number; until: number | null }>();
  return async (transcript: string): Promise<number | null> => {
    const handle = await fs.open(transcript, 'r').catch(() => null);
    if (!handle) return null;
    try {
      const { size } = await handle.stat();
      const before = known.get(transcript);
      if (before?.size === size) return before.until;
      const buffer = Buffer.alloc(Math.min(TAIL, size));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
      const entries = buffer.toString('utf8', 0, bytesRead).split('\n').flatMap((line): Entry[] => {
        // The first line is cut off where the part begins, and does not parse.
        try { const entry: unknown = JSON.parse(line); return entry && typeof entry === 'object' ? [entry as Entry] : []; } catch { return []; }
      });
      const until = sessionWarmUntilBlock(entries);
      known.set(transcript, { size, until });
      return until;
    } catch {
      return null;
    } finally {
      await handle.close();
    }
  };
}
