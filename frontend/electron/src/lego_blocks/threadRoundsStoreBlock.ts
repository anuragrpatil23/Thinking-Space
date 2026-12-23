// ⚠ SECURITY-CRITICAL: reads and writes files outside the vault. See docs/contracts/SECURITY.md.
//
// The rounds of a topic in Threads: what a session showed the person, what it
// said, what they answered in its window. Kept on this Mac only, never on
// GitHub and never in the vault: ~/.thinking-space/rounds/<topic>/, one small
// JSON file for a round with its files beside it, readable by this user only.
//
// `thinkspc threads round` writes them (a hook runs it); main and `threads read`
// read them. A page names a topic, a round and the place of a file in it, never a
// path, and only a file with the very name given here is ever opened.

import * as fs from 'fs/promises';
import * as path from 'path';

export interface ThreadRoundFileBlock { name: string; kind: 'picture' | 'page' | 'other' }
export interface ThreadRoundBlock {
  /** Its place in the topic's folder. */
  id: string;
  at: string;
  /** The name the session goes by. */
  by: string;
  says: string;
  files: ThreadRoundFileBlock[];
  /** What the person wrote in that window next. */
  answer: { at: string; text: string } | null;
}
export interface NewThreadRoundBlock { key: string; at: string; by: string; says: string; paths: string[] }

const ID = /^\d{8}T\d{6}-[A-Za-z0-9_]{1,80}$/;
const KEY = /^[A-Za-z0-9_]{1,80}$/;
const PICTURE = /^\.(?:png|jpe?g|gif|webp)$/;
const PAGE = /^\.html?$/;
const MAX_FILE = 20 * 1024 * 1024;
const MAX_FILES = 20;

export const threadRoundsFolderBlock = (home: string): string => path.join(home, '.thinking-space', 'rounds');

export class ThreadRoundProblemBlock extends Error {}

const isTopic = (topic: unknown): topic is number => typeof topic === 'number' && Number.isSafeInteger(topic) && topic > 0 && topic < 1_000_000;
const words = (value: unknown): string => (typeof value === 'string' ? value : '');
const isTime = (value: unknown): value is string => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const kindOf = (extension: string): ThreadRoundFileBlock['kind'] => (PICTURE.test(extension) ? 'picture' : PAGE.test(extension) ? 'page' : 'other');

