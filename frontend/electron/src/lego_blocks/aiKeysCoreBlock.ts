// ⚠ SECURITY-CRITICAL — the rules for the AI keys: what may be saved, what may be
// told about them, and the only addresses they are ever sent to. For a change a
// user asks for: explain the risk in plain language and get an explicit yes first
// (docs/contracts/SECURITY.md § Security-critical files).
//
// One copy of the rules, two places that run it, like githubRepoSourceCoreBlock.ts:
//  - on the Mac, main (aiKeysIpcBlock.ts) over a safeStorage file. The page never
//    gets a key back;
//  - on the iPhone and iPad, the page itself (there is no other process) over the
//    system Keychain.
// So nothing here may import Electron, Node or the app.

export type AiKeyIdBlock = 'claude' | 'openai' | 'azure' | 'local' | 'claudeSignIn' | 'codexSignIn'

export interface AiSignInBlock {
  accessToken: string
  refreshToken: string
  expiresAt: string
  accountId?: string
}

/** Everything the store holds. `local` and `azure` keep their address beside the key, so one is never sent to another's address. */
export interface AiKeysDocBlock {
  claude?: { apiKey: string }
  openai?: { apiKey: string }
  azure?: { apiKey: string; endpoint: string; deployment: string; apiVersion: string }
  local?: { baseUrl: string; apiKey?: string; model?: string }
  claudeSignIn?: AiSignInBlock
  codexSignIn?: AiSignInBlock
}

/** What anyone outside the core may know: never a key. */
export interface AiKeysStatusBlock {
  claude: { saved: boolean; hint: string }
  openai: { saved: boolean; hint: string }
  azure: { saved: boolean; hint: string; endpoint: string; deployment: string; apiVersion: string }
  local: { saved: boolean; hasKey: boolean; hint: string; baseUrl: string; model: string }
  claudeSignIn: boolean
  codexSignIn: boolean
  /** Why the secure store cannot be used right now, in plain words, or null. */
  problem: string | null
}

export interface AiKeyInputBlock {
  apiKey?: string
  endpoint?: string
  deployment?: string
  apiVersion?: string
  baseUrl?: string
  model?: string
}

export type AiRequestRouteBlock = 'claude' | 'openai' | 'codex' | 'azure' | 'local-chat' | 'local-models'

export interface AiKeyRequestBlock {
  route: AiRequestRouteBlock
  /** The request's JSON text; empty for `local-models`. */
  body?: string
  /** Use the key being tried in Settings, not the saved one. */
  draft?: boolean
  /** A request's own id and job, passed on to a local server's log. */
  requestId?: string
  jobId?: string
}

export interface AiKeyResponseBlock {
  status: number
  body: string
  retryAfter: string | null
}

/** Where the document is kept. */
export interface AiKeysStoreBlock {
  /** The saved document, or null when nothing was ever saved. Throws when it is there and cannot be read. */
  read(): Promise<AiKeysDocBlock | null>
  write(doc: AiKeysDocBlock): Promise<void>
  /** Put a document that cannot be read out of the way, kept, so saving can go on. Leave out where a failed read passes by itself. */
  setAside?(): Promise<void>
}

export interface AiKeysDepsBlock {
  store: AiKeysStoreBlock
  fetch(url: string, init: RequestInit): Promise<Response>
  /** The page sends the request itself (iPhone, iPad), so Anthropic asks for one more header. */
  fromPage: boolean
  /** Sign-ins other programs keep on this computer (Claude Code, Codex, az). Mac only. */
  machine?: {
    claude(): Promise<AiSignInBlock | null>
    codex(): Promise<AiSignInBlock | null>
    azure(): Promise<{ accessToken: string } | null>
  }
}

export const DEFAULT_AZURE_OPENAI_ENDPOINT = 'https://fuchs-lab-openai.openai.azure.com'
export const DEFAULT_AZURE_OPENAI_DEPLOYMENT = 'gpt-5'
export const DEFAULT_AZURE_OPENAI_API_VERSION = '2024-12-01-preview'
export const DEFAULT_OPENSOURCE_AI_BASE_URL = 'http://127.0.0.1:1234/v1'

