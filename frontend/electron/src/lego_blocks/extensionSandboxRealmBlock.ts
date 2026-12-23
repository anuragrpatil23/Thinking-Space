// ⚠ SECURITY-CRITICAL — the room an extension's code runs in, inside the main process. Any
// object of main's own that this code can touch leads back to all of Node
// (`thing.constructor.constructor('return process')()`), so none is handed in: what crosses,
// both ways, is text. The three functions of main's are held in a closure the code cannot
// reach and are only called with text. Node does not promise that `vm` holds against hostile
// code; this closes the ways out that are known. Contract: docs/contracts/SECURITY.md.
import * as vm from 'node:vm';

export interface SandboxRunBlock {
  source: string;
  filename: string;
  handler: string;
  actionId: string;
  input: Record<string, unknown>;
  context: Record<string, unknown>;
  host: Record<string, string>;
  invokeCapability: (capability: string, input: Record<string, unknown>) => Promise<unknown>;
  actionTimeoutMs: number;
  initTimeoutMs: number;
}

/** Runs first in the new room, so what it keeps is what the language came with, whatever the
 *  extension changes later. Gives back the function that starts the handler. */
const SETUP = `(() => {
  'use strict';
  const { parse, stringify } = JSON;
  const { apply } = Reflect;
  const { freeze, entries } = Object;
  const { isArray } = Array;
  const Wait = Promise, then = Promise.prototype.then, Problem = Error, text = String;
  const asText = (value) => { try { return stringify(value) ?? 'null'; } catch { return stringify(text(value)); } };
  const words = (error) => { try { return text(error && error.message !== undefined ? error.message : error); } catch { return 'The extension failed.'; } };
  return (send, log, invoke, task) => {
    const { handler: name, actionId, input, context, host } = parse(task);
    const module = { exports: {} };
    globalThis.module = module;
    globalThis.exports = module.exports;
    const say = (level) => (...args) => {
      let line = '';
      for (let i = 0; i < args.length; i += 1) line += (i ? ' ' : '') + (typeof args[i] === 'string' ? args[i] : asText(args[i]));
      try { log(level, line); } catch { throw new Problem('The console failed.'); }
    };
    globalThis.console = { log: say('log'), warn: say('warn'), error: say('error') };
    const api = freeze({
      ...host,
      invokeCapability: (capability, given) => new Wait((resolve, reject) => {
        const asked = text(capability), sent = asText(given);
        try {
          invoke(asked, sent, (ok, answer) => { if (ok) resolve(parse(answer)); else reject(new Problem(answer)); });
        } catch { throw new Problem('The app could not be asked.'); }
      }),
    });
    const tell = (kind, words) => { try { send(kind, words); } catch { throw new Problem('The app could not be told.'); } };
    const fail = (error) => tell('error', words(error));
    return () => {
      try {
        const exported = module.exports;
        let actions = { default: exported };
        if (typeof exported !== 'function') {
          if (!exported || typeof exported !== 'object') throw new Problem('Runtime module must export an object with an "actions" map.');
          actions = exported.actions && typeof exported.actions === 'object' ? exported.actions : exported.default;
          if (!actions || typeof actions !== 'object' || isArray(actions)) throw new Problem('Runtime module must export "actions" as an object map.');
        }
        let run;
        const all = entries(actions);
        for (let i = 0; i < all.length; i += 1) if (all[i][0] === name) run = all[i][1];
        if (typeof run !== 'function') { tell('missing', ''); return; }
        const answer = new Wait((resolve) => resolve(run(input, { context, host: api, actionId })));
        apply(then, answer, [(value) => tell('done', asText(value)), fail]);
      } catch (error) { fail(error); }
    };
  };
})()`;

/** Runs one handler of an extension and gives back its answer as plain data. Throws with the extension's own words. */
export function runInSandboxBlock(run: SandboxRunBlock): Promise<{ kind: 'missing' } | { kind: 'done'; data: unknown }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Extension runtime handler timed out.')), run.actionTimeoutMs);
    const finish = (settle: () => void) => { clearTimeout(timer); settle(); };

    const send = (kind: unknown, words: unknown): void => finish(() => {
      if (kind === 'missing') resolve({ kind });
      else if (kind === 'done') resolve({ kind, data: JSON.parse(String(words)) as unknown });
      else reject(new Error(String(words)));
    });
    const log = (level: 'log' | 'warn' | 'error', line: string): void => console[level]('[extension-runtime]', line);
    const invoke = (capability: string, input: string, done: (ok: boolean, answer: string) => void): void => {
      const given: unknown = JSON.parse(input);
      void run.invokeCapability(capability, given && typeof given === 'object' && !Array.isArray(given) ? given as Record<string, unknown> : {}).then(
        answer => done(true, JSON.stringify(answer ?? null)),
        (error: unknown) => done(false, error instanceof Error ? error.message : String(error)),
      ).catch(() => undefined);
    };

    try {
      // No prototype: an ordinary object here would itself be a way out (`this.constructor`)
      const room = vm.createContext(Object.assign(Object.create(null) as Record<string, unknown>, {
        require: undefined, process: undefined, Buffer: undefined,
        setTimeout: undefined, setInterval: undefined, setImmediate: undefined,
        clearTimeout: undefined, clearInterval: undefined, clearImmediate: undefined,
      }), { name: 'extension', codeGeneration: { strings: false, wasm: false } });
      const setup = vm.runInContext(SETUP, room) as (...parts: unknown[]) => () => void;
      const start = setup(send, log, invoke, JSON.stringify({ handler: run.handler, actionId: run.actionId, input: run.input, context: run.context, host: run.host }));
      new vm.Script(`"use strict";\n${run.source}\n`, { filename: run.filename }).runInContext(room, { timeout: run.initTimeoutMs });
      // Started by a script of its own, so a handler that never gives way is stopped too
      room.startHandler = start;
      vm.runInContext('startHandler()', room, { timeout: run.actionTimeoutMs });
    } catch (error) {
      // What the code threw is an object of its own: only its words are read
      finish(() => reject(new Error(wordsOf(error))));
    }
  });
}

function wordsOf(error: unknown): string {
  try { return String((error as { message?: unknown } | null)?.message ?? error); } catch { return 'The extension failed.'; }
}
