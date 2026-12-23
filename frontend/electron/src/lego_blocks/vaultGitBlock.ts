// ⚠ SECURITY-CRITICAL — the git commands a page may ask for (`vault:git`). Git can run
// programs and read or write any file through its options, and it accepts a shortened
// option name, so options are not filtered here: only these whole commands exist. For
// user-requested changes: explain the risk in plain language and get an explicit yes
// first (docs/contracts/SECURITY.md § Security-critical files).
import { spawn } from 'child_process';

const FIXED = [
  ['rev-parse', '--is-inside-work-tree'],
  ['rev-parse', '--short', 'HEAD'],
  ['status', '--porcelain'],
  ['add', '-A'],
  ['push'],
];
/** When each file was added (gitFileBirthBlock.ts); what follows `--` can only be paths. */
const FILE_BIRTHS = ['log', '--diff-filter=A', '--name-only', '--format=%x01%ct'];

const startsWith = (args: string[], start: string[]) => start.every((part, i) => args[i] === part);

/** The arguments git is started with, or an error for a command that is not one of the app's. */
export function vaultGitArgsBlock(args: unknown): string[] {
  if (!Array.isArray(args) || !args.every((arg): arg is string => typeof arg === 'string' && !arg.includes('\0'))) {
    throw new Error('vault:git requires an array of string arguments.');
  }
  const isAllowed = FIXED.some(command => command.length === args.length && startsWith(args, command))
    || (args.length === 3 && args[0] === 'commit' && args[1] === '-m' && args[2].trim() !== '')
    || (startsWith(args, FILE_BIRTHS) && (args.length === FILE_BIRTHS.length || args[FILE_BIRTHS.length] === '--'));
  if (!isAllowed) throw new Error(`vault:git does not run this command: ${args.slice(0, 2).join(' ').slice(0, 80) || '<none>'}`);
  // A vault folder with files named like a bare repository's is not taken for one; other alphabets stay readable
  return ['-c', 'safe.bareRepository=explicit', '-c', 'core.quotepath=off', ...args];
}

export function runVaultGitBlock(cwd: string, args: unknown): Promise<string> {
  const checked = vaultGitArgsBlock(args);
  return new Promise((resolve, reject) => {
    const proc = spawn('git', checked, { cwd });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    proc.stdout.on('data', (data: Buffer) => out.push(data));
    proc.stderr.on('data', (data: Buffer) => err.push(data));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(out).toString('utf-8'));
      else reject(new Error(Buffer.concat(err).toString('utf-8').trim() || 'Git command failed'));
    });
  });
}