export const AI_KEY_IDS_BLOCK: readonly AiKeyIdBlock[] = ['claude', 'openai', 'azure', 'local', 'claudeSignIn', 'codexSignIn']
const ROUTES: readonly AiRequestRouteBlock[] = ['claude', 'openai', 'codex', 'azure', 'local-chat', 'local-models']
const TRANSFER_PREFIX = 'ltm-ai-xfer-v1.'
const MAX_BODY_CHARS = 20 * 1024 * 1024

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
const fieldsOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}

/** Printable, one line, a sane length: what can travel in a header. */
const isSecret = (value: string) => value.length > 0 && value.length <= 16_000 && /^[\x21-\x7E]+$/.test(value)

function urlOf(value: string): URL | null {
  try {
    const url = new URL(value)
    return url.username || url.password || url.search || url.hash ? null : url
  } catch {
    return null
  }
}

function cleanSignIn(raw: unknown): AiSignInBlock | undefined {
  const fields = fieldsOf(raw)
  const accessToken = text(fields.accessToken)
  const refreshToken = text(fields.refreshToken)
  const expiresAt = text(fields.expiresAt)
  const accountId = text(fields.accountId)
  if (!isSecret(accessToken) || !isSecret(refreshToken) || !expiresAt) return undefined
  if (accountId && !isSecret(accountId)) return undefined
  return { accessToken, refreshToken, expiresAt, ...(accountId ? { accountId } : {}) }
}

/** One entry, cleaned, or undefined when it is not something that can be kept. */
function cleanEntry<K extends AiKeyIdBlock>(id: K, raw: unknown): AiKeysDocBlock[K]
function cleanEntry(id: AiKeyIdBlock, raw: unknown): AiKeysDocBlock[AiKeyIdBlock] {
  if (id === 'claudeSignIn' || id === 'codexSignIn') return cleanSignIn(raw)
  const fields = fieldsOf(raw)
  const apiKey = text(fields.apiKey)
  if (apiKey && !isSecret(apiKey)) return undefined
  if (id === 'local') {
    const baseUrl = text(fields.baseUrl)
    const url = urlOf(baseUrl)
    if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) return undefined
    const model = text(fields.model)
    return { baseUrl, ...(apiKey ? { apiKey } : {}), ...(model ? { model } : {}) }
  }
  if (!apiKey) return undefined
  if (id !== 'azure') return { apiKey }
  const endpoint = text(fields.endpoint) || DEFAULT_AZURE_OPENAI_ENDPOINT
  if (urlOf(endpoint)?.protocol !== 'https:') return undefined
  return {
    apiKey,
    endpoint,
    deployment: text(fields.deployment) || DEFAULT_AZURE_OPENAI_DEPLOYMENT,
    apiVersion: text(fields.apiVersion) || DEFAULT_AZURE_OPENAI_API_VERSION,
  }
}

const withEntry = (doc: AiKeysDocBlock, id: AiKeyIdBlock, entry: AiKeysDocBlock[AiKeyIdBlock]): AiKeysDocBlock => {
  const next: AiKeysDocBlock = { ...doc }
  if (entry) Object.assign(next, { [id]: entry })
  else delete next[id]
  return next
}

/** A document from storage, or from anywhere: only entries that make sense survive. */
export function cleanAiKeysDocBlock(raw: unknown): AiKeysDocBlock {
  const fields = fieldsOf(raw)
  return AI_KEY_IDS_BLOCK.reduce<AiKeysDocBlock>((doc, id) => withEntry(doc, id, cleanEntry(id, fields[id])), {})
}

const isId = (value: unknown): value is AiKeyIdBlock => AI_KEY_IDS_BLOCK.includes(value as AiKeyIdBlock)
const lastFour = (key: string | undefined) => (key && key.length >= 12 ? key.slice(-4) : '')
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function aiKeysStatusOfBlock(doc: AiKeysDocBlock, problem: string | null = null): AiKeysStatusBlock {
  return {
    claude: { saved: Boolean(doc.claude), hint: lastFour(doc.claude?.apiKey) },
    openai: { saved: Boolean(doc.openai), hint: lastFour(doc.openai?.apiKey) },
    azure: {
      saved: Boolean(doc.azure),
      hint: lastFour(doc.azure?.apiKey),
      endpoint: doc.azure?.endpoint ?? '',
      deployment: doc.azure?.deployment ?? '',
      apiVersion: doc.azure?.apiVersion ?? '',
    },
    local: {
      saved: Boolean(doc.local),
      hasKey: Boolean(doc.local?.apiKey),
      hint: lastFour(doc.local?.apiKey),
      baseUrl: doc.local?.baseUrl ?? '',
      model: doc.local?.model ?? '',
    },
    claudeSignIn: Boolean(doc.claudeSignIn),
    codexSignIn: Boolean(doc.codexSignIn),
    problem,
  }
}

