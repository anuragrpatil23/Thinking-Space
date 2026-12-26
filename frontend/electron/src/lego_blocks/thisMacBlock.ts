// ⚠ SECURITY-CRITICAL — switches programs on and off that run on this Mac by themselves, also while the app is closed.
// For user-requested changes: explain the risk in plain language and get an
// explicit yes first (docs/contracts/SECURITY.md § Security-critical files).
//
// Settings ▸ This Mac. A page names one of six switches and says on or off, and nothing else: no program, path, label or
// time. What can be started is written here: two scripts that come with the app, the iPhone renewal its own script put on
// this Mac, and the one job in the folder that the person picked in the Mac's own window (the local model). The app never
// makes a job for that folder, it only switches the one that is there. No Electron here, so tests run it.
// How the parts work: docs/reference/blocks/this-mac.md.

import * as fs from 'fs';
import * as path from 'path';
import { atomicWriteFileSyncBlock } from './atomicWriteBlock';

const GUARD = 'com.thinkingspace.memory-guard';
const WATCH = 'com.thinkingspace.sessions-watch';
const RENEW = 'com.thinkingspace.ios-auto-renew';
const LABEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const LOG_TAIL = 64 * 1024;
/** A log of ours that has grown past this keeps its last thousand lines. */
const LOG_LIMIT = 200 * 1024;
const LOG_KEPT = 1000;
const LOG_LINES = 12;

export type ThisMacSwitchBlock = 'memory' | 'sessions' | 'model' | 'renew' | 'telegram' | 'health';
export const THIS_MAC_SWITCHES_BLOCK: readonly ThisMacSwitchBlock[] = ['memory', 'sessions', 'model', 'renew', 'telegram', 'health'];

interface Prefs { telegram: boolean; health: boolean; model: { folder: string; label: string } | null }
interface Schedule { key: string; title: string; enabled: boolean; schedule: { kind: string; entries?: Array<{ hour?: number; minute: number }>; start?: { hour: number; minute: number }; intervalSeconds?: number } }

export interface ThisMacDepsBlock {
  platform: NodeJS.Platform;
  /** The installed app, not one that is being worked on: launchd would go on starting that one. */
  isInstalled: boolean;
  home: string;
  /** The app's own program, which runs a script when it is told to. */
  program: string;
  /** Where the scripts that come with the app lie. */
  resources: string;
  /** Resolves to what it printed; rejects when it ends badly. */
  run: (program: string, args: string[]) => Promise<string>;
  load: (label: string) => Promise<void>;
  unload: (label: string) => Promise<void>;
  /** The agents of the scheduler, after the health check was switched. */
  provision: () => Promise<unknown>;
  schedules: () => Schedule[];
  uid: number;
}

const readJson = (file: string): Record<string, unknown> | null => {
  try {
    const value: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
};
const textOf = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);
/** Seconds since 1970, as the renewal's script writes them; 0 stands for never. */
const timeOf = (value: unknown): string | null => (Number(value) > 0 ? new Date(Number(value) * 1000).toISOString() : null);
const xml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Cut in place: launchd and a job that runs go on adding to the end of this very file. */
function keepShort(file: string): void {
  try {
    if (fs.statSync(file).size > LOG_LIMIT) fs.writeFileSync(file, `${fs.readFileSync(file, 'utf8').trimEnd().split('\n').slice(-LOG_KEPT).join('\n')}\n`);
  } catch { /* none yet */ }
}

/** "2026-12-25 15:25:03 words", the newest first. What has no time, and each call a server answered, is left out. */
function readLog(file: string): Array<{ at: string; text: string; isBad: boolean }> {
  let text = '';
  try {
    const handle = fs.openSync(file, 'r');
    try {
      const { size } = fs.fstatSync(handle);
      const part = Buffer.alloc(Math.min(size, LOG_TAIL));
      fs.readSync(handle, part, 0, part.length, size - part.length);
      text = part.toString('utf8');
    } finally { fs.closeSync(handle); }
  } catch { return []; }
  return text.split('\n').flatMap((line) => {
    const [, day, time, words] = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d)(?:[.,]\d+)? (.+)$/.exec(line) ?? [];
    return words && !/"(GET|POST|HEAD|OPTIONS) /.test(words) ? [{ at: new Date(`${day}T${time}`).toISOString(), text: words.slice(0, 300), isBad: /✗|COULD NOT|Could not|NOT TOLD|error:|\bERROR\b|\bfailed\b/.test(words) }] : [];
  }).slice(-LOG_LINES).reverse();
}

export const thisMacPrefsFileBlock = (home: string): string => path.join(home, '.thinking-space', 'this-mac.json');

