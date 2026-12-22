// ⚠ SECURITY-CRITICAL: reads files outside the vault. See docs/contracts/SECURITY.md.
//
// The files a Claude Code session showed the person (its SendUserFile calls),
// so that a mockup can be seen beside the work and not only as a path in a
// terminal. The transcript says which files; nothing is copied or kept, and a
// file that Claude Code or the system has cleared is simply not there any more.
//
// The caller passes a session id, and a key from the list. Never a path: the
// path is looked up here, and only a picture inside Claude Code's own temporary
// folder is ever read. A file shown from anywhere else is named, not opened.

import * as fs from 'fs/promises';
import * as path from 'path';

export interface ClaudeShownFileBlock {
  /** Stays the same for as long as the session exists. */
  key: string;
  name: string;
  /** What the session said about it; files shown together share it. */
  caption: string | null;
  at: string;
  /** It is a picture, and can be looked at now. */
  canShow: boolean;
}

export type ClaudeShownFilesAnswerBlock<T> = { ok: true; value: T } | { ok: false; message: string };

export interface ClaudeShownFilesDepsBlock {
  /** The folder with a folder of transcripts for each place Claude Code ran in. */
  transcriptsDir: () => string;
  /** Claude Code's own temporary folder. */
  tempDir: string;
}

class Problem extends Error {}

interface Shown { key: string; path: string; caption: string | null; at: string }
interface Read { file: string; offset: number; shown: Shown[] }

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const PICTURE = /\.(?:png|jpe?g|gif|webp)$/i;
const CHUNK = 4 * 1024 * 1024;
const MAX_PICTURE = 20 * 1024 * 1024;
const MAX_CAPTION = 600;
const NEWLINE = 0x0a;
/** Sessions whose place in their transcript is remembered. */
const MAX_REMEMBERED = 40;

/** By its first bytes: a name proves nothing. SVG is not among them, since it can hold script. */
function pictureType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(bytes.toString('latin1', 0, 6))) return 'image/gif';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function shownIn(line: string): Shown[] {
  if (!line.includes('SendUserFile')) return [];
  let entry: { type?: unknown; timestamp?: unknown; message?: { content?: unknown } } | null;
  try { entry = JSON.parse(line); } catch { return []; }
  if (entry?.type !== 'assistant' || typeof entry.timestamp !== 'string' || !Array.isArray(entry.message?.content)) return [];
  const at = entry.timestamp;
  return (entry.message.content as Array<Record<string, unknown> | null>).flatMap((part) => {
    if (part?.type !== 'tool_use' || part.name !== 'SendUserFile' || typeof part.id !== 'string') return [];
    const input = part.input as { files?: unknown; caption?: unknown } | null;
    if (!Array.isArray(input?.files)) return [];
    const caption = typeof input.caption === 'string' && input.caption.trim() ? input.caption.trim().slice(0, MAX_CAPTION) : null;
    return input.files.flatMap((file, index) => (typeof file === 'string' && path.isAbsolute(file) ? [{ key: `${part.id}:${index}`, path: file, caption, at }] : []));
  });
}

export function createClaudeShownFilesBlock(deps: ClaudeShownFilesDepsBlock) {
  const remembered = new Map<string, Read>();
  /** One read of a transcript at a time, so that two looks do not both add what is new. */
  const reading = new Map<string, Promise<Shown[]>>();

  async function transcriptOf(id: string): Promise<string | null> {
    const root = deps.transcriptsDir();
    const homes = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
    for (const home of homes) {
      if (!home.isDirectory()) continue;
      const file = path.join(root, home.name, `${id}.jsonl`);
      if ((await fs.lstat(file).catch(() => null))?.isFile()) return file;
    }
    return null;
  }

  /** Reads on from where the last look stopped: a transcript only grows, and can be very long. */
  async function readOn(id: string): Promise<Shown[]> {
    const file = remembered.get(id)?.file ?? await transcriptOf(id);
    if (!file) return [];
    const handle = await fs.open(file, 'r').catch(() => null);
    if (!handle) { remembered.delete(id); return []; }
    try {
      const { size } = await handle.stat();
      const before = remembered.get(id);
      const from: Read = before && before.offset <= size ? before : { file, offset: 0, shown: [] };
      const found = [...from.shown];
      let offset = from.offset;
      let rest = Buffer.alloc(0);
      for (let at = offset; at < size;) {
        const chunk = Buffer.alloc(Math.min(CHUNK, size - at));
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, at);
        if (bytesRead === 0) break;
        at += bytesRead;
        const bytes = Buffer.concat([rest, chunk.subarray(0, bytesRead)]);
        const end = bytes.lastIndexOf(NEWLINE) + 1;
        for (const line of bytes.toString('utf8', 0, end).split('\n')) found.push(...shownIn(line));
        // A line still being written is read whole the next time.
        offset += end;
        rest = bytes.subarray(end);
      }
      // Claude Code can write one message twice.
      const shown = [...new Map(found.map(entry => [entry.key, entry])).values()];
      remembered.delete(id);
      remembered.set(id, { file, offset, shown });
      if (remembered.size > MAX_REMEMBERED) remembered.delete(remembered.keys().next().value as string);
      return shown;
    } finally {
      await handle.close();
    }
  }

  function shownBy(id: unknown): Promise<Shown[]> {
    if (typeof id !== 'string' || !UUID.test(id)) throw new Problem('That session is not valid.');
    const running = reading.get(id);
    if (running) return running;
    const mine = readOn(id).finally(() => reading.delete(id));
    reading.set(id, mine);
    return mine;
  }

  /** The real place of a picture, when it is one that may be read; links are followed before the folder is checked. */
  async function allowed(file: string): Promise<string | null> {
    if (!PICTURE.test(file)) return null;
    try {
      const [real, root] = await Promise.all([fs.realpath(file), fs.realpath(deps.tempDir)]);
      if (!real.startsWith(root + path.sep) || !PICTURE.test(real)) return null;
      const stat = await fs.lstat(real);
      return stat.isFile() && stat.size > 0 && stat.size <= MAX_PICTURE ? real : null;
    } catch { return null; }
  }

  async function answer<T>(work: () => Promise<T>): Promise<ClaudeShownFilesAnswerBlock<T>> {
    try {
      return { ok: true, value: await work() };
    } catch (error) {
      return { ok: false, message: error instanceof Problem ? error.message : 'That could not be read. Try again in a moment.' };
    }
  }

  return {
    /** What a session showed, in the order it did. */
    list: (id: unknown) => answer(async (): Promise<ClaudeShownFileBlock[]> => Promise.all((await shownBy(id)).map(async shown => ({
      key: shown.key, name: path.basename(shown.path), caption: shown.caption, at: shown.at, canShow: await allowed(shown.path) !== null,
    })))),

    /** One of those pictures, as an address an image can show. */
    picture: (id: unknown, key: unknown) => answer(async (): Promise<string> => {
      const shown = (await shownBy(id)).find(entry => entry.key === key);
      if (!shown) throw new Problem('That session did not show this.');
      const real = await allowed(shown.path);
      if (!real) throw new Problem('That picture is not there any more.');
      const bytes = await fs.readFile(real);
      const type = pictureType(bytes);
      if (!type) throw new Problem('That file is not a picture.');
      return `data:${type};base64,${bytes.toString('base64')}`;
    }),
  };
}
