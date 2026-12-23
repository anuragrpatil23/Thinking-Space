// ⚠ SECURITY-CRITICAL — what a page may hand to the system to open. A page can write any
// file in the vault, so opening one that runs would let it start a program. Those are shown
// in Finder instead, where opening one is the person's own double click.
// Contract: docs/contracts/SECURITY.md, "Opening a vault file".
import { shell } from 'electron';
import * as fsPromises from 'fs/promises';
import * as path from 'path';

/** Opening one of these runs it, installs it, or follows an address written inside it. */
const RUNS = new Set([
  '.app', '.command', '.tool', '.terminal', '.workflow', '.action', '.shortcut', '.scpt', '.scptd', '.applescript', '.osax',
  '.pkg', '.mpkg', '.prefpane', '.saver', '.mobileconfig', '.kext', '.bundle', '.plugin', '.xpc', '.jar', '.jnlp',
  '.webloc', '.inetloc', '.fileloc', '.url', '.desktop',
  '.exe', '.com', '.bat', '.cmd', '.msi', '.ps1', '.vbs', '.vbe', '.jse', '.wsf', '.wsh', '.hta', '.lnk', '.scr', '.reg', '.cpl',
]);
/** Opening one of these shows it in an editor, unless it is marked as a program. */
const SCRIPTS = new Set(['', '.sh', '.bash', '.zsh', '.csh', '.ksh', '.fish', '.py', '.rb', '.pl', '.php']);

/** True when opening this real path with the system could run something. */
export function runsWhenOpenedBlock(real: string, stat: { mode: number; isDirectory(): boolean }): boolean {
  const ext = path.extname(real).toLowerCase();
  if (RUNS.has(ext)) return true;
  return !stat.isDirectory() && SCRIPTS.has(ext) && (stat.mode & 0o111) !== 0;
}

/** Opens a checked vault path with its app, or shows it in Finder when `reveal` is asked or opening would run it. */
export async function openVaultPathBlock(full: string, reveal = false): Promise<void> {
  const real = await fsPromises.realpath(full);
  const stat = await fsPromises.stat(real);
  if (runsWhenOpenedBlock(real, stat) || (reveal && !stat.isDirectory())) {
    shell.showItemInFolder(real);
    return;
  }
  const problem = await shell.openPath(real);
  if (problem) throw new Error(problem);
}
