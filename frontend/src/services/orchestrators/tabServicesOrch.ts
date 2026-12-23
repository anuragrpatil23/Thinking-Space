import { base64ToBytesBlock } from '@/services/lego_blocks/units/byteEncodingBlock'
import { csvCellBlock } from '@/services/lego_blocks/units/csvLineBlock'
import { copyTextToClipboardBlock } from '@/services/lego_blocks/units/clipboardBlock'
import { getVaultFS, isElectron } from '@/services/lego_blocks/integrations/fsBlock'
import { getStoredVaultRoot } from '@/services/lego_blocks/units/storageKeyBlock'
import { plainThreadWordsBlock } from '@/services/lego_blocks/units/threadPostBlock'
import type { GithubThreadsAnswerBlock, GithubThreadsProblemBlock, GithubThreadsStateBlock } from '@/services/lego_blocks/units/githubThreadsTypesBlock'

// What a personal tab can ask the app to do besides keep its data
// (tabDataOrch): ask the AI, read a web page, use a saved secret, search the
// vault, hand a file to the person. Each is a thin door onto a service the app
// already has, so a tab never opens its own.
//
// The heavy services are imported when first used, not when a tab loads
// (docs/contracts/STARTUP-PERFORMANCE.md).

// ── AI ──

export interface TabLocalAiBlock {
  /** An AI on this Mac answers now. */
  ready: boolean
  /** The model that would answer. */
  model?: string
  /** When not ready: why, and what to do, in a sentence. */
  why?: string
}

interface LocalAiBlock { baseUrl: string; model: string }

/** The AI on this computer, or an error that says why there is none. Never looks at any other AI. */
export async function findLocalAiOrch(): Promise<LocalAiBlock> {
  if (!isElectron()) throw new Error('This is only done by an AI on your Mac. Open the tab in the Mac app.')
  const [{ startAiKeysBlock, localAiServerBlock }, { askLocalModelBlock }, { isThisComputerUrlBlock, isForwardedModelBlock }, { pausedWhyBlock }] = await Promise.all([
    import('@/services/lego_blocks/integrations/aiKeysClientBlock'),
    import('@/services/lego_blocks/integrations/intelligence/localModelBlock'),
    import('@/services/lego_blocks/units/thisComputerBlock'),
    import('@/services/lego_blocks/units/intelligence/engineStatusBlock'),
  ])
  // The server's key is held by the Mac app, never by the page: only its address and model are seen here.
  await startAiKeysBlock()
  const saved = localAiServerBlock()
  if (!saved.saved || !saved.baseUrl) throw new Error('No AI on this Mac is set up. Add a local model in Settings, under AI. No other AI is used here.')
  if (!isThisComputerUrlBlock(saved.baseUrl)) throw new Error('The local model in Settings is on another computer, so it is not used here. Nothing was sent. Change its address in Settings, under AI.')
  // Asked anew: it can have been turned off, or have given way, since it was last heard.
  const { baseUrl, model, server, engine } = await askLocalModelBlock({ force: true })
  const why = pausedWhyBlock(engine)
  if (why) throw new Error(`${why} Nothing was sent anywhere else.`)
  if (!server) throw new Error('The AI on this Mac is not running. Start it and try again. Nothing was sent anywhere else.')
  if (!model) throw new Error('The AI on this Mac has no model loaded. Load one and try again.')
  if (isForwardedModelBlock(model)) throw new Error(`"${model}" runs on its maker's computers, not on this Mac, so it is not used here. Choose another model in Settings, under AI.`)
  return { baseUrl, model }
}

/** Whether an AI on this Mac would answer `askTabAiOrch(…, { onlyOnThisMac: true })` now. Sends no question. */
export async function readTabLocalAiOrch(): Promise<TabLocalAiBlock> {
  try {
    return { ready: true, model: (await findLocalAiOrch()).model }
  } catch (error) {
    return { ready: false, why: error instanceof Error ? error.message : String(error) }
  }
}

