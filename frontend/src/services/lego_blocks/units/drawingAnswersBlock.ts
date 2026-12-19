// `kit.answers`: a page asks one question, `ask(input)`, and is told where the
// answer came from. In order: the model inside the page, a server already
// running on this computer, the answers recorded at build. Nothing is made up:
// with none of them, ask says what it needs. The server is looked for when the
// page opens and when the reader comes back to it, never on a timer
// (docs/contracts/ENERGY.md). Recorded answers travel in the page as one gzip
// of a small container (packDrawingAnswersBlock); `thinkspc drawing build`
// makes it from the page's own `record` list.

export type DrawingAnswer = ArrayBuffer | unknown
export type DrawingAnswerFrom = 'page' | 'server' | 'recorded'

export interface DrawingAnswerAbout {
  /** Where the answers came from: 'the model in the page', or the server's address. */
  source?: string
  model?: string
  /** The weights' sha256, when the source can say. */
  weights?: string
  /** When they were recorded (ISO). */
  date?: string
  /** What storing them smaller lost, in plain words; empty when nothing was. */
  lost?: string
}

export interface DrawingServer {
  /** The server's address on this computer, like http://127.0.0.1:8130. */
  url: string
  /** The one command that starts it, shown to the reader to copy. */
  command: string
  /** Ask it, the page's own way. Throw to say the server could not answer. */
  ask: (input: unknown, url: string) => Promise<DrawingAnswer>
  /** Is it there? Default: any answer to a GET of `url`. */
  ready?: (url: string) => Promise<boolean>
  /** What it runs, for the record. */
  about?: () => Promise<DrawingAnswerAbout> | DrawingAnswerAbout
}

export interface DrawingModelSource {
  /** Ready to answer? May load weights the first time; false when it cannot run here. */
  ready: () => Promise<boolean>
  ask: (input: unknown) => Promise<DrawingAnswer>
  about?: () => Promise<DrawingAnswerAbout> | DrawingAnswerAbout
}

export interface DrawingAnswersOptions {
  model?: DrawingModelSource
  server?: DrawingServer
  /** The inputs build records answers for, from the live source. */
  record?: unknown[]
  /** How a recorded answer is stored smaller, and back, and what that loses. */
  store?: { shrink?: (a: DrawingAnswer) => DrawingAnswer; grow?: (a: DrawingAnswer) => DrawingAnswer; lost?: string }
  /** Show the one quiet line when live answers need the model running (default), or put it in this element, or not at all. */
  line?: boolean | HTMLElement
}

export interface DrawingAnswered { answer: DrawingAnswer; from: DrawingAnswerFrom; about: DrawingAnswerAbout }

export interface DrawingAnswers {
  ask: (input: unknown) => Promise<DrawingAnswered>
  /** The inputs that have recorded answers, to offer when nothing live is there. */
  recorded: () => Promise<unknown[]>
  /** Which live source is there now: 'page', 'server', or null. */
  live: () => DrawingAnswerFrom | null
  /** Told now, and whenever that changes. */
  on: (told: (live: DrawingAnswerFrom | null) => void) => void
  /** Look for the server again now. */
  look: () => Promise<void>
}

/** No live source, and not recorded. `recorded` holds the inputs that can be shown. */
export class DrawingNoAnswerError extends Error {
  constructor(message: string, readonly recorded: unknown[] = []) { super(message) }
}

/** One key per input, the same whatever order an object's fields were written in. */
export const drawingAnswerKeyBlock = (input: unknown): string => JSON.stringify(input, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))

// ---- the container: 'TSA1', the header's length, the header (JSON), then each answer's bytes
export interface DrawingAnswersPackBlock { about: DrawingAnswerAbout; items: { key: string; input: unknown; type: 'bytes' | 'json'; at: number; n: number }[] }
export type DrawingRecordedBlock = { about: DrawingAnswerAbout; answers: Map<string, { input: unknown; answer: DrawingAnswer }> }

