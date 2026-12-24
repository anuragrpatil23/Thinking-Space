import { isCapacitorNative, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import type {
  AiKeyIdBlock,
  AiKeyInputBlock,
  AiKeyRequestBlock,
  AiKeyResponseBlock,
  AiKeysHolderBlock,
  AiKeysStatusBlock,
  AiRequestRouteBlock,
  ElectronAiKeysBlock,
} from '@/services/lego_blocks/units/aiKeysTypesBlock'
import { mustStayOnThisComputerBlock } from '../../../../electron/src/lego_blocks/thisComputerBlock'
import { normalizeBaseUrlBlock } from '@/services/lego_blocks/units/intelligence/serverProfileBlock'
import { getJsonStorageItem, getStorageItem, removeStorageItemBlock, setJsonStorageItem, STORAGE_KEYS } from '@/services/lego_blocks/units/storageKeyBlock'

// The AI keys, as the app uses them: ask what is saved, save, remove, and send a
// request signed with one. The keys are held by the Mac's main process, or by the
// Keychain on the iPhone and iPad (keychainAiKeysBlock.ts); nothing here returns
// one. The web app has no holder, and no AI.
//
// It also moves the keys older versions kept in localStorage, once, at start:
// a copy there is deleted only after the holder wrote it and read it back.

type Holder = AiKeysHolderBlock & {
  request(request: AiKeyRequestBlock, signal?: AbortSignal): Promise<AiKeyResponseBlock>
}

const NOTHING_SAVED: AiKeysStatusBlock = {
  claude: { saved: false, hint: '' },
  openai: { saved: false, hint: '' },
  azure: { saved: false, hint: '', endpoint: '', deployment: '', apiVersion: '' },
  local: { saved: false, hasKey: false, hint: '', baseUrl: '', model: '' },
  claudeSignIn: false,
  codexSignIn: false,
  problem: null,
}

const plain = (err: unknown): Error =>
  new Error(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : 'That did not work.')

const electronKeys = (): ElectronAiKeysBlock | undefined => (isElectron() ? window.electronAPI?.aiKeys : undefined)

function mainHolder(keys: ElectronAiKeysBlock): Holder {
  return {
    ...keys,
    async request(request, signal) {
      const callId = crypto.randomUUID()
      const cancel = () => { void keys.cancel(callId) }
      signal?.throwIfAborted()
      signal?.addEventListener('abort', cancel, { once: true })
      try {
        return await keys.request(callId, request)
      } finally {
        signal?.removeEventListener('abort', cancel)
      }
    },
  }
}

let holder: Promise<Holder | null> | null = null

function getHolder(): Promise<Holder | null> {
  holder ??= (async () => {
    const keys = electronKeys()
    if (keys) return mainHolder(keys)
    if (!isCapacitorNative()) return null
    return (await import('@/services/lego_blocks/integrations/keychainAiKeysBlock')).createKeychainAiKeysBlock()
  })()
  return holder
}

async function needHolder(): Promise<Holder> {
  await startAiKeysBlock()
  const found = await getHolder()
  if (!found) throw new Error('AI runs in the desktop and iPhone apps, not in the web app.')
  return found
}

const run = <T>(work: (keys: Holder) => Promise<T>): Promise<T> => needHolder().then(work).catch((err) => { throw plain(err) })

// ── What is saved ──

let known: AiKeysStatusBlock | null = null

function remember(status: AiKeysStatusBlock): AiKeysStatusBlock {
  known = status
  // Kept between starts so a caller that cannot wait has an answer: which keys are there, and no part of one.
  const { claude, openai, azure, local } = status
  setJsonStorageItem(STORAGE_KEYS.aiKeysStatus, {
    ...status,
    claude: { ...claude, hint: '' },
    openai: { ...openai, hint: '' },
    azure: { ...azure, hint: '' },
    local: { ...local, hint: '' },
    problem: null,
  })
  return status
}

/** What is saved, as last heard: at once, for callers that cannot wait. */
export function knownAiKeysBlock(): AiKeysStatusBlock {
  known ??= { ...NOTHING_SAVED, ...getJsonStorageItem<Partial<AiKeysStatusBlock>>(STORAGE_KEYS.aiKeysStatus, {}) }
  return known
}

/** What is saved, asked now. */
export async function readAiKeysBlock(): Promise<AiKeysStatusBlock> {
  await startAiKeysBlock()
  const keys = await getHolder()
  if (!keys) return NOTHING_SAVED
  return remember(await keys.status().catch((err) => { throw plain(err) }))
}

// ── Moving the old copies ──

type Fields = Record<string, unknown>

/** Where older versions kept each key: the storage key, and the name inside it. */
const OLD_PLACES: Record<AiKeyIdBlock, [typeof STORAGE_KEYS.aiManualCredentials | typeof STORAGE_KEYS.aiOauthCredentials, string]> = {
  claude: [STORAGE_KEYS.aiManualCredentials, 'claude'],
  openai: [STORAGE_KEYS.aiManualCredentials, 'openaiCodex'],
  azure: [STORAGE_KEYS.aiManualCredentials, 'azure'],
  local: [STORAGE_KEYS.aiManualCredentials, 'opensourceAi'],
  claudeSignIn: [STORAGE_KEYS.aiOauthCredentials, 'claude'],
  codexSignIn: [STORAGE_KEYS.aiOauthCredentials, 'openaiCodex'],
}
const IDS = Object.keys(OLD_PLACES) as AiKeyIdBlock[]

function oldCopy(id: AiKeyIdBlock): unknown {
  const [key, name] = OLD_PLACES[id]
  return getJsonStorageItem<Fields | null>(key, null)?.[name]
}

/** Deletes old copies, and the storage key itself once it is empty. */
function deleteOldCopies(ids: AiKeyIdBlock[]): void {
  for (const id of ids) {
    const [key, name] = OLD_PLACES[id]
    const fields = getJsonStorageItem<Fields | null>(key, null)
    if (!fields || typeof fields !== 'object') continue
    const { [name]: _gone, ...rest } = fields
    if (Object.keys(rest).length > 0) setJsonStorageItem(key, rest)
    else removeStorageItemBlock(key)
  }
}

async function moveOldCopies(): Promise<void> {
  const keys = await getHolder()
  if (!keys) return
  if (!getStorageItem(STORAGE_KEYS.aiManualCredentials) && !getStorageItem(STORAGE_KEYS.aiOauthCredentials)) {
    remember(await keys.status())
    return
  }
  const found = Object.fromEntries(IDS.map(id => [id, oldCopy(id)]).filter(([, value]) => value))
  const { moved, why, status } = await keys.migrate(found)
  // Only what is still the copy that was moved: another window may have changed it meanwhile.
  deleteOldCopies(moved.filter(id => JSON.stringify(oldCopy(id)) === JSON.stringify(found[id])))
  deleteOldCopies(IDS.filter(id => !oldCopy(id)))
  remember(status)
  whyLeft = why
}

let started: Promise<void> | null = null
let whyLeft: string | null = null

/** Moves old copies, once per start. Never rejects: a holder that does not answer leaves them where they are. */
export function startAiKeysBlock(): Promise<void> {
  started ??= moveOldCopies().catch((err) => {
    whyLeft = plain(err).message
  })
  return started
}

/** The keys still in the app's own storage, unprotected, and why. Empty when all is well. */
export function unmovedAiKeysBlock(): { ids: AiKeyIdBlock[]; why: string | null } {
  const ids = isElectron() || isCapacitorNative() ? IDS.filter(id => oldCopy(id)) : []
  return { ids, why: ids.length > 0 ? whyLeft ?? 'It does not look like a working key.' : null }
}

/** Try the move again, from Settings. */
export async function retryMovingAiKeysBlock(): Promise<void> {
  started = null
  await startAiKeysBlock()
}

// ── Changing what is saved ──

/** Saving or removing a key settles the old copy of it too: it is replaced, or meant to be gone. */
async function change(ids: AiKeyIdBlock[], work: (keys: Holder) => Promise<AiKeysStatusBlock>): Promise<AiKeysStatusBlock> {
  const status = await run(work)
  deleteOldCopies(ids)
  return remember(status)
}

export const saveAiKeyBlock = (id: AiKeyIdBlock, input: AiKeyInputBlock) => change([id], keys => keys.save(id, input))
export const clearAiKeysBlock = (ids: AiKeyIdBlock[]) => change(ids, keys => keys.clear(ids))
export const importAiSignInsBlock = (code: string) => change(['claudeSignIn', 'codexSignIn'], keys => keys.importSignIns(code))

let drafted: AiKeysStatusBlock | null = null

/** Tries a key before keeping it: `works` sends requests with `draft: true`. The saved key is untouched unless it returns true. */
export async function tryAiKeyBlock(id: AiKeyIdBlock, input: AiKeyInputBlock, works: () => Promise<boolean>): Promise<void> {
  drafted = await run(keys => keys.draft(id, input))
  try {
    if (await works()) await change([id], keys => keys.keepDraft(id))
  } finally {
    drafted = null
    await run(keys => keys.dropDraft()).catch(() => undefined)
  }
}

/** The local server a request would go to: the one being tried, or the saved one. */
export const localAiServerBlock = (draft = false): AiKeysStatusBlock['local'] => (draft && drafted ? drafted : knownAiKeysBlock()).local

// ── Sign-ins of other programs on this Mac ──

export async function readMachineAiSignInsBlock(): Promise<{ claude: boolean; codex: boolean; azure: boolean }> {
  return await electronKeys()?.machineSignIns().catch(() => null) ?? { claude: false, codex: false, azure: false }
}

/** Puts a code for this Mac's Claude and Codex sign-ins on the clipboard. The code itself never comes here. */
export async function copyAiSignInCodeBlock(): Promise<void> {
  const keys = electronKeys()
  if (!keys) throw new Error('A code can only be copied in the Mac app.')
  await keys.copySignInCode().catch((err) => { throw plain(err) })
}

// ── Requests ──

export const canUseAiBlock = (route: AiRequestRouteBlock): Promise<boolean> => run(keys => keys.canUse(route))

/** `onlyThisComputer`: the question must not leave this computer. It goes to a local server here or not at all. */
export async function requestAiBlock(request: AiKeyRequestBlock & { onlyThisComputer?: boolean }, signal?: AbortSignal): Promise<Response> {
  const local = request.route === 'local-chat' || request.route === 'local-models'
  await startAiKeysBlock()
  const server = local ? localAiServerBlock(request.draft) : null
  // The address as this page knows it: with a key, main sends to its own copy of the same address.
  if (request.onlyThisComputer) mustStayOnThisComputerBlock(server?.saved ? server.baseUrl : '', request.body ?? '')
  // With no key there is nothing to protect: the page asks the server itself, inside its CSP, as it always did.
  if (server?.saved && !server.hasKey) {
    const reading = request.route === 'local-models'
    return fetch(`${normalizeBaseUrlBlock(server.baseUrl)}/${reading ? 'models' : 'chat/completions'}`, {
      method: reading ? 'GET' : 'POST',
      headers: {
        ...(reading ? {} : { 'Content-Type': 'application/json' }),
        ...(request.requestId ? { 'X-Request-Id': request.requestId } : {}),
        ...(request.jobId ? { 'X-Job': request.jobId } : {}),
      },
      ...(reading ? {} : { body: request.body }),
      // A server here could answer "ask over there", and the browser would carry the question along.
      ...(request.onlyThisComputer ? { redirect: 'error' as const } : {}),
      signal,
    })
  }
  const answer = await run(keys => keys.request(request, signal)).catch((err) => {
    signal?.throwIfAborted()
    throw err
  })
  return new Response([204, 205, 304].includes(answer.status) ? null : answer.body, {
    status: answer.status,
    headers: { 'Content-Type': 'application/json', ...(answer.retryAfter ? { 'Retry-After': answer.retryAfter } : {}) },
  })
}

/** For the Anthropic and OpenAI libraries: they shape the request, the holder addresses and signs it. */
export function aiFetchBlock(route: AiRequestRouteBlock, draft = false, onlyThisComputer = false): typeof fetch {
  return (_url, init) => requestAiBlock({ route, draft, ...(onlyThisComputer ? { onlyThisComputer } : {}), body: typeof init?.body === 'string' ? init.body : '' }, init?.signal ?? undefined)
}

/** What those libraries are given where they insist on a key. */
export const HELD_AI_KEY_BLOCK = 'held-outside-the-page'
