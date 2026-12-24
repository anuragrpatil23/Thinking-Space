// An engine: the part of a personal tab that runs in the app's main process, for
// the few things a page cannot do and the kit has no piece for. These are its
// types only, with no imports, so a tab can use them too (through
// '@/kit/engine'). The rules: docs/personal-tabs/ENGINES.md.

/** A login or other secret, kept encrypted on this device (macOS: with a key in the Keychain). */
export interface EngineSecureStoreBlock<T> {
  /** False where the device has no secure storage: nothing can be saved. */
  available(): boolean;
  /** What was saved; null when nothing was. Throws, in words for the person, when it is there and cannot be read or unlocked. */
  read(): Promise<T | null>;
  /** Never over a file that cannot be unlocked: that one is kept beside the new one. */
  write(value: T): Promise<void>;
  clear(): Promise<void>;
}

export interface EngineRunOptionsBlock {
  timeoutMs: number;
  /** Added to the app's own environment. A secret goes here, never in `args`. */
  env?: Record<string, string>;
}

export interface EngineRunResultBlock {
  /** The program's exit code; -1 when it could not run or was stopped at the time limit. */
  code: number;
  stdout: string;
  stderr: string;
}

export interface EnginePaceOptionsBlock {
  /** No piece of work holds the line longer than this: it fails instead. */
  limitMs?: number;
  limitMessage?: string;
}

/** Runs work one at a time with a rest between; `urgent` goes ahead of what is not. */
export type EnginePaceBlock = <T>(work: () => Promise<T>, urgent?: boolean) => Promise<T>;

export interface EngineCodeFolderBlock {
  id: string;
  path: string;
  /** The GitHub repo its origin names, e.g. "my-project". */
  repo: string;
}

/** What the app hands every engine, so no engine builds these again. */
export interface EngineToolsBlock {
  secureStore<T>(name: string): EngineSecureStoreBlock<T>;
  /** Run one program: no shell, from a folder that raises no macOS privacy prompt. */
  run(file: string, args: string[], options: EngineRunOptionsBlock): Promise<EngineRunResultBlock>;
  /** A line for one website: `gapMs` of rest after each request. */
  pace(gapMs: number, options?: EnginePaceOptionsBlock): EnginePaceBlock;
  /** `~/.thinking-space/<name>`, for files that do not belong in the vault. Not made for you. */
  dataDir(name: string): string;
  /** The linked code folders whose origin is a GitHub repo. */
  codeFolders(): Promise<EngineCodeFolderBlock[]>;
  /** The GitHub token saved in Settings. Never hand it to a page. */
  githubToken(): Promise<string | null>;
}

// `never` lets each call name its own payload type; the page is not trusted, so a call checks it.
export type EngineCallsBlock = Record<string, (payload: never) => Promise<unknown>>;

/**
 * What an `engine.ts` default-exports. `label`, `does` and `why` are written as plain
 * strings: the build reads them from the text, and the app shows `does` when it asks.
 */
export interface EngineBlock<Calls extends EngineCallsBlock = EngineCallsBlock> {
  /** The tab's name, as the person knows it. */
  label: string;
  /** What it does on this computer, for someone who does not code. */
  does: string;
  /** Why the kit could not do it. */
  why: string;
  /** Called once, at the first call. Starts nothing by itself. */
  start(tools: EngineToolsBlock): Calls;
}

/** What a page may know about an engine. */
export interface EngineInfoBlock {
  id: string;
  label: string;
  does: string;
  /** False until the person says yes. */
  on: boolean;
}