export function packDrawingAnswersBlock(about: DrawingAnswerAbout, answers: { input: unknown; answer: DrawingAnswer }[]): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], items: DrawingAnswersPackBlock['items'] = []
  let at = 0
  for (const { input, answer } of answers) {
    const bytes = answer instanceof ArrayBuffer ? new Uint8Array(answer) : enc.encode(JSON.stringify(answer))
    items.push({ key: drawingAnswerKeyBlock(input), input, type: answer instanceof ArrayBuffer ? 'bytes' : 'json', at, n: bytes.length })
    parts.push(bytes); at += bytes.length
  }
  const head = enc.encode(JSON.stringify({ about, items }))
  const out = new Uint8Array(8 + head.length + at)
  out.set(enc.encode('TSA1')); new DataView(out.buffer).setUint32(4, head.length, true); out.set(head, 8)
  let p = 8 + head.length
  for (const b of parts) { out.set(b, p); p += b.length }
  return out
}

export function readDrawingAnswersBlock(bytes: Uint8Array): DrawingRecordedBlock {
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== 'TSA1') throw new Error('These are not recorded answers.')
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true)
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))) as DrawingAnswersPackBlock
  const body = bytes.subarray(8 + n), answers: DrawingRecordedBlock['answers'] = new Map()
  for (const it of head.items) {
    const b = body.slice(it.at, it.at + it.n)
    answers.set(it.key, { input: it.input, answer: it.type === 'bytes' ? b.buffer : JSON.parse(new TextDecoder().decode(b)) })
  }
  return { about: head.about, answers }
}

/** Where build puts the recorded answers in the page: base64 of the gzipped container. */
export const DRAWING_ANSWERS_ATTR_BLOCK = 'data-drawing-answers'

