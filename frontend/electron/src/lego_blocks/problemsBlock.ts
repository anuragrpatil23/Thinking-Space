// The error log and the crash reports of the desktop app, kept on this Mac and sent nowhere.
// Main hears a page's errors from its console by itself, so the page has no way to write here;
// what it says is untrusted text (problemTextBlock). Contract: docs/contracts/SECURITY.md,
// "The error log". How it works and why: docs/reference/blocks/problems.md.
import { app, BrowserWindow, shell, type WebContents } from 'electron';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { displayNameBlock } from './appIdentityBlock';
import { appMemoryPartsBlock } from './appMemoryPartsBlock';
import { isAppPageUrlBlock, type AppPageBlock } from './appPageOnlyIpcBlock';
import { onHeartbeatBlock } from './heartbeatBlock';
import { heavyWatchBlock, heldMbBlock } from './heavyWatchBlock';
import { findMacCrashBlock, judgeLastRunBlock } from './lastRunBlock';
import { createProblemStoreBlock, type ProblemBlock, type ProblemRunBlock, type ProblemStoreBlock } from './problemStoreBlock';
import { problemPageBlock, splitProblemBlock, toldProblemBlock } from './problemTextBlock';
import { keepTypedOnDiskBlock } from './keepTypedOnDiskBlock';
import { revivePageBlock } from './revivePageBlock';

/** How an app page tells an error it caught itself: a line of its console, never shown (tellMainOfErrorBlock.ts). */
export const TOLD_ERROR_BLOCK = '[error for the log] ';
/** The browser's own remark about a layout that took two rounds. Nothing is wrong. */
const NO_ERROR = /ResizeObserver loop/;
const FIRST_WRITE_MS = 1000;
const LONGEST_WAIT_MS = 60_000;
/** macOS takes a moment to write its report about a crash; a start right after it looks again. */
const SECOND_LOOK_MS = 15_000;

let store: ProblemStoreBlock | null = null;
let folder = '';

/** `~/Library/Logs/<this copy's name>`: the folder Electron names, under the name people see. */
function logFolder(): string {
  app.setAppLogsPath();
  const own = app.getPath('logs');
  if (process.platform !== 'darwin') return own;
  const mine = path.join(path.dirname(own), displayNameBlock().replace(/[/:\\\0]/g, '-').replace(/^\.+/, '') || path.basename(own));
  app.setAppLogsPath(mine);
  return mine;
}

/** Changes whenever another build is put in this one's place. */
function buildNow(): string {
  return [process.execPath, app.getAppPath()].map((file) => {
    try { const { ino, mtimeMs } = fs.statSync(file); return `${ino}.${Math.round(mtimeMs)}`; } catch { return '-'; }
  }).join(' ');
}

