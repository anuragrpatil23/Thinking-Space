// The person's choices about the repository their conversations are kept in, as
// one small file on this computer: `~/.thinking-space/threads.json`. Main writes
// it (threadsSettingsIpcBlock.ts); main and `thinkspc threads` read it.
//
// It is not in the vault on purpose. It says where the saved GitHub token and
// the sessions' bot may write, and anything a page runs can write in the vault.
// No secret is in it: `botFolder` is only where the bot's key is.

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface ThreadsSettingsBlock {
  /** `owner/name`; empty until chosen. */
  repo: string;
  /** What the person is called in posts, as in "waiting for Ada". One word. */
  person: string;
  /** Projects whose work never goes on GitHub. Null when nobody has said, even that there are none: sessions then post nothing. */
  keepOff: string[] | null;
  /** The folder with the bot's `app.json` and `key.pem`. */
  botFolder: string;
}

const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/;
const PERSON = /^[\w.-]{1,40}$/;

export const threadsSettingsPathBlock = (home: string = os.homedir()): string => path.join(home, '.thinking-space', 'threads.json');
export const noThreadsSettingsBlock = (home: string = os.homedir()): ThreadsSettingsBlock =>
  ({ repo: '', person: '', keepOff: null, botFolder: path.join(home, '.thinking-space', 'threads-bot') });

/** `owner/name`, or null: nothing that could change an address or a query. */
export function threadsRepoBlock(value: unknown): { owner: string; name: string } | null {
  if (typeof value !== 'string' || !REPO.test(value)) return null;
  const [owner, name] = value.split('/');
  return /^\.+$/.test(name) ? null : { owner, name };
}

/** The choices as they may be kept. Throws, in words for the person, on one that cannot be. */
export function checkThreadsSettingsBlock(value: unknown, home: string = os.homedir()): ThreadsSettingsBlock {
  const given = (value ?? {}) as Record<string, unknown>;
  const text = (name: string) => (typeof given[name] === 'string' ? (given[name] as string).trim() : '');
  const repo = text('repo').replace(/^https:\/\/github\.com\//, '').replace(/(?:\.git)?\/?$/, '');
  if (repo && !threadsRepoBlock(repo)) throw new Error('A repo is written owner/name.');
  const person = text('person');
  if (person && !PERSON.test(person)) throw new Error('Use one word for your name.');
  const keepOff = Array.isArray(given.keepOff)
    ? [...new Set(given.keepOff.filter((name): name is string => typeof name === 'string').map(name => name.trim()).filter(Boolean))].slice(0, 200)
    : null;
  let botFolder = text('botFolder') || noThreadsSettingsBlock(home).botFolder;
  if (botFolder.startsWith('~/')) botFolder = path.join(home, botFolder.slice(2));
  if (!path.isAbsolute(botFolder)) throw new Error("The bot's folder is a full path, like ~/.thinking-space/threads-bot.");
  return { repo, person, keepOff, botFolder: path.resolve(botFolder) };
}

/** What is chosen. A file that is missing gives nothing chosen; one that cannot be read throws, so it is never taken for that. */
export function readThreadsSettingsBlock(home: string = os.homedir()): ThreadsSettingsBlock {
  let raw: string;
  try {
    raw = fs.readFileSync(threadsSettingsPathBlock(home), 'utf-8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return noThreadsSettingsBlock(home);
    throw error;
  }
  return checkThreadsSettingsBlock(JSON.parse(raw), home);
}

export function writeThreadsSettingsBlock(next: ThreadsSettingsBlock, home: string = os.homedir()): void {
  const file = threadsSettingsPathBlock(home);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(temp, file);
}

/** What a change opens up, each in a line for the person to say yes to; none for one that only closes. */
export function threadsSettingsOpeningsBlock(from: ThreadsSettingsBlock, to: ThreadsSettingsBlock): string[] {
  const kept = new Set(to.keepOff?.map(name => name.toLowerCase()));
  const freed = (from.keepOff ?? []).filter(name => !kept.has(name.toLowerCase()));
  return [
    ...(to.repo && to.repo.toLowerCase() !== from.repo.toLowerCase() ? [`Conversations are read from and posted in ${to.repo}, with the GitHub token saved here and by the sessions' bot.`] : []),
    ...(freed.length ? [`Sessions may post about ${freed.join(', ')} on GitHub.`] : []),
    ...(to.botFolder !== from.botFolder ? [`Sessions sign in with the bot whose key is in ${to.botFolder}.`] : []),
  ];
}
