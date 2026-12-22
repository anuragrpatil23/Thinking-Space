import { execFileSync } from 'child_process';
import * as os from 'os';
import { resolveChildCwdBlock } from './childProcessCwdBlock';

/* The first name on this Mac's account, so the app can say "Welcome, Mira" before anyone has typed a
   name. Only that one word is ever given to a window. */

/** The first word of an account's full name, or null when what is there is not a name (empty, the login, "user2"). */
export function firstNameOfAccountBlock(fullName: string, login = ''): string | null {
  const whole = fullName.replace(/\p{Cc}/gu, ' ').trim();
  if (!whole || whole.toLowerCase() === login.trim().toLowerCase()) return null;
  const first = Array.from(whole.split(/\s+/)[0]).slice(0, 40).join('');
  return /^\p{L}/u.test(first) && !/\d/.test(first) ? first : null;
}

let known: string | null | undefined;

/** Read once per run. Null anywhere but macOS. */
export function readAccountFirstNameBlock(): string | null {
  if (known !== undefined) return known;
  known = null;
  if (process.platform !== 'darwin') return known;
  try {
    const fullName = execFileSync('/usr/bin/id', ['-F'], { cwd: resolveChildCwdBlock(), encoding: 'utf-8', timeout: 2000 });
    known = firstNameOfAccountBlock(fullName, os.userInfo().username);
  } catch {
    // No name is a fine answer: the app asks instead.
  }
  return known;
}
