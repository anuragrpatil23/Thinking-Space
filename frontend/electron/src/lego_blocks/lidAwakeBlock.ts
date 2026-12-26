// ⚠ SECURITY-CRITICAL — puts a helper on this Mac that runs as administrator, and takes it away.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
//
// "Keep working with the lid closed": macOS lets only an administrator stop the sleep of a closed lid, so a small script
// does it, run by launchd every ten seconds. The app puts it in after the person gave the Mac's password to macOS (the
// app never sees it), and from then on has no say over it: the script takes no arguments and reads no file that anyone
// but an administrator can write. Its text travels inside the one command macOS runs, never through a file on the way,
// which another program could swap. No Electron here, so tests run it.

import * as fs from 'fs';
import * as path from 'path';
import type { execFile } from 'child_process';

const NAME = 'com.thinkingspace.lid-awake';

export type LidAwakeStateBlock =
  /** Only a Mac can do this, and only one with a lid; `development`: a copy that is not installed has no app to go by. */
  | { can: false; why: 'not-a-mac' | 'no-lid' | 'development' }
  | { can: true; isOn: boolean; isOlder: boolean; isPluggedIn: boolean };
export type LidAwakeAnswerBlock = 'done' | 'cancelled' | 'failed';

/** What runs as administrator, all of it. */
const SCRIPT = `#!/bin/sh
# Thinking Space: "Keep working with the lid closed". Run every 10 seconds as root by launchd.
# On the charger the Mac stays awake with its lid closed. On battery it sleeps as usual, but only after 3 minutes, so
# that a charger that slips out for a moment stops nothing. When the app has been gone for 10 minutes it brings back the
# usual sleep and takes itself away. It listens to nobody: no arguments, no settings file.
PATH=/usr/bin:/bin:/usr/sbin:/sbin
app='@APP@'
name=com.thinkingspace.lid-awake
unplugged=/var/run/$name.unplugged
gone=/var/run/$name.gone
time=$(date +%s)

# How long something has been so, by the note of when it began. No note can be kept: long enough.
waited() {
  since=$(cat "$1" 2>/dev/null)
  case "$since" in ''|*[!0-9]*) since= ;; esac
  if [ -z "$since" ] || [ "$since" -gt "$time" ]; then
    if echo "$time" > "$1"; then echo 0; else echo 999999; fi
  else echo $((time - since)); fi
}
usual_sleep() {
  pmset -a disablesleep 0
  # With the lid shut it sleeps now, so that it is not left running in a bag.
  if ioreg -r -k AppleClamshellState -d 1 | grep -q '"AppleClamshellState" = Yes'; then pmset sleepnow; fi
}

if [ -d "$app" ]; then rm -f "$gone"
elif [ "$(waited "$gone")" -ge 600 ]; then
  rm -f "$gone" "$unplugged" "/Library/LaunchDaemons/$name.plist" "/Library/PrivilegedHelperTools/$name.sh"
  usual_sleep
  launchctl bootout "system/$name"
  exit 0
fi

now=$(pmset -g | awk '/SleepDisabled/ {print $2}')
case "$(pmset -g batt | head -1)" in
  *"'AC Power'"*)
    rm -f "$unplugged"
    [ "$now" = 1 ] || pmset -a disablesleep 1 ;;
  *) # on battery, or it cannot be told: the usual sleep
    [ "$now" = 0 ] && exit 0
    [ "$(waited "$unplugged")" -ge 180 ] || exit 0
    rm -f "$unplugged"
    usual_sleep ;;
esac
exit 0
`;

export const lidScriptBlock = (app: string) => SCRIPT.replace('@APP@', app);

