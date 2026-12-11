// Minerva's own record of how busy our GPUs were (settled by Anurag 2026-12-11; docs/contracts/SECURITY.md,
// "Minerva's GPU line"). Minerva HPC publishes a Grafana dashboard that needs no login. Three of its
// panels carry what the research tab's GPU panel draws: panel 23, how busy each user's GPUs were
// (percent); panel 22, how many GPUs each user left idle ("wasted"); panel 2, how many GPUs each user
// held. Every answer carries every Minerva user. Main keeps one user's numbers, the moment the answer
// arrives, and drops the rest: nothing about anyone else is returned, logged or stored.
//
// Only Thinking Space asks for it: the research sync calls `sync` when the app comes to the front, when
// the queue view opens and from the sync button. Nothing here runs on a timer. Whatever calls it, main
// asks Minerva at most once every 15 minutes, asks only for the time after what is already stored, and
// after a failure waits longer each time (30 minutes, then 1 hour, 2, 4, up to 12) before asking again.
//
// Storage: plain files in the app's data folder, outside the vault: ~/.thinking-space/minerva/
//   gpu-history-YYYY-MM.jsonl   one line per 5-minute point, only our numbers, appended, never rewritten
//   gpu-fetch-state.json        whose numbers they are, how far they reach, and when Minerva may be asked again
// Times in the files are UTC, written "2026-12-09T01:35" (no zone mark), as the design's example.
//
// What Minerva sends, as seen on 2026-12-11: panels 23 and 22 are averages over 10 minutes, labelled
// with the bucket's start (01:35 covers 01:35 to 01:45); panel 2 is the raw count about every 5 minutes.
// Our frames are found by the user label (panels 23, 22) and by the field name
// "used_gpu_user_<user>" (panel 2, whose label is the LSF host, lsf01). A bucket still filling is
// never stored: only points whose bucket closed at least 5 minutes ago are, so no point is fetched twice.

import * as fs from 'fs/promises';
import * as path from 'path';

export const MINERVA_GPU_DASHBOARD_URL = 'https://grafana.hpc.mssm.edu/api/public/dashboards/02e527be0fa74c6ea4afc021c401613f';
export const MINERVA_GPU_PANELS = { busy: 23, wasted: 22, held: 2 } as const;
export type MinervaGpuPanelBlock = keyof typeof MINERVA_GPU_PANELS;

const MINUTE = 60_000;
export const MINERVA_GPU_STEP_MS = 5 * MINUTE;
/** The longest bucket Minerva averages over (panels 23 and 22). */
export const MINERVA_GPU_BUCKET_MS = 10 * MINUTE;
/** How long after a bucket closes before it is trusted to be complete. */
export const MINERVA_GPU_LAG_MS = 5 * MINUTE;
export const MINERVA_GPU_MIN_GAP_MS = 15 * MINUTE;
export const MINERVA_GPU_BACKOFF_CAP_MS = 12 * 60 * MINUTE;
/** How far back the very first fetch reaches. */
export const MINERVA_GPU_FIRST_DAYS = 7;
const FETCH_TIMEOUT_MS = 30_000;
const MAX_ANSWER_CHARS = 32 * 1024 * 1024;
const STATE_FILE = 'gpu-fetch-state.json';

export interface MinervaGpuPointBlock {
  /** The 5-minute slot, UTC: "2026-12-09T01:35". */
  at: string;
  busy_percent: number | null;
  wasted_gpus: number | null;
  held_gpus: number | null;
}

export interface MinervaGpuStateBlock {
  /** Whose numbers the files hold. */
  user: string | null;
  /** Everything before this time (ms) is stored; the next fetch starts here. */
  through: number | null;
  lastAttemptAt: number | null;
  lastOkAt: number | null;
  /** Failures in a row since the last answer that worked. */
  failures: number;
  /** Minerva is not asked before this time (ms), whatever asks. */
  nextAllowedAt: number | null;
  /** What went wrong last time, in plain words; null after an answer that worked. */
  lastError: string | null;
}

export const EMPTY_MINERVA_GPU_STATE: MinervaGpuStateBlock = {
  user: null, through: null, lastAttemptAt: null, lastOkAt: null, failures: 0, nextAllowedAt: null, lastError: null,
};

export type MinervaGpuSyncResultBlock =
  | { kind: 'fetched'; added: number; state: MinervaGpuStateBlock }
  | { kind: 'not yet'; why: 'too soon' | 'backing off'; state: MinervaGpuStateBlock }
  | { kind: 'failed'; error: string; state: MinervaGpuStateBlock }
  | { kind: 'refused'; error: string };

