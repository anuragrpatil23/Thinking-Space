// Components of the drawing kit: reusable pieces a drawing holds its own copy of.
//
// A component is one script that says `kit.component('gpt-block', (options, kit) => ...)`.
// The page loads it with a tag `thinkspc drawing add` writes:
//   <script src="components/gpt-block/2/index.js" data-drawing-component="gpt-block@2" data-drawing-for="page"></script>
// `data-drawing-for` names who uses it: `page`, and/or other components as name@version.
// The page then calls `kit.gptBlock(options)`. A component that uses components is
// handed its own kit, holding the versions it chose, so two versions never meet.
// A tag written by hand without the attributes still works: it is the page's, at version "local".

export type DrawingComponentFn = (options: unknown, kit: object) => unknown

export interface DrawingComponentRegistry {
  /** Called by a component's script. */
  component: (name: string, fn: DrawingComponentFn) => void
  /** Every component this page holds, as name@version. */
  components: () => string[]
}

/** gpt-block -> gptBlock */
export const drawingComponentCallNameBlock = (name: string): string =>
  name.replace(/[-_ ]+([a-z0-9])/gi, (_, c: string) => c.toUpperCase())

/** `kit` is the object the page sees. Core's own calls are never replaced. */
export function createDrawingComponentRegistryBlock(kit: Record<string, unknown>, doc: Document | null = typeof document === 'undefined' ? null : document): DrawingComponentRegistry {
  const core = new Set(Object.keys(kit))
  const fns = new Map<string, DrawingComponentFn>() // id -> fn
  const scopes = new Map<string, object>()

  const call = (id: string) => (options?: unknown) => fns.get(id)!(options ?? {}, scopeOf(id))
  const scopeOf = (owner: string): object => {
    const had = scopes.get(owner)
    if (had) return had
    const s: object = owner === 'page' ? kit : Object.create(kit)
    scopes.set(owner, s)
    return s
  }
  const give = (owner: string, id: string) => {
    const target = scopeOf(owner) as Record<string, unknown>
    const name = drawingComponentCallNameBlock(id.slice(0, id.lastIndexOf('@')))
    if (core.has(name)) {
      console.error(`The drawing kit: a component named "${name}" would hide kit.${name} from core, so it was not added. Rename its folder.`)
      return
    }
    Object.defineProperty(target, name, { value: call(id), configurable: true, enumerable: true, writable: true })
  }

  return {
    component(name, fn) {
      if (typeof name !== 'string' || typeof fn !== 'function') throw new Error("kit.component takes a name and a function: kit.component('gpt-block', (options, kit) => { ... })")
      const tag = (doc?.currentScript ?? null) as HTMLScriptElement | null
      const id = tag?.dataset.drawingComponent || `${name}@local`
      const owners = (tag?.dataset.drawingFor || 'page').split(/\s+/).filter(Boolean)
      if (fns.has(id)) console.warn(`The drawing kit: ${id} was loaded twice; the second copy is used.`)
      fns.set(id, fn)
      for (const owner of owners) give(owner, id)
    },
    components: () => [...fns.keys()],
  }
}
