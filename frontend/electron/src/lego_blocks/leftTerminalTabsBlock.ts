// ⚠ SECURITY-CRITICAL: part of what claudeSessionTabsBlock.ts may do with the
// person's terminal.
//
// iTerm tabs a Claude Code session has left: the session has ended (a restart
// ends them all) and only an idle shell is there. Found by what runs in a tab
// and the shell's folder; iTerm is asked for the tabs' titles, never for what
// one shows, and nothing here changes a tab. See docs/contracts/SECURITY.md.

import * as fs from 'fs/promises';
import * as path from 'path';
import { isIdleProgramBlock } from './claudeSessionEndBlock';

export interface LeftTerminalTabBlock {
  /** iTerm's own id of it. */
  id: string;
  /** The title the session gave it; null when the shell has written over that. */
  title: string | null;
  folder: string;
  /** Its place in its window, counted from 1. */
  place: number;
  /** The conversation of that title in that folder, the latest when there are several. */
  session: { id: string; lastActiveAt: string } | null;
}

/** A conversation a tab can have held. */
export interface LeftTabChoiceBlock { id: string; title: string | null; lastActiveAt: string }

export interface LeftTerminalTabsDepsBlock {
  run: (program: string, args: string[]) => Promise<string>;
  /** Runs one of the fixed scripts with these arguments. */
  iterm: (script: string, args: string[]) => Promise<string>;
  transcriptsDir: () => string;
  homeFolder: string;
}

interface Transcript { id: string; file: string; size: number; changedAt: number }

const TAB_ID = /^[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}$/;
const TRANSCRIPT = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$/;
const READ_TAIL = 256 * 1024;
const READ_AT_MOST = 200;

/** Of the tabs on these terminals: `tty<TAB>id<TAB>place<TAB>title` lines. */
export const LEFT_TABS_SCRIPT_BLOCK = `on run argv
  set out to ""
  set gap to character id 9
  if application "iTerm" is not running then return out
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to tty of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          set here to item s of item t of found
          if argv contains here then set out to out & here & gap & (unique id of session s of tab t of window id w) & gap & t & gap & (name of session s of tab t of window id w) & linefeed
        end repeat
      end repeat
    end repeat
  end tell
  return out
end run`;

/** "✳ Seed order (-zsh)" → "Seed order"; null for one a shell or iTerm made up from the folder. */
function titleOf(said: string, folder: string): string | null {
  const title = said.replace(/ \([^()]*\)$/, '').replace(/^[^\p{L}\p{N}\s~/.] /u, '').trim();
  return !title || title.length > 200 || /^(?:~|\/|\.\.)/.test(title) || title === path.basename(folder) ? null : title;
}