export interface MinervaGpuReadResultBlock {
  points: MinervaGpuPointBlock[];
  state: MinervaGpuStateBlock;
}

/** A Minerva login name, or null. */
export function checkMinervaUserBlock(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z][a-z0-9_.-]{1,31}$/.test(value) ? value : null;
}

/**
 * The one user's series from a panel's answer, as [time ms, value] pairs; every other frame is
 * passed over without being kept. Pure, so the filter is tested alone.
 */
export function minervaSeriesBlock(answer: unknown, panel: MinervaGpuPanelBlock, user: string): Array<[number, number]> {
  const frames = (answer as { results?: { A?: { frames?: unknown } } } | null)?.results?.A?.frames;
  if (!Array.isArray(frames)) return [];
  const out: Array<[number, number]> = [];
  for (const frame of frames) {
    const fields = (frame as { schema?: { fields?: unknown } } | null)?.schema?.fields;
    if (!Array.isArray(fields) || fields.length < 2) continue;
    const last = fields[fields.length - 1] as { name?: unknown; labels?: Record<string, unknown> | null } | null;
    const ours = panel === 'held'
      ? last?.name === `used_gpu_user_${user}`
      : last?.labels?.user === user;
    if (!ours) continue;
    const values = (frame as { data?: { values?: unknown } }).data?.values;
    if (!Array.isArray(values) || values.length < 2) continue;
    const times = values[0];
    const amounts = values[values.length - 1];
    if (!Array.isArray(times) || !Array.isArray(amounts)) continue;
    for (let i = 0; i < times.length; i += 1) {
      const t = times[i];
      const v = amounts[i];
      if (typeof t === 'number' && Number.isFinite(t) && typeof v === 'number' && Number.isFinite(v)) out.push([t, v]);
    }
  }
  return out;
}

const floorStep = (ms: number) => Math.floor(ms / MINERVA_GPU_STEP_MS) * MINERVA_GPU_STEP_MS;
const round2 = (value: number) => Math.round(value * 100) / 100;

/** "2026-12-09T01:35" for a time in ms, UTC. */
export function minervaAtBlock(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16);
}