const PLIST = (script: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${NAME}</string>
  <key>ProgramArguments</key><array><string>/bin/sh</string><string>${script}</string></array>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>10</integer>
</dict></plist>
`;

/** The app's own folder, from the program that runs. It stands in the script between quotes, so an odd one is refused. */
export function appFolderBlock(program: string): string | null {
  const app = program.split('/Contents/MacOS/')[0];
  return app !== program && /^\/[\p{L}\p{N} ._()/-]+\.app$/u.test(app) && !app.startsWith('/private/var/folders/') && !app.split('/').includes('..') ? app : null;
}

const inBase64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');
const put = (text: string, file: string, mode: string) => `echo ${inBase64(text)} | /usr/bin/base64 -D > ${file}.new; chown root:wheel ${file}.new; chmod ${mode} ${file}.new; mv -f ${file}.new ${file}`;

export function lidCommandsBlock(app: string, root = '') {
  const script = `${root}/Library/PrivilegedHelperTools/${NAME}.sh`;
  const job = `${root}/Library/LaunchDaemons/${NAME}.plist`;
  const stop = `launchctl bootout system/${NAME} 2>/dev/null || true`;
  const PATH = 'export PATH=/usr/bin:/bin:/usr/sbin:/sbin; umask 022';
  return {
    script,
    job,
    // launchd lets go of the old one a moment after it says so: asked again for five seconds.
    putIn: [PATH, 'set -e', `mkdir -p ${path.dirname(script)}`, put(lidScriptBlock(app), script, '755'), put(PLIST(script), job, '644'), stop,
      `for i in 1 2 3 4 5; do launchctl bootstrap system ${job} && exit 0; sleep 1; done; rm -f ${job} ${script}; exit 1`].join('; '),
    takeOut: [PATH, stop, `rm -f ${job} ${script} /var/run/${NAME}.unplugged /var/run/${NAME}.gone`, 'pmset -a disablesleep 0'].join('; '),
  };
}

interface LidAwakeToolsBlock {
  platform: string;
  /** The program that runs, and whether it is the installed app. */
  program: string;
  isInstalled: boolean;
  run: typeof execFile;
  cwd: () => string;
}

export function lidAwakeBlock({ platform, program, isInstalled, run, cwd }: LidAwakeToolsBlock) {
  const ask = (file: string, args: string[]) => new Promise<{ error: Error | null; out: string; said: string }>((done) => {
    run(file, args, { cwd: cwd(), encoding: 'utf8' }, (error, out, said) => done({ error, out: String(out), said: String(said) }));
  });
  const app = appFolderBlock(program);
  let isAsking = false;

  const read = async (): Promise<LidAwakeStateBlock> => {
    if (platform !== 'darwin') return { can: false, why: 'not-a-mac' };
    if (!isInstalled || !app) return { can: false, why: 'development' };
    const [lid, power] = await Promise.all([ask('/usr/sbin/ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '1']), ask('/usr/bin/pmset', ['-g', 'batt'])]);
    if (!lid.out.includes('AppleClamshellState')) return { can: false, why: 'no-lid' };
    const { script, job } = lidCommandsBlock(app);
    const textOf = (file: string) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
    const there = textOf(script);
    const isOn = there !== null && textOf(job) !== null && (await ask('/bin/launchctl', ['print', `system/${NAME}`])).error === null;
    return { can: true, isOn, isOlder: isOn && there !== lidScriptBlock(app), isPluggedIn: power.out.includes("'AC Power'") };
  };

  /** macOS asks for the password in its own window. Yes or no is all that is taken from whoever asks. */
  const set = async (on: boolean): Promise<LidAwakeAnswerBlock> => {
    if (isAsking) return 'failed';
    isAsking = true;
    try {
      if (!(await read()).can || !app) return 'failed';
      const commands = lidCommandsBlock(app);
      const why = on ? 'Thinking Space puts in a helper that keeps this Mac awake with its lid closed, on the charger.' : 'Thinking Space takes away the helper that keeps this Mac awake with its lid closed.';
      const { error, said } = await ask('/usr/bin/osascript', ['-e', `do shell script "${on ? commands.putIn : commands.takeOut}" with prompt "${why}" with administrator privileges`]);
      return !error ? 'done' : said.includes('-128') ? 'cancelled' : 'failed';
    } finally { isAsking = false; }
  };
  return { read, set };
}