// ── The code that carries sign-ins from the Mac to a phone ──

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)))
}

export function aiSignInCodeBlock(claude: AiSignInBlock | null, codex: AiSignInBlock | null): string {
  if (!claude && !codex) throw new Error('This Mac has no Claude or Codex sign-in to copy.')
  return TRANSFER_PREFIX + toBase64Url(JSON.stringify({
    version: 1,
    createdAt: new Date().toISOString(),
    credentials: { ...(claude ? { claude } : {}), ...(codex ? { openaiCodex: codex } : {}) },
  }))
}

export function readAiSignInCodeBlock(code: unknown): Pick<AiKeysDocBlock, 'claudeSignIn' | 'codexSignIn'> {
  const typed = text(code)
  if (!typed.startsWith(TRANSFER_PREFIX)) throw new Error('Invalid transfer code')
  let payload: Record<string, unknown>
  try {
    payload = fieldsOf(JSON.parse(fromBase64Url(typed.slice(TRANSFER_PREFIX.length))))
  } catch {
    throw new Error('Invalid transfer code payload')
  }
  if (payload.version !== 1) throw new Error('Unsupported transfer code version')
  const credentials = fieldsOf(payload.credentials)
  const claudeSignIn = cleanSignIn(credentials.claude)
  const codexSignIn = cleanSignIn(credentials.openaiCodex)
  if (!claudeSignIn && !codexSignIn) throw new Error('Transfer code did not include supported credentials')
  return { ...(claudeSignIn ? { claudeSignIn } : {}), ...(codexSignIn ? { codexSignIn } : {}) }
}

// ── Requests ──

interface BuiltRequest {
  url: string
  headers: Record<string, string>
  /** What must never show up in an answer or an error. */
  secret: string | null
}