/**
 * Ask the AI the person has set up in Settings and get its answer as text.
 * Throws a plain sentence when no AI is set up.
 *
 * `onlyOnThisMac`: for what must not leave the computer. Only a model running on this machine is
 * asked; when there is none it throws, and never asks another AI instead.
 */
export async function askTabAiOrch(prompt: string, options: { tab?: string; instructions?: string; onlyOnThisMac?: boolean } = {}): Promise<string> {
  const question = prompt.trim()
  if (!question) throw new Error('There is nothing to ask.')
  const content = options.instructions?.trim() ? `${options.instructions.trim()}\n\n${question}` : question
  const messages = [{ role: 'user' as const, content }]
  const telemetry = { useCase: `personal-tab.${options.tab ?? 'unknown'}` }
  if (options.onlyOnThisMac) {
    const local = await findLocalAiOrch()
    const { sendChatWithTelemetryOrch } = await import('@/services/orchestrators/chatOrch')
    // Sent to the saved address. It is checked again as it goes out: it can have changed since.
    const { response } = await sendChatWithTelemetryOrch('opensource-ai', messages, { model: local.model, opensourceAi: { think: false, onlyThisComputer: true } }, telemetry)
    return response.content.trim()
  }
  const [{ resolveAiSelectionOrch }, { sendChatWithTelemetryOrch }] = await Promise.all([
    import('@/services/orchestrators/aiSettingsOrch'),
    import('@/services/orchestrators/chatOrch'),
  ])
  const selection = await resolveAiSelectionOrch()
  if (!selection) throw new Error('No AI is set up yet. Add one in Settings, under AI.')
  const { response } = await sendChatWithTelemetryOrch(selection.provider, messages, { model: selection.model }, telemetry)
  return response.content.trim()
}

// ── the web ──

export interface TabWebAnswerBlock {
  status: number
  body: string
  /** True for a 2xx status. */
  ok: boolean
}

/**
 * Read a public web address as text. In the desktop app the request is made by
 * the main process, so a site that refuses browser pages still answers.
 */
