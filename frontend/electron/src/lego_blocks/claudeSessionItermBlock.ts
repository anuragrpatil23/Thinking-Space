// ⚠ SECURITY-CRITICAL: how iTerm is asked something, and how a command gets a
// tab. Shared by the app (claudeSessionTabsBlock.ts) and `thinkspc sessions`
// (scripts/agent/sessionsTools.ts), which each bring their own fixed scripts:
// what the app may do with a terminal is what its scripts do. None in this
// folder types into a tab. See docs/contracts/SECURITY.md.

import * as fs from 'fs/promises';
import * as path from 'path';
import { ClaudeSessionProblemBlock, type RunProgramBlock } from './claudeSessionRecordsBlock';
import type { ClosedClaudeSessionBlock } from './claudeSessionTranscriptsBlock';

const PLAIN_PATH = /^[A-Za-z0-9_./-]+$/;

/** Close the tab (or the pane) on one terminal. Used only once nothing runs there any more, so iTerm has nothing to ask about. */
export const CLOSE_TAB_SCRIPT_BLOCK = `on run argv
  set asked to item 1 of argv
  if application "iTerm" is not running then return "none"
  tell application "iTerm"
    set ids to id of windows
    repeat with i from 1 to count of ids
      set w to item i of ids
      set found to tty of sessions of tabs of window id w
      repeat with t from 1 to count of found
        repeat with s from 1 to count of item t of found
          if item s of item t of found is asked then
            close session s of tab t of window id w
            return "closed"
          end if
        end repeat
      end repeat
    end repeat
  end tell
  return "none"
end run`;

/** iTerm's answer in plain words; null when asking again can help (a tab closed while it was looking). */
function plainFailure(error: unknown, asker: () => string): string | null {
  const said = error instanceof Error ? error.message : String(error);
  if (/-1743|not authori[sz]ed/i.test(said)) return `macOS does not let ${asker()} control iTerm. Switch it on in System Settings, under Privacy & Security, Automation.`;
  if (/-10814|-2741|can.t get application|where is/i.test(said)) return 'iTerm is not installed on this Mac.';
  if (/timed? ?out|-1712|SIGTERM/i.test(said)) return 'iTerm did not answer. Look whether it, or macOS, is asking you something.';
  return null;
}

/** For a shell, where nothing inside single quotes means anything but itself. */
export const quotedBlock = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

/** The line that resumes a session where it ran, as it was started; `before` goes in front of `claude`. */
export function resumeLineBlock(id: string, { folder, name, model, mode }: ClosedClaudeSessionBlock, before = ''): string {
  const words = ['claude', '--resume', id];
  if (name) words.push('-n', quotedBlock(name));
  if (model) words.push('--model', quotedBlock(model));
  if (mode) words.push('--permission-mode', mode);
  return `cd ${quotedBlock(folder)} && ${before}${words.join(' ')}`;
}

export interface ItermDepsBlock {
  run: RunProgramBlock;
  /** Where the file a new tab runs is written: a folder of its own, with a plain path. */
  launchDir: string;
  /** Who asks, as macOS names it to the person. */
  asker: () => string;
}

export function createItermBlock({ run, launchDir, asker }: ItermDepsBlock) {
  /** Runs one of the fixed scripts. `isOnce`: it opens or closes something, so it is not tried twice: the first try may have done it. */
  async function ask(script: string, args: string[], isOnce = false): Promise<string> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        // Pinned to run the text on stdin; the rest are arguments of its `on run argv`.
        return (await run('/usr/bin/osascript', ['-', ...args], script)).trim();
      } catch (error) {
        const plain = plainFailure(error, asker);
        if (plain || attempt === 3 || isOnce) throw new ClaudeSessionProblemBlock(plain ?? 'iTerm could not do that. Try again in a moment.');
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
  }

  /** Runs a command line in the tab that `script` opens; the script gets what the tab runs, then `args`. */
  async function openTab(script: string, command: string, args: string[]): Promise<string> {
    // From a file and not typed into the tab: a key pressed while it opens would land in the typed text.
    await fs.mkdir(launchDir, { recursive: true, mode: 0o700 });
    const folder = await fs.mkdtemp(path.join(launchDir, 'tab-'));
    const file = path.join(folder, 'run');
    if (!PLAIN_PATH.test(file)) throw new ClaudeSessionProblemBlock('A new tab could not be prepared.');
    // It runs once. iTerm gives a new tab in this window the same file again: by then it is a plain shell.
    await fs.writeFile(file, `rm -f ${quotedBlock(file)}; echo 'exec /bin/zsh -il' > ${quotedBlock(file)}\n${command}\n`, { mode: 0o600 });
    try {
      // The person's own login shell, so that `claude` is found; without its "update now?", which would hold the tab up.
      return await ask(script, [`/usr/bin/env DISABLE_AUTO_UPDATE=true /bin/zsh -li ${file}`, ...args], true);
    } catch (error) {
      await fs.rm(folder, { recursive: true, force: true });
      throw error;
    }
  }

  return { ask, openTab };
}