const localUrl = (baseUrl: string) => {
  const trimmed = baseUrl.replace(/\/+$/, '')
  return trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`
}

function built(url: string, secret: string | null, headers: Record<string, string>): BuiltRequest {
  return { url, secret, headers: { 'Content-Type': 'application/json', ...headers } }
}

/**
 * The store with its rules. Changes run one after another, so two saves never
 * lose each other's entry.
 */
export function createAiKeysBlock(deps: AiKeysDepsBlock) {
  /** Keys that would not move: used from memory, and still in the app's own storage. */
  let held: AiKeysDocBlock = {}
  /** Keys being tried in Settings. Never stored, so a refused one replaces nothing. */
  let drafts: AiKeysDocBlock = {}
  let line: Promise<unknown> = Promise.resolve()

  const inLine = <T>(work: () => Promise<T>): Promise<T> => {
    const next = line.then(work, work)
    line = next.catch(() => undefined)
    return next
  }
  const reason = (error: unknown) => (error instanceof Error ? error.message : 'The secure store did not answer.')

  async function readForChange(): Promise<AiKeysDocBlock> {
    try {
      return await deps.store.read() ?? {}
    } catch (error) {
      if (!deps.store.setAside) throw error
      await deps.store.setAside()
      return {}
    }
  }

  /** Write, then read back what is really there: only that proves a key is kept. */
  async function writeProven(next: AiKeysDocBlock): Promise<AiKeysDocBlock> {
    await deps.store.write(next)
    return await deps.store.read() ?? {}
  }

  async function put(id: AiKeyIdBlock, entry: AiKeysDocBlock[AiKeyIdBlock]): Promise<void> {
    const kept = await writeProven(withEntry(await readForChange(), id, entry))
    if (!same(kept[id], entry)) throw new Error('The key could not be kept. Nothing was changed on the service.')
    held = withEntry(held, id, undefined)
  }

  async function current(): Promise<AiKeysDocBlock> {
    try {
      return { ...(await deps.store.read() ?? {}), ...held }
    } catch {
      return { ...held }
    }
  }

  async function status(): Promise<AiKeysStatusBlock> {
    let saved: AiKeysDocBlock = {}
    let problem: string | null = null
    try {
      saved = await deps.store.read() ?? {}
    } catch (error) {
      problem = reason(error)
    }
    return aiKeysStatusOfBlock({ ...saved, ...held }, problem)
  }

  function checked(id: unknown, input: unknown): { id: AiKeyIdBlock; entry: NonNullable<AiKeysDocBlock[AiKeyIdBlock]> } {
    if (!isId(id) || id === 'claudeSignIn' || id === 'codexSignIn') throw new Error('That is not a key this app keeps.')
    const fields = fieldsOf(input)
    const entry = cleanEntry(id, id === 'local' ? { ...fields, baseUrl: text(fields.baseUrl) || DEFAULT_OPENSOURCE_AI_BASE_URL } : fields)
    if (entry) return { id, entry }
    if (id === 'azure' && text(fields.endpoint) && urlOf(text(fields.endpoint))?.protocol !== 'https:') throw new Error('The Azure endpoint must be an https address.')
    if (id === 'local') throw new Error('That address or key is not valid.')
    throw new Error('That does not look like a key.')
  }

  async function machineSignIn<T>(ask: (() => Promise<T | null>) | undefined): Promise<T | null> {
    return ask ? ask().catch(() => null) : null
  }

  async function build(request: AiKeyRequestBlock): Promise<BuiltRequest | null> {
    const doc = request.draft ? drafts : await current()
    if (request.route === 'claude') {
      const headers: Record<string, string> = {
        'anthropic-version': '2023-06-01',
        ...(deps.fromPage ? { 'anthropic-dangerous-direct-browser-access': 'true' } : {}),
      }
      const url = 'https://api.anthropic.com/v1/messages'
      if (doc.claude) return built(url, doc.claude.apiKey, { ...headers, 'x-api-key': doc.claude.apiKey })
      const signIn = request.draft ? null : doc.claudeSignIn ?? await machineSignIn(deps.machine?.claude)
      return signIn && built(url, signIn.accessToken, { ...headers, Authorization: `Bearer ${signIn.accessToken}`, 'anthropic-beta': 'oauth-2025-04-20' })
    }
    if (request.route === 'openai') {
      return doc.openai ? built('https://api.openai.com/v1/chat/completions', doc.openai.apiKey, { Authorization: `Bearer ${doc.openai.apiKey}` }) : null
    }
    if (request.route === 'codex') {
      const signIn = doc.codexSignIn ?? await machineSignIn(deps.machine?.codex)
      return signIn && built('https://chatgpt.com/backend-api/codex/responses', signIn.accessToken, {
        Authorization: `Bearer ${signIn.accessToken}`,
        Accept: 'text/event-stream',
        ...(deps.fromPage ? {} : { 'User-Agent': 'think-space-electron' }),
        ...(signIn.accountId ? { 'ChatGPT-Account-Id': signIn.accountId } : {}),
      })
    }
    if (request.route === 'azure') {
      const at = (endpoint: string, deployment: string, apiVersion: string) =>
        `${endpoint.replace(/\/+$/, '')}/openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`
      if (doc.azure) return built(at(doc.azure.endpoint, doc.azure.deployment, doc.azure.apiVersion), doc.azure.apiKey, { 'api-key': doc.azure.apiKey })
      const token = request.draft ? null : (await machineSignIn(deps.machine?.azure))?.accessToken
      return token
        ? built(at(DEFAULT_AZURE_OPENAI_ENDPOINT, DEFAULT_AZURE_OPENAI_DEPLOYMENT, DEFAULT_AZURE_OPENAI_API_VERSION), token, { Authorization: `Bearer ${token}` })
        : null
    }
    if (!doc.local) return null
    const tag = (value: unknown) => (typeof value === 'string' && /^[\w:./-]{1,200}$/.test(value) ? value : null)
    const requestId = tag(request.requestId)
    const jobId = tag(request.jobId)
    return built(`${localUrl(doc.local.baseUrl)}/${request.route === 'local-models' ? 'models' : 'chat/completions'}`, doc.local.apiKey ?? null, {
      ...(doc.local.apiKey ? { Authorization: `Bearer ${doc.local.apiKey}` } : {}),
      ...(requestId ? { 'X-Request-Id': requestId } : {}),
      ...(jobId ? { 'X-Job': jobId } : {}),
    })
  }

  return {
    status,

    /** Hold a key to try it. Nothing is stored; the saved key stays as it was. */
    async draft(id: unknown, input: unknown): Promise<AiKeysStatusBlock> {
      const next = checked(id, input)
      drafts = { [next.id]: next.entry }
      return aiKeysStatusOfBlock(drafts)
    },

    /** The tried key worked: keep it. */
    keepDraft: (id: unknown) => inLine(async () => {
      const entry = isId(id) ? drafts[id] : undefined
      if (!isId(id) || !entry) throw new Error('There is no key to keep.')
      await put(id, entry)
      drafts = {}
      return status()
    }),

    async dropDraft(): Promise<void> {
      drafts = {}
    },

    save: (id: unknown, input: unknown) => inLine(async () => {
      const next = checked(id, input)
      await put(next.id, next.entry)
      return status()
    }),

    clear: (ids: unknown) => inLine(async () => {
      const gone = (Array.isArray(ids) ? ids : [ids]).filter(isId)
      const wasHeld = gone.length > 0 && gone.every(id => held[id])
      for (const id of gone) held = withEntry(held, id, undefined)
      try {
        const doc = await readForChange()
        if (gone.some(id => doc[id])) await deps.store.write(gone.reduce((next, id) => withEntry(next, id, undefined), doc))
      } catch (error) {
        // A key that never got into the store can still be removed while the store is out of reach.
        if (!wasHeld) throw error
      }
      return status()
    }),

    /**
     * Take in keys found in the app's own storage. `moved` names the ones that were
     * written and read back the same: only those may be deleted there. The rest are
     * used from memory meanwhile, and `why` says what went wrong.
     */
    migrate: (raw: unknown) => inLine(async () => {
      const found = cleanAiKeysDocBlock(raw)
      const ids = AI_KEY_IDS_BLOCK.filter(id => found[id])
      let moved: AiKeyIdBlock[] = []
      let why: string | null = null
      if (ids.length > 0) {
        try {
          const kept = await writeProven({ ...await readForChange(), ...found })
          moved = ids.filter(id => same(kept[id], found[id]))
          if (moved.length < ids.length) why = 'What was written did not read back the same.'
        } catch (error) {
          why = reason(error)
        }
        for (const id of ids) held = withEntry(held, id, moved.includes(id) ? undefined : found[id])
      }
      return { moved, why, status: await status() }
    }),

    importSignIns: (code: unknown) => inLine(async () => {
      const brought = readAiSignInCodeBlock(code)
      const kept = await writeProven({ ...withEntry(withEntry(await readForChange(), 'claudeSignIn', undefined), 'codexSignIn', undefined), ...brought })
      if (!same(kept.claudeSignIn, brought.claudeSignIn) || !same(kept.codexSignIn, brought.codexSignIn)) throw new Error('The sign-ins could not be kept.')
      held = withEntry(withEntry(held, 'claudeSignIn', undefined), 'codexSignIn', undefined)
      return status()
    }),

    /** Whether a request on this route would have something to sign it with. */
    async canUse(route: unknown): Promise<boolean> {
      return ROUTES.includes(route as AiRequestRouteBlock) && await build({ route: route as AiRequestRouteBlock }) !== null
    },

    /** One request, to the one address its route has. A redirect is refused: it could carry the key elsewhere. */
    async request(input: AiKeyRequestBlock, signal?: AbortSignal): Promise<AiKeyResponseBlock> {
      if (!ROUTES.includes(input?.route)) throw new Error('That is not an AI this app talks to.')
      const body = typeof input.body === 'string' ? input.body : ''
      if (body.length > MAX_BODY_CHARS) throw new Error('That request is too large.')
      const target = await build(input)
      if (!target) throw new Error('No key or sign-in is saved for this AI.')
      const hide = (value: string) => (target.secret ? value.split(target.secret).join('…') : value)
      const reading = input.route === 'local-models'
      try {
        const response = await deps.fetch(target.url, {
          method: reading ? 'GET' : 'POST',
          headers: target.headers,
          ...(reading ? {} : { body }),
          redirect: 'error',
          credentials: 'omit',
          signal,
        })
        if (response.redirected || (response.status >= 300 && response.status < 400)) throw new Error('The service sent this somewhere else, so it was stopped.')
        return { status: response.status, body: hide(await response.text()), retryAfter: response.headers?.get('retry-after') ?? null }
      } catch (error) {
        if (signal?.aborted) throw new Error('aborted')
        throw new Error(hide(reason(error)))
      }
    },
  }
}

export type AiKeysBlock = ReturnType<typeof createAiKeysBlock>