export async function fetchTabWebTextOrch(url: string): Promise<TabWebAnswerBlock> {
  if (!/^https?:\/\//i.test(url)) throw new Error('A web address starts with https://')
  if (isElectron() && window.electronAPI?.fetchText) {
    const { status, body } = await window.electronAPI.fetchText(url)
    return { status, body, ok: status >= 200 && status < 300 }
  }
  const response = await fetch(url)
  return { status: response.status, body: await response.text(), ok: response.ok }
}

/** The same, with the answer read as JSON. Throws on a failed status or text that is not JSON. */
export async function fetchTabWebJsonOrch<T = unknown>(url: string): Promise<T> {
  const answer = await fetchTabWebTextOrch(url)
  if (!answer.ok) throw new Error(`The site answered ${answer.status}.`)
  try {
    return JSON.parse(answer.body) as T
  } catch {
    throw new Error('The site did not answer with data.')
  }
}

export interface TabWebBytesBlock {
  status: number
  /** True for a 2xx status. */
  ok: boolean
  bytes: Uint8Array
  /** What the site calls it, such as "application/zip"; null when it does not say. */
  contentType: string | null
}

/**
 * Read a public web address as bytes: a zip, a spreadsheet, a PDF. Check `ok`
 * before using them: a failed download's bytes are the site's error page. In
 * the desktop app the main process asks, and stops a download over 100 MB.
 */
export async function fetchTabWebBytesOrch(url: string): Promise<TabWebBytesBlock> {
  if (!/^https?:\/\//i.test(url)) throw new Error('A web address starts with https://')
  if (isElectron() && window.electronAPI?.fetchBytes) {
    const { status, bytesBase64, contentType } = await window.electronAPI.fetchBytes(url)
    return { status, ok: status >= 200 && status < 300, bytes: base64ToBytesBlock(bytesBase64), contentType }
  }
  const response = await fetch(url)
  return { status: response.status, ok: response.ok, bytes: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get('content-type') }
}

/**
 * A public web page as the PDF it would print to, for keeping a page as it looked.
 * Desktop app only. The page's scripts do not run and nothing is loaded from another
 * site, so it suits documents and articles, not web apps. `userAgent` is for a site
 * that asks callers to say who they are.
 */
export async function printTabWebPageOrch(url: string, options: { userAgent?: string } = {}): Promise<Uint8Array> {
  if (!/^https:\/\//i.test(url)) throw new Error('A web address starts with https://')
  if (!isElectron() || !window.electronAPI?.webPagePdf) throw new Error('A page can be saved as a PDF in the desktop app only.')
  return base64ToBytesBlock((await window.electronAPI.webPagePdf(url, options)).bytesBase64)
}

// ── secrets ──

export interface TabSecretStatusBlock {
  saved: boolean
  /** "…a1b2", to recognise the secret; never the secret itself. */
  hint: string
  /** The one site the secret is ever sent to. */
  host: string
}

const NO_SECRET: TabSecretStatusBlock = { saved: false, hint: '', host: '' }

/** Secrets are kept by the desktop app only; on the phone and in a browser a tab has none. */
export function canKeepTabSecretsOrch(): boolean {
  return isElectron() && Boolean(window.electronAPI?.tabSecretSave)
}

export async function readTabSecretStatusOrch(tab: string, name: string): Promise<TabSecretStatusBlock> {
  if (!canKeepTabSecretsOrch()) return NO_SECRET
  return window.electronAPI!.tabSecretStatus!(tab, name)
}

/** Save a key or token for one site (`host`, such as "api.example.com"). The page never reads it back. */
export async function saveTabSecretOrch(tab: string, name: string, value: string, host: string): Promise<TabSecretStatusBlock> {
  if (!canKeepTabSecretsOrch()) throw new Error('Secrets can be saved in the desktop app only.')
  return window.electronAPI!.tabSecretSave!(tab, name, value, host)
}

export async function clearTabSecretOrch(tab: string, name: string): Promise<TabSecretStatusBlock> {
  if (!canKeepTabSecretsOrch()) return NO_SECRET
  return window.electronAPI!.tabSecretClear!(tab, name)
}

/**
 * Ask the desktop app to make a request with a saved secret. Write `{{secret}}`
 * where the secret goes, in a header or in the address's query:
 *
 *   requestWithTabSecretOrch('weather', 'api-key', {
 *     url: 'https://api.example.com/v1/today?city=Austin',
 *     headers: { Authorization: 'Bearer {{secret}}' },
 *   })
 *
 * The address must be https, on the site the secret was saved for.
 */
export async function requestWithTabSecretOrch(
  tab: string,
  name: string,
  request: { url: string; method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; headers?: Record<string, string>; body?: string },
): Promise<TabWebAnswerBlock> {
  if (!canKeepTabSecretsOrch()) throw new Error('Secrets can be used in the desktop app only.')
  const { status, body } = await window.electronAPI!.tabSecretRequest!({ tab, name, ...request })
  return { status, body, ok: status >= 200 && status < 300 }
}

// ── conversations kept on GitHub ──

/** Why the threads could not be reached, so a page can say what to do about it. */
export class GithubThreadsErrorBlock extends Error {
  constructor(readonly problem: GithubThreadsProblemBlock, message: string) {
    super(message)
    this.name = 'GithubThreadsErrorBlock'
  }
}

async function threadsAnswer<T>(ask: ((api: NonNullable<typeof window.electronAPI>) => Promise<GithubThreadsAnswerBlock<T>> | undefined)): Promise<T> {
  const answer = isElectron() && window.electronAPI ? await ask(window.electronAPI) : undefined
  if (!answer) throw new GithubThreadsErrorBlock('not-desktop', 'Threads can be reached from the desktop app only.')
  if (!answer.ok) throw new GithubThreadsErrorBlock(answer.problem, answer.message)
  return answer.value
}

/**
 * The issues of the person's own GitHub repository called `threads`, read and
 * written by the desktop app with the GitHub token saved in Settings. The page
 * never has the token and cannot name another repository. Each call throws a
 * GithubThreadsErrorBlock whose `problem` says what is missing.
 */
export const githubThreadsOrch = {
  available: (): boolean => isElectron() && Boolean(window.electronAPI?.githubThreadsLook),
  /** What the app read last, without asking GitHub; null when there is nothing yet. */
  known: (): Promise<GithubThreadsStateBlock | null> => threadsAnswer(api => api.githubThreadsKnown?.()),
  /** Ask GitHub what is new, or for everything. `has` is the revision on screen: when that is still right, `issues` is null. */
  look: (has: number, isWhole: boolean): Promise<GithubThreadsStateBlock> => threadsAnswer(api => api.githubThreadsLook?.(has, isWhole)),
  /** The words of a brief attached to an issue, by the number its post gives (`briefArtifact`). Text from the network: show it with MarkdownTextBlock. */
  brief: async (number: number, artifact: number): Promise<string> => plainThreadWordsBlock(await threadsAnswer(api => api.githubThreadsBrief?.(number, artifact))),
  comment: (number: number, body: string): Promise<void> => threadsAnswer(api => api.githubThreadsComment?.(number, body)),
  /** Open an issue nested inside another; gives its number. */
  open: (parent: number, title: string, body: string): Promise<number> => threadsAnswer(api => api.githubThreadsOpen?.(parent, title, body)),
  /** Put an issue, with all it holds, inside another instead of where it is. */
  move: (number: number, to: number): Promise<void> => threadsAnswer(api => api.githubThreadsMove?.(number, to)),
  close: (number: number): Promise<void> => threadsAnswer(api => api.githubThreadsClose?.(number)),
  removeLabel: (number: number, label: string): Promise<void> => threadsAnswer(api => api.githubThreadsRemoveLabel?.(number, label)),
}

// ── the vault ──

export interface TabVaultHitBlock {
  /** Relative to the vault. */
  path: string
  /** The file's name without its folder or `.md`. */
  name: string
}

/** Notes and files in the vault that match some words, best first. */
export async function searchTabVaultOrch(query: string, limit = 20): Promise<TabVaultHitBlock[]> {
  if (!query.trim()) return []
  const { searchVaultOrch } = await import('@/services/orchestrators/vaultSearchOrch')
  const { hits } = await searchVaultOrch(query, { limit })
  return hits
    .filter(hit => hit.kind === 'file')
    .map(hit => ({ path: hit.path, name: (hit.path.split('/').pop() ?? hit.path).replace(/\.md$/, '') }))
}

/** A file's path in the vault, from a path as someone wrote it (in full, or from the vault's root); null when it is not there. */
export async function findTabVaultFileOrch(written: string): Promise<string | null> {
  const root = (getStoredVaultRoot() ?? '').replace(/\/+$/, '')
  const path = root && written.startsWith(`${root}/`) ? written.slice(root.length + 1) : written
  if (path.startsWith('/') || path.startsWith('~')) return null
  return await getVaultFS().exists(path).catch(() => false) ? path : null
}

/** The route that opens a vault file in the app's own viewer and editor. */
export function tabVaultFileRouteOrch(path: string): string {
  return `/thinking-space?file=${encodeURIComponent(path)}`
}

// ── handing things to the person ──

/** Rows as CSV text, for a download or the clipboard. */
export function toTabCsvOrch(header: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const cell = (value: string | number | boolean | null | undefined): string => csvCellBlock(value === null || value === undefined ? '' : String(value))
  return `${[header, ...rows].map(row => row.map(cell).join(',')).join('\n')}\n`
}

/** Save some text as a file the person picks up from their downloads. */
export function downloadTabTextFileOrch(fileName: string, text: string, mimeType = 'text/plain'): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mimeType};charset=utf-8` }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function copyTabTextOrch(text: string): Promise<void> {
  await copyTextToClipboardBlock(text)
}