/** Both are on until the person switches them off. */
export function readThisMacPrefsBlock(home: string): Prefs {
  const kept = readJson(thisMacPrefsFileBlock(home));
  const model = kept?.model as { folder?: unknown; label?: unknown } | null | undefined;
  return {
    telegram: kept?.telegram !== false,
    health: kept?.health !== false,
    model: typeof model?.folder === 'string' && typeof model.label === 'string' && LABEL.test(model.label) ? { folder: model.folder, label: model.label } : null,
  };
}

const agentsOf = (home: string): string => path.join(home, 'Library', 'LaunchAgents');
const plistIn = (home: string, label: string): string => path.join(agentsOf(home), `${label}.plist`);

/** Each app on each device, as the renewal's script wrote it down. */
function readApps(home: string) {
  const config = readJson(path.join(home, '.thinking-space', 'ios-auto-renew.json'));
  const state = readJson(path.join(home, '.thinking-space', 'ios-auto-renew-state.json')) ?? {};
  if (!Array.isArray(config?.apps)) return [];
  return (config.apps as Array<Record<string, unknown>>).flatMap(({ bundle, app, devices }) => {
    if (typeof bundle !== 'string' || !Array.isArray(devices)) return [];
    const kept = (state[bundle] ?? {}) as Record<string, unknown>;
    return [{
      bundle, name: textOf(kept.app) ?? path.basename(String(app ?? bundle), '.app'),
      devices: devices.filter((udid): udid is string => typeof udid === 'string').map(udid => ({
        name: textOf(kept[`name:${udid}`]) ?? '', until: timeOf(kept[`device:${udid}`]), says: textOf(kept[`says:${udid}`]) ?? '',
        since: timeOf(kept[`since:${udid}`]), badSince: timeOf(kept[`bad:${udid}`]),
      })),
    }];
  });
}

