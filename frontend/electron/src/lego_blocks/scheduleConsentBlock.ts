// ⚠ SECURITY-CRITICAL — a schedule runs a command on this Mac, with nobody there. A page can
// ask to save one, so main shows the person what it will run and saves only on their yes. For
// user-requested changes: explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md, "A schedule's command").
import { sanitizeScheduleSpecBlock, type ScheduleSpecBlock } from './scheduleStorageBlock';

export interface ScheduleQuestionBlock { message: string; detail: string; whole: string; isCut: boolean }
export interface ScheduleConsentDepsBlock {
  read: (key: string) => ScheduleSpecBlock | null;
  write: (spec: ScheduleSpecBlock) => ScheduleSpecBlock;
  /** True when a launchd job of this label is already on the Mac. */
  hasJob: (label: string) => boolean;
  /** The app's own dialog. True only for the person's yes. */
  ask: (question: ScheduleQuestionBlock) => Promise<boolean>;
}

const MAX_SHOWN = 1500;
const LABEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

/** The same value whatever the order of its fields; one left out equals one that is empty or off. */
function plain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(plain);
  if (!value || typeof value !== 'object') return value;
  const kept = Object.entries(value).map(([key, field]) => [key, plain(field)] as const)
    .filter(([, field]) => field !== undefined && field !== null && field !== '' && field !== false && !(typeof field === 'object' && !Array.isArray(field) && Object.keys(field as object).length === 0));
  return Object.fromEntries(kept.sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** What decides which program runs, and as which job. A time, a title and on or off are not in it. */
const whatRuns = (spec: ScheduleSpecBlock) => JSON.stringify([plain(spec.execution), spec.label, spec.managedBy]);

/** Text of a page as it is, with nothing in it that hides or reorders the rest: a line break shows as ⏎. */
function visible(text: string): string {
  return text.replace(/\r?\n/g, ' ⏎ ').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, char => `\\u{${char.codePointAt(0)!.toString(16)}}`).replace(/\s{3,}/g, gap => ` [${gap.length} spaces] `);
}

export function scheduleQuestionBlock(spec: ScheduleSpecBlock, before: ScheduleSpecBlock | null, replacesJob: boolean): ScheduleQuestionBlock {
  const { kind, cwd, env, ...rest } = spec.execution;
  const lines: string[] = [];
  if (kind === 'shell') {
    const { command, args, ...others } = rest as { command: string; args: string[] };
    lines.push(`Command: ${visible(command)}`, ...args.map((arg, i) => `Argument ${i + 1}: ${visible(arg)}`));
    if (Object.keys(others).length > 0) lines.push(`Also: ${visible(JSON.stringify(others))}`);
  } else {
    const { prompt, skipPermissions, ...others } = rest as { prompt: string; skipPermissions?: boolean };
    if (skipPermissions) lines.push('Claude Code may do anything here without asking you.');
    lines.push(`Claude Code is told: ${visible(prompt)}`);
    const said = plain(others) as object;
    if (Object.keys(said).length > 0) lines.push(`Also: ${visible(JSON.stringify(said))}`);
  }
  if (cwd) lines.push(`Folder: ${visible(cwd)}`);
  for (const [name, value] of Object.entries(env ?? {})) lines.push(`Setting ${visible(name)} = ${visible(String(value))}`);
  if (replacesJob) lines.push(`This takes the place of the job “${visible(spec.label)}”, which is already on this Mac.`);
  const whole = lines.join('\n');
  const isCut = whole.length > MAX_SHOWN;
  const shown = isCut ? `${whole.slice(0, MAX_SHOWN)}\n\n[${whole.length - MAX_SHOWN} more characters are not shown here. Choose Show All to read them.]` : whole;
  return {
    message: before ? `Change what the schedule “${visible(spec.title).slice(0, 80)}” runs?` : `Let the schedule “${visible(spec.title).slice(0, 80)}” run this on your Mac?`,
    detail: `${shown}\n\nIt runs by itself at its times, also when Thinking Space is closed, and can do anything you can do on this Mac. Say yes only if you made this change.`,
    whole,
    isCut,
  };
}

/** Saves a schedule, asking first when what it runs is new or changed. One question at a time. */
export function createScheduleSaverBlock(deps: ScheduleConsentDepsBlock): (raw: unknown) => Promise<ScheduleSpecBlock> {
  let isAsking = false;
  return async (raw) => {
    const spec = sanitizeScheduleSpecBlock(raw);
    if (!spec) throw new Error('Invalid schedule spec');
    const { env, cwd } = spec.execution;
    if (cwd !== undefined && cwd !== null && typeof cwd !== 'string') throw new Error('A schedule’s folder must be text.');
    if (env !== undefined && env !== null && (typeof env !== 'object' || Array.isArray(env) || Object.values(env).some(value => typeof value !== 'string'))) throw new Error('A schedule’s settings must be text.');
    const before = deps.read(spec.key);
    if (before && whatRuns(before) === whatRuns(spec)) return deps.write(spec);
    // The label names a file launchd reads: it must not lead to another folder
    if (before?.label !== spec.label && (!LABEL.test(spec.label) || spec.label.startsWith('com.apple.'))) throw new Error('That label cannot be used for a schedule.');
    if (isAsking) throw new Error('Answer the question about the other schedule first.');
    isAsking = true;
    try {
      const replacesJob = spec.managedBy === 'thinking-space' && !(before?.label === spec.label && before.managedBy === spec.managedBy) && deps.hasJob(spec.label);
      if (!await deps.ask(scheduleQuestionBlock(spec, before, replacesJob))) throw new Error('Not saved: you did not allow this command.');
      return deps.write(spec);
    } finally {
      isAsking = false;
    }
  };
}
