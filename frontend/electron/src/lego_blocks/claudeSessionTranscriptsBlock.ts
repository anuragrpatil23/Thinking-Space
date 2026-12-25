// What a Claude Code transcript says of the session that wrote it: who started
// it, where it ran and how, and where it went on. Never what was said in it.
// Shared by the app (claudeSessionTabsBlock.ts) and `thinkspc sessions`.

import * as fs from 'fs/promises';
import * as path from 'path';
import { ClaudeSessionProblemBlock, SESSION_ID_BLOCK, isLineBlock } from './claudeSessionRecordsBlock';

const MODEL = /^claude-[a-z0-9.-]{1,60}(?:\[1m\])?$/;
/** Not among them: the mode that asks nothing. A session that ran so is resumed asking. */
const MODES = new Set(['default', 'acceptEdits', 'plan', 'auto']);
const READ_HEAD = 1024 * 1024;
const READ_TAIL = 1024 * 1024;
const READ_STARTER = 256 * 1024;
const STARTER = /"\[spawned-by:\s*([^\]\\"]{1,100}?)\s+via\s/;

export interface ClosedClaudeSessionBlock { folder: string; name: string | null; model: string | null; mode: string | null }

export function createClaudeSessionTranscriptsBlock(transcriptsDir: () => string) {
  /** By session. Where a transcript lies does not change once it is there. */
  const transcripts = new Map<string, string>();
  async function transcriptOf(id: string): Promise<string | null> {
    const known = transcripts.get(id);
    if (known) return known;
    const root = transcriptsDir();
    for (const home of await fs.readdir(root).catch(() => [])) {
      const file = path.join(root, home, `${id}.jsonl`);
      if ((await fs.lstat(file).catch(() => null))?.isFile()) { transcripts.set(id, file); return file; }
    }
    return null;
  }

  /** The session that started this one: the first words it was given say so (sessionAuthorshipBlock.ts). */
  const starters = new Map<string, string | null>();
  async function startedBy(id: string): Promise<string | null> {
    const known = starters.get(id);
    if (known !== undefined) return known;
    const file = await transcriptOf(id);
    if (!file) return null;
    const handle = await fs.open(file, 'r');
    try {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(READ_STARTER), 0, READ_STARTER, 0);
      const found = STARTER.exec(buffer.toString('utf8', 0, bytesRead))?.[1] ?? null;
      starters.set(id, found);
      return found;
    } finally {
      await handle.close();
    }
  }

  /** The sessions that wrote something since a moment, open or ended: the name each was started with, and who started it. */
  async function writtenSince(since: number): Promise<Array<{ id: string; name: string | null; startedBy: string | null; startedAt: string }>> {
    const root = transcriptsDir();
    const found: Array<{ id: string; name: string | null; startedBy: string | null; startedAt: string }> = [];
    for (const home of await fs.readdir(root).catch(() => [])) {
      for (const entry of await fs.readdir(path.join(root, home)).catch(() => [])) {
        const id = entry.replace(/\.jsonl$/, '');
        if (id === entry || !SESSION_ID_BLOCK.test(id)) continue;
        const file = path.join(root, home, entry);
        const stat = await fs.lstat(file).catch(() => null);
        if (!stat?.isFile() || stat.mtimeMs < since) continue;
        const handle = await fs.open(file, 'r').catch(() => null);
        if (!handle) continue;
        try {
          const { buffer, bytesRead } = await handle.read(Buffer.alloc(Math.min(READ_STARTER, stat.size)), 0, Math.min(READ_STARTER, stat.size), 0);
          const head = buffer.toString('utf8', 0, bytesRead);
          found.push({
            id,
            name: /"type":"custom-title","customTitle":"([^"\\]{1,200})"/.exec(head)?.[1] ?? null,
            startedBy: STARTER.exec(head)?.[1] ?? null,
            startedAt: /"timestamp":"([^"]{10,40})"/.exec(head)?.[1] ?? stat.birthtime.toISOString(),
          });
        } finally {
          await handle.close();
        }
      }
    }
    return found;
  }

  /** What a transcript says of the session that wrote it: the folder it must be resumed in, and how it was started. */
  async function closedSession(id: string): Promise<ClosedClaudeSessionBlock> {
    const root = transcriptsDir();
    const homes = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const home of homes) {
      if (!home.isDirectory()) continue;
      const file = path.join(root, home.name, `${id}.jsonl`);
      const stat = await fs.lstat(file).catch(() => null);
      if (!stat?.isFile()) continue;
      const handle = await fs.open(file, 'r');
      try {
        const part = async (from: number, length: number) => {
          const buffer = Buffer.alloc(Math.min(length, stat.size - from));
          const { bytesRead } = await handle.read(buffer, 0, buffer.length, from);
          return buffer.toString('utf8', 0, bytesRead).split('\n').flatMap((line): Array<Record<string, unknown>> => {
            // A line cut off at either end of the part does not parse.
            try { const entry: unknown = JSON.parse(line); return entry && typeof entry === 'object' ? [entry as Record<string, unknown>] : []; } catch { return []; }
          });
        };
        const head = await part(0, READ_HEAD);
        const tail = await part(Math.max(0, stat.size - READ_TAIL), READ_TAIL);
        // Claude Code resumes a session only in the folder it began in, which its transcript's folder is named after.
        const folders = [...new Set([...head, ...tail].map(entry => entry.cwd))].filter((cwd): cwd is string => isLineBlock(cwd, 4096) && path.isAbsolute(cwd));
        const folder = folders.find(cwd => cwd.replace(/[^A-Za-z0-9]/g, '-') === home.name);
        if (!folder) throw new ClaudeSessionProblemBlock('Where that session ran is not known, so it cannot be resumed.');
        if (!(await fs.stat(folder).catch(() => null))?.isDirectory()) throw new ClaudeSessionProblemBlock(`The folder it ran in is gone: ${folder}`);
        const last = (read: (entry: Record<string, unknown>) => unknown, ok: (value: string) => boolean): string | null => {
          const found = [...head, ...tail].map(read).filter((value): value is string => typeof value === 'string' && ok(value));
          return found[found.length - 1] ?? null;
        };
        return {
          folder,
          // A name that starts with a dash would be read as an option.
          name: last(entry => (entry.type === 'custom-title' ? entry.customTitle : undefined), value => isLineBlock(value, 200) && !value.startsWith('-')),
          model: last(entry => (entry.type === 'assistant' ? (entry.message as { model?: unknown } | undefined)?.model : undefined), value => MODEL.test(value)),
          mode: last(entry => (entry.type === 'permission-mode' ? entry.permissionMode : undefined), value => MODES.has(value)),
        };
      } finally {
        await handle.close();
      }
    }
    throw new ClaudeSessionProblemBlock('That session is not on this Mac any more.');
  }

  /**
   * Where a conversation went on. Moved to the background it gets a new id, and
   * a line at the end of the old one says which; resuming the old one would
   * bring back a copy that stopped there. Something said in the old one after
   * that line means the person went on there, and then it is itself. The new one
   * can be left with nothing said in it: then there is only the old one to resume.
   */
  async function latestOf(id: string, all: Array<{ id: string }>): Promise<string> {
    const passed = new Set([id]);
    let spoken = id;
    for (let at = id; ;) {
      const file = await transcriptOf(at);
      if (!file) return spoken;
      const { size } = await fs.stat(file);
      const handle = await fs.open(file, 'r');
      let next: string | null = null;
      // One that is open, or longer than what is read of it here, is no empty one.
      let isSpoken = size > READ_TAIL || all.some(record => record.id === at);
      try {
        const buffer = Buffer.alloc(Math.min(READ_TAIL, size));
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
        for (const line of buffer.toString('utf8', 0, bytesRead).split('\n')) {
          let entry: Record<string, unknown> | null;
          try { entry = JSON.parse(line) as Record<string, unknown> | null; } catch { continue; }
          if (entry?.type === 'user' || entry?.type === 'assistant') { next = null; isSpoken = true; }
          else if (entry?.type === 'continued-in') next = typeof entry.continuedInSessionId === 'string' && SESSION_ID_BLOCK.test(entry.continuedInSessionId) ? entry.continuedInSessionId : null;
        }
      } finally {
        await handle.close();
      }
      if (isSpoken) spoken = at;
      if (!next || passed.has(next) || !(await transcriptOf(next))) return spoken;
      passed.add(next);
      at = next;
    }
  }

  return { transcriptOf, startedBy, writtenSince, closedSession, latestOf };
}