/** Electron's estimate, for a moment that cannot wait: it leaves out nearly all of the graphics. */
const memoryMb = (): number | null => { try { return Math.round(app.getAppMetrics().reduce((sum, { memory }) => sum + memory.workingSetSize, 0) / 1024); } catch { return null; } };
/** In MB, and shown to the watch. */
async function heldNow(pages: Set<WebContents>, watch: ReturnType<typeof heavyWatchBlock>): Promise<number | undefined> {
  const parts = await appMemoryPartsBlock(pages);
  if (!parts) return memoryMb() ?? undefined;
  watch(parts, Date.now());
  return heldMbBlock(parts);
}
/** The page of the window in use, or of one that is seen; '' when it is not ours. */
function pageInFront(ours: AppPageBlock): string {
  const url = (BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows().find((each) => each.isVisible()))?.webContents.getURL() ?? '';
  return isAppPageUrlBlock(url, ours) ? problemPageBlock(url) : '';
}
function openFor(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/**
 * Starts the log. Once, by the instance that keeps running (after the single-instance lock).
 * Nothing here may stop the app or slow it: every failure is swallowed.
 */
export function startProblemsBlock(appPage: () => AppPageBlock): void {
  if (store) return;
  try { start(appPage); } catch { store = null; }
}

function start(appPage: () => AppPageBlock): void {
  folder = logFolder();
  const version = app.getVersion();
  const name = displayNameBlock();
  const log = store = createProblemStoreBlock({ folder, version });
  const run: ProblemRunBlock = { pid: process.pid, startedAt: Math.round(process.getCreationTime() ?? Date.now()), bootedAt: Math.round(Date.now() - os.uptime() * 1000), version, build: buildNow() };
  const last = log.readRun();
  /** Read now: this run touches the same file in a moment. */
  const aliveAt = lastSignOfLife(last?.startedAt ?? 0);
  let isQuitting = false;
  const macReports = path.join(app.getPath('home'), 'Library', 'Logs', 'DiagnosticReports');

  // ── Writing: soon after something new, less and less often while only the counts go up ──
  let timer: NodeJS.Timeout | null = null;
  let wait = FIRST_WRITE_MS;
  const writeSoon = (isNew: boolean) => {
    if (isNew) wait = FIRST_WRITE_MS;
    if (timer && !isNew) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      log.writeDay();
      wait = Math.min(wait * 2, LONGEST_WAIT_MS);
    }, wait);
    timer.unref?.();
  };

  // ── What stopped ──
  const facts = (what: string, why: string, uptimeMs: number, memory = run.memoryMb ?? memoryMb()): Array<[string, string]> => [
    ['What stopped', what], ['Why', why], ['Version', `${name} ${version}`], ['It had been open', openFor(uptimeMs)],
    ['Memory', memory === null ? 'not known' : `${memory} MB in all its processes`], ['System', `${process.platform} ${process.getSystemVersion()}, ${process.arch}`],
  ];
  const upFor = () => Date.now() - run.startedAt;
  /** Not a crash: the page or helper ended because it was done, or the app is closing. */
  const shut = (reason: string) => isQuitting || reason === 'clean-exit';

  // ── The last run ──
  const settle = (isLastLook: boolean): boolean => {
    const crash = last && findMacCrashBlock(macReports, last);
    const verdict = judgeLastRunBlock(last, run, crash);
    if (verdict.end === 'stopped' && !isLastLook) return false;
    if (!last || verdict.end === 'fine') return true;
    if (verdict.end === 'crashed') {
      log.report('app', verdict.crash.at, `${name} closed unexpectedly`, facts('the whole app', verdict.crash.why, verdict.crash.at.getTime() - last.startedAt, last.memoryMb ?? null));
      // Going down while it closed is worth a report, not a line: the person had closed it
      if (!last.isQuitting) run.untold = 'app';
    } else if (verdict.end === 'stopped') {
      log.report('stopped', new Date(aliveAt), `${name} was stopped without closing`, facts('the whole app', 'macOS has no crash report of it, so most likely it was not a crash: it was force quit or stopped by another program. The time is the last sign of life; it may have been up to five minutes later.', aliveAt - last.startedAt, last.memoryMb ?? null));
    } else {
      log.note({ from: 'main', message: verdict.end === 'replaced' ? 'The last run was stopped and the app replaced by another build. Not an error.' : 'The last run ended with this Mac: it was restarted or lost power. Not an error.' });
      writeSoon(true);
    }
    return true;
  };
  run.untold = last?.untold;
  const isSettled = settle(false);
  log.clean();
  log.writeRun(run);
  let secondLook = isSettled ? null : setTimeout(() => { secondLook = null; settle(true); log.writeRun(run); tellOf(null); }, SECOND_LOOK_MS);
  secondLook?.unref?.();

  // ── This run's errors ──
  process.on('uncaughtExceptionMonitor', (error) => { noteMain(error); log.writeDay(); });
  process.on('unhandledRejection', (reason) => { noteMain(reason); });
  const noteMain = (error: unknown) => {
    const words = splitProblemBlock(error instanceof Error ? error.stack ?? `${error.name}: ${error.message}` : String(error));
    writeSoon(log.note({ from: 'main', ...words }));
  };

  // The page to tell of a crash: the first one that is there.
  const pages = new Set<WebContents>();
  const tellOf = (page: WebContents | null) => {
    if (!run.untold) return;
    const target = page ?? [...pages].find(each => !each.isDestroyed() && !each.isLoading());
    if (!target) return;
    // A fixed line of our own, with one of two words in it (useClosedUnexpectedlyBlock.ts)
    target.executeJavaScript(`window.__closedUnexpectedly=${run.untold === 'app' ? '"app"' : '"page"'};window.dispatchEvent(new Event("app:closed-unexpectedly"));0`).then(() => {
      run.untold = undefined;
      log.writeRun(run);
    }, () => undefined);
  };

  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() !== 'window') return; // a site in a card is a stranger: what it says is not ours to keep
    keepTypedOnDiskBlock(contents);
    const isOurs = () => !contents.isDestroyed() && isAppPageUrlBlock(contents.getURL(), appPage());
    contents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
      try {
        const isTold = message.startsWith(TOLD_ERROR_BLOCK);
        if ((level !== 'error' && !isTold) || NO_ERROR.test(message.slice(0, 200)) || !isOurs()) return;
        const page = problemPageBlock(contents.getURL());
        if (isTold) {
          writeSoon(log.note({ from: 'page', page, ...toldProblemBlock(message.slice(TOLD_ERROR_BLOCK.length)) }));
        } else {
          writeSoon(log.note({ from: 'console', page, place: sourceId ? `${sourceId.split('/').pop()}:${lineNumber}` : '', ...splitProblemBlock(message) }));
        }
      } catch { /* not the form it should have */ }
    });
    contents.on('did-finish-load', () => { if (isOurs()) { pages.add(contents); tellOf(contents); } });
    contents.once('destroyed', () => { pages.delete(contents); });
  });

  app.on('render-process-gone', (_event, contents, { reason, exitCode }) => {
    if (shut(reason)) return;
    const isWindow = contents.getType() === 'window' && isAppPageUrlBlock(contents.getURL(), appPage());
    if (!isWindow) {
      // Not where it was: which sites a person opens is not for a log
      writeSoon(log.note({ from: 'main', message: `A web page shown in the app stopped (${reason}, ${exitCode})` }));
      return;
    }
    const page = problemPageBlock(contents.getURL());
    writeSoon(log.note({ from: 'main', page, message: `The page stopped (${reason}, ${exitCode})` }));
    log.report('page', new Date(), `${name}’s window stopped unexpectedly`, facts(`the page ${page || '/'}`, `${reason}, code ${exitCode}`, upFor()));
    run.untold = 'page';
    log.writeRun(run);
    revivePageBlock(contents);
  });
  app.on('child-process-gone', (_event, { type, reason, exitCode, name: helper, serviceName }) => {
    if (shut(reason)) return;
    const what = [type, helper ?? serviceName].filter(Boolean).join(', ');
    const isNew = log.note({ from: 'main', message: `A helper process stopped: ${what} (${reason}, ${exitCode})` });
    writeSoon(isNew);
    // One that stops again and again for the same reason is one report and a count
    if (isNew) log.report('helper', new Date(), 'A helper process stopped', facts(what, `${reason}, code ${exitCode}`, upFor()));
  });

  // ── How much memory it holds, by macOS's own count (Electron's where there is none) ──
  const watchHeavy = heavyWatchBlock((message) => { writeSoon(log.note({ from: 'main', page: pageInFront(appPage()), message })); });
  const measure = async (): Promise<void> => { run.memoryMb = await heldNow(pages, watchHeavy); };
  onHeartbeatBlock(() => { measure().catch(() => undefined); });

  // For a run that cannot say it any more: also when a window is left.
  let measuredAt = 0;
  app.on('browser-window-blur', () => {
    if (Date.now() - measuredAt < 5 * 60_000) return;
    measuredAt = Date.now();
    measure().then(() => { log.writeRun(run); }, () => undefined);
  });

  // ── The end ──
  app.on('before-quit', () => { isQuitting = true; run.isQuitting = true; log.writeRun(run); });
  const end = () => {
    if (secondLook) { clearTimeout(secondLook); secondLook = null; settle(true); }
    if (timer) { clearTimeout(timer); timer = null; }
    log.writeDay();
    // A crash nobody was told of yet waits for the next start
    if (run.untold) log.writeRun({ ...run, isQuitting: true }); else log.endRun();
  };
  app.on('will-quit', end);
  process.on('exit', end);
}

/** The scheduler's heartbeat file is touched every five minutes while the app is open (heartbeatBlock.ts). */
function lastSignOfLife(startedAt: number): number {
  try { return Math.max(startedAt, fs.statSync(path.join(app.getPath('home'), '.thinking-space-alive')).mtimeMs); } catch { return startedAt; }
}

/** The latest, for Settings, About. Null while there is no log. */
export function readProblemsBlock(): ProblemBlock[] | null {
  if (!store) return null;
  store.writeDay();
  return store.latest(8);
}

/** For the menu: the newest file in Finder, or the folder. A page has no way to ask for it. */
export function showProblemsInFinderBlock(): void {
  const newest = readProblemsBlock()?.[0];
  if (newest) shell.showItemInFolder(path.join(folder, newest.name));
  else if (folder) void shell.openPath(folder);
}