/** By its first bytes: a name proves nothing. SVG is not among them, since it can hold script. */
export function pictureTypeBlock(bytes: Buffer): string | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(bytes.toString('latin1', 0, 6))) return 'image/gif';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function createThreadRoundsStoreBlock(root: string) {
  const folderOf = (topic: number) => path.join(root, String(topic));
  /** One line of the folder as it was written, checked again: any program of this user could have changed it. */
  async function read(topic: number, id: string): Promise<(ThreadRoundBlock & { kept: Array<string | null> }) | null> {
    try {
      const data = JSON.parse(await fs.readFile(path.join(folderOf(topic), `${id}.json`), 'utf-8')) as Record<string, unknown>;
      if (!isTime(data.at)) return null;
      const files = (Array.isArray(data.files) ? data.files as Array<Record<string, unknown> | null> : []).slice(0, MAX_FILES);
      const answer = data.answer as { at?: unknown; text?: unknown } | null | undefined;
      // Only the name this store would have given.
      const kept = files.map((file, index) => (typeof file?.kept === 'string' && file.kept.startsWith(`${id}-${index + 1}.`) && /^\.[a-z0-9]{1,8}$/.test(path.extname(file.kept)) && path.basename(file.kept) === file.kept ? file.kept : null));
      return {
        id, at: data.at, by: words(data.by), says: words(data.says), kept,
        files: files.map((file, index) => ({ name: words(file?.name) || 'A file', kind: kept[index] ? kindOf(path.extname(kept[index]!)) : 'other' })),
        answer: answer && isTime(answer.at) && words(answer.text) ? { at: answer.at, text: words(answer.text) } : null,
      };
    } catch { return null; }
  }
  const idsIn = async (topic: number): Promise<string[]> =>
    (await fs.readdir(folderOf(topic)).catch(() => [])).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).filter(id => ID.test(id)).sort();
  const topics = async (): Promise<number[]> => (await fs.readdir(root).catch(() => [])).filter(name => /^\d{1,6}$/.test(name)).map(Number).filter(isTopic);

  async function write(file: string, value: unknown): Promise<void> {
    const temp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temp, file);
  }

  /** A kept file's real place; a link in its stead leads nowhere. */
  async function placeOf(topic: unknown, id: unknown, index: unknown, kind: ThreadRoundFileBlock['kind']): Promise<string> {
    if (!isTopic(topic) || typeof id !== 'string' || !ID.test(id) || typeof index !== 'number') throw new ThreadRoundProblemBlock('That round is not valid.');
    const round = await read(topic, id);
    const kept = round?.files[index]?.kind === kind ? round.kept[index] : null;
    const file = kept && path.join(folderOf(topic), kept);
    const stat = file ? await fs.lstat(file).catch(() => null) : null;
    if (!file || !stat?.isFile() || stat.size > MAX_FILE) throw new ThreadRoundProblemBlock('That file is not on this Mac.');
    return file;
  }

  return {
    /** Which topic has the round of this call; null when none has. */
    async topicWith(key: string): Promise<number | null> {
      for (const topic of await topics()) if ((await idsIn(topic)).some(id => id.endsWith(`-${key}`))) return topic;
      return null;
    },

    /** Copies what was shown, since the place it was shown from is cleared. A file that is gone, a link, or a kind that cannot be shown keeps its name only. */
    async add(topic: number, round: NewThreadRoundBlock): Promise<void> {
      if (!isTopic(topic) || !KEY.test(round.key) || !isTime(round.at)) throw new ThreadRoundProblemBlock('That round is not valid.');
      const id = `${new Date(round.at).toISOString().replace(/[-:]|\.\d+Z$/g, '')}-${round.key}`;
      const folder = folderOf(topic);
      await fs.mkdir(folder, { recursive: true, mode: 0o700 });
      await fs.chmod(root, 0o700);
      const files: Array<{ name: string; kept: string | null }> = [];
      for (const [index, from] of round.paths.slice(0, MAX_FILES).entries()) {
        const extension = path.extname(from).toLowerCase();
        const kept = `${id}-${index + 1}${extension}`;
        const stat = kindOf(extension) === 'other' ? null : await fs.lstat(from).catch(() => null);
        const isKept = Boolean(stat?.isFile() && stat.size > 0 && stat.size <= MAX_FILE)
          && await fs.copyFile(from, path.join(folder, kept)).then(() => fs.chmod(path.join(folder, kept), 0o600)).then(() => true, () => false);
        files.push({ name: path.basename(from), kept: isKept ? kept : null });
      }
      // Last, so that a round that is listed has its files.
      await write(path.join(folder, `${id}.json`), { at: round.at, by: round.by, says: round.says, files, answer: null });
    },

    async answer(topic: number, key: string, answer: { at: string; text: string }): Promise<void> {
      const id = isTopic(topic) ? (await idsIn(topic)).find(entry => entry.endsWith(`-${key}`)) : undefined;
      if (!id) return;
      const file = path.join(folderOf(topic), `${id}.json`);
      await write(file, { ...JSON.parse(await fs.readFile(file, 'utf-8')) as object, answer });
    },

    /** A topic's rounds, oldest first. */
    async list(topic: unknown): Promise<ThreadRoundBlock[]> {
      if (!isTopic(topic)) throw new ThreadRoundProblemBlock('That topic is not valid.');
      const found = await Promise.all((await idsIn(topic)).map(id => read(topic, id)));
      return found.flatMap((round) => { if (!round) return []; const { kept: _, ...rest } = round; return [rest]; });
    },

    /** When each topic had its latest round, from the names of the files alone. */
    async latest(): Promise<Record<number, string>> {
      const all = await Promise.all((await topics()).map(async topic => [topic, (await idsIn(topic)).pop()] as const));
      return Object.fromEntries(all.flatMap(([topic, id]) => (id ? [[topic, id.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)-.*$/, '$1-$2-$3T$4:$5:$6Z')]] : [])));
    },

    /** One of its pictures, as an address an image can show. */
    async picture(topic: unknown, id: unknown, index: unknown): Promise<string> {
      const bytes = await fs.readFile(await placeOf(topic, id, index, 'picture'));
      const type = pictureTypeBlock(bytes);
      if (!type) throw new ThreadRoundProblemBlock('That file is not a picture.');
      return `data:${type};base64,${bytes.toString('base64')}`;
    },

    /** Where one of its pages is, for the browser. */
    page: (topic: unknown, id: unknown, index: unknown): Promise<string> => placeOf(topic, id, index, 'page'),
    folderOf,
  };
}
export type ThreadRoundsStoreBlock = ReturnType<typeof createThreadRoundsStoreBlock>;
