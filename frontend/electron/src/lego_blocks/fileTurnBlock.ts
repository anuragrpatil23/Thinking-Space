// Turns at one file between the app and every `thinkspc`: looking whether a file is still what it was and
// putting the new one in its place are two steps, and two programs could both look before either wrote. Then
// the comment of one agent was lost and both were told it was kept (2026-12-25, four at once).
//
// A turn is an empty file made only when it is not there, outside the vault, held for one step of code that
// waits for nothing. Where it cannot be had the write goes on as it did without.

import { createHash } from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/** Nobody holds one longer than some microseconds: one this old is of a program that was ended with it. */
const LEFT_BEHIND_MS = 2_000;
const WAIT_MS = 5;

/** The home folder, not the temporary one: a program started by an agent can have another of those. */
const turnFileBlock = (target: string): string =>
  path.join(os.homedir(), '.thinking-space', 'turns', createHash('sha1').update(target).digest('hex'));

function takeBlock(file: string): 'taken' | 'busy' | 'none' {
  try {
    fs.closeSync(fs.openSync(file, 'wx', 0o600));
    return 'taken';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') return 'none';
  }
  try {
    if (Date.now() - fs.statSync(file).mtimeMs > LEFT_BEHIND_MS) fs.unlinkSync(file);
  } catch { /* given back meanwhile */ }
  return 'busy';
}

/** Does `step` while no other of our programs does theirs at the same file. */
export async function inFileTurnBlock<T>(target: string, step: () => T): Promise<T> {
  const file = turnFileBlock(target);
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); } catch { return step(); }
  let turn = takeBlock(file);
  // One that cannot be taken away is not waited for forever
  for (const from = Date.now(); turn === 'busy' && Date.now() - from < 2 * LEFT_BEHIND_MS;) {
    await new Promise(resolve => setTimeout(resolve, WAIT_MS));
    turn = takeBlock(file);
  }
  try {
    return step();
  } finally {
    if (turn === 'taken') try { fs.unlinkSync(file); } catch { /* taken for one left behind */ }
  }
}
