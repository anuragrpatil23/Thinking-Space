// What the person wants of the model on this computer, as one small file:
// `~/.thinking-space/local-model.json`. Main writes it (systemIpcBlock.ts), and
// so does `thinkspc settings`; whatever program runs the model reads it and does
// as it says. The app itself starts and stops nothing.
//
// The two values below are all it can hold: no program, path or command, so the
// most a page can do with it is turn the model on or off. docs/contracts/SECURITY.md.

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { atomicWriteFileBlock } from './atomicWriteBlock';

export interface LocalModelControlBlock {
  /** `off`: stopped, and it stays so until this is `auto` again. */
  mode: 'auto' | 'off';
  /** Stop while other work needs the computer, and go on after. */
  giveWayWhenBusy: boolean;
}

const VERSION = 1;
export const LOCAL_MODEL_CONTROL_DEFAULT_BLOCK: LocalModelControlBlock = { mode: 'auto', giveWayWhenBusy: true };

export const localModelControlPathBlock = (home: string = os.homedir()): string => path.join(home, '.thinking-space', 'local-model.json');

/** The two values out of anything that has both, and nothing else of it; null for the rest. */
export function parseLocalModelControlBlock(value: unknown): LocalModelControlBlock | null {
  if (!value || typeof value !== 'object') return null;
  const { mode, giveWayWhenBusy } = value as Record<string, unknown>;
  return (mode === 'auto' || mode === 'off') && typeof giveWayWhenBusy === 'boolean' ? { mode, giveWayWhenBusy } : null;
}

/** What was chosen. No file, or one that says neither, is nothing chosen yet. */
export function readLocalModelControlBlock(home: string = os.homedir()): LocalModelControlBlock {
  try {
    return parseLocalModelControlBlock(JSON.parse(fs.readFileSync(localModelControlPathBlock(home), 'utf-8'))) ?? LOCAL_MODEL_CONTROL_DEFAULT_BLOCK;
  } catch {
    return LOCAL_MODEL_CONTROL_DEFAULT_BLOCK;
  }
}

export async function writeLocalModelControlBlock(value: unknown, home: string = os.homedir()): Promise<LocalModelControlBlock> {
  const next = parseLocalModelControlBlock(value);
  if (!next) throw new Error('The local model can be on or off, and give way or not.');
  await atomicWriteFileBlock(localModelControlPathBlock(home), `${JSON.stringify({ version: VERSION, ...next }, null, 2)}\n`, 'utf-8', 0o600);
  return next;
}