/** The jobs on this Mac that run something in this folder. The app's own are not among them. */
async function jobsIn({ home, run }: Pick<ThisMacDepsBlock, 'home' | 'run'>, folder: string): Promise<Array<{ label: string; words: string }>> {
  const root = `${fs.realpathSync(folder)}${path.sep}`;
  const agents = agentsOf(home);
  const found: Array<{ label: string; words: string }> = [];
  for (const file of fs.existsSync(agents) ? fs.readdirSync(agents) : []) {
    const label = file.replace(/\.plist$/, '');
    if (label === file || !LABEL.test(label) || label.startsWith('com.thinkingspace.')) continue;
    let job: Record<string, unknown>;
    try { job = JSON.parse(await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', path.join(agents, file)])) as Record<string, unknown>; } catch { continue; }
    const words = Array.isArray(job.ProgramArguments) ? job.ProgramArguments.filter((word): word is string => typeof word === 'string') : [];
    const isIn = words.some((word) => { try { return path.isAbsolute(word) && fs.realpathSync(word).startsWith(root); } catch { return false; } });
    if (job.Label === label && isIn) found.push({ label, words: words.join(' ') });
  }
  return found;
}

/** The log a job of somebody else's keeps: where its file says its words go, the newest that is named after it. */
async function readLogOf({ home, run }: ThisMacDepsBlock, label: string) {
  try {
    const { StandardOutPath: out } = JSON.parse(await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', plistIn(home, label)])) as { StandardOutPath?: unknown };
    if (typeof out !== 'string') return null;
    const folder = path.dirname(out);
    const name = label.split('.').pop()!;
    const files = fs.readdirSync(folder).filter(file => file === path.basename(out) || (file.startsWith(name) && file.endsWith('.log')))
      .map(file => path.join(folder, file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    return files.length > 0 ? readLog(files[0]) : [];
  } catch { return null; }
}

/** The two scripts that come with the app: how launchd is to run them, and putting them on this Mac. */
function ownScripts(deps: ThisMacDepsBlock) {
  const { home } = deps;
  const own = path.join(home, '.thinking-space', 'this-mac');
  const logs = path.join(home, '.thinking-space', 'logs', 'this-mac');
      const ours = {
      memory: {
        label: GUARD, file: 'memory_guard.py', from: 'this-mac',
        // One that cannot start, as after a tool was taken away, is tried every half minute.
        keys: '<key>KeepAlive</key><true/>\n  <key>ThrottleInterval</key><integer>30</integer>\n  <key>ProcessType</key><string>Interactive</string>',
        words: (script: string) => ['/usr/bin/python3', '-I', '-u', script],
        env: (): Record<string, string> => { const { model } = readThisMacPrefsBlock(home); return model ? { GUARD_MODEL: model.label } : {}; },
      },
      sessions: {
        label: WATCH, file: 'sessions-watch.mjs', from: 'cli',
        keys: '<key>StartInterval</key><integer>60</integer>',
        words: (script: string) => [deps.program, script],
        env: (): Record<string, string> => ({ ELECTRON_RUN_AS_NODE: '1' }),
      },
    };
      /** Its script and its job, as this version of the app has them. True when something changed. */
    function put(what: keyof typeof ours): boolean {
      const { label, file, from, keys, words, env } = ours[what];
      const script = path.join(own, file);
      const log = xml(path.join(logs, `${what}.log`));
      const plist = `<?xml version="1.0" encoding="UTF-8"?>
  <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
  <plist version="1.0">
  <dict>
    <key>Label</key><string>${label}</string>
    <key>ProgramArguments</key><array>${words(script).map(word => `<string>${xml(word)}</string>`).join('')}</array>
    <key>EnvironmentVariables</key><dict>${Object.entries(env()).map(([name, value]) => `<key>${name}</key><string>${xml(value)}</string>`).join('')}</dict>
    ${keys}
    <key>RunAtLoad</key><true/>
    <key>StandardOutPath</key><string>${log}</string>
    <key>StandardErrorPath</key><string>${log}</string>
  </dict>
  </plist>
  `;
      for (const folder of [own, logs, path.dirname(plistIn(home, label))]) fs.mkdirSync(folder, { recursive: true });
      const writes: Array<[string, string, number]> = [[script, fs.readFileSync(path.join(deps.resources, from, file), 'utf8'), 0o600], [plistIn(home, label), plist, 0o644]];
      const changed = writes.filter(([to, text]) => { try { return fs.readFileSync(to, 'utf8') !== text; } catch { return true; } });
      for (const [to, text, mode] of changed) atomicWriteFileSyncBlock(to, text, mode);
      return changed.length > 0;
    }
  return { ours, put };
}

export function thisMacBlock(deps: ThisMacDepsBlock) {
  const { home, run, load, unload } = deps;
  const own = path.join(home, '.thinking-space', 'this-mac');
  const logs = path.join(home, '.thinking-space', 'logs', 'this-mac');
  const stoppedModel = path.join(own, 'stopped-model');
  const plistOf = (label: string) => plistIn(home, label);
  const { ours, put } = ownScripts(deps);
  const target = `gui/${deps.uid}`;
  const why = deps.platform !== 'darwin' ? 'not-a-mac' as const : !deps.isInstalled ? 'development' as const : null;

  const savePrefs = (next: Partial<Prefs>) => {
    fs.mkdirSync(path.dirname(own), { recursive: true });
    atomicWriteFileSyncBlock(thisMacPrefsFileBlock(home), `${JSON.stringify({ version: 1, ...readThisMacPrefsBlock(home), ...next }, null, 2)}\n`, 0o600);
  };

  async function look() {
    const [listed, disabled] = await Promise.all([run('/bin/launchctl', ['list']), run('/bin/launchctl', ['print-disabled', target]).catch(() => '')]);
    const jobs = new Map(listed.split('\n').map((line) => { const [pid, exit, label] = line.trim().split(/\s+/); return [label, { pid: pid === '-' ? null : Number(pid), exit: Number(exit) || 0 }] as const; }));
    return (label: string, log: string | null) => {
      const job = jobs.get(label);
      return {
        isOn: fs.existsSync(plistOf(label)) && !new RegExp(`"${label.replace(/\./g, '\\.')}" => (disabled|true)`).test(disabled),
        isLoaded: Boolean(job),
        isRunning: Boolean(job?.pid),
        // One that was ended from outside, as at every change, has a number below zero.
        isFailing: Boolean(job && job.pid === null && job.exit > 0),
        log: log ? readLog(path.join(logs, `${log}.log`)) : [],
      };
    };
  }

  const shorten = () => { for (const name of ['memory', 'sessions', 'ios-renew']) keepShort(path.join(logs, `${name}.log`)); };

  async function read() {
    if (why) return { can: false as const, why };
    shorten();
    const jobOf = await look();
    const prefs = readThisMacPrefsBlock(home);
    const note = readJson(path.join(own, 'sessions.json'));
    const scheduler = readJson(path.join(home, '.thinking-space', 'scheduler', 'state.json'));
    const bot = readJson(path.join(home, '.thinking-space', 'secrets.json'))?.telegram as { bot_token?: unknown; chat_id?: unknown } | undefined;
    const reached = scheduler?.telegram as Record<string, unknown> | undefined;
    const canTell = Boolean(bot?.bot_token && bot.chat_id);
    const states = (scheduler?.schedules ?? {}) as Record<string, Record<string, unknown> | undefined>;
    const model = prefs.model && fs.existsSync(plistOf(prefs.model.label)) ? prefs.model : null;
    return {
      can: true as const,
      memory: { ...jobOf(GUARD, 'memory'), canRun: await run('/usr/bin/xcode-select', ['-p']).then(() => true, () => false) },
      sessions: {
        ...jobOf(WATCH, 'sessions'), open: typeof note?.open === 'number' ? note.open : null, problem: textOf(note?.problem),
        hasIterm: ['/Applications/iTerm.app', path.join(home, 'Applications/iTerm.app')].some(place => fs.existsSync(place)),
      },
      model: model ? { ...jobOf(model.label, null), log: await readLogOf(deps, model.label), folder: model.folder, isMakingRoom: fs.existsSync(stoppedModel) } : null,
      renew: fs.existsSync(plistOf(RENEW)) ? { ...jobOf(RENEW, 'ios-renew'), apps: readApps(home) } : null,
      telegram: canTell ? { isOn: prefs.telegram, okAt: textOf(reached?.okAt), failedSince: textOf(reached?.failedSince), reason: textOf(reached?.reason) } : null,
      health: canTell ? { isOn: prefs.health, lastAt: textOf(scheduler?.lastHeartbeatCheck) } : null,
      schedules: deps.schedules().map(({ key, title, enabled, schedule }) => ({
        key, title, isOn: enabled,
        times: (schedule.kind === 'calendar' ? schedule.entries ?? [] : schedule.start ? [schedule.start] : []).map(({ hour, minute }) => `${hour === undefined ? '*' : String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`),
        everyMinutes: schedule.intervalSeconds ? Math.round(schedule.intervalSeconds / 60) : null,
        lastAt: textOf(states[key]?.lastEndedAt), failures: Number(states[key]?.consecutiveFailures) || 0, lastError: textOf(states[key]?.lastError),
      })),
    };
  }

  /** A job that something else put on this Mac: its file stays as it is, and macOS remembers that it is off. */
  async function switchJob(label: string, on: boolean): Promise<void> {
    if (!fs.existsSync(plistOf(label))) throw new Error('It is not on this Mac any more.');
    await run('/bin/launchctl', [on ? 'enable' : 'disable', `${target}/${label}`]);
    await (on ? load(label) : unload(label));
  }

  /** What the guard stopped to make room would stay stopped without the guard. */
  async function giveModelBack(): Promise<void> {
    const { model } = readThisMacPrefsBlock(home);
    if (!fs.existsSync(stoppedModel)) return;
    fs.rmSync(stoppedModel, { force: true });
    if (model && fs.existsSync(plistOf(model.label))) await load(model.label);
  }

  async function set(what: ThisMacSwitchBlock, on: boolean): Promise<void> {
    if (why) throw new Error('This works on Macs only, in the installed app.');
    if (what === 'telegram' || what === 'health') {
      savePrefs({ [what]: on });
      if (what === 'health') await deps.provision();
      return;
    }
    if (what === 'renew') return switchJob(RENEW, on);
    if (what === 'model') {
      const { model } = readThisMacPrefsBlock(home);
      if (!model) throw new Error('Link the folder of the local model first.');
      fs.rmSync(stoppedModel, { force: true });
      return switchJob(model.label, on);
    }
    const { label } = ours[what];
    if (on) { put(what); return load(label); }
    await unload(label);
    fs.rmSync(plistOf(label), { force: true });
    if (what === 'memory') await giveModelBack();
    else fs.rmSync(path.join(own, 'sessions.json'), { force: true }); // else those open now would come back much later
  }

  /** At the start of the app: what is on runs as this version has it. */
  async function refresh(): Promise<void> {
    if (why) return;
    for (const what of Object.keys(ours) as Array<keyof typeof ours>) {
      if (fs.existsSync(plistOf(ours[what].label)) && put(what)) await load(ours[what].label);
    }
  }

  /** The guard has to know which job it may stop first. */
  async function link(model: Prefs['model']): Promise<void> {
    if (!model) await giveModelBack();
    savePrefs({ model });
    if (fs.existsSync(plistOf(GUARD)) && put('memory')) await load(GUARD);
  }

  async function renewNow(): Promise<void> {
    if (why || !fs.existsSync(plistOf(RENEW))) throw new Error('This Mac renews no apps.');
    fs.mkdirSync(own, { recursive: true });
    fs.writeFileSync(path.join(own, 'renew-now'), '');
    await run('/bin/launchctl', ['kickstart', `${target}/${RENEW}`]);
  }

  return { read, set, refresh, jobsIn: (folder: string) => jobsIn(deps, folder), link, renewNow };
}
