// ⚠ SECURITY-CRITICAL: what a new Claude Code session may be started with.
//
// A page says which project, whether to coordinate it or to work on one topic,
// and a number or two. Everything else is made here: the folder is one of the
// project's own, as the person defined it in Settings; the name and the first
// message are fixed texts with those numbers in them. So a page cannot put
// words of its own in front of an agent that can act on this Mac. The person is
// asked before every start (claudeSessionsIpcBlock.ts). See docs/contracts/SECURITY.md.

import * as fs from 'fs';
import * as path from 'path';
import { coordinatorNameBlock, threadsProjectSlugBlock } from './claudeSessionStartTypesBlock';

export interface ClaudeSessionStartPlanBlock {
  project: string;
  name: string;
  /** The first message. */
  words: string;
  /** The project's folders on this Mac, code first; the person picks when there are more. */
  folders: string[];
}

const MOST_FOLDERS = 3;
const TITLE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,59}$/u;
const GUIDE = 'First run `thinkspc skill get --name threads` and follow it.';

const isWhole = (value: unknown, most: number): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= most;

/** The person's projects, each with its names and folders, from the file Settings keeps. */
function readProjects(vaultRoot: string): Array<{ names: string[]; roots: string[] }> {
  try {
    const file = JSON.parse(fs.readFileSync(path.join(vaultRoot, '.thinking-space', 'projects.json'), 'utf-8')) as { projects?: unknown };
    const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim() !== '') : []);
    return (Array.isArray(file.projects) ? file.projects as Array<Record<string, unknown>> : [])
      .map(({ key, name, aliases, roots }) => ({ names: [...texts([key, name]), ...texts(aliases)], roots: texts(roots) }));
  } catch {
    return [];
  }
}

/** Throws, in words for the person, on anything that is not exactly what may be asked for. */
export function planClaudeSessionStartBlock(input: unknown, vaultRoot: string): ClaudeSessionStartPlanBlock {
  const { kind, project: title, topic, share } = (input ?? {}) as Record<string, unknown>;
  if (typeof title !== 'string' || !TITLE.test(title)) throw new Error('That project is not valid.');
  if (kind !== 'coordinate' && kind !== 'topic') throw new Error('That cannot be started.');
  if ((topic !== undefined || kind === 'topic') && !isWhole(topic, 1_000_000)) throw new Error('That topic is not valid.');
  if (share !== undefined && !isWhole(share, 100)) throw new Error('A share of the week is a whole number of percent, up to 100.');
  const slug = threadsProjectSlugBlock(title);
  if (!slug) throw new Error('That project is not valid.');

  const all = readProjects(vaultRoot);
  const own = all.find(({ names }) => threadsProjectSlugBlock(names[0] ?? '') === slug) ?? all.find(({ names }) => names.some(name => threadsProjectSlugBlock(name) === slug));
  if (!own) throw new Error(`${title} is not one of your projects in Settings, so which folder it is in is not known.`);
  const vault = path.resolve(vaultRoot);
  const folders = [...new Set(own.roots
    // A folder in the vault is written from its top, and does not climb out of it.
    .map(root => (path.isAbsolute(root) ? path.resolve(root) : path.resolve(vault, root)))
    .filter((folder, index) => path.isAbsolute(own.roots[index]) || folder.startsWith(vault + path.sep)))]
    // eslint-disable-next-line no-control-regex -- control characters are what it looks for
    .filter(folder => !/[\u0000-\u001f\u007f]/.test(folder) && fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory())
    .sort((a, b) => Number(a.startsWith(vault + path.sep)) - Number(b.startsWith(vault + path.sep)))
    .slice(0, MOST_FOLDERS);
  if (folders.length === 0) throw new Error(`None of the folders of ${title} is on this Mac.`);

  if (kind === 'topic') {
    return { project: title, name: `w-${slug}-${topic}`, folders, words: `Work on topic ${topic} of the project ${title} in Threads. ${GUIDE} The part for you is "Working on a topic". Your name there is w-${slug}-${topic}.` };
  }
  const name = coordinatorNameBlock(title);
  const next = share !== undefined ? `Then work through its #ideas with at most ${share}% of this week's usage, as "Working through ideas" says.`
    : topic !== undefined ? `Then take on topic ${topic}.`
      : 'Then tell me where the project stands and what you would take on first.';
  return { project: title, name, folders, words: `You are the coordinator of the project ${title} in Threads. ${GUIDE} The part for you is "Coordinating a project". Your name there is ${name}. ${next}` };
}