/** The time in ms of an "at" written by minervaAtBlock, or null. */
export function minervaAtMsBlock(at: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) return null;
  const ms = Date.parse(`${at}:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

/** The month file a point belongs in. */
export function minervaMonthFileBlock(at: string): string {
  return `gpu-history-${at.slice(0, 7)}.jsonl`;
}

/**
 * What to ask Minerva for now: from what is stored (or a week back, the first time) to the newest
 * moment whose buckets have all closed. Points at or after `keepBefore` wait for the next fetch.
 * Null when nothing new can be complete yet.
 */
export function minervaWindowBlock(state: MinervaGpuStateBlock, now: number): { from: number; to: number; keepBefore: number } | null {
  const to = floorStep(now) - MINERVA_GPU_LAG_MS;
  const keepBefore = to - MINERVA_GPU_BUCKET_MS;
  const from = state.through ?? keepBefore - MINERVA_GPU_FIRST_DAYS * 24 * 60 * MINUTE;
  return keepBefore > from ? { from, to, keepBefore } : null;
}

/**
 * The three series joined into one line per 5-minute slot, only for times in [from, keepBefore).
 * A slot with no number from any panel has no line. When two of one panel's numbers fall in the
 * same slot, the later one stands.
 */
export function minervaPointsBlock(series: Record<MinervaGpuPanelBlock, Array<[number, number]>>, from: number, keepBefore: number): MinervaGpuPointBlock[] {
  const slots = new Map<number, MinervaGpuPointBlock>();
  const put = (panel: MinervaGpuPanelBlock, key: 'busy_percent' | 'wasted_gpus' | 'held_gpus') => {
    for (const [t, value] of [...series[panel]].sort((a, b) => a[0] - b[0])) {
      if (t < from || t >= keepBefore) continue;
      const slot = floorStep(t);
      const point = slots.get(slot) ?? { at: minervaAtBlock(slot), busy_percent: null, wasted_gpus: null, held_gpus: null };
      point[key] = round2(value);
      slots.set(slot, point);
    }
  };
  put('busy', 'busy_percent');
  put('wasted', 'wasted_gpus');
  put('held', 'held_gpus');
  return [...slots.entries()].sort((a, b) => a[0] - b[0]).map(([, point]) => point);
}

/** How long to wait after this many failures in a row: 30 minutes, doubling, at most 12 hours. */
export function minervaBackoffMsBlock(failures: number): number {
  return Math.min(MINERVA_GPU_MIN_GAP_MS * 2 ** Math.max(1, failures), MINERVA_GPU_BACKOFF_CAP_MS);
}

/** Whether Minerva may be asked now. */
export function minervaGateBlock(state: MinervaGpuStateBlock, now: number): { ok: true } | { ok: false; why: 'too soon' | 'backing off' } {
  const lastGap = state.lastAttemptAt !== null ? state.lastAttemptAt + MINERVA_GPU_MIN_GAP_MS : 0;
  const next = Math.max(state.nextAllowedAt ?? 0, lastGap);
  if (now >= next) return { ok: true };
  return { ok: false, why: state.failures > 0 ? 'backing off' : 'too soon' };
}

/** A month file's lines, read loosely: lines that aren't points are skipped. */
export function parseMinervaLinesBlock(text: string): MinervaGpuPointBlock[] {
  const out: MinervaGpuPointBlock[] = [];
  const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const raw = JSON.parse(line) as Record<string, unknown>;
      if (typeof raw.at !== 'string' || minervaAtMsBlock(raw.at) === null) continue;
      out.push({ at: raw.at, busy_percent: num(raw.busy_percent), wasted_gpus: num(raw.wasted_gpus), held_gpus: num(raw.held_gpus) });
    } catch { /* a broken line: skipped */ }
  }
  return out;
}

export function parseMinervaStateBlock(text: string | null): MinervaGpuStateBlock {
  if (!text) return { ...EMPTY_MINERVA_GPU_STATE };
  try {
    const raw = JSON.parse(text) as Record<string, unknown>;
    const ms = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
    return {
      user: checkMinervaUserBlock(raw.user),
      through: ms(raw.through),
      lastAttemptAt: ms(raw.lastAttemptAt),
      lastOkAt: ms(raw.lastOkAt),
      failures: typeof raw.failures === 'number' && raw.failures > 0 ? Math.floor(raw.failures) : 0,
      nextAllowedAt: ms(raw.nextAllowedAt),
      lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 300) : null,
    };
  } catch {
    return { ...EMPTY_MINERVA_GPU_STATE };
  }
}

const readText = (file: string) => fs.readFile(file, 'utf8').catch(() => null);

export function createMinervaGpuHistoryBlock(deps: {
  /** ~/.thinking-space/minerva */
  dir: () => string;
  fetch: typeof fetch;
  now: () => number;
}) {
  let inFlight: Promise<MinervaGpuSyncResultBlock> | null = null;

  const readState = async () => parseMinervaStateBlock(await readText(path.join(deps.dir(), STATE_FILE)));
  const writeState = async (state: MinervaGpuStateBlock) => {
    const file = path.join(deps.dir(), STATE_FILE);
    const temp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(temp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temp, file);
  };

  /** One panel's answer, reduced at once to our series. The answer itself is never kept or shown. */
  async function askPanel(panel: MinervaGpuPanelBlock, user: string, from: number, to: number): Promise<Array<[number, number]>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await deps.fetch(`${MINERVA_GPU_DASHBOARD_URL}/panels/${MINERVA_GPU_PANELS[panel]}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ intervalMs: MINERVA_GPU_STEP_MS, maxDataPoints: 500, timeRange: { from: String(from), to: String(to) } }),
        redirect: 'error',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Minerva's GPU dashboard answered ${response.status} for panel ${MINERVA_GPU_PANELS[panel]}`);
      const text = await response.text();
      if (text.length > MAX_ANSWER_CHARS) throw new Error(`Minerva's GPU dashboard sent more than expected for panel ${MINERVA_GPU_PANELS[panel]}`);
      let answer: unknown;
      // The parser's own message can quote the answer, which holds other people's numbers: never pass it on.
      try { answer = JSON.parse(text); } catch { throw new Error(`Minerva's GPU dashboard sent something that isn't JSON for panel ${MINERVA_GPU_PANELS[panel]}`); }
      if (!Array.isArray((answer as { results?: { A?: { frames?: unknown } } } | null)?.results?.A?.frames)) {
        throw new Error(`Minerva's GPU dashboard no longer has panel ${MINERVA_GPU_PANELS[panel]} as expected`);
      }
      return minervaSeriesBlock(answer, panel, user);
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') throw new Error("Minerva's GPU dashboard did not answer in 30 seconds");
      const message = (error as Error)?.message ?? '';
      throw new Error(message.startsWith("Minerva's GPU dashboard") ? message : "Minerva's GPU dashboard could not be reached");
    } finally {
      clearTimeout(timer);
    }
  }

  async function syncOnce(user: string): Promise<MinervaGpuSyncResultBlock> {
    await fs.mkdir(deps.dir(), { recursive: true });
    const state = await readState();
    if (state.user && state.user !== user) return { kind: 'refused', error: `The stored GPU history is ${state.user}'s, not ${user}'s.` };
    const now = deps.now();
    const gate = minervaGateBlock(state, now);
    if ('why' in gate) return { kind: 'not yet', why: gate.why, state };
    // The attempt is written down before Minerva is asked, so even a crash mid-fetch keeps the 15 minutes.
    const attempt: MinervaGpuStateBlock = { ...state, user, lastAttemptAt: now, nextAllowedAt: now + MINERVA_GPU_MIN_GAP_MS };
    await writeState(attempt);
    const window = minervaWindowBlock(attempt, now);
    if (!window) return { kind: 'fetched', added: 0, state: attempt };
    try {
      const series = {
        busy: await askPanel('busy', user, window.from, window.to),
        wasted: await askPanel('wasted', user, window.from, window.to),
        held: await askPanel('held', user, window.from, window.to),
      };
      const points = minervaPointsBlock(series, window.from, window.keepBefore);
      const byMonth = new Map<string, string[]>();
      for (const point of points) {
        const file = minervaMonthFileBlock(point.at);
        byMonth.set(file, [...(byMonth.get(file) ?? []), JSON.stringify(point)]);
      }
      for (const [file, lines] of byMonth) await fs.appendFile(path.join(deps.dir(), file), `${lines.join('\n')}\n`, { mode: 0o600 });
      const done: MinervaGpuStateBlock = { ...attempt, through: window.keepBefore, lastOkAt: now, failures: 0, lastError: null };
      await writeState(done);
      return { kind: 'fetched', added: points.length, state: done };
    } catch (error) {
      const failures = attempt.failures + 1;
      const failed: MinervaGpuStateBlock = { ...attempt, failures, nextAllowedAt: now + minervaBackoffMsBlock(failures), lastError: String((error as Error)?.message ?? error).slice(0, 300) };
      await writeState(failed);
      return { kind: 'failed', error: failed.lastError!, state: failed };
    }
  }

  return {
    /** Ask Minerva for what is new, if it may be asked now. One at a time. */
    sync(userValue: unknown): Promise<MinervaGpuSyncResultBlock> {
      const user = checkMinervaUserBlock(userValue);
      if (!user) return Promise.resolve({ kind: 'refused', error: 'That is not a Minerva login name.' });
      if (inFlight) return inFlight;
      inFlight = syncOnce(user).finally(() => { inFlight = null; });
      return inFlight;
    },

    /** What is stored for the last `days` days (1 to 31), oldest first, and the fetch state. */
    async read(userValue: unknown, daysValue: unknown): Promise<MinervaGpuReadResultBlock> {
      const user = checkMinervaUserBlock(userValue);
      const state = await readState();
      if (!user || (state.user && state.user !== user)) return { points: [], state: { ...EMPTY_MINERVA_GPU_STATE } };
      const days = typeof daysValue === 'number' && Number.isFinite(daysValue) ? Math.min(31, Math.max(1, Math.round(daysValue))) : 1;
      const now = deps.now();
      const since = now - days * 24 * 60 * MINUTE;
      const months = new Set<string>();
      for (let t = since; t <= now + 24 * 60 * MINUTE; t += 24 * 60 * MINUTE) months.add(minervaMonthFileBlock(minervaAtBlock(t)));
      const seen = new Set<string>();
      const points: MinervaGpuPointBlock[] = [];
      for (const file of [...months].sort()) {
        for (const point of parseMinervaLinesBlock((await readText(path.join(deps.dir(), file))) ?? '')) {
          const at = minervaAtMsBlock(point.at)!;
          if (at < since || seen.has(point.at)) continue;
          seen.add(point.at);
          points.push(point);
        }
      }
      points.sort((a, b) => a.at.localeCompare(b.at));
      return { points, state };
    },
  };
}