export function createLeftTerminalTabsBlock({ run, iterm, transcriptsDir, homeFolder }: LeftTerminalTabsDepsBlock) {
  /** What a transcript ends with, by its path, for as long as it is not written to. */
  const read = new Map<string, { changedAt: number; titles: string[]; isSpoken: boolean }>();

  /** The names the conversation had last, the person's own first; none when nothing was said in it. */
  async function endOf({ file, size, changedAt }: Transcript): Promise<{ titles: string[]; isSpoken: boolean }> {
    const known = read.get(file);
    if (known?.changedAt === changedAt) return known;
    const handle = await fs.open(file, 'r');
    let isSpoken = false;
    const last: Record<string, string> = {};
    try {
      const buffer = Buffer.alloc(Math.min(READ_TAIL, size));
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, size - buffer.length);
      for (const line of buffer.toString('utf8', 0, bytesRead).split('\n')) {
        let entry: Record<string, unknown> | null;
        try { entry = JSON.parse(line) as Record<string, unknown> | null; } catch { continue; }
        if (entry?.type === 'user' || entry?.type === 'assistant') isSpoken = true;
        for (const key of ['aiTitle', 'customTitle', 'agentName']) if (typeof entry?.[key] === 'string') last[key] = (entry[key] as string).trim();
      }
    } finally {
      await handle.close();
    }
    const end = { changedAt, isSpoken, titles: isSpoken ? ['customTitle', 'agentName', 'aiTitle'].flatMap(key => last[key] || []) : [] };
    read.set(file, end);
    return end;
  }

  /** The transcripts of what ran in a folder, the latest first; null when Claude Code never did. */
  async function transcriptsOf(folder: string): Promise<Transcript[] | null> {
    const home = path.join(transcriptsDir(), folder.replace(/[^A-Za-z0-9]/g, '-'));
    const names = await fs.readdir(home).catch(() => null);
    if (!names) return null;
    const found = await Promise.all(names.map(async (name) => {
      const id = TRANSCRIPT.exec(name)?.[1];
      const stat = id ? await fs.lstat(path.join(home, name)).catch(() => null) : null;
      return id && stat?.isFile() ? [{ id, file: path.join(home, name), size: stat.size, changedAt: stat.mtimeMs }] : [];
    }));
    return found.flat().sort((a, b) => b.changedAt - a.changedAt).slice(0, READ_AT_MOST);
  }

  async function conversationOf(title: string, transcripts: Transcript[]): Promise<LeftTerminalTabBlock['session']> {
    for (const transcript of transcripts) {
      if ((await endOf(transcript).catch(() => null))?.titles.includes(title)) return { id: transcript.id, lastActiveAt: new Date(transcript.changedAt).toISOString() };
    }
    return null;
  }

  /** The terminals where nothing but an idle shell runs, each with its shells. */
  async function idleTerminals(): Promise<Map<string, number[]>> {
    const terminals = new Map<string, { shells: number[]; isIdle: boolean }>();
    for (const line of (await run('/bin/ps', ['-axo', 'pid=,tty=,comm='])).split('\n')) {
      const found = /^\s*(\d+)\s+(ttys?\d{1,5})\s+(.*?)\s*$/.exec(line);
      if (!found) continue;
      const name = found[3].split('/').pop() ?? '';
      const terminal = terminals.get(`/dev/${found[2]}`) ?? { shells: [], isIdle: true };
      if (!isIdleProgramBlock(name)) terminal.isIdle = false;
      else if (/^-?(?:zsh|bash|sh|fish)$/.test(name)) terminal.shells.push(Number(found[1]));
      terminals.set(`/dev/${found[2]}`, terminal);
    }
    return new Map([...terminals].filter(([, { shells, isIdle }]) => isIdle && shells.length > 0).map(([tty, { shells }]) => [tty, shells]));
  }

  /** By process. A shell's helpers have "/". */
  async function foldersOf(pids: number[]): Promise<Map<number, string>> {
    const folders = new Map<number, string>();
    let pid = 0;
    // One that ended meanwhile makes lsof fail as a whole: the next look finds the rest.
    for (const line of (await run('/usr/sbin/lsof', ['-a', '-d', 'cwd', '-p', pids.join(','), '-Fpn'])).split('\n')) {
      if (/^p\d+$/.test(line)) pid = Number(line.slice(1));
      else if (line.startsWith('n/') && line.length > 2) folders.set(pid, line.slice(1));
    }
    return folders;
  }

  async function find(): Promise<Array<LeftTerminalTabBlock & { tty: string }>> {
    const terminals = await idleTerminals();
    if (terminals.size === 0) return [];
    const [folders, listed] = await Promise.all([foldersOf([...terminals.values()].flat()), iterm(LEFT_TABS_SCRIPT_BLOCK, [...terminals.keys()])]);
    const ran = new Map<string, ReturnType<typeof transcriptsOf>>();
    const tabs = await Promise.all(listed.split('\n').map(async (line) => {
      const [tty, id, place, ...said] = line.split('\t');
      const folder = (terminals.get(tty) ?? []).flatMap(pid => folders.get(pid) ?? [])[0];
      if (!folder || !TAB_ID.test(id)) return [];
      const title = titleOf(said.join(' '), folder);
      // A shell in the home folder, with no title, is any new tab.
      if (!title && folder === homeFolder) return [];
      if (!ran.has(folder)) ran.set(folder, transcriptsOf(folder));
      const transcripts = await ran.get(folder)!;
      if (!transcripts) return [];
      const session = title ? await conversationOf(title, transcripts) : null;
      return [{ tty, id, title, folder, place: Number(place) || 0, session }];
    }));
    return tabs.flat();
  }

  /** One that is still as it was listed; null when it is gone or something runs there by now. */
  const one = async (id: unknown) => (typeof id === 'string' && TAB_ID.test(id) ? (await find()).find(tab => tab.id === id) ?? null : null);

  return {
    /** With their terminals: for main alone. */
    find,
    list: async (): Promise<LeftTerminalTabBlock[]> => (await find()).map(({ tty: _tty, ...tab }) => tab),
    one,
    /** What ran in its folder, the latest first: which of them was in the tab is for the person to say. */
    choices: async (id: unknown): Promise<LeftTabChoiceBlock[]> => {
      const tab = await one(id);
      const found = await Promise.all((tab ? await transcriptsOf(tab.folder) ?? [] : []).map(async (transcript): Promise<LeftTabChoiceBlock[]> => {
        const end = await endOf(transcript).catch(() => null);
        return end?.isSpoken ? [{ id: transcript.id, title: end.titles[0]?.slice(0, 200) ?? null, lastActiveAt: new Date(transcript.changedAt).toISOString() }] : [];
      }));
      return found.flat();
    },
  };
}
