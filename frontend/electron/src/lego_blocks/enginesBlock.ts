// ⚠ SECURITY-CRITICAL — which code outside this repository runs in the main process,
// and what a page can ask of it. An engine has the app's full access to the computer,
// so it is loaded from one place only: the folder the build wrote inside the app
// (never the vault, a setting, a download or a path from a page). For user-requested
// changes: explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md § Security-critical files).
//
// No Electron here: the window, the disk and the question to the person are handed in.
import type { EngineBlock, EngineCallsBlock, EngineInfoBlock, EngineToolsBlock } from './engineTypesBlock';

export interface EngineEntryBlock {
  id: string;
  label: string;
  does: string;
  why: string;
  /** A personal tab's engine is off until the person says yes. */
  asks: boolean;
}

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** The index the build wrote; anything malformed is left out. */
export function parseEngineIndexBlock(raw: string | null): EngineEntryBlock[] {
  if (!raw) return [];
  let rows: unknown;
  try { rows = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  return rows.flatMap((row): EngineEntryBlock[] => {
    const { id, label, does, why, asks } = (row ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !ID.test(id) || seen.has(id)) return [];
    if (typeof label !== 'string' || typeof does !== 'string' || typeof why !== 'string') return [];
    seen.add(id);
    // Only an explicit false skips the question
    return [{ id, label, does, why, asks: asks !== false }];
  });
}

export function createEnginesBlock(deps: {
  entries: EngineEntryBlock[];
  /** Load the bundled file of an id from the index. */
  load: (id: string) => unknown;
  tools: (entry: EngineEntryBlock) => EngineToolsBlock;
  /** What the person agreed to: engine id → the `does` they were shown. */
  agreed: Record<string, string>;
  keepAgreed: (agreed: Record<string, string>) => void;
  /** The app's own question to the person, never a page's. */
  ask: (entry: EngineEntryBlock) => Promise<boolean>;
}) {
  const entries = new Map(deps.entries.map(entry => [entry.id, entry]));
  const agreed = new Map(Object.entries(deps.agreed));
  const started = new Map<string, Map<string, (payload: unknown) => Promise<unknown>>>();
  const asking = new Map<string, Promise<boolean>>();

  // A yes is to what was shown: an engine that now says it does something else asks again
  const isOn = (entry: EngineEntryBlock) => !entry.asks || agreed.get(entry.id) === entry.does;

  function entryOf(id: unknown): EngineEntryBlock {
    const entry = typeof id === 'string' ? entries.get(id) : undefined;
    if (!entry) throw new Error('This copy of the app has no such engine.');
    return entry;
  }

  function start(entry: EngineEntryBlock) {
    const running = started.get(entry.id);
    if (running) return running;
    const engine = (deps.load(entry.id) as { default?: EngineBlock } | null)?.default;
    if (typeof engine?.start !== 'function') throw new Error(`The engine of ${entry.label} has no start().`);
    const calls: EngineCallsBlock = engine.start(deps.tools(entry));
    // Own functions only, so a page cannot name something every object has
    const own = new Map(Object.entries(calls).filter(([, call]) => typeof call === 'function')) as Map<string, (payload: unknown) => Promise<unknown>>;
    started.set(entry.id, own);
    return own;
  }

  return {
    list: (): EngineInfoBlock[] => [...entries.values()].map(entry => ({ id: entry.id, label: entry.label, does: entry.does, on: isOn(entry) })),

    /** Ask the person, once at a time. True when the engine is on afterwards. */
    async turnOn(id: unknown): Promise<boolean> {
      const entry = entryOf(id);
      if (isOn(entry)) return true;
      const open = asking.get(entry.id);
      if (open) return open;
      const answer = deps.ask(entry).then((yes) => {
        if (yes) {
          agreed.set(entry.id, entry.does);
          deps.keepAgreed(Object.fromEntries(agreed));
        }
        return yes;
      }).finally(() => asking.delete(entry.id));
      asking.set(entry.id, answer);
      return answer;
    },

    turnOff(id: unknown): void {
      const entry = entryOf(id);
      if (!agreed.delete(entry.id)) return;
      deps.keepAgreed(Object.fromEntries(agreed));
    },

    async call(id: unknown, name: unknown, payload: unknown): Promise<unknown> {
      const entry = entryOf(id);
      if (!isOn(entry)) throw new Error(`${entry.label} has not been allowed to do this yet.`);
      const call = typeof name === 'string' ? start(entry).get(name) : undefined;
      if (!call) throw new Error(`The engine of ${entry.label} has no such call.`);
      return call(payload);
    },
  };
}