const gunzip = async (b: Uint8Array) => new Uint8Array(await new Response(new Response(b as BodyInit).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
const fromBase64 = (s: string) => Uint8Array.from(atob(s.replace(/\s+/g, '')), (c) => c.charCodeAt(0))

export function createDrawingAnswersBlock(o: DrawingAnswersOptions, doc: Document = document): DrawingAnswers {
  let live: DrawingAnswerFrom | null = null
  let modelOk: boolean | null = null
  const told: ((l: DrawingAnswerFrom | null) => void)[] = []
  const tell = (next: DrawingAnswerFrom | null) => { if (next !== live) { live = next; for (const f of told) f(live) } showLine() }
  let store: Promise<DrawingRecordedBlock | null> | null = null
  const recordedStore = () => (store ??= (async () => {
    const el = doc.querySelector(`script[${DRAWING_ANSWERS_ATTR_BLOCK}]`)
    if (!el?.textContent?.trim()) return null
    return readDrawingAnswersBlock(await gunzip(fromBase64(el.textContent)))
  })())

  // ---- the one quiet line
  let lineEl: HTMLElement | null = null
  const showLine = () => {
    if (o.line === false || !o.server || !doc.body) return
    if (!lineEl) {
      if (o.line instanceof HTMLElement) lineEl = o.line
      else { lineEl = doc.createElement('div'); doc.body.appendChild(lineEl) }
      lineEl.classList.add('kit-answers-line')
      // where it sits is the page's to say: these rules weigh nothing (:where) and come before the page's own
      if (!doc.getElementById('kit-answers-style')) {
        const st = doc.createElement('style'); st.id = 'kit-answers-style'
        st.textContent = ':where(body>.kit-answers-line){position:fixed;left:12px;bottom:12px;z-index:5}:where(.kit-answers-line){font:13px/1.4 system-ui,sans-serif;opacity:.75}:where(.kit-answers-line) button{margin-left:8px}'
        doc.head.prepend(st)
      }
    }
    if (live) { lineEl.hidden = true; return }
    const command = o.server.command
    lineEl.hidden = false
    lineEl.textContent = 'Live needs the model running: '
    const code = doc.createElement('code'); code.textContent = command; lineEl.appendChild(code)
    const copy = doc.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy'
    copy.onclick = () => { void navigator.clipboard?.writeText(command); copy.textContent = 'Copied' }
    lineEl.appendChild(copy)
  }

  // check reads this, to say once that the kit asked, instead of listing it as the page's request
  if (o.server) { const w = globalThis as { __drawingLiveSources?: string[]; location?: Location }; try { (w.__drawingLiveSources ??= []).push(new URL(o.server.url, w.location?.href).href) } catch { /* not an address */ } }
  const serverUp = async () => {
    const s = o.server
    if (!s) return false
    try { return s.ready ? await s.ready(s.url) : (await fetch(s.url, { method: 'GET', cache: 'no-store' }), true) } catch { return false }
  }
  const look = async () => {
    if (modelOk === null && o.model) modelOk = await o.model.ready().catch(() => false)
    if (modelOk) return tell('page')
    tell((await serverUp()) ? 'server' : null)
  }
  // when the page opens and when the reader comes back to it: never on a timer
  const first = look()
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible' && live !== 'page') void look() })
  // the app gave the page's model its weights (desktop, after the person allowed it)
  addEventListener('drawing-weights', () => { modelOk = null; void look() })

  const aboutOf = async (f: (() => Promise<DrawingAnswerAbout> | DrawingAnswerAbout) | undefined, source: string): Promise<DrawingAnswerAbout> => ({ source, ...(await f?.()) })

  const ask = async (input: unknown): Promise<DrawingAnswered> => {
    await first
    if (live === 'page' && o.model) return { answer: await o.model.ask(input), from: 'page', about: await aboutOf(o.model.about, 'the model in the page') }
    if (o.server && live === 'server') {
      try { return { answer: await o.server.ask(input, o.server.url), from: 'server', about: await aboutOf(o.server.about, o.server.url) } }
      catch (e) { if (await serverUp()) throw e; tell(null) }   // gone away: say so, and fall back
    }
    const rec = await recordedStore()
    const hit = rec?.answers.get(drawingAnswerKeyBlock(input))
    if (hit) return { answer: o.store?.grow ? o.store.grow(hit.answer) : hit.answer, from: 'recorded', about: rec!.about }
    const have = rec ? [...rec.answers.values()].map((x) => x.input) : []
    const say = (i: unknown) => typeof i === 'string' ? i : i && typeof i === 'object' ? Object.values(i).filter((v) => typeof v === 'string' && v).join(' | ') : JSON.stringify(i)
    const offer = have.length ? ` Recorded, and shown without it: ${have.slice(0, 8).map((i) => `"${say(i)}"`).join(', ')}${have.length > 8 ? `, and ${have.length - 8} more` : ''}.` : ''
    throw new DrawingNoAnswerError(`${o.server ? `This needs the model running (${o.server.command}).` : 'This was not recorded, and there is no model here to answer it.'}${offer}`, have)
  }

  // build reaches the page's live source through this, to record what is not recorded yet
  ;(window as unknown as { __drawingAnswers?: unknown }).__drawingAnswers = {
    record: o.record ?? [],
    server: o.server?.url ?? '',
    async recordAll(inputs: unknown[], have: string[]) {
      await first
      if (!live) return { error: o.server ? `Nothing live to record from: start the server (${o.server.command}) and build again.` : 'Nothing live to record from.' }
      const got: { input: unknown; answer: DrawingAnswer }[] = [], failed: string[] = []
      for (const input of inputs) {
        if (have.includes(drawingAnswerKeyBlock(input))) continue
        try { const a = await ask(input); got.push({ input, answer: o.store?.shrink ? o.store.shrink(a.answer) : a.answer }) } catch (e) { failed.push(`${JSON.stringify(input)}: ${(e as Error).message}`) }
      }
      const about = live === 'page' ? await aboutOf(o.model?.about, 'the model in the page') : await aboutOf(o.server?.about, o.server!.url)
      const raw = packDrawingAnswersBlock({ ...about, date: new Date().toISOString(), lost: o.store?.lost ?? '' }, got)
      ;(window as unknown as { __recorded?: Uint8Array }).__recorded = raw
      return { count: got.length, bytes: raw.length, failed }
    },
  }
  return {
    ask,
    recorded: async () => [...((await recordedStore())?.answers.values() ?? [])].map((a) => a.input),
    live: () => live,
    on: (f) => { told.push(f); f(live) },
    look,
  }
}
