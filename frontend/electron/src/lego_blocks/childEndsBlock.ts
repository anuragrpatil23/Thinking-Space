// A program the app waits for always comes to an end, so whoever waits hears of it. Two ways it would
// not: it does not listen when asked to stop, or it is over but something it started still holds its
// output open, and `close` waits for that.
import type { ChildProcess } from 'child_process';

/** Between asking it to stop and ending it. */
const STOP_GRACE_MS = 3_000;
/** What was printed last is read long before this. */
const HELD_OUTPUT_MS = 1_000;

/** Watches over a child just started; `end` stops it, whether it listens or not. */
export function childEndsBlock(child: ChildProcess): { end: () => void } {
  let hard: NodeJS.Timeout | undefined;
  let held: NodeJS.Timeout | undefined;
  child.once('exit', () => {
    clearTimeout(hard);
    held = setTimeout(() => { child.stdout?.destroy(); child.stderr?.destroy(); }, HELD_OUTPUT_MS);
  });
  child.once('close', () => { clearTimeout(hard); clearTimeout(held); });
  return {
    end() {
      child.kill('SIGTERM');
      hard ??= setTimeout(() => child.kill('SIGKILL'), STOP_GRACE_MS);
    },
  };
}
