import type { EngineCallsBlock, EngineInfoBlock } from '../../../../electron/src/lego_blocks/engineTypesBlock'

// The page's side of an engine: the part of a tab that runs in the app's main process
// (docs/personal-tabs/ENGINES.md). A page names an engine and one of its calls; it never
// loads the engine's code.

/** What this copy of the app has of an engine: null on the phone, in a browser, or when it has none. */
export function engineInfoBlock(id: string): EngineInfoBlock | null {
  if (typeof window === 'undefined') return null
  return window.electronAPI?.enginesList?.().find(engine => engine.id === id) ?? null
}

const plainError = (error: unknown) => new Error(
  (error instanceof Error ? error.message : String(error)).replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, ''),
)

/** One call. Rejects with a plain sentence when the engine is missing, not allowed, or fails. */
export async function callEngineBlock<T = unknown>(id: string, name: string, payload?: unknown): Promise<T> {
  const call = typeof window === 'undefined' ? undefined : window.electronAPI?.engineCall
  if (!call) throw new Error('This works in the desktop app only.')
  try {
    return await call(id, name, payload) as T
  } catch (error) {
    throw plainError(error)
  }
}

/** The engine's calls as functions; null when it is missing or the person has not said yes. */
export function engineClientBlock<Calls extends EngineCallsBlock>(id: string): Calls | null {
  if (!engineInfoBlock(id)?.on) return null
  return new Proxy({} as Calls, {
    // `then` is left out: a promise that resolves to a client would otherwise call it
    get: (_target, name) => (typeof name === 'string' && name !== 'then' ? (payload?: unknown) => callEngineBlock(id, name, payload) : undefined),
  })
}

/** Ask the person (the app's own dialog), or take the yes back. Returns whether it is on. */
export async function switchEngineBlock(id: string, on: boolean): Promise<boolean> {
  const api = window.electronAPI
  try {
    const engines = await (on ? api?.engineTurnOn?.(id) : api?.engineTurnOff?.(id))
    return engines?.find(engine => engine.id === id)?.on ?? false
  } catch (error) {
    throw plainError(error)
  }
}
